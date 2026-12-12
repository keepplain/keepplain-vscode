// Builds a sandbox with invented sessions of three agents (Claude Code, Codex, Cursor). Nothing here is anyone's real
// work. Taken from the site's demo-30s sandbox (docs/mockups/promo-video/films/demo-30s/sandbox/sb-make.mjs); the
// Claude Code plan limits at the end are added here. Run by test/sandbox/make.mjs, which also commits the repositories.
import { mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLAUDE_SETTINGS } from './env.mjs';

const ROOT = process.argv[2];
if (!ROOT || !/(scratchpad|[\\/]\.sandbox)/.test(ROOT)) throw new Error('Give a sandbox folder: inside a scratchpad, or a .sandbox folder.');
rmSync(ROOT, { recursive: true, force: true });
const dirs = Object.fromEntries(['home', 'kp', 'claude', 'codex', 'cursor', 'pi', 'appdata', 'local', 'dev'].map((d) => [d, join(ROOT, d)]));
for (const d of Object.values(dirs)) mkdirSync(d, { recursive: true });

const NOW = Date.now();
const H = 3_600_000;
const D = 24 * H;
const iso = (ms) => new Date(ms).toISOString();
const line = (d) => JSON.stringify(d);
const project = (name) => {
    const dir = join(dirs.dev, name);
    mkdirSync(dir, { recursive: true });
    return dir;
};
const SHOP = project('shop-site');
const GATE = project('api-gateway');
const BLOG = project('dana-blog');

let n = 0;
const id = () => {
    n += 1;
    const h = (n * 2654435761 >>> 0).toString(16).padStart(8, '0');
    return `${h}-4c1d-4e8a-9b2f-${String(n).padStart(4, '0')}a7c3e5d1`;
};

/** A Claude Code session: steps are [who, text | {tool, input, result}] pairs. */
function claude(cwd, start, steps, usage = [9200, 1400, 61000, 5200].map((v) => v * 38)) {
    const sid = id();
    const slug = cwd.replace(/[^A-Za-z0-9]/g, '-');
    const dir = join(dirs.claude, 'projects', slug);
    mkdirSync(dir, { recursive: true });
    const out = [];
    let t = start;
    let k = 0;
    let parent = null;
    const base = { cwd, sessionId: sid, version: '2.1.340', gitBranch: 'main', userType: 'external' };
    for (const [who, what] of steps) {
        k += 1;
        t += who === 'user' ? 40_000 : 21_000;
        const uuid = `${sid.slice(0, 8)}-u${k}`;
        if (who === 'user') out.push(line({ ...base, type: 'user', uuid, parentUuid: parent, message: { role: 'user', content: what }, timestamp: iso(t) }));
        else if (typeof what === 'string') {
            out.push(line({ ...base, type: 'assistant', uuid, parentUuid: parent, message: { id: `msg_${sid.slice(0, 6)}${k}`, role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text: what }], usage: { input_tokens: usage[0] + k * 310, output_tokens: usage[1] + k * 90, cache_read_input_tokens: usage[2] + k * 210000, cache_creation_input_tokens: usage[3] } }, timestamp: iso(t) }));
        } else {
            const tid = `toolu_${sid.slice(0, 6)}${k}`;
            out.push(line({ ...base, type: 'assistant', uuid, parentUuid: parent, message: { id: `msg_${sid.slice(0, 6)}${k}`, role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'tool_use', id: tid, name: what.tool, input: what.input }], usage: { input_tokens: usage[0] + k * 310, output_tokens: 2400 + k * 300, cache_read_input_tokens: usage[2] + k * 210000, cache_creation_input_tokens: 8000 } }, timestamp: iso(t) }));
            t += 4_000;
            const extra = what.tool === 'Edit' ? { toolUseResult: { filePath: what.input.file_path, oldString: what.input.old_string, newString: what.input.new_string, structuredPatch: [{ oldStart: what.at ?? 12, oldLines: what.input.old_string.split('\n').length, newStart: what.at ?? 12, newLines: what.input.new_string.split('\n').length, lines: [...what.input.old_string.split('\n').map((l) => `-${l}`), ...what.input.new_string.split('\n').map((l) => `+${l}`)] }] } } : {};
            out.push(line({ ...base, type: 'user', uuid: `${uuid}r`, parentUuid: uuid, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: tid, content: what.result }] }, ...extra, timestamp: iso(t) }));
        }
        parent = uuid;
    }
    const file = join(dir, `${sid}.jsonl`);
    writeFileSync(file, `${out.join('\n')}\n`);
    utimesSync(file, new Date(t), new Date(t));

    return { sid, start };
}

/** A Codex rollout, with its tokens and the plan's limits as Codex writes them. */
function codex(cwd, start, steps, limits) {
    const sid = id();
    const when = new Date(start);
    const p2 = (v) => String(v).padStart(2, '0');
    const dir = join(dirs.codex, 'sessions', String(when.getUTCFullYear()), p2(when.getUTCMonth() + 1), p2(when.getUTCDate()));
    mkdirSync(dir, { recursive: true });
    let t = start;
    const out = [line({ timestamp: iso(t), type: 'session_meta', payload: { id: sid, cwd, cli_version: '0.171.0' } }), line({ timestamp: iso(t), type: 'turn_context', payload: { model: 'gpt-5.3-codex', effort: 'medium', cwd } })];
    let total = null;
    let c = 0;
    const tokens = () => {
        const last = { input_tokens: 1_380_000 + c * 141000, cached_input_tokens: 1_190_000 + c * 136000, output_tokens: 21000 + c * 2600, reasoning_output_tokens: 7000, total_tokens: 1_401_000 + c * 143600 };
        total = total ? Object.fromEntries(Object.keys(last).map((key) => [key, total[key] + last[key]])) : last;
        const rl = limits ? { limit_id: 'codex', primary: { used_percent: limits[0], window_minutes: 300, resets_at: Math.floor((NOW + 2.4 * H) / 1000) }, secondary: { used_percent: limits[1], window_minutes: 10080, resets_at: Math.floor((NOW + 3.6 * D) / 1000) }, credits: null, plan_type: 'plus' } : null;
        out.push(line({ timestamp: iso(t), type: 'event_msg', payload: { type: 'token_count', info: { total_token_usage: total, last_token_usage: last, model_context_window: 400000 }, rate_limits: rl } }));
    };
    for (const [who, what] of steps) {
        c += 1;
        t += who === 'user' ? 35_000 : 18_000;
        if (who === 'user') {
            out.push(line({ timestamp: iso(t), type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: what }] } }));
            out.push(line({ timestamp: iso(t + 200), type: 'event_msg', payload: { type: 'user_message', message: what } }));
        } else if (typeof what === 'string') {
            out.push(line({ timestamp: iso(t), type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: what }] } }));
            tokens();
        } else {
            const call = `call_${sid.slice(0, 6)}${c}`;
            out.push(line({ timestamp: iso(t), type: 'response_item', payload: { type: 'function_call', name: 'shell', arguments: JSON.stringify({ command: ['bash', '-lc', what.cmd] }), call_id: call } }));
            t += 5_000;
            out.push(line({ timestamp: iso(t), type: 'response_item', payload: { type: 'function_call_output', call_id: call, output: JSON.stringify({ output: what.result, metadata: { exit_code: what.code ?? 0, duration_seconds: 2.1 } }) } }));
            tokens();
        }
    }
    const stamp = `${when.getUTCFullYear()}-${p2(when.getUTCMonth() + 1)}-${p2(when.getUTCDate())}T${p2(when.getUTCHours())}-${p2(when.getUTCMinutes())}-${p2(when.getUTCSeconds())}`;
    const file = join(dir, `rollout-${stamp}-${sid}.jsonl`);
    writeFileSync(file, `${out.join('\n')}\n`);
    utimesSync(file, new Date(t), new Date(t));
}

/** A Cursor transcript: messages only, as Cursor keeps them. */
function cursor(cwd, start, steps) {
    const sid = id();
    const slug = cwd.replace(/\\/g, '/').replace(/\/+$/, '').replace(/^\/+/, '').replace(/^([A-Za-z]):/, (m, d) => d.toLowerCase()).replace(/[^A-Za-z0-9]+/g, '-');
    const dir = join(dirs.cursor, 'projects', slug, 'agent-transcripts', sid);
    mkdirSync(dir, { recursive: true });
    const stamp = new Date(start).toLocaleString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
    const out = [];
    for (const [who, what] of steps) {
        if (who === 'user') out.push(line({ role: 'user', message: { content: [{ type: 'text', text: `<timestamp>${stamp} (UTC)</timestamp>\n<user_query>\n${what}\n</user_query>` }] } }));
        else if (typeof what === 'string') out.push(line({ role: 'assistant', message: { content: [{ type: 'text', text: what }] } }), line({ type: 'turn_ended', status: 'success' }));
        else out.push(line({ role: 'assistant', message: { content: [{ type: 'tool_use', name: what.tool, input: what.input }] } }));
    }
    const file = join(dir, `${sid}.jsonl`);
    writeFileSync(file, `${out.join('\n')}\n`);
    const at = new Date(start + 9 * 60_000);
    utimesSync(file, at, at);
}

const f = (p) => join(SHOP, ...p.split('/'));

// 1. Claude Code, 8 days ago: the retry. Run in the Claude app (its record at the end).
const retry = claude(SHOP, NOW - 8 * D - 3 * H, [
    ['user', 'The payment webhook sometimes fails when the order service restarts. Retry it three times with backoff before giving up.'],
    ['assistant', 'I will read the webhook handler first to see how a failure is handled now.'],
    ['assistant', { tool: 'Read', input: { file_path: f('src/webhooks/payment.ts') }, result: 'export async function onPayment(event) {\n  const order = await orders.markPaid(event.data.id);\n  return ok(order);\n}' }],
    ['assistant', { tool: 'Edit', at: 14, input: { file_path: f('src/webhooks/payment.ts'), old_string: '  const order = await orders.markPaid(event.data.id);', new_string: '  const order = await retry(() => orders.markPaid(event.data.id), {\n    tries: 3,\n    delays: [1000, 4000, 16000],\n    key: event.id,\n  });' }, result: 'The file has been updated successfully.' }],
    ['assistant', { tool: 'Bash', input: { command: 'npm test -- webhooks' }, result: 'PASS src/webhooks/payment.test.ts\n  retries three times with backoff (48 ms)\n  gives up after the third try and answers 503 (31 ms)\n  the same event id is not paid twice (22 ms)\n\nTests: 3 passed' }],
    ['assistant', 'The payment webhook now retries three times, after 1, 4 and 16 seconds. Each retry carries the event id as an idempotency key, so an order that was in fact marked paid before the restart is not paid twice. After the third failure it answers 503 and the provider sends the event again later.'],
    ['user', 'Why 503 and not 500?'],
    ['assistant', 'The provider retries a webhook on 503 and gives up on 500. We want it to try again once the order service is back, so 503 it is.'],
]);

// 2. Codex, 5 days ago: the circuit breaker (the retries made a new problem).
codex(SHOP, NOW - 5 * D - 6 * H, [
    ['user', 'When the payment provider is down our retries hammer it and every checkout hangs for 20 seconds. Add a circuit breaker to the payment client.'],
    ['assistant', { cmd: 'rg -n "retry\\(" src', result: 'src/webhooks/payment.ts:14:  const order = await retry(() => orders.markPaid(event.data.id), {\nsrc/payments/client.ts:31:  return retry(() => http.post("/charges", body), { tries: 3, delays: [1000, 4000, 16000] });' }],
    ['assistant', { cmd: 'npm test -- payments', result: 'PASS src/payments/client.test.ts\n  opens after five failures in thirty seconds\n  answers at once while open\n  lets one request through after a minute\n\nTests: 3 passed' }],
    ['assistant', 'Added a circuit breaker around the payment client. It opens after five failed charges in thirty seconds, and while it is open a checkout gets "payment is unavailable, try again in a minute" at once instead of waiting through the retry delays. After sixty seconds one request is let through; if it succeeds the breaker closes. The webhook retry from last week is untouched: it runs on our side of the provider, not against it.'],
    ['user', 'Show the open state on the status page too.'],
    ['assistant', 'Done: /status now has "payments: open since 14:02" while the breaker is open, and "payments: ok" otherwise.'],
], [58, 37]);

// 3. Cursor, 4 days ago: the order page.
cursor(SHOP, NOW - 4 * D - 2 * H, [
    ['user', 'Show the payment status on the order page: pending, paid, failed, refunded. A failed payment gets a Retry payment button.'],
    ['assistant', { tool: 'Read', input: { path: f('src/pages/order.tsx') } }],
    ['assistant', { tool: 'StrReplace', input: { path: f('src/pages/order.tsx'), old_string: '<OrderTotal order={order} />', new_string: '<OrderTotal order={order} />\n<PaymentStatus payment={order.payment} onRetry={retryPayment} />', replace_all: false } }],
    ['assistant', 'The order page shows the payment status as a badge next to the total. A failed payment has a Retry payment button; it is off while a retry is on its way, so a second click cannot start another charge.'],
]);

// 4. Claude Code, 3 days ago: the double charge.
claude(SHOP, NOW - 3 * D - 5 * H, [
    ['user', 'People double-click Pay and get charged twice on a slow network. Make sure only one payment goes out.'],
    ['assistant', { tool: 'Read', input: { file_path: f('src/pages/checkout.tsx') }, result: '<button onClick={pay}>Pay</button>' }],
    ['assistant', { tool: 'Edit', at: 42, input: { file_path: f('src/pages/checkout.tsx'), old_string: '<button onClick={pay}>Pay</button>', new_string: '<button onClick={pay} disabled={paying}>{paying ? "Paying…" : "Pay"}</button>' }, result: 'The file has been updated successfully.' }],
    ['assistant', 'Two things, because the button alone is not enough. The Pay button is off while the payment is on its way. And the charge request now carries the cart id as an idempotency key, so even two requests that both reach the server make one charge.'],
], [8100, 1200, 52000, 4100].map((v) => v * 38));

// 5. Codex, 2 days ago: partial refunds.
codex(SHOP, NOW - 2 * D - 4 * H, [
    ['user', 'Support needs to refund one line of an order, not the whole order. Add a partial refund.'],
    ['assistant', { cmd: 'npm test -- refunds', result: 'PASS src/payments/refunds.test.ts\n  refunds one line\n  never refunds more than was paid\n\nTests: 2 passed' }],
    ['assistant', 'Partial refunds are in: POST /orders/:id/refunds takes the lines and amounts in cents, and refuses a refund larger than what is left of the payment.'],
], [61, 39]);

// 6. Claude Code, yesterday: a question.
claude(SHOP, NOW - 1 * D - 2 * H, [
    ['user', 'Why do we keep prices in cents everywhere?'],
    ['assistant', 'Because floating-point dollars drift (0.1 + 0.2 is not 0.3), and the totals, the receipt and the payment would then disagree by a cent. Integers in cents add up exactly; they are formatted as dollars only on the page.'],
], [6100, 700, 38000, 2100].map((v) => v * 30));

// 7. Codex, 6 days ago, another project.
codex(GATE, NOW - 6 * D - 1 * H, [
    ['user', 'Limit each API key to 100 requests a minute and answer 429 with Retry-After when it goes over.'],
    ['assistant', { cmd: 'go test ./limiter/...', result: 'ok  \tapi-gateway/limiter\t0.412s' }],
    ['assistant', 'Each API key has a sliding window of 100 requests a minute in Redis. Over the limit the gateway answers 429 with Retry-After set to the seconds until the window frees a slot.'],
], [44, 31]);

// 8. Claude Code, 10 and 5 days ago, a third project.
claude(BLOG, NOW - 10 * D - 2 * H, [
    ['user', 'Add an RSS feed with the 20 latest posts at /feed.xml'],
    ['assistant', 'The feed is at /feed.xml: the 20 latest posts with title, link, date and the first paragraph, and a link to it in the page head so readers find it.'],
], [5200, 900, 31000, 1800].map((v) => v * 24));
claude(BLOG, NOW - 5 * D - 7 * H, [
    ['user', 'Show the reading time on each post, about 200 words a minute, never less than one minute.'],
    ['assistant', 'Each post shows "N min read" under its title, counted at 200 words a minute and rounded up, with one minute as the least.'],
], [4800, 600, 29000, 1500].map((v) => v * 24));

// 9. Cursor, today: the task Claude will be asked about in the clip's story.
cursor(SHOP, NOW - 3 * H, [
    ['user', 'The nightly report counts retried payments twice. Count a payment once, by its idempotency key.'],
    ['assistant', 'The report now groups by the idempotency key, so a payment that went through on its second retry is one row. Last night\'s numbers drop from 1,214 to 1,187 payments, which matches the provider\'s dashboard.'],
]);

// Claude Code's limits are not recorded yet: the extension turns recording on (keepplain limits install) in the live
// run. Claude Code's own settings.json, without a status line (env.mjs).
writeFileSync(join(dirs.claude, 'settings.json'), CLAUDE_SETTINGS);
writeFileSync(join(dirs.claude, '.claude.json'), JSON.stringify({ oauthAccount: { organizationType: 'claude_max', organizationRateLimitTier: 'default_claude_max_5x' } }, null, 2));

// The Claude app's record of the conversation that ran session 1 (APPDATA\Claude\claude-code-sessions\<account>\<org>\
// local_<uuid>.json, as the app keeps it): the index links them, and the session gets its "Open in Claude".
const records = join(dirs.appdata, 'Claude', 'claude-code-sessions', '0b6f2a4c-sandbox-account', '5d1e9c7a-sandbox-org');
mkdirSync(records, { recursive: true });
const conversation = 'local_3c8e1f52-7a4b-4d29-8e61-0f9b2c7d4a15';
writeFileSync(join(records, `${conversation}.json`), JSON.stringify({ sessionId: conversation, cliSessionId: retry.sid, cwd: SHOP, createdAt: retry.start, title: 'Retry the payment webhook' }, null, 2));

// A stand-in for Claude Code's program, first in the sandbox's PATH (env.mjs): KeepPlain finds it as the agent's
// program and gives its resume command; run, it only says what it was started with and where. No agent runs in the
// sandbox. `plugin list` gets an empty list, as from a Claude Code without plugins.
const bin = join(ROOT, 'bin');
mkdirSync(bin, { recursive: true });
writeFileSync(
    join(bin, 'claude.cmd'),
    ['@echo off', 'if /i "%~1"=="plugin" (', '  echo []', '  exit /b 0', ')', 'echo claude %*^|%CD%>>"%~dp0started.txt"', 'echo Claude Code stand-in of the sandbox, started as: claude %*', 'echo In the folder: %CD%', ''].join('\r\n'),
);

console.log(JSON.stringify(dirs));

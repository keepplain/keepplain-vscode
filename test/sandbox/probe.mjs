// Asks `keepplain serve --stdio` in the sandbox what the extension will ask, and prints the answers: how the protocol
// really answers, read before the extension is written against it. `node test/sandbox/probe.mjs <keepplain> [query]`.
import { spawn, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { SB, sandboxEnv } from './env.mjs';

const program = process.argv[2];
const query = process.argv[3] ?? 'charged twice';
const env = sandboxEnv();
const child = spawn(program, ['serve', '--stdio'], { env, stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
const pending = new Map();
let id = 0;
const waiting = [];
createInterface({ input: child.stdout }).on('line', (line) => {
    const m = JSON.parse(line);
    if (m.id != null) {
        pending.get(m.id)?.(m);
        pending.delete(m.id);
    } else {
        console.log('NOTIFY', m.method, JSON.stringify(m.params).slice(0, 300));
        for (const w of waiting.splice(0)) w(m);
    }
});
const ask = (method, params = {}) => new Promise((resolve) => {
    pending.set(++id, resolve);
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
});
const show = (label, value, n = 1500) => console.log(`\n== ${label}\n${JSON.stringify(value, null, 1).slice(0, n)}`);
const finished = () => new Promise((resolve) => {
    const check = (m) => (m.method === 'index.finished' ? resolve(m) : waiting.push(check));
    waiting.push(check);
});

show('hello', await ask('serve.hello', { app: 'vscode-probe' }), 800);
const status = await ask('index.status');
show('index.status', status, 1200);
if (!status.result?.built) {
    show('index.run', await ask('index.run'));
    await finished();
}
show('sessions.projects', await ask('sessions.projects'));
const found = await ask('search.query', { query, scope: 'all', limit: 5 });
show('search.query', found, 4000);
const hit = found.result?.tasks?.[0]?.matched_sessions?.[0];
if (hit) {
    show('sessions.get', await ask('sessions.get', { id: hit.session_id }), 2500);
    show('sessions.turns', await ask('sessions.turns', { id: hit.session_id, cursor: hit.excerpt?.cursor ?? 0, limit: 4 }), 2500);
}
const file = join(SB, 'dev', 'shop-site', 'src', 'webhooks', 'payment.ts');
const blame = await ask('blame.file', { file });
show('blame.file', blame, 2000);
if (blame.result) show('blame.edits', await ask('blame.edits', { ticket: blame.result.ticket }), 6000);
child.stdin.end();
for (const agent of [[], ['--agent=codex']]) {
    const r = spawnSync(program, ['limits', 'status', ...agent, '--json'], { env, encoding: 'utf8' });
    show(`limits status ${agent.join(' ')}`, { status: r.status, stdout: r.stdout, stderr: r.stderr }, 1500);
}

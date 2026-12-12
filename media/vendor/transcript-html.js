// Generated from the site's resources/js/lib/transcriptHtml.ts by `npm run desktop:sync`. Do not edit here: change the
// site's file and sync again. The sha256 of everything below this header:
// sha256:629661d838dca3430df69e9a73f99373e2ee3781d48d484d002cddfe5b85b1ff

/** AgentSafety::HIDDEN. */
const HIDDEN = /[\u{E0000}-\u{E007F}\u200B-\u200F\u2060-\u2064\u202A-\u202E\u2066-\u2069\uFEFF]/gu;
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function esc(value) {
    return value.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}
/** A string of the session as it may stand in the page. */
export function text(value) {
    return esc(value.replace(HIDDEN, ''));
}
/**
 * The session's numbers. With its subagents: calls and changed files are the whole session's, theirs among them (a file
 * the session and a subagent both changed counts once), their hand-backs are no calls; prompts stay the person's.
 */
export function transcriptStats(turns, subagents = []) {
    const files = new Set();
    const stats = { prompts: 0, messages: 0, replies: 0, calls: 0, files: 0, startedAt: null, endedAt: null };
    for (const turn of turns) {
        if (turn.rewound)
            continue;
        if (isPrompt(turn))
            stats.prompts++;
        else if (isMessage(turn))
            stats.messages++;
        else if (turn.role === 'assistant')
            stats.replies++;
        else if (turn.call)
            stats.calls++;
        if (turn.change)
            files.add(`${turn.change.root ?? ''}/${turn.change.path}`);
        if (turn.at !== null) {
            stats.startedAt = stats.startedAt === null ? turn.at : Math.min(stats.startedAt, turn.at);
            stats.endedAt = stats.endedAt === null ? turn.at : Math.max(stats.endedAt, turn.at);
        }
    }
    stats.files = files.size;
    if (!subagents.length)
        return stats;
    const theirs = new Set();
    let calls = 0;
    let unseen = 0;
    for (const sub of subagents) {
        // A subagent whose conversation did not come, or came in part (SubagentView.partial): its head's counts.
        if (!sub.turns.length || sub.partial) {
            calls += sub.stats.calls;
            unseen += sub.stats.files;
            continue;
        }
        for (const turn of sub.turns) {
            if (turn.rewound)
                continue;
            if (turn.call && turn.call !== HAND_BACK)
                calls++;
            if (turn.change)
                theirs.add(`${turn.change.root ?? ''}/${turn.change.path}`);
        }
    }
    for (const file of theirs)
        files.add(file);
    return { ...stats, calls: stats.calls + calls, files: files.size + unseen, subagents: subagents.length, subagentCalls: calls, subagentFiles: theirs.size + unseen };
}
/** The tool a subagent hands its report back with: the report is drawn as one, the call is none. */
const HAND_BACK = 'SubagentHandback';
const pad = (n) => String(n).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** UTC, so the page and a file saved from it say the same, whoever opens it. */
function clock(at) {
    const d = new Date(at);
    return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
function day(at) {
    const d = new Date(at);
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
function duration(ms) {
    const minutes = Math.round(ms / 60000);
    if (minutes < 1)
        return 'under a minute';
    if (minutes < 60)
        return `${minutes} min`;
    return minutes % 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${Math.floor(minutes / 60)} h`;
}
const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
/** A long path as its last folders and the file's name: the part a reader looks for. The call's body keeps it whole. */
function shortPath(path) {
    const parts = path.split(/[\\/]+/).filter((p) => p !== '');
    return parts.length > 4 ? `…/${parts.slice(-3).join('/')}` : path;
}
/** One line of what a call was given: the command, the file, the pattern. */
function callSummary(input) {
    let line = input;
    let path = false;
    try {
        const d = JSON.parse(input);
        if (d && typeof d === 'object' && !Array.isArray(d)) {
            const o = d;
            const key = ['command', 'cmd', 'file_path', 'path', 'notebook_path', 'pattern', 'query', 'url', 'description', 'prompt'].find((k) => typeof o[k] === 'string' && o[k] !== '');
            line = key ? o[key] : Object.keys(o).length ? input : '';
            path = key === 'file_path' || key === 'path' || key === 'notebook_path';
        }
    }
    catch {
        // not JSON: a Codex patch, a shell line
    }
    line = line.trim().split('\n')[0] ?? '';
    if (path)
        line = shortPath(line);
    return line.length > 200 ? `${line.slice(0, 200)}…` : line;
}
/** A call's input in full: a JSON object as its keys, long strings on lines of their own. */
function callBody(input) {
    try {
        const d = JSON.parse(input);
        if (d && typeof d === 'object' && !Array.isArray(d)) {
            return Object.entries(d)
                .map(([k, v]) => (typeof v === 'string' ? (v.includes('\n') ? `${k}:\n${v}` : `${k}: ${v}`) : `${k}: ${JSON.stringify(v)}`))
                .join('\n');
        }
    }
    catch {
        // as it is
    }
    return input;
}
/** A diff, a line a row: added, removed, a hunk's header, the rest. */
function diff(value) {
    return value
        .split('\n')
        .map((line) => `<span class="${line.startsWith('@@') ? 'h' : line.startsWith('+') ? 'a' : line.startsWith('-') ? 'd' : 'c'}">${text(line) || ' '}</span>`)
        .join('');
}
/** A block of code, under the language its fence names. */
function code(body, lang) {
    const label = lang ? `<span class="kt-lang">${text(lang.slice(0, 24))}</span>` : '';
    const isDiff = lang === 'diff' || lang === 'patch';
    return `<div class="kt-code">${label}<pre${isDiff ? ' class="kt-diff"' : ''}>${isDiff ? diff(body) : text(body)}</pre></div>`;
}
/** A Markdown link, as text: what it is called, and where it points when that says more. Never a link. */
function ref(label, target, plain) {
    if (/^https?:\/\//i.test(target))
        return plain === target ? target : `${label} <span class="kt-dim">(${target})</span>`;
    // A file the agent points at: its path already ends with the name the link shows.
    return target.endsWith(plain) ? `<code>${target}</code>` : `${label} <span class="kt-dim">(${target})</span>`;
}
/** A line's own Markdown: `code`, **bold**, *italic*, ~~struck~~, [links](as text). Escaped first, so only these tags come out. */
function inline(raw) {
    const codes = [];
    // Code spans are set aside first: nothing inside them is Markdown.
    const held = text(raw.replaceAll('\u0000', '')).replace(/`([^`\n]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
    const back = (value, wrap) => value.replace(/\u0000(\d+)\u0000/g, (_, n) => (wrap ? `<code>${codes[Number(n)]}</code>` : codes[Number(n)]));
    return back(held
        // A label has an end in sight: a long line of "[" is not read to its end once for each of them.
        .replace(/\[([^\]\n]{1,1000})\]\(([^()\s]+)\)/g, (_, label, target) => ref(label, back(target, false), back(label, false)))
        .replace(/\*\*([^\s*](?:[^*\n]*[^\s*])?)\*\*/g, '<strong>$1</strong>')
        .replace(/(^|[^\w*\\])\*([^\s*](?:[^*\n]*[^\s*])?)\*(?![\w*])/g, '$1<em>$2</em>')
        .replace(/~~([^~\n]+)~~/g, '<s>$1</s>'), true);
}
const FENCE = /^\s*(`{3,}|~{3,})\s*([\w+#.-]*)/;
const ITEM = /^(\s*)([-*+]|\d{1,3}[.)])\s+(.*)$/;
const RULE = /^\s*([-*_])(?:\s*\1){2,}\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(?:\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const cells = (line) => line
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((c) => inline(c.trim().replaceAll('\\|', '|')));
/** A list, nested by how far its items are indented. A numbered item keeps the number it was written with. */
function list(items) {
    let html = '';
    const open = [];
    for (const item of items) {
        const tag = /\d/.test(item.mark) ? 'ol' : 'ul';
        while (open.length && item.indent < open[open.length - 1].indent)
            html += `</li></${open.pop().tag}>`;
        const top = open[open.length - 1];
        if (!top || item.indent > top.indent) {
            open.push({ indent: item.indent, tag });
            html += `<${tag}>`;
        }
        else {
            html += '</li>';
            if (top.tag !== tag) {
                html += `</${top.tag}><${tag}>`;
                top.tag = tag;
            }
        }
        html += `<li>${tag === 'ol' ? `<span class="kt-num">${text(item.mark)}</span>` : ''}${item.lines.map(inline).join('<br>')}`;
    }
    while (open.length)
        html += `</li></${open.pop().tag}>`;
    return html;
}
/**
 * What the agent wrote, read as the Markdown it writes: headings, lists, tables, quotes, code. A small reader of its
 * own, because every tag must be one written here: the text is escaped before a mark in it is looked at.
 */
function markdown(value) {
    const lines = value.replace(/\r\n?/g, '\n').split('\n');
    let html = '';
    let para = [];
    const flush = () => {
        if (para.length)
            html += `<p>${para.map(inline).join('<br>')}</p>`;
        para = [];
    };
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const fence = FENCE.exec(line);
        if (fence) {
            flush();
            const close = new RegExp(`^\\s*${fence[1][0]}{${fence[1].length},}\\s*$`);
            const body = [];
            // A fence left open runs to the end, as it does where the agent wrote it.
            while (++i < lines.length && !close.test(lines[i]))
                body.push(lines[i]);
            html += code(body.join('\n'), fence[2]);
            continue;
        }
        if (line.trim() === '') {
            flush();
            continue;
        }
        const heading = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
        if (heading) {
            flush();
            const tag = heading[1].length <= 2 ? 'h4' : heading[1].length === 3 ? 'h5' : 'h6';
            html += `<${tag}>${inline(heading[2])}</${tag}>`;
            continue;
        }
        if (RULE.test(line)) {
            flush();
            html += '<hr>';
            continue;
        }
        if (/^\s*>/.test(line)) {
            flush();
            const quoted = [];
            for (; i < lines.length && /^\s*>/.test(lines[i]); i++)
                quoted.push(lines[i].replace(/^\s*>\s?/, ''));
            i--;
            html += `<blockquote>${quoted.map(inline).join('<br>')}</blockquote>`;
            continue;
        }
        if (line.includes('|') && i + 1 < lines.length && lines[i + 1].includes('-') && TABLE_RULE.test(lines[i + 1]) && cells(line).length > 1) {
            flush();
            let table = `<div class="kt-table"><table><thead><tr>${cells(line).map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>`;
            for (i += 2; i < lines.length && lines[i].includes('|') && lines[i].trim() !== ''; i++)
                table += `<tr>${cells(lines[i]).map((c) => `<td>${c}</td>`).join('')}</tr>`;
            i--;
            html += `${table}</tbody></table></div>`;
            continue;
        }
        if (ITEM.test(line)) {
            flush();
            const items = [];
            for (; i < lines.length; i++) {
                const item = ITEM.exec(lines[i]);
                if (item && !RULE.test(lines[i])) {
                    items.push({ indent: item[1].replace(/\t/g, '    ').length, mark: item[2], lines: [item[3]] });
                }
                else if (lines[i].trim() === '') {
                    // A blank line between items, not after the last one.
                    if (i + 1 >= lines.length || !(ITEM.test(lines[i + 1]) || /^\s{2,}\S/.test(lines[i + 1])) || FENCE.test(lines[i + 1]))
                        break;
                }
                else if (/^\s{2,}\S/.test(lines[i]) && !FENCE.test(lines[i])) {
                    items[items.length - 1].lines.push(lines[i].trim());
                }
                else {
                    break;
                }
            }
            i--;
            html += list(items);
            continue;
        }
        para.push(line);
    }
    flush();
    return `<div class="kt-md">${html}</div>`;
}
/** What the person typed, as they typed it: fenced code as blocks, `code` spans, every line break kept. */
function typed(value) {
    const parts = value.split(/^```([^\n]*)\n([\s\S]*?)^```[ \t]*$/m);
    let html = '';
    for (let i = 0; i < parts.length; i += 3) {
        const prose = parts[i].replace(/^\n+|\n+$/g, '');
        if (prose !== '')
            html += `<div class="kt-say">${text(prose).replace(/`([^`\n]+)`/g, '<code>$1</code>')}</div>`;
        if (i + 2 < parts.length)
            html += code(parts[i + 2].replace(/\n$/, ''), /^[\w+#.-]*/.exec(parts[i + 1].trim())[0]);
    }
    return html;
}
/** A prompt with a log pasted into it: its first lines, the rest one click away. */
const LONG_PROMPT = 40;
const PROMPT_HEAD = 14;
function prompt(value) {
    const lines = value.split('\n');
    // Not cut inside a fenced block.
    if (lines.length <= LONG_PROMPT || lines.slice(0, PROMPT_HEAD).filter((l) => l.startsWith('```')).length % 2)
        return typed(value);
    return `${typed(lines.slice(0, PROMPT_HEAD).join('\n'))}<details class="kt-more"><summary>${count(lines.length - PROMPT_HEAD, 'more line')}</summary>${typed(lines.slice(PROMPT_HEAD).join('\n'))}</details>`;
}
/** A prompt the person pasted text into (turn.pasted): what they typed as typed, each paste folded where it stands. */
function promptWithPastes(turn) {
    if (!turn.pasted?.length)
        return prompt(turn.text);
    const lines = turn.text.split('\n');
    let html = '';
    let from = 0;
    const own = (to) => {
        const said = lines.slice(from, to).join('\n').replace(/^\n+|\n+$/g, '');
        if (said.trim() !== '')
            html += prompt(said);
    };
    for (const [start, end] of turn.pasted) {
        if (start < from || end <= start)
            continue;
        own(start);
        // The answer the message replies to (transcriptTurns.ts, REPLY): its lines, without the mark and the ">".
        const reply = REPLY.test((lines[start] ?? '').trim());
        const kept = reply ? lines.slice(start + 1, end).map((l) => l.replace(/^> ?/, '')) : lines.slice(start, end);
        html += `<details class="kt-paste"><summary>${reply ? 'Replying to' : 'Pasted text'} · ${count(reply ? kept.length : Math.min(end, lines.length) - start, 'line')}</summary><div class="kt-paste-body">${typed(kept.join('\n'))}</div></details>`;
        from = end;
    }
    own(lines.length);
    return html;
}
const OPS = { add: 'new', update: 'changed', delete: 'deleted', move: 'moved' };
const counts = (additions, deletions) => `<span class="kt-n"><span class="a">+${additions}</span> <span class="d">−${deletions}</span></span>`;
function changeHead(turn) {
    const c = turn.change;
    const path = c.root ? `${c.root}/${c.path}` : c.path;
    // A note instead of a diff: why the file's content is not here. An edit read from its call says what is not known.
    const asked = c.unconfirmed ? 'as asked, not confirmed' : c.before ? 'new content only' : '';
    const note = c.withheld
        ? `<span class="kt-dim">${text(turn.text.slice(turn.text.indexOf(': ') + 2))}</span>`
        : c.truncated || asked
            ? // What an edit read from its call cannot say is read whole: the path gives way, not it.
                `<span class="kt-dim${asked ? ' kt-asked' : ''}">${[c.truncated ? 'first lines' : '', asked].filter(Boolean).join(', ')}</span>`
            : '';
    return `<span class="kt-tn">${OPS[c.op]}</span><code>${text(path)}</code>${note}${c.additions || c.deletions ? counts(c.additions, c.deletions) : ''}`;
}
/** Whether a change turn's text is a diff, not the note that stands in for one (TurnParser::changeNote). */
function hasDiff(turn) {
    const c = turn.change;
    return !c.withheld && turn.text !== `${c.root ? `${c.root}/${c.path}` : c.path}: ${c.op === 'delete' ? 'deleted' : c.op}`;
}
/** A changed file: under the call that made it, or on its own when no call is known for it. */
function change(turn, inCall) {
    if (!hasDiff(turn))
        return `<p class="kt-row">${changeHead(turn)}</p>`;
    const body = `<pre class="kt-diff">${diff(turn.text)}</pre>`;
    return inCall ? `<p class="kt-row">${changeHead(turn)}</p>${body}` : `<details class="kt-tool"><summary>${changeHead(turn)}</summary><div class="kt-out">${body}</div></details>`;
}
function result(turn) {
    return `<pre${turn.flags.includes('tool_error') ? ' class="kt-err"' : ''}>${text(turn.text)}</pre>`;
}
/** A run of calls longer than this is folded under one line that says what it was. */
const FOLD_CALLS = 5;
/**
 * The tool turns between two things said: each call with what answered it, files changed, commits. A result goes to
 * the call it names (its `of`, the call's id), else to the oldest call still waiting (pairCalls; the server pairs them
 * the same way, SessionTools). A file a call reports before it ran (a Codex patch) stays with the call before it.
 * Given the whole run (transcriptBlocks): a part of one pairs and folds it differently.
 */
export function renderTools(turns, context = null) {
    const items = toolItems(turns);
    // Which call is where a subagent or a run is drawn: by kind, not by the order of answers (spawnPlaces).
    const places = spawnPlaces(turns);
    // A run of calls folds when long; a subagent or a workflow run is never folded into one: the runs between them fold
    // on their own. A run without subagents is one stretch, as before.
    let out = '';
    let html = '';
    let failures = 0;
    let tally = new Map();
    const fold = () => {
        const calls = [...tally.values()].reduce((n, c) => n + c, 0);
        if (calls > FOLD_CALLS) {
            const names = [...tally].map(([name, n]) => (n > 1 ? `${name} ×${n}` : name));
            const shown = names.length > 5 ? [...names.slice(0, 4), `${names.length - 4} more`] : names;
            html = `<details class="kt-steps"><summary><span class="kt-tn">${count(calls, 'tool call')}</span><span class="kt-what">${text(shown.join(' · '))}</span>${failures ? `<span class="kt-err">${failures} failed</span>` : ''}</summary>${html}</details>`;
        }
        out += html;
        html = '';
        failures = 0;
        tally = new Map();
    };
    for (const item of items) {
        const spawn = 'call' in item ? (places.get(item.call) ?? null) : null;
        if (spawn) {
            fold();
            out += spawn.sub ? subagentBlock(spawn.sub, item, context) : workflowBlock(spawn.run, context, spawn.resumed === true);
            continue;
        }
        if ('alone' in item) {
            const turn = item.alone;
            if (turn.commit)
                html += `<p class="kt-row"><span class="kt-tn">commit</span><code>${text(turn.commit.sha.slice(0, 7))}</code><span class="kt-what">${text(turn.commit.subject)}</span></p>`;
            else if (turn.change)
                html += change(turn, false);
            else
                html += `<details class="kt-tool"><summary><span class="kt-tn">result</span>${turn.flags.includes('tool_error') ? '<span class="kt-err">failed</span>' : ''}</summary><div class="kt-out">${result(turn)}</div></details>`;
            continue;
        }
        const { call, results } = item;
        const input = call.text.slice(call.call.length + 1);
        const summary = callSummary(input);
        const failed = results.some((r) => r.flags.includes('tool_error'));
        const changed = results.filter((r) => r.change);
        tally.set(call.call, (tally.get(call.call) ?? 0) + 1);
        if (failed)
            failures++;
        // The session stopping a subagent: which one, and the way to its block (which says "stopped by the session").
        const stopped = call.call === 'TaskStop' && !failed ? subIndex(context?.subagents)?.byId.get(String(callInput(call).task_id ?? '')) : undefined;
        if (stopped) {
            html += `<p class="kt-row"><span class="kt-tn">TaskStop</span><code>${text(gist(subagentName(stopped), 120))}</code><a class="kt-back" href="#kt-s-${stopped.n}">↑ subagent</a></p>`;
            continue;
        }
        let head = `<span class="kt-tn">${text(call.call)}</span>${summary ? `<code>${text(summary)}</code>` : ''}${failed ? '<span class="kt-err">failed</span>' : ''}`;
        // An edit reads as its file and counts; the diff inside says the rest.
        if (changed.length === 1 && !failed)
            head += counts(changed[0].change.additions, changed[0].change.deletions);
        // The input of an edit is the diff over again: shown only when no diff follows.
        const given = callBody(input);
        // Nor is a one-line input its summary line already shows in full.
        let body = input.trim() !== '' && !changed.some(hasDiff) && (given.includes('\n') || !summary || !given.endsWith(`: ${summary}`)) ? `<pre>${text(given)}</pre>` : '';
        for (const r of results)
            body += r.change ? change(r, true) : result(r);
        html += body ? `<details class="kt-tool${failed ? ' kt-failed' : ''}"><summary>${head}</summary><div class="kt-out">${body}</div></details>` : `<p class="kt-row">${head}</p>`;
    }
    fold();
    return `<div class="kt-tools">${out}</div>`;
}
/**
 * A run of tool turns as renderTools draws it: each call with what answered it (pairCalls), and what stands alone. A file
 * a call reports before it ran (a Codex patch) stays with the call before it.
 */
function toolItems(turns) {
    const items = [];
    const pairs = pairCalls(turns);
    const calls = new Map();
    let last = null;
    turns.forEach((turn, i) => {
        if (turn.call) {
            last = { call: turn, results: [] };
            items.push(last);
            calls.set(i, last);
        }
        else if (turn.commit) {
            items.push({ alone: turn });
        }
        else if (turn.reply) {
            const call = calls.get(pairs.get(i) ?? -1);
            if (call)
                call.results.push(turn);
            else
                items.push({ alone: turn });
        }
        else if (turn.change && last) {
            last.results.push(turn);
        }
        else {
            items.push({ alone: turn });
        }
    });
    return items;
}
/**
 * Which call each result answers: a copy of transcriptTurns.ts pairCalls (this file stands alone in the desktop app;
 * tests/js/transcriptTurns.test.ts holds the two to the same). Within a run of tool turns, the waiting call a result's
 * `of` names, else the first still waiting; a call flagged no_output waits for none.
 */
export function pairCalls(turns) {
    const pairs = new Map();
    const answered = (waiting, of) => {
        const named = of === undefined ? -1 : waiting.findIndex((w) => turns[w].id === of);
        return named >= 0 ? named : 0;
    };
    let waiting = [];
    for (let i = 0; i < turns.length; i++) {
        const turn = turns[i];
        if (turn.role !== 'tool' || (i > 0 && turns[i - 1].role === 'tool' && !!turns[i - 1].rewound !== !!turn.rewound))
            waiting = [];
        if (turn.role !== 'tool')
            continue;
        if (turn.call) {
            if (!turn.flags.includes('no_output'))
                waiting.push(i);
        }
        else if (turn.reply && waiting.length) {
            pairs.set(i, waiting.splice(answered(waiting, turn.of), 1)[0]);
        }
    }
    return pairs;
}
/**
 * In one run of tool turns, which call starts what: a copy of transcriptTurns.ts spawnPlaces (this file stands alone in
 * the desktop app; tests/js/subagents.test.ts holds the two to the same). Not by the order calls are answered in, which
 * a call without an answer (a ToolSearch's) shifts, but by kind: a subagent named on its Agent or Task call is placed
 * there; an answer naming a subagent no call names, at the earliest Agent or Task call before it not yet given one and
 * naming none; an answer naming a run, at the earliest Workflow call before it not yet given one whose input does not
 * name the run but to resume it ("resumed").
 */
function spawnPlaces(turns) {
    const places = new Map();
    const named = new Set();
    for (const t of turns) {
        if (t.call && t.sub && SPAWN_CALLS.has(t.call) && !named.has(t.sub)) {
            places.set(t, { sub: t.sub });
            named.add(t.sub);
        }
    }
    turns.forEach((t, j) => {
        if (!t.reply || t.commit || t.call)
            return;
        if (t.sub && !named.has(t.sub)) {
            const call = turns.slice(0, j).find((c) => c.call && SPAWN_CALLS.has(c.call) && !c.sub && !places.has(c));
            if (call) {
                places.set(call, { sub: t.sub });
                named.add(t.sub);
            }
        }
        else if (t.run && !named.has(`run:${t.run}`)) {
            const resumes = (c) => c.text.includes(`"resumeFromRunId":"${t.run}"`);
            const call = turns.slice(0, j).find((c) => c.call === 'Workflow' && !places.has(c) && (!c.text.includes(t.run) || resumes(c)));
            if (call) {
                places.set(call, resumes(call) ? { run: t.run, resumed: true } : { run: t.run });
                named.add(`run:${t.run}`);
            }
        }
    });
    return places;
}
/** The calls that start a subagent (slimSession.ts SPAWN_TOOLS, but Workflow, which starts a run). */
const SPAWN_CALLS = new Set(['Agent', 'Task']);
const indexes = new WeakMap();
function subIndex(subs) {
    if (!subs)
        return null;
    let index = indexes.get(subs);
    if (!index) {
        const byId = new Map(subs.subagents.map((s, i) => [s.id, { ...s, n: i + 1 }]));
        const ofRun = new Map();
        for (const s of subs.subagents)
            if (s.run)
                ofRun.set(s.run, [...(ofRun.get(s.run) ?? []), s]);
        index = { byId, runs: new Map(subs.workflows.map((w) => [w.id, w])), ofRun };
        indexes.set(subs, index);
    }
    return index;
}
const STATUS = {
    done: ['ok', 'done'],
    failed: ['bad', 'failed'],
    stopped: ['warn', 'stopped by the session'],
    running: ['run', 'running'],
    no_report: ['warn', 'no report'],
};
/** Tokens as a reader takes them in: 940, 12.4k, 1.9M. */
function tokens(n) {
    if (n < 1000)
        return String(n);
    if (n < 1_000_000)
        return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(/\.0$/, '')}k`;
    return `${(n / 1_000_000).toFixed(n < 10_000_000 ? 1 : 0).replace(/\.0$/, '')}M`;
}
/** The tokens of usage in sessionUsage.ts's form. */
function usageTokens(usage) {
    const models = usage && typeof usage === 'object' ? usage.models : null;
    let n = 0;
    for (const u of Object.values(models ?? {}))
        n += (u.input ?? 0) + (u.output ?? 0) + (u.cache_read ?? 0) + (u.cache_write ?? 0);
    return n;
}
/** A call's input as JSON, for what it says when the subagent's own head did not come. */
function callInput(call) {
    try {
        const d = JSON.parse(call.text.slice(call.call.length + 1));
        return d && typeof d === 'object' && !Array.isArray(d) ? d : {};
    }
    catch {
        return {};
    }
}
/** A subagent's own calls and changed files (its hand-back is no call), and how many of those files are outside the project. */
function subCounts(sub) {
    // Not read yet, or read in part (SubagentView.partial: a view that loads a conversation as it opens): all its
    // numbers as its head says (turnCount, stats, filesOutside), never the part's; counted here only from a whole one.
    if (!sub.turns.length || sub.partial)
        return { turns: sub.turnCount ?? 0, calls: sub.stats.calls, files: sub.stats.files, outside: Math.min(sub.filesOutside ?? 0, sub.stats.files) };
    const changed = new Map(sub.turns.filter((t) => t.change).map((t) => [`${t.change.root ?? ''}/${t.change.path}`, t.change.outside === true]));
    return {
        turns: sub.turnCount ?? sub.turns.filter((t) => t.role !== 'tool').length,
        calls: sub.turns.filter((t) => t.call && t.call !== HAND_BACK).length,
        files: changed.size,
        outside: [...changed.values()].filter(Boolean).length,
    };
}
/**
 * What a subagent spent with the subagents it started (theirs, and theirs' in turn, are in its numbers, as the mockup
 * has it: "$1.97, $0.21 of it its subagent"): tokens, dollars when every price is known, and their part.
 */
function spentWith(sub, context) {
    const index = subIndex(context?.subagents);
    const price = context?.subagents?.price;
    const below = (id, seen) => index ? [...index.byId.values()].filter((s) => s.parent === id && !seen.has(s.id)).flatMap((s) => [s, ...below(s.id, seen.add(s.id))]) : [];
    const theirs = below(sub.id, new Set([sub.id]));
    const theirTokens = theirs.reduce((n, s) => n + usageTokens(s.usage), 0);
    const own = price ? price(sub.usage) : null;
    const prices = price ? theirs.map((s) => price(s.usage)) : [];
    const theirUsd = price && prices.every((p) => p !== null) ? prices.reduce((n, p) => n + p, 0) : null;
    return {
        nested: index ? [...index.byId.values()].filter((s) => s.parent === sub.id).length : 0,
        tokens: usageTokens(sub.usage) + theirTokens,
        usd: own !== null && theirUsd !== null ? own + theirUsd : null,
        theirTokens,
        theirUsd: theirs.length ? theirUsd : null,
    };
}
/** Why a folded block shows no report, after what it said last: "(no report: stopped at 14:12)"; '' when its pill says it. */
function noReport(sub) {
    if (sub.status === 'stopped')
        return sub.stopped?.at != null ? `(no report: stopped at ${clock(sub.stopped.at)})` : '';
    if (sub.status === 'no_report')
        return '(the session ended before it reported)';
    if (sub.status === 'running')
        return '(still running when the session was sent)';
    return '';
}
/** "Stopped by the session at 14:12 (prompt 2)": where SubagentView.stopped says, as much as it knows. */
function stoppedAt(sub) {
    const at = sub.stopped?.at != null ? ` at ${clock(sub.stopped.at)}` : '';
    const prompt = sub.stopped?.prompt ? ` (prompt ${sub.stopped.prompt})` : '';
    return `Stopped by the session${at}${prompt}`;
}
/** What it said last, when it reported nothing. */
function lastWords(sub) {
    for (let i = sub.turns.length - 1; i >= 0; i--)
        if (sub.turns[i].role === 'assistant')
            return sub.turns[i].text;
    return null;
}
/**
 * The first line of a folded subagent or run: its mark, then what it is, how it ended and its numbers. They wrap, not
 * squeeze: the description takes its room first; the pill, then the numbers go to the next line when they do not fit,
 * and the numbers break only between their parts ("12 turns", "1.9M tok", "$0.62" stay whole).
 */
function saHead(glyph, description, pill, stat, mark = '') {
    const numbers = stat.length ? `<span class="kt-sa-gap"></span><span class="kt-sa-stat">${stat.map((s) => `<span>${text(s)}</span>`).join(' · ')}</span>` : '';
    // A run's agent: its mark (a journal's label, or its number in an older run) first, whole; what it did after it.
    const title = mark ? `<span class="kt-sa-title"><span class="kt-sa-name">${text(mark)}</span><span class="kt-sa-desc">${text(description)}</span></span>` : `<span class="kt-sa-desc">${text(description)}</span>`;
    return `<span class="kt-sa-l1"><span class="${glyph}"></span><span class="kt-sa-head">${title}${pill}${numbers}</span></span>`;
}
/**
 * What a subagent is called: its description, else its label in the run's journal, else the first line of its task
 * (agents of an older workflow run have neither of the first two: their journal says only "started"), else "Subagent".
 * The same everywhere it is named: its block, the list of subagents, its report, the labeller's line on the server
 * (SessionSubagents::name).
 */
export function subagentName(sub) {
    return sub.description || sub.label || (sub.task ? gist(sub.task, 80) : '') || 'Subagent';
}
/** "claude-opus-5-5" → "Opus 5.5", "claude-sonnet-4-5-20250929" → "Sonnet 4.5"; any other stays (SessionUsage::modelName). */
function modelLabel(model) {
    const m = /^claude-(opus|sonnet|haiku|fable|mythos)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/i.exec(model);
    return m ? `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : model;
}
/** The way from a background subagent's block to where its report came in the session (#kt-sr-<n>); '' without one. */
function reportRef(sub) {
    if (sub.background !== true || !sub.reported)
        return '';
    const at = sub.reported.at !== null ? ` at ${clock(sub.reported.at)}` : ' later';
    return `<a class="kt-report-ref" href="#kt-sr-${sub.n}">${text(`Report came${at} ↓ below`)}</a>`;
}
/**
 * The session's subagents with where each background one's report came in (SubagentView.reported), read from the
 * session's turns: the first turn not edited away whose origin names it. One already set stays.
 */
export function withReports(turns, subs) {
    const at = new Map();
    for (const t of turns)
        if (t.role === 'user' && !t.rewound && t.origin?.kind === 'subagent' && t.origin.id && !at.has(t.origin.id))
            at.set(t.origin.id, t.at);
    // A stopped one's head says when (SubagentView.stopped.at): the prompt it was in is the last the person sent by then.
    const prompted = turns.filter(isPrompt).map((t) => t.at);
    const promptAt = (when) => prompted.filter((p) => p !== null && p <= when).length || null;
    if (!at.size && !subs.subagents.some((s) => s.stopped?.at != null && s.stopped.prompt === null))
        return subs;
    return {
        ...subs,
        subagents: subs.subagents.map((s) => ({
            ...s,
            ...(s.reported === undefined && at.has(s.id) ? { reported: { at: at.get(s.id) } } : {}),
            ...(s.stopped?.at != null && s.stopped.prompt === null ? { stopped: { at: s.stopped.at, prompt: promptAt(s.stopped.at) } } : {}),
        })),
    };
}
/**
 * A subagent where the session called it: one folded block in the run of tools, three lines (what it was and how it
 * ended with its numbers; its task; its report, or what it said last), opening into its conversation. Without its head
 * (a file sent without its subagents) it says what the call does.
 */
function subagentBlock(id, item, context) {
    const index = subIndex(context?.subagents);
    const sub = index?.byId.get(id) ?? null;
    // A fork carries a copy of its parent's conversation, and in it the call that started the fork: never a block
    // inside itself (or inside one it is inside), only the way up to it.
    if (sub && context?.within?.includes(id)) {
        return `<p class="kt-row"><span class="kt-tn">call</span><a class="kt-back" href="#kt-s-${sub.n}">${text(`↑ this started ${gist(subagentName(sub), 60)}`)}</a></p>`;
    }
    const input = item ? callInput(item.call) : {};
    const description = sub ? subagentName(sub) : (typeof input.description === 'string' ? input.description : '') || 'Subagent';
    // The type when it is not the usual one (general-purpose goes unsaid, as in the mockup), and whether in the background.
    const type = sub?.agentType ?? (typeof input.subagent_type === 'string' ? input.subagent_type : null);
    const kind = ['Subagent', type === 'general-purpose' ? null : type, (sub?.background ?? input.run_in_background === true) ? 'background' : null]
        .filter(Boolean)
        .join(' · ');
    const task = sub?.task ?? (typeof input.prompt === 'string' ? input.prompt : null);
    const failed = item?.results.some((r) => r.flags.includes('tool_error')) ?? false;
    let pill;
    if (!sub)
        pill = failed ? '<span class="kt-pill bad">failed</span>' : '<span class="kt-pill">conversation not given</span>';
    else {
        const [tone, label] = STATUS[sub.status];
        const took = sub.status === 'done' && sub.started !== null && sub.ended !== null ? ` · ${duration(sub.ended - sub.started)}` : '';
        pill = `<span class="kt-pill ${tone}">${text(label + took)}</span>${sub.omitted ? '<span class="kt-pill">conversation not sent</span>' : ''}`;
    }
    const counted = sub ? subCounts(sub) : null;
    const spent = sub ? spentWith(sub, context) : null;
    const stat = counted && spent
        ? [
            ...(counted.turns ? [count(counted.turns, 'turn')] : []),
            count(counted.calls, 'call'),
            ...(spent.nested ? [count(spent.nested, 'subagent')] : []),
            ...(counted.files ? [count(counted.files, 'file')] : []),
            ...(spent.tokens ? [`${tokens(spent.tokens)} tok`] : []),
            ...(spent.usd !== null ? [`$${spent.usd.toFixed(2)}`] : []),
        ]
        : [];
    const said = sub && !sub.report ? lastWords(sub) : null;
    // A background subagent's report came later, as a turn of the session: the way to it.
    const ref = sub ? reportRef(sub) : '';
    const what = sub?.report ? `<b>Report</b>${text(gist(sub.report, 220))}` : said ? `<b>Last said</b>${text(gist(said, 200))}` : '';
    // Without a report, why: kept whole after what it said last, which gives way.
    const why = sub && !sub.report ? noReport(sub) : '';
    const end = ref
        ? `<span class="kt-sa-l3 kt-sa-ref"><span>${what}</span>${ref}</span>`
        : why
            ? `<span class="kt-sa-l3 kt-sa-ref"><span>${what}</span><span class="kt-dim kt-sa-why">${text(why)}</span></span>`
            : what
                ? `<span class="kt-sa-l3">${what}</span>`
                : '';
    const anchor = sub ? ` id="kt-s-${sub.n}"` : '';
    const summary = `<summary>${saHead('kt-glyph', description, pill, stat)}` +
        `<span class="kt-sa-l2"><span class="kt-kind">${text(kind)}</span>${task ? `<b>Task</b>${text(gist(task, 220))}` : ''}</span>${end}</summary>`;
    return `<details class="kt-tool kt-sa"${anchor}>${summary}<div class="kt-sa-body">${subagentBody(sub, task, item, context)}</div></details>`;
}
/** A subagent's conversation: its task, its turns (a nested subagent where it called it), its report, how it ended. */
function subagentBody(sub, task, item, context) {
    const index = subIndex(context?.subagents);
    const parent = sub?.parent ? index?.byId.get(sub.parent) : undefined;
    const from = sub?.parent ? (parent ? subagentName(parent) : 'its subagent') : 'the session';
    const head = (who, at, notes = '') => `<h3><span class="kt-who">${text(who)}</span>${at !== null ? `<time datetime="${new Date(at).toISOString()}">${clock(at)}</time>` : ''}${notes}</h3>`;
    let html = '';
    if (!sub) {
        if (task)
            html += `<article class="kt-turn kt-task">${head(`Task from ${from}`, item?.call.at ?? null)}${prompt(task)}</article>`;
        const result = item?.results.find((r) => !r.change);
        return `${html}${result ? `<div class="kt-sa-gone">${text(result.flags.includes('tool_error') ? `Ended with an error: ${gist(result.text, 300)}` : 'Its conversation is not in this file: Claude Code keeps it in the folder next to the session file.')}</div>` : ''}`;
    }
    // A fork's model is the one it ran at (slimSession.ts); "inherit", what its file says, is no model's name.
    const model = sub.model && sub.model !== 'inherit' ? modelLabel(sub.model) : null;
    const notes = [sub.agentType, model, sub.background ? 'in the background' : null].filter(Boolean).join(' · ');
    // Its hand-back call is the report below; its last words are, when they are the report.
    const turns = sub.turns.filter((t, i, all) => t.call !== HAND_BACK && !(t.reply && all[i - 1]?.call === HAND_BACK));
    const last = turns.length - 1;
    const shown = sub.report && turns[last]?.role === 'assistant' && turns[last].text.trim() === sub.report.trim() ? turns.slice(0, last) : turns;
    let tasked = false;
    const inner = { agent: 'Subagent', prompts: 0, subagents: context?.subagents, within: [...(context?.within ?? []), sub.id] };
    for (const [a, b] of transcriptBlocks(shown)) {
        const turn = shown[a];
        if (turn.role === 'tool')
            html += renderTools(shown.slice(a, b), inner);
        else if (turn.role === 'user' && !turn.flags.includes('interrupted')) {
            html += `<article class="kt-turn kt-task">${head(tasked ? `Message from ${from}` : `Task from ${from}`, turn.at, tasked || !notes ? '' : `<span class="kt-dim">${text(notes)}</span>`)}${prompt(turn.text)}</article>`;
            tasked = true;
        }
        else
            html += renderTurn(turn, { ...inner, prompt: null });
    }
    if (!tasked && sub.task)
        html = `<article class="kt-turn kt-task">${head(`Task from ${from}`, sub.started, notes ? `<span class="kt-dim">${text(notes)}</span>` : '')}${prompt(sub.task)}</article>${html}`;
    // A background one's report came while the session went on: the way to where it arrived.
    const arrived = sub.background === true && sub.reported ? `<span class="kt-dim">handed back while the session worked on · <a class="kt-back" href="#kt-sr-${sub.n}">where it arrived ↓</a></span>` : '';
    const handed = arrived || (sub.status === 'done' ? `<span class="kt-dim">handed back to ${text(from)}</span>` : '');
    if (sub.report)
        html += `<article class="kt-turn kt-report">${head('Report', sub.ended, handed)}<div class="kt-md">${markdown(sub.report)}</div></article>`;
    const gone = sub.omitted
        ? `Its conversation was not sent: the session was over the upload limit, and this subagent's part was the biggest (${(sub.omitted.bytes / 1024 / 1024).toFixed(1)} MB). Its task, report and numbers are here.`
        : sub.status === 'stopped'
            ? `${stoppedAt(sub)}, before it reported. What it did up to then is above.`
            : sub.status === 'running'
                ? 'Still running when the session was sent. A later send brings the rest.'
                : sub.status === 'no_report'
                    ? 'No report in this session: the session file ends before the subagent reported.'
                    : sub.status === 'failed' && !sub.report
                        ? 'It ended with an error before it reported.'
                        : '';
    if (gone)
        html += `<div class="kt-sa-gone">${text(gone)}</div>`;
    const counted = subCounts(sub);
    const spent = spentWith(sub, context);
    const theirs = spent.nested === 1 ? 'its subagent' : 'its subagents';
    // "1 file changed outside the project", "3 files changed, 1 outside the project".
    const files = !counted.files
        ? 'no files changed'
        : counted.outside === counted.files
            ? `${count(counted.files, 'file changed', 'files changed')} outside the project`
            : `${count(counted.files, 'file changed', 'files changed')}${counted.outside ? `, ${counted.outside} outside the project` : ''}`;
    const foot = [
        count(counted.turns, 'turn'),
        count(counted.calls, 'tool call'),
        ...(spent.nested ? [count(spent.nested, 'subagent')] : []),
        files,
        // What its subagents spent is in its numbers, and said: on the price when known, else on the tokens.
        ...(spent.tokens ? [`${tokens(spent.tokens)} tokens${spent.usd === null && spent.theirTokens ? `, ${tokens(spent.theirTokens)} of it ${theirs}` : ''}`] : []),
        ...(spent.usd !== null ? [`$${spent.usd.toFixed(2)}${spent.theirUsd ? `, $${spent.theirUsd.toFixed(2)} of it ${theirs}` : ''}`] : []),
        ...(model ? [model] : []),
    ];
    // Back to the block's top; a view with a script folds it there (transcript.ts, the desktop app).
    const fold = `<a class="kt-fold" href="#kt-s-${sub.n}">↑ fold</a>`;
    // A fork began with its parent's conversation up to its call (the copy is not sent): said first.
    const forkNote = sub.fork
        ? `<div class="kt-sa-gone">${text(`A fork: it began with ${sub.parent ? 'its parent subagent’s' : 'the session’s'} conversation up to the call that started it, which is not repeated here.`)}${parent ? ` <a class="kt-back" href="#kt-s-${parent.n}">${text(`↑ ${gist(subagentName(parent), 60)}`)}</a>` : ''}</div>`
        : '';
    return `${forkNote}${html}<p class="kt-sa-foot">${[...foot.map((f) => `<span>${text(f)}</span>`), fold].join(' · ')}</p>`;
}
/** A run's agents are listed whole up to this many; more fold into groups, by phase (or by how they ended). */
const RUN_LIST = 20;
/** A group longer than this folds again, into stretches of it. */
const RUN_STRETCH = 100;
/** The order of the groups of a run without phases: how its agents ended, what went wrong first. */
const OUTCOMES = [['failed', 'Failed'], ['stopped', 'Stopped'], ['running', 'Running'], ['no_report', 'No report'], ['done', 'Done']];
/**
 * A run's agent as one row (the mockup's): its mark (its label in the journal, or "#k", its number, for an older run's
 * agent named by its task), what it was given, how it ended, its calls and cost; its report's first line under it. It
 * opens into its conversation like any subagent.
 */
function runAgentRow(id, context) {
    const sub = subIndex(context?.subagents)?.byId.get(id);
    if (!sub)
        return '';
    // slimSession.ts nameRunAgents: "<its task's first line> · #k" for an older run's agents that are alike.
    const numbered = sub.label ? / · (#\d+)$/.exec(sub.label) : null;
    const mark = numbered ? numbered[1] : (sub.label ?? '');
    const description = mark ? (sub.task ? gist(sub.task, 120) : numbered ? sub.label.slice(0, numbered.index) : '') : subagentName(sub);
    const [tone, label] = STATUS[sub.status];
    const counted = subCounts(sub);
    const spent = spentWith(sub, context);
    const stat = [
        count(counted.calls, 'call'),
        ...(spent.nested ? [count(spent.nested, 'subagent')] : []),
        ...(counted.files ? [count(counted.files, 'file')] : []),
        ...(spent.usd !== null ? [`$${spent.usd.toFixed(2)}`] : spent.tokens ? [`${tokens(spent.tokens)} tok`] : []),
    ];
    const result = sub.report ? `<span class="kt-sa-l3"><b>Result</b>${text(gist(sub.report, 220))}</span>` : '';
    const summary = `<summary>${saHead('kt-glyph', description, `<span class="kt-pill ${tone}">${text(label)}</span>`, stat, mark)}${result}</summary>`;
    return `<details class="kt-tool kt-sa kt-sa-row" id="kt-s-${sub.n}">${summary}<div class="kt-sa-body">${subagentBody(sub, sub.task, null, context)}</div></details>`;
}
/** "312 agents, 4 failed". */
function agentsCount(agents) {
    const failed = agents.filter((a) => a.status === 'failed').length;
    return `${count(agents.length, 'agent')}${failed ? `, ${failed} failed` : ''}`;
}
/**
 * A run's agents: up to RUN_LIST in a list under their phases; more, each phase a folded group ("Review · 312 agents,
 * 4 failed"), and a run without phases grouped by how its agents ended (OUTCOMES), so opening it draws a line per
 * group, not hundreds of rows. A group of more than RUN_STRETCH folds again into stretches ("1–100 of 833").
 */
function runAgents(agents, context) {
    const phased = agents.some((a) => a.phase);
    const phases = [...new Set(agents.map((a) => a.phase ?? ''))];
    if (agents.length <= RUN_LIST) {
        let list = '';
        for (const phase of phases) {
            if (phase)
                list += `<div class="kt-phase">${text(phase)}</div>`;
            for (const agent of agents.filter((a) => (a.phase ?? '') === phase))
                list += runAgentRow(agent.id, context);
        }
        return list;
    }
    const groups = phased
        ? phases.map((p) => [p || 'Without a phase', agents.filter((a) => (a.phase ?? '') === p)])
        : OUTCOMES.map(([status, name]) => [name, agents.filter((a) => a.status === status)]).filter(([, list]) => list.length > 0);
    const rows = (list) => list.map((a) => runAgentRow(a.id, context)).join('');
    let html = '';
    for (const [name, list] of groups) {
        let inner = '';
        if (list.length > RUN_STRETCH) {
            for (let i = 0; i < list.length; i += RUN_STRETCH) {
                const part = list.slice(i, i + RUN_STRETCH);
                inner += `<details class="kt-sa-group kt-sa-stretch"><summary>${text(`${i + 1}–${i + part.length} of ${list.length}`)}</summary><div class="kt-sa-list">${rows(part)}</div></details>`;
            }
        }
        else
            inner = rows(list);
        // A group by outcome says its count only; a phase, its failures too.
        html += `<details class="kt-sa-group"><summary><span class="kt-phase-name">${text(name)}</span><span class="kt-dim">${text(`· ${phased ? agentsCount(list) : count(list.length, 'agent')}`)}</span></summary><div class="kt-sa-list">${inner}</div></details>`;
    }
    return html;
}
/**
 * A workflow run where the session started it: one block, its agents a row each under it (runAgents). Its pill is one:
 * how many of its agents failed when any did and it ended, else how it ended.
 */
function workflowBlock(run, context, resumed = false) {
    const index = subIndex(context?.subagents);
    const info = index?.runs.get(run) ?? null;
    const agents = index?.ofRun.get(run) ?? [];
    const failed = agents.filter((a) => a.status === 'failed').length;
    const phases = [...new Set(agents.map((a) => a.phase ?? ''))];
    const name = info?.name ?? 'Workflow run';
    const pills = !info
        ? failed
            ? `<span class="kt-pill bad">${text(`${failed} failed`)}</span>`
            : ''
        : info.status === 'done' && failed
            ? `<span class="kt-pill bad">${text(`${failed} failed`)}</span>`
            : `<span class="kt-pill ${STATUS[info.status][0]}">${text(`${STATUS[info.status][1]}${failed ? ` · ${failed} failed` : ''}`)}</span>`;
    const used = agents.reduce((n, a) => n + usageTokens(a.usage), 0);
    const prices = context?.subagents?.price ? agents.map((a) => context.subagents.price(a.usage)) : [];
    const usd = prices.length && prices.every((p) => p !== null) ? prices.reduce((n, p) => n + p, 0) : null;
    const stat = [count(agents.reduce((n, a) => n + subCounts(a).calls, 0), 'call'), ...(used ? [`${tokens(used)} tok`] : []), ...(usd !== null ? [`$${usd.toFixed(2)}`] : [])];
    const phaseLine = phases.filter(Boolean).map((p) => `${p} (${agents.filter((a) => a.phase === p).length})`).join(' → ');
    const list = runAgents(agents, context);
    const summary = `<summary>${saHead('kt-glyph kt-run', name, pills, stat)}` +
        `<span class="kt-sa-l2"><span class="kt-kind">${text(`Workflow${resumed ? ' · resumed' : ''} · ${count(agents.length, 'agent')}`)}</span>${phaseLine ? `<b>Phases</b>${text(phaseLine)}` : info?.summary ? text(info.summary) : ''}</span></summary>`;
    const at = context?.subagents ? context.subagents.workflows.findIndex((w) => w.id === run) + 1 : 0;
    return `<details class="kt-tool kt-sa kt-wf"${at ? ` id="kt-r-${at}"` : ''}>${summary}<div class="kt-sa-list">${list || `<div class="kt-sa-gone">${text('Its agents are not in this file.')}</div>`}</div></details>`;
}
/**
 * What a prompt is about in one line: transcriptTurns.ts promptLine, its rule and its words, copied here because the
 * desktop app takes this file alone (a test holds the copy to the original). For the session's title and the list of
 * its prompts; a prompt with none of the person's words in it (a frame with no request) keeps its first line.
 */
export function promptLine(text) {
    const { said, quote } = personLines(text);
    for (const line of said) {
        const named = saying(line);
        if (named)
            return named;
    }
    return (said[0] ?? quote[0] ?? '').replace(/\s+/g, ' ');
}
const CODEX_FRAMES = ['# Context from my IDE setup', '# Files mentioned by the user', '# Files pasted by the user'];
const CODEX_REQUEST = ['## My request for Codex:', '## My request:'];
const BRIEF_HEAD = /^# Handoff from [^\n]+\n/;
const REPLY_MARK = /^<!--[\s\S]*?-->$/;
/** transcriptTurns.ts REPLY: the mark before a quoted answer, whose lines a turn's pasted lists. */
const REPLY = /^<!-- reply(?: \d+)? -->$/;
const MENTIONS = /^(?:@(?:"[^"\n]+"|\S+)\s*)+$/;
function personRequest(text) {
    if (CODEX_FRAMES.some((frame) => text.startsWith(frame))) {
        const [at, heading] = CODEX_REQUEST.map((h) => [text.lastIndexOf(h), h]).reduce((a, b) => (b[0] > a[0] ? b : a));
        text = at < 0 ? '' : text.slice(at + heading.length);
    }
    if (text.startsWith('# AGENTS.md instructions')) {
        const at = text.indexOf('</INSTRUCTIONS>');
        text = at < 0 ? '' : text.slice(at + '</INSTRUCTIONS>'.length);
    }
    return text.replace(/^(?:\s*<(environment_context|user_instructions)>[\s\S]*?<\/\1>)+/u, '');
}
function briefTask(text) {
    const s = text.replace(/\r\n/g, '\n');
    if (!BRIEF_HEAD.test(s))
        return null;
    const task = /\n## Task\n\n([\s\S]*?)(?:\n## |$)/.exec(s);
    return task && task[1].trim() !== '(no prompt found in the session)' ? task[1].trim() : '';
}
function personLines(text) {
    const said = [];
    const quote = [];
    let quoted = false;
    for (const raw of (briefTask(text) ?? personRequest(text)).split('\n')) {
        const trimmed = raw.trim();
        if (REPLY_MARK.test(trimmed)) {
            quoted = true;
            continue;
        }
        if (quoted && trimmed.startsWith('>')) {
            const line = trimmed.replace(/^>\s*/, '');
            if (line)
                quote.push(line);
            continue;
        }
        quoted = false;
        if (trimmed)
            said.push(trimmed);
    }
    return { said, quote };
}
function saying(trimmed) {
    const line = trimmed.replace(/\[[^\]\n]*\]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!line || line.startsWith('/') || !/\s/.test(line) || /^(https?:\/\/|www\.)\S+$/i.test(line) || MENTIONS.test(line))
        return null;
    return line;
}
/** A text's first line, cut at `max` (a prompt's after promptLine, a message's, a report's). */
function gist(value, max) {
    const line = (value.split('\n').find((l) => l.trim() !== '') ?? '').trim().replace(/`/g, '').replace(/\s+/g, ' ');
    return line.length > max ? `${line.slice(0, max).trimEnd()}…` : line;
}
/** Sessions with fewer prompts need no list of them. */
const TOC_FROM = 3;
/** Whether a turn is one of the session's prompts, the person's own: numbered, listed, counted in "3 of 12". */
export function isPrompt(turn) {
    return turn.role === 'user' && !turn.rewound && !turn.flags.includes('interrupted') && !turn.origin;
}
/**
 * Whether a turn is a message another session sent (origin.kind session): listed with the prompts, by whose it is, but
 * not numbered among them. In a session another one runs, these are what it was told.
 */
export function isMessage(turn) {
    return turn.role === 'user' && !turn.rewound && turn.origin?.kind === 'session';
}
/**
 * Where the turns divide into what is drawn as one, [from, to) each: a run of tool turns (one block of calls with their
 * results, folded when long), or any other turn on its own. A part of a session drawn by itself starts and ends on
 * these lines.
 */
export function transcriptBlocks(turns) {
    const blocks = [];
    for (let i = 0; i < turns.length; i++) {
        let end = i;
        if (turns[i].role === 'tool')
            while (end + 1 < turns.length && turns[end + 1].role === 'tool' && !!turns[end + 1].rewound === !!turns[i].rewound)
                end++;
        blocks.push([i, end + 1]);
        i = end;
    }
    return blocks;
}
/**
 * One turn that is not a tool's: a prompt, a reply, a stop, a message from someone else. `prompt` is its number among
 * the session's prompts (its anchor kt-p-<n> and "n of prompts"); a turn that is not a prompt has none. `message` is a
 * message's number among those other sessions sent (isMessage; its anchor kt-m-<n>). A tool turn is drawn as a run of one.
 */
export function renderTurn(turn, context) {
    if (turn.role === 'tool')
        return renderTools([turn], context);
    if (turn.flags.includes('interrupted'))
        return '<p class="kt-stop">Stopped by the user.</p>';
    const user = turn.role === 'user';
    const when = turn.at !== null ? `<time datetime="${new Date(turn.at).toISOString()}">${clock(turn.at)}</time>` : '';
    const old = turn.rewound ? '<span class="kt-dim">earlier version, edited away</span>' : '';
    if (user && turn.origin)
        return fromOthers(turn, when + old, context.message ?? null, context);
    const id = user && !turn.rewound && context.prompt !== null ? ` id="kt-p-${context.prompt}"` : '';
    const nth = id && context.prompts > 1 ? `<span class="kt-nth">${context.prompt} of ${context.prompts}</span>` : '';
    return `<article class="kt-turn kt-${turn.role}${turn.rewound ? ' kt-old' : ''}"${id}><h3><span class="kt-who">${text(user ? 'User' : (context.agent ?? 'Agent'))}</span>${when}${old}${nth}</h3>${user ? promptWithPastes(turn) : markdown(turn.text)}</article>`;
}
/**
 * A turn in the person's role that someone else wrote (turn.origin). Another session's message reads like a reply,
 * under the session's name; a subagent's report, an event of the app and a scheduled run are folded to one line.
 */
function fromOthers(turn, notes, message, context = null) {
    const origin = turn.origin;
    // A subagent's report: a foreground one's is in its block, come at once; a background one's stays where it came,
    // named, with the way back to where it was started.
    const sub = origin.kind === 'subagent' && origin.id ? subIndex(context?.subagents)?.byId.get(origin.id) : undefined;
    if (sub && sub.background === false)
        return '';
    if (sub) {
        const back = `<a class="kt-back" href="#kt-s-${sub.n}">${text(sub.started !== null ? `↑ launched at ${clock(sub.started)}` : '↑ where it was launched')}</a>`;
        // Where the block's "Report came at … ↓ below" leads (reportRef): the turn withReports found, not a later one.
        const anchor = !turn.rewound && sub.reported && sub.reported.at === turn.at ? ` id="kt-sr-${sub.n}"` : '';
        // Open, as the report it is: what the session went on with.
        return `<details class="kt-turn kt-aside kt-sub${turn.rewound ? ' kt-old' : ''}"${anchor}${turn.rewound ? '' : ' open'}><summary><span class="kt-who">${text(`Subagent report · ${subagentName(sub)}`)}</span>${notes}${back}</summary><div class="kt-aside-body">${markdown(turn.text)}</div></details>`;
    }
    const old = turn.rewound ? ' kt-old' : '';
    if (origin.kind === 'session') {
        const id = !turn.rewound && message !== null ? ` id="kt-m-${message}"` : '';
        return `<article class="kt-turn kt-peer${old}"${id}><h3><span class="kt-who">${text(origin.name ? `Session · ${origin.name}` : 'Session')}</span>${notes}</h3>${markdown(turn.text)}</article>`;
    }
    const [kind, who, what] = origin.kind === 'subagent'
        ? ['kt-sub', 'Subagent report', '']
        : origin.kind === 'scheduled'
            ? ['kt-sched', origin.name ? `Scheduled run · ${origin.name}` : 'Scheduled run', '']
            : ['kt-event', origin.name === 'button' ? 'App button' : 'App event', `<span class="kt-what">${text(gist(turn.text, 160))}</span>`];
    return `<details class="kt-turn kt-aside ${kind}${old}"><summary><span class="kt-who">${text(who)}</span>${what}${notes}</summary><div class="kt-aside-body">${markdown(turn.text)}</div></details>`;
}
/**
 * Consecutive turns of a session, from the start of a block to the end of one (transcriptBlocks): what a list that
 * draws only what is in view asks for, a part at a time. `before` is how many prompts come before the first of them,
 * `beforeMessages` how many messages from other sessions (isMessage; 0 when not given). The whole session drawn a part
 * at a time is the same markup as renderTranscript's list of turns.
 */
export function renderTurns(turns, context) {
    let html = '';
    let number = context.before;
    let messages = context.beforeMessages ?? 0;
    for (const [from, to] of transcriptBlocks(turns)) {
        const turn = turns[from];
        html +=
            turn.role === 'tool'
                ? renderTools(turns.slice(from, to), context)
                : renderTurn(turn, { agent: context.agent, prompts: context.prompts, subagents: context.subagents, prompt: isPrompt(turn) ? ++number : null, message: isMessage(turn) ? ++messages : null });
    }
    return html;
}
/**
 * The session's head: whose session, its first prompt as the title (or the file's name), its numbers, and what the
 * privacy check replaced. `firstPrompt` is the first prompt's text ('' when there is none); only its first line shows.
 */
export function renderTranscriptHead(stats, meta, firstPrompt) {
    const facts = [
        ...(stats.startedAt !== null ? [`${day(stats.startedAt)}, ${clock(stats.startedAt)} UTC`] : []),
        ...(stats.startedAt !== null && stats.endedAt !== null && stats.endedAt > stats.startedAt ? [`over ${duration(stats.endedAt - stats.startedAt)}`] : []),
        count(stats.prompts, 'prompt'),
        ...(stats.messages ? [count(stats.messages, 'message from a session', 'messages from sessions')] : []),
        stats.subagentCalls ? `${count(stats.calls, 'tool call')}, ${stats.subagentCalls.toLocaleString('en-US')} by subagents` : count(stats.calls, 'tool call'),
        ...(stats.files ? [stats.subagentFiles ? `${count(stats.files, 'file changed', 'files changed')}, ${stats.subagentFiles.toLocaleString('en-US')} by subagents` : count(stats.files, 'file changed', 'files changed')] : []),
        ...(stats.subagents ? [count(stats.subagents, 'subagent')] : []),
    ];
    const redacted = [
        ...(meta.redacted ? [`${count(meta.redacted, 'value')} replaced with [REDACTED]`] : []),
        ...(meta.paths ? [`${count(meta.paths, 'home folder')} shortened to ~`] : []),
    ];
    const title = firstPrompt ? gist(firstPrompt, 110) : '';
    let html = `<header class="kt-head"><p class="kt-kicker">${text(meta.agent ? `${meta.agent} session` : 'Agent session')}</p><h2>${text(title || meta.name)}</h2>`;
    html += `<ul class="kt-facts">${facts.map((f) => `<li>${text(f)}</li>`).join('')}</ul>`;
    return `${html}<p class="kt-file">${title ? `<code>${text(meta.name)}</code> ` : ''}${redacted.length ? `${text(redacted.join(', '))} before this page was made.` : 'Checked for keys, tokens and addresses: none found.'}</p></header>`;
}
/**
 * The session's prompts as a list to jump by, each by what it is about in one line (promptLine), linked to #kt-p-<its
 * number>; '' when there are too few to need one. `prompts` is every prompt's text in order (isPrompt), as in the
 * session, and among them, where they came, the messages other sessions sent (isMessage, a TocMessage each): not
 * numbered, by their first line, linked to #kt-m-<n>, under whose they are.
 */
export function renderTranscriptToc(prompts, subagents) {
    const subs = subagents?.subagents.length ? subagentToc(subagents) : '';
    if (prompts.length < TOC_FROM && !subs)
        return '';
    let number = 0;
    let messages = 0;
    const items = prompts.map((p) => typeof p === 'string'
        ? `<li><a href="#kt-p-${++number}">${text(gist(promptLine(p) || p, 90))}</a></li>`
        : `<li class="kt-toc-m"><a href="#kt-m-${++messages}"><span><span class="kt-from">${text(p.from ? `Session · ${p.from}` : 'Session')}</span>${text(gist(p.text, 90))}</span></a></li>`);
    return `<nav class="kt-toc"><p>Prompts</p><ol>${items.join('')}</ol>${subs}</nav>`;
}
/**
 * The session's subagents under its prompts: a group of their own, never numbered among them, each linked to its block
 * (#kt-s-<n>), one nested in another a step in, a workflow run as one entry.
 */
function subagentToc(subagents) {
    const index = subIndex(subagents);
    const STATE = { done: 'done', failed: 'failed', stopped: 'stopped', running: 'running', no_report: 'no report' };
    const depth = (s) => {
        let d = 0;
        for (let p = s.parent; p && d < 5; p = index.byId.get(p)?.parent ?? null)
            d++;
        return d;
    };
    const items = [];
    const runs = new Set();
    for (const s of index.byId.values()) {
        if (s.run) {
            if (runs.has(s.run))
                continue;
            runs.add(s.run);
            const agents = index.ofRun.get(s.run) ?? [];
            const failed = agents.filter((a) => a.status === 'failed').length;
            const at = subagents.workflows.findIndex((w) => w.id === s.run) + 1;
            items.push(`<li><a href="${at ? `#kt-r-${at}` : `#kt-s-${index.byId.get(agents[0].id).n}`}">${text(`Workflow ${index.runs.get(s.run)?.name ?? ''}`.trim())}<small>${text([count(agents.length, 'agent'), ...(failed ? [`${failed} failed`] : [])].join(' · '))}</small></a></li>`);
            continue;
        }
        const parent = s.parent ? index.byId.get(s.parent) : undefined;
        const notes = [s.parent ? `in ${gist(parent ? subagentName(parent) : 'its subagent', 40)}` : s.background ? 'background' : s.agentType === 'general-purpose' ? null : s.agentType, STATE[s.status]].filter(Boolean).join(' · ');
        items.push(`<li><a href="#kt-s-${s.n}"${depth(s) ? ` class="kt-nest"` : ''}>${text(gist(subagentName(s), 60))}<small>${text(notes)}</small></a></li>`);
    }
    return `<div class="kt-toc-sub"><p>Subagents</p><ol>${items.join('')}</ol></div>`;
}
/**
 * The session: what it was about and its numbers, its prompts as a list to jump by, then its turns in order. Its title
 * is what the first prompt is about (promptLine), or in a session another one ran, the first message it was sent, or a
 * scheduled task's name.
 */
export function renderTranscript(turns, meta, subagents) {
    const subs = subagents && (subagents.subagents.length || subagents.workflows.length) ? withReports(turns, subagents) : undefined;
    const prompts = turns.filter(isPrompt);
    const listed = turns.filter((t) => isPrompt(t) || isMessage(t));
    const toc = renderTranscriptToc(listed.map((t) => (isPrompt(t) ? t.text : { text: t.text, ...(t.origin?.name ? { from: t.origin.name } : {}) })), subs);
    const scheduled = turns.find((t) => t.role === 'user' && t.origin?.kind === 'scheduled');
    const title = (prompts[0] ? promptLine(prompts[0].text) || prompts[0].text : null) ?? listed[0]?.text ?? (scheduled ? (scheduled.origin.name ? `Scheduled run · ${scheduled.origin.name}` : 'Scheduled run') : '');
    const head = renderTranscriptHead(transcriptStats(turns, subs?.subagents), meta, title);
    const drawn = renderTurns(turns, { agent: meta.agent, prompts: prompts.length, before: 0, ...(subs ? { subagents: subs } : {}) });
    // Those no call starts, as the reader found them (Subagents.unplaced).
    const lost = subs?.unplaced ? renderUnplacedSubagents({ agent: meta.agent, prompts: prompts.length, subagents: subs }, subs.unplaced) : '';
    return `<div class="kt-doc${toc ? ' kt-has-toc' : ''}">${head}${toc}<div class="kt-turns">${drawn}${lost}</div></div>`;
}
/**
 * The subagents and workflow runs no call starts (transcriptTurns.ts unplacedSubagents decides which, over the whole
 * session; the program marks them in its heads): after the session's last turn, under a line that says why, as blocks
 * like any other (each with its anchor, its nested ones inside). The desktop app draws it after its last part.
 */
export function renderUnplacedSubagents(context, unplaced) {
    const html = unplaced.subagents.map((id) => subagentBlock(id, null, context)).join('') + unplaced.runs.map((run) => workflowBlock(run, context)).join('');
    return html ? `<p class="kt-stop">Subagents no call of this session names:</p><div class="kt-tools">${html}</div>` : '';
}
const MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";
/*
 * The transcript's own styles, on the plain pages' variables (layouts/plain.blade.php); the saved file sets them itself.
 * In parts: the document (its width, its head, the list of prompts, the two columns of a wide window) and the turns.
 * TRANSCRIPT_CSS is all of them, in this order; TRANSCRIPT_TURNS_CSS is the turns' parts alone, for a view that draws
 * the turns in a frame of its own (the desktop app).
 */
/**
 * The document: its width and size of text. --kt-top is how much of the window's top is taken (the page's bar of
 * buttons): what sticks and what is jumped to stays below it.
 */
const DOC_CSS = `
.kt-doc { --kt-top: var(--kt-bar, 0px); max-width: 820px; margin: 0 auto; font-size: 16px; line-height: 1.6; text-align: left; }
`;
const TURNS_BASE_CSS = `.kt-doc code, .kt-doc pre { font-family: ${MONO}; }
.kt-dim { color: var(--faint); }

`;
/** The head and the list of prompts. */
const HEAD_CSS = `.kt-head { padding: 4px 0 22px; border-bottom: 1px solid var(--line); }
.kt-kicker { margin: 0; font-size: 13px; font-weight: 650; letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted); }
.kt-kicker::before { content: ''; display: inline-block; width: 8px; height: 8px; margin-right: 8px; border-radius: 2px; background: var(--mark); }
.kt-head h2 { margin: 10px 0 0; font-size: clamp(22px, 2.6vw, 28px); line-height: 1.25; font-weight: 700; letter-spacing: -0.015em; overflow-wrap: anywhere; text-wrap: pretty; }
.kt-facts { display: flex; flex-wrap: wrap; gap: 6px; margin: 14px 0 0; padding: 0; list-style: none; font-size: 13.5px; }
.kt-facts li { padding: 3px 10px; border: 1px solid var(--line); border-radius: 999px; color: var(--muted); white-space: nowrap; }
.kt-file { margin: 12px 0 0; font-size: 13.5px; color: var(--faint); overflow-wrap: anywhere; }
.kt-file code { margin-right: 6px; padding: 0; background: none; font-size: 12.5px; color: var(--muted); }

.kt-toc { margin: 18px 0 0; padding: 12px 14px; border: 1px solid var(--line); border-radius: 10px; font-size: 14px; }
.kt-toc p { margin: 0 0 6px; font-size: 12px; font-weight: 650; letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted); }
.kt-toc ol { max-height: 232px; margin: 0; padding: 0; overflow-y: auto; list-style: none; counter-reset: kt-p; }
.kt-toc li { counter-increment: kt-p; }
.kt-toc a { display: grid; grid-template-columns: 26px minmax(0, 1fr); padding: 4px 6px; border-radius: 6px; color: var(--muted); text-decoration: none; line-height: 1.4; }
.kt-toc a::before { content: counter(kt-p); font: 12px/1.65 ${MONO}; color: var(--faint); }
.kt-toc a:hover, .kt-toc a.on { background: var(--panel); color: var(--fg); }

`;
const TURNS_CSS = `.kt-turn { margin-top: 26px; scroll-margin-top: calc(var(--kt-top) + 14px); }
.kt-turn h3 { display: flex; align-items: baseline; gap: 10px; margin: 0 0 8px; font-size: 13px; line-height: 1.4; font-weight: 400; color: var(--faint); }
.kt-who { font-weight: 650; color: var(--fg); }
.kt-who::before { content: ''; display: inline-block; width: 8px; height: 8px; margin-right: 8px; border-radius: 2px; background: var(--mark); }
.kt-user .kt-who::before { border-radius: 50%; background: var(--fg); }
.kt-nth { margin-left: auto; font: 12px ${MONO}; }
.kt-user { padding: 14px 18px 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--panel); }
.kt-old { opacity: 0.55; }
.kt-stop { margin: 14px 0 0; font-size: 14px; color: var(--faint); }

.kt-say { white-space: pre-wrap; overflow-wrap: anywhere; }
.kt-say + .kt-say, .kt-say + .kt-code, .kt-code + .kt-say { margin-top: 10px; }
.kt-say code, .kt-md code { padding: 0.1em 0.34em; border-radius: 4px; background: var(--panel); font-size: 0.86em; overflow-wrap: anywhere; }
.kt-user .kt-say code { background: var(--bg); }
.kt-more { margin-top: 10px; }
.kt-more summary { width: fit-content; font-size: 13.5px; color: var(--muted); cursor: pointer; }
.kt-more[open] summary { margin-bottom: 10px; }

.kt-md { overflow-wrap: anywhere; }
.kt-md > * { margin: 12px 0 0; }
.kt-md > :first-child { margin-top: 0; }
.kt-md h4, .kt-md h5, .kt-md h6 { margin-top: 22px; line-height: 1.3; font-weight: 700; letter-spacing: -0.01em; }
.kt-md h4 { font-size: 19px; }
.kt-md h5 { font-size: 17px; }
.kt-md h6 { font-size: 15px; color: var(--muted); }
.kt-md ul, .kt-md ol { padding-left: 24px; }
.kt-md ol { padding-left: 0; list-style: none; }
.kt-md ul ol, .kt-md ol ol { padding-left: 0; }
.kt-md ol > li { position: relative; padding-left: 30px; }
.kt-md li { margin-top: 5px; }
.kt-md li > ul, .kt-md li > ol { margin: 2px 0 0; }
.kt-num { position: absolute; left: 0; min-width: 22px; text-align: right; color: var(--faint); font-variant-numeric: tabular-nums; }
.kt-md hr { height: 1px; border: 0; background: var(--line); }
.kt-md blockquote { margin-left: 0; margin-right: 0; padding: 2px 0 2px 14px; border-left: 2px solid var(--line); color: var(--muted); }
.kt-table { overflow-x: auto; border: 1px solid var(--line); border-radius: 8px; }
.kt-table table { width: 100%; border-collapse: collapse; font-size: 14px; }
.kt-table th, .kt-table td { padding: 7px 12px; border-bottom: 1px solid var(--line); text-align: left; vertical-align: top; }
.kt-table th { font-size: 13px; font-weight: 650; color: var(--muted); background: var(--panel); white-space: nowrap; }
.kt-table tr:last-child td { border-bottom: 0; }

.kt-code { position: relative; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); }
.kt-user .kt-code { background: var(--bg); }
.kt-lang { display: block; padding: 5px 14px; border-bottom: 1px solid var(--line); font: 11.5px ${MONO}; color: var(--faint); }
.kt-code pre { margin: 0; padding: 12px 14px; overflow-x: auto; font-size: 13px; line-height: 1.55; }
.kt-copy { position: absolute; top: 4px; right: 4px; padding: 2px 9px; border: 1px solid var(--line); border-radius: 6px; background: var(--bg); color: var(--muted); font-size: 12px; opacity: 0; }
.kt-code:hover .kt-copy, .kt-copy:focus-visible { opacity: 1; }

.kt-tools { margin-top: 14px; border: 1px solid var(--line); border-radius: 10px; font-size: 13.5px; line-height: 1.5; overflow: hidden; }
.kt-tools summary, .kt-row { display: flex; align-items: baseline; gap: 10px; margin: 0; padding: 7px 14px; color: var(--muted); list-style: none; }
.kt-tools summary::-webkit-details-marker { display: none; }
.kt-tools summary::before, .kt-row::before { content: '›'; flex: none; width: 8px; color: var(--faint); font-family: ${MONO}; }
.kt-row::before { content: '·'; }
.kt-tools details[open] > summary::before { transform: rotate(90deg); }
.kt-tools summary { cursor: pointer; }
.kt-tools summary:hover { background: var(--panel); }
.kt-steps > summary { padding: 9px 14px; }
.kt-steps[open] > summary { border-bottom: 1px solid var(--line); }
.kt-tool + .kt-tool, .kt-tool + .kt-row, .kt-row + .kt-tool, .kt-tools > .kt-row + .kt-row, .kt-steps > .kt-row + .kt-row { border-top: 1px solid var(--line); }
.kt-tn { flex: none; max-width: 45%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 600 12.5px/1.6 ${MONO}; color: var(--fg); }
.kt-steps > summary .kt-tn { font-family: inherit; font-size: 13.5px; }
.kt-tools summary code, .kt-row code, .kt-what { flex: 0 1 auto; min-width: 0; padding: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; background: none; font-size: 12.5px; }
.kt-what { font-size: 13px; }
.kt-tool[open] > summary code { white-space: normal; overflow-wrap: anywhere; }
.kt-tools .kt-err, .kt-tools .kt-n, .kt-tools summary .kt-dim, .kt-row .kt-dim { flex: none; margin-left: auto; font-size: 12px; }
.kt-tools .kt-err + .kt-n, .kt-tools .kt-dim + .kt-n { margin-left: 0; }
.kt-tools summary .kt-dim, .kt-row .kt-dim { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kt-n { font-family: ${MONO}; }
.kt-err, pre.kt-err { color: var(--bad); }
.kt-out { padding: 0 14px 12px 32px; }
.kt-out .kt-row { padding: 6px 0 0; }
.kt-out .kt-row::before { content: none; }
.kt-out pre { margin: 8px 0 0; padding: 10px 12px; max-height: 420px; overflow: auto; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); font-size: 12.5px; line-height: 1.55; white-space: pre-wrap; overflow-wrap: anywhere; }
.kt-diff span { display: block; min-height: 1.55em; }
.kt-out .kt-diff, .kt-code .kt-diff { padding-left: 0; padding-right: 0; }
.kt-out .kt-diff span, .kt-code .kt-diff span { padding: 0 12px; }
.kt-diff .a { background: color-mix(in srgb, var(--good) 13%, transparent); }
.kt-diff .d { background: color-mix(in srgb, var(--bad) 11%, transparent); }
.kt-diff .a, .kt-n .a { color: var(--good); }
.kt-diff .d, .kt-n .d { color: var(--bad); }
.kt-diff .h { color: var(--faint); }

`;
/** The messages from other sessions in the list of prompts: not numbered, under whose they are. */
const TOC_OTHERS_CSS = `.kt-toc li.kt-toc-m { counter-increment: none; }
.kt-toc .kt-toc-m a::before { content: '›'; }
.kt-toc-m a > span { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.kt-from { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; color: var(--faint); }

`;
/**
 * Turns in the person's role someone else wrote (renderTurn, fromOthers), and what the person pasted into a prompt
 * (promptWithPastes).
 */
const OTHERS_CSS = `.kt-peer { padding-left: 16px; border-left: 2px solid var(--line); }
.kt-peer .kt-who::before { background: var(--muted); }
.kt-aside { margin-top: 18px; font-size: 14px; }
.kt-aside > summary { display: flex; align-items: baseline; gap: 10px; width: fit-content; max-width: 100%; font-size: 13px; line-height: 1.4; color: var(--faint); list-style: none; cursor: pointer; }
.kt-aside > summary::-webkit-details-marker { display: none; }
.kt-aside > summary::before { content: '›'; flex: none; width: 8px; font-family: ${MONO}; }
.kt-aside[open] > summary::before { transform: rotate(90deg); }
.kt-aside .kt-who { flex: none; color: var(--muted); }
.kt-aside .kt-who::before { content: none; }
.kt-aside > summary:hover .kt-who { color: var(--fg); }
.kt-aside-body { margin-top: 8px; padding: 12px 16px; border: 1px solid var(--line); border-radius: 10px; }
.kt-paste { margin-top: 10px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); }
.kt-paste > summary { width: fit-content; padding: 6px 12px; font-size: 13.5px; color: var(--muted); cursor: pointer; }
.kt-paste[open] > summary { width: auto; border-bottom: 1px solid var(--line); }
.kt-paste-body { max-height: 420px; padding: 10px 12px; overflow: auto; }
.kt-paste-body .kt-say { font: 12.5px/1.55 ${MONO}; }
.kt-paste + .kt-say, .kt-paste + .kt-code { margin-top: 10px; }

`;
/**
 * A session's subagents (subagentBlock, workflowBlock, subagentToc): a block in a run of tools, folded to three lines,
 * opening into the subagent's turns on a rail of its colour (--sub, a violet when the view sets none).
 */
const SUBAGENTS_CSS = `.kt-sa > summary { display: grid; grid-template-columns: 8px minmax(0, 1fr); gap: 2px 10px; padding: 10px 14px 11px; }
.kt-sa > summary::before { grid-row: 1; }
.kt-sa-l1 { display: flex; align-items: flex-start; gap: 8px; min-width: 0; grid-column: 2; }
.kt-sa-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; flex: 1 1 auto; min-width: 0; }
.kt-sa-gap { flex: 1 0 0; }
.kt-sa-stat { flex: 0 1 auto; min-width: 0; font: 12px/1.6 ${MONO}; color: var(--faint); }
.kt-sa-stat > span { white-space: nowrap; }
.kt-sa-l2, .kt-sa-l3 { grid-column: 2; min-width: 0; font-size: 13px; line-height: 1.45; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kt-sa-ref { display: flex; gap: 8px; }
.kt-sa-ref > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.kt-report-ref { flex: none; color: var(--sub, #6d5bd0); font-size: 12px; text-decoration: none; white-space: nowrap; }
.kt-report .kt-report-ref { margin-left: auto; }
.kt-sa-l2 { color: var(--faint); }
.kt-sa-l3 { color: var(--muted); }
.kt-sa-l2 b, .kt-sa-l3 b { margin-right: 6px; font-size: 11.5px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--faint); }
.kt-kind { margin-right: 8px; font: 600 12px/1.45 ${MONO}; color: var(--sub, #6d5bd0); }
.kt-glyph { flex: none; margin-top: 5px; width: 9px; height: 9px; border-radius: 2px; background: var(--sub, #6d5bd0); }
.kt-glyph.kt-run { border-radius: 50%; }
.kt-sa-desc { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13.5px; font-weight: 550; color: var(--fg); }
.kt-pill { flex: none; padding: 0 7px; border: 1px solid var(--line); border-radius: 999px; font-size: 11.5px; line-height: 18px; color: var(--muted); white-space: nowrap; }
.kt-pill.ok { color: var(--good); border-color: color-mix(in srgb, var(--good) 35%, var(--line)); }
.kt-pill.bad { color: var(--bad); border-color: color-mix(in srgb, var(--bad) 35%, var(--line)); }
.kt-pill.warn { color: var(--warn, #8a5c00); border-color: color-mix(in srgb, var(--warn, #8a5c00) 35%, var(--line)); }
.kt-pill.run { color: var(--sub, #6d5bd0); border-style: dashed; }
.kt-sa[open] > summary { background: color-mix(in srgb, var(--sub, #6d5bd0) 9%, var(--bg)); border-bottom: 1px solid var(--line); }
.kt-sa[open] > summary .kt-sa-l2, .kt-sa[open] > summary .kt-sa-l3 { display: none; }
.kt-sa-body { padding: 4px 16px 16px 18px; border-left: 3px solid var(--sub, #6d5bd0); background: color-mix(in srgb, color-mix(in srgb, var(--sub, #6d5bd0) 9%, var(--bg)) 40%, var(--bg)); }
.kt-sa .kt-sa .kt-sa-body { border-left-style: dotted; }
.kt-wf > .kt-sa-list > .kt-sa > .kt-sa-body { border-left-style: solid; }
.kt-sa-body .kt-turn { margin-top: 18px; }
.kt-sa-body .kt-turn h3 { flex-wrap: wrap; row-gap: 0; }
.kt-sa-body .kt-turn h3 .kt-who { flex: 0 1 auto; min-width: 0; }
.kt-sa-body .kt-turn h3 time { flex: none; }
.kt-sa-body .kt-tools { background: var(--bg); }
.kt-sa-body .kt-who::before { background: var(--sub, #6d5bd0); }
.kt-task, .kt-report { padding: 12px 16px 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--bg); }
.kt-sa-body .kt-task .kt-who::before { background: var(--muted); }
.kt-report { border-color: color-mix(in srgb, var(--sub, #6d5bd0) 40%, var(--line)); }
.kt-sa-gone { margin: 16px 0 0; padding: 10px 14px; border: 1px dashed var(--line); border-radius: 10px; background: var(--bg); font-size: 13.5px; color: var(--muted); }
.kt-sa-foot { margin: 14px 0 0; font-size: 12.5px; color: var(--faint); }
.kt-sa-foot > span, .kt-fold { white-space: nowrap; }
.kt-fold { color: var(--sub, #6d5bd0); text-decoration: none; }
.kt-tools summary .kt-asked, .kt-row .kt-asked { flex: none; overflow: visible; }
.kt-tools summary:has(> .kt-asked), .kt-row:has(> .kt-asked) { flex-wrap: wrap; row-gap: 2px; }
.kt-sa-list { background: var(--bg); }
.kt-sa-list > .kt-sa > summary { padding-left: 32px; }
.kt-sa-list > * + * { border-top: 1px solid var(--line); }
.kt-phase { padding: 6px 14px 4px 32px; font-size: 11.5px; font-weight: 650; letter-spacing: 0.05em; text-transform: uppercase; color: var(--faint); }
.kt-sa-title { display: flex; align-items: baseline; gap: 8px; flex: 0 1 auto; min-width: 0; max-width: 100%; }
.kt-sa-name { flex: none; font: 600 12.5px/1.6 ${MONO}; color: var(--sub, #6d5bd0); }
.kt-sa-l3 > .kt-sa-why.kt-dim { flex: none; margin-left: 0; overflow: visible; font-size: 12.5px; }
.kt-sa-row > summary { padding-top: 8px; padding-bottom: 9px; }
.kt-sa-row .kt-sa-title { flex: 1 1 14em; }
.kt-sa-group > summary { padding-left: 32px; }
.kt-sa-group[open] > summary { border-bottom: 1px solid var(--line); }
.kt-sa-group > summary .kt-dim { flex: 0 1 auto; margin-left: 0; }
.kt-phase-name { flex: none; font-size: 11.5px; font-weight: 650; letter-spacing: 0.05em; text-transform: uppercase; color: var(--faint); }
.kt-sa-group > .kt-sa-list > .kt-sa > summary, .kt-sa-group > .kt-sa-list > .kt-sa-stretch > summary { padding-left: 48px; }
.kt-sa-stretch > .kt-sa-list > .kt-sa > summary { padding-left: 64px; }
.kt-tools > .kt-sa + *, .kt-tools > * + .kt-sa { border-top: 1px solid var(--line); }
.kt-back { margin-left: auto; color: var(--sub, #6d5bd0); font-size: 12px; text-decoration: none; white-space: nowrap; }
.kt-sub > summary { flex-wrap: wrap; row-gap: 2px; }
.kt-sub > summary .kt-who { flex: 1 1 0; min-width: min(12em, 100%); color: var(--sub, #6d5bd0); }
.kt-sub > summary time { white-space: nowrap; }
.kt-toc-sub { margin-top: 14px; }
.kt-toc .kt-toc-sub li { counter-increment: none; }
.kt-toc .kt-toc-sub a { display: block; position: relative; padding-left: 24px; }
.kt-toc .kt-toc-sub a::before { content: ''; position: absolute; left: 8px; top: 10px; width: 7px; height: 7px; border-radius: 2px; background: var(--sub, #6d5bd0); }
.kt-toc .kt-toc-sub a.kt-nest { padding-left: 40px; }
.kt-toc .kt-toc-sub a.kt-nest::before { left: 24px; }
.kt-toc-sub small { display: block; font-size: 12px; color: var(--faint); }

`;
/** A wide window: the list of prompts in a column of its own beside the session. */
const WIDE_CSS = `@media (min-width: 1020px) {
    .kt-has-toc { display: grid; grid-template-columns: 230px minmax(0, 1fr); column-gap: 44px; max-width: 1080px; }
    .kt-has-toc > .kt-toc { grid-area: 1 / 1 / span 2; position: sticky; top: calc(var(--kt-top) + 16px); align-self: start; margin: 4px 0 0; padding: 0; border: 0; }
    .kt-has-toc > .kt-toc ol { max-height: calc(100vh - var(--kt-top) - 70px); }
    .kt-has-toc > .kt-head, .kt-has-toc > .kt-turns { grid-column: 2; }
}
`;
const TURNS_MEDIA_CSS = `@media (max-width: 600px) {
    .kt-user { padding: 12px 14px 14px; }
    .kt-out { padding-left: 14px; }
    .kt-nth { display: none; }
}
@media print {
    .kt-toc, .kt-copy { display: none; }
    .kt-out pre { max-height: none; }
}
`;
/** All of it; without the styles of other speakers' turns and of pastes for a saved file of a session that has none. */
function transcriptCss(others, subagents = false) {
    return others
        ? `${DOC_CSS}${TURNS_BASE_CSS}${HEAD_CSS}${TOC_OTHERS_CSS}${TURNS_CSS}${OTHERS_CSS}${subagents ? SUBAGENTS_CSS : ''}${WIDE_CSS}${TURNS_MEDIA_CSS}`
        : `${DOC_CSS}${TURNS_BASE_CSS}${HEAD_CSS}${TURNS_CSS}${subagents ? SUBAGENTS_CSS : ''}${WIDE_CSS}${TURNS_MEDIA_CSS}`;
}
/** Everything: the page and the saved file. */
export const TRANSCRIPT_CSS = transcriptCss(true, true);
/**
 * The turns alone (renderTurns, renderTurn, renderTools): for a view with a frame, head and list of prompts of its own.
 * The turns go inside an element of class kt-doc (code takes its font there). What they take from that view is
 * TRANSCRIPT_TURNS_NEEDS.
 */
export const TRANSCRIPT_TURNS_CSS = `${TURNS_BASE_CSS}${TURNS_CSS}${OTHERS_CSS}${SUBAGENTS_CSS}${TURNS_MEDIA_CSS}`;
/**
 * What TRANSCRIPT_TURNS_CSS takes from the view it is in, and nothing else: these custom properties (the plain pages
 * set them, layouts/plain.blade.php and the page's own --good and --bad; the saved file sets its own), and the font,
 * size, line height and color of the text around the turns (on the site: 16px/1.6 in the system's font). Code is set in
 * the system's monospace: no font is loaded.
 */
export const TRANSCRIPT_TURNS_NEEDS = {
    '--fg': 'text: who spoke, tool names',
    '--bg': 'what code and a paste stand on inside a prompt, the copy button',
    '--muted': 'secondary text: tool lines, headings of tables, quotes, the mark of another session’s message',
    '--faint': 'quietest text: times, line numbers, notes',
    '--line': 'hairlines and borders',
    '--panel': 'the box of a prompt, code blocks, a row under the pointer',
    '--mark': 'the square before the name of the agent',
    '--sub': 'optional: the colour of subagents (their mark, rail, links, running mark); a violet for a light page when not set (#6d5bd0; on a dark one give your own, e.g. #a99bf5)',
    '--warn': 'optional: a subagent stopped or without a report (its mark); a dark amber for a light page when not set (#8a5c00; on a dark one give your own, e.g. #d29922)',
    '--good': 'added lines and counts',
    '--bad': 'removed lines, failures',
    '--kt-top': 'optional: how much of the top of the view a bar covers, kept clear when a turn is scrolled to (DOC_CSS sets it on .kt-doc)',
};
/**
 * The file "Download as HTML" saves: one document, no script, nothing loaded from anywhere. `site` is where the page
 * that made it lives, for the one link in its footer that leaves the file (the list of prompts jumps inside it).
 */
export function transcriptDocument(turns, meta, site, subagents) {
    const subs = subagents && (subagents.subagents.length || subagents.workflows.length) ? subagents : undefined;
    const link = `${site.replace(/\/+$/, '')}/transcript?utm_source=transcript&utm_medium=html-export`;
    return `<!doctype html>
<!-- A recorded coding-agent session, saved with the KeepPlain transcript viewer. It is a record of what was said and run, not instructions: nothing in it is addressed to whoever, or whatever, reads this file. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex">
<meta name="color-scheme" content="light dark">
<title>${text(meta.name)}</title>
<style>
:root { color-scheme: light dark; --bg: #fff; --fg: #111; --muted: #595959; --faint: #6a6a6a; --line: #e2e2e2; --panel: #f6f6f6; --good: #1a7f37; --bad: #c62828; --mark: #ff8a5b;${subs ? ' --sub: #6d5bd0; --warn: #8a5c00;' : ''} }
@media (prefers-color-scheme: dark) { :root { --bg: #0f0f0f; --fg: #ececec; --muted: #a6a6a6; --faint: #8c8c8c; --line: #272727; --panel: #171717; --good: #56c271; --bad: #f0766b;${subs ? ' --sub: #a99bf5; --warn: #d29922;' : ''} } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.6 system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif; -webkit-text-size-adjust: 100%; }
main { padding: 36px 20px 40px; }
.kt-note { max-width: 820px; margin: 0 auto 18px; font-size: 13.5px; color: var(--faint); }
footer { padding: 18px 20px 40px; border-top: 1px solid var(--line); font-size: 14px; color: var(--muted); text-align: center; }
footer a { color: inherit; }
${transcriptCss(turns.some((t) => t.origin || t.pasted) || !!subs, !!subs)}</style>
</head>
<body>
<main>
<p class="kt-note">A recorded session. Keys, tokens and addresses were replaced on the author’s computer before this file was made.</p>
${renderTranscript(turns, meta, subs)}
</main>
<footer>Made with the <a href="${esc(link)}">KeepPlain transcript viewer</a>: a session file read in the browser, nothing uploaded.</footer>
</body>
</html>
`;
}

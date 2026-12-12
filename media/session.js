// A session's page: its head, then its turns as the site draws them (vendor/transcript-html.js), a part at a time,
// scrolled to the turn it was opened at, with the searched words marked there.
import { renderTurns, transcriptBlocks, TRANSCRIPT_TURNS_CSS } from './vendor/transcript-html.js';

const vscode = acquireVsCodeApi();
const app = document.getElementById('app');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const style = document.createElement('style');
style.textContent = TRANSCRIPT_TURNS_CSS;
document.head.appendChild(style);

let info = null;
let from = 0;
let to = 0;
let target = null;
let query = '';
/** How it goes on in its agent (src/resume.js, resumeWay), null when there is no way; undefined until told. */
let way;
let busy = false;
/** What the last press of a button came to: {ok, text}. */
let said = null;
/** The files this session's calls and changes name, whole: [{key, full}] (key: compared form), newest last. */
const known = [];
/** full path → true (a file on this computer) | false (not), as the extension answered. */
const onDisk = new Map();

const ABSOLUTE = /^(?:[A-Za-z]:[\\/]|\\\\[^\\]|\/)/;
/** A path as compared: forward slashes, no trailing one, the case folded (Windows' and macOS's file systems fold it). */
const keyOf = (p) => p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
/** $p under the session's folder when it is not from the root already. */
const fromCwd = (p) => (ABSOLUTE.test(p) || !info?.cwd ? p : `${info.cwd.replace(/[\\/]+$/, '')}${info.cwd.includes('\\') ? '\\' : '/'}${p.replace(/^\.[\\/]/, '')}`);

/** A Windows path (a drive or a share) with one kind of separator, as Windows writes it: a change's root joined to its path mixes them. */
const windowsOnes = (p) => (/^(?:[A-Za-z]:|\\\\)/.test(p) ? p.replace(/\//g, '\\') : p);

/** The files the turns name, whole: what a call was given (file_path, path, notebook_path; a patch's files) and what changed. */
function learnFiles(turns) {
    const add = (p) => {
        if (typeof p !== 'string' || !p.trim() || p.length > 1000) return;
        const full = windowsOnes(fromCwd(p.trim()));
        if (!ABSOLUTE.test(full)) return;
        const key = keyOf(full);
        const at = known.findIndex((k) => k.key === key);
        if (at >= 0) known.splice(at, 1);
        known.push({ key, full });
    };
    for (const turn of turns) {
        if (turn.change) add(turn.change.root ? `${turn.change.root}/${turn.change.path}` : turn.change.path);
        if (!turn.call) continue;
        const input = turn.text.slice(turn.call.length + 1);
        try {
            const o = JSON.parse(input);
            if (o && typeof o === 'object') for (const k of ['file_path', 'path', 'notebook_path']) add(o[k]);
        } catch {
            // not JSON: a Codex patch, a shell line
        }
        for (const m of input.matchAll(/\*\*\* (?:Add|Update|Delete) File: ([^\n"\\]+)/g)) add(m[1]);
    }
}

/**
 * The file a piece of code in the page names, whole, and the line it points at: {full, line} or null. A call's head
 * shows a long path as "…/" and its last parts (the site's shortPath): the file this session named that ends so. A
 * relative path: a file the session named that ends so, else the one under the session's folder.
 */
function fileOf(shown) {
    const t = shown.trim();
    if (!t || t.length > 1000 || /\s/.test(t.replace(/^…\//, '')) || /^[a-z][a-z0-9+.-]*:\/\//i.test(t)) return null;
    const m = /^(.*?)(?::(\d+))?(?::\d+)?$/.exec(t);
    const path = m[1];
    const line = m[2] ? Number(m[2]) : null;
    const tail = path.startsWith('…/') ? path.slice(2) : ABSOLUTE.test(path) ? null : path.replace(/^\.[\\/]/, '');
    if (tail === null) return { full: windowsOnes(path), line };
    // Something that reads as a file: a name with an extension, or folders.
    if (!/[\\/]/.test(tail) && !/\.[A-Za-z0-9]{1,10}$/.test(tail)) return null;
    const end = `/${keyOf(tail)}`;
    const named = [...known].reverse().find((k) => k.key.endsWith(end));
    if (named) return { full: named.full, line };
    if (path.startsWith('…/')) return null;

    return info?.cwd ? { full: windowsOnes(fromCwd(tail)), line } : null;
}

/** The paths in $root's code that name a file, made ways to it once the extension says which are on this computer. */
function linkFiles(root) {
    const found = [];
    for (const el of root.querySelectorAll('code')) {
        if (el.closest('pre') || el.classList.contains('kp-file')) continue;
        const file = fileOf(el.textContent);
        if (file) found.push({ el, file });
    }
    const show = () => {
        for (const { el, file } of found) {
            if (onDisk.get(file.full) !== true) continue;
            el.classList.add('kp-file');
            el.dataset.path = file.full;
            if (file.line) el.dataset.line = String(file.line);
            el.title = `Open ${file.full}${file.line ? `, line ${file.line}` : ''}`;
        }
    };
    const ask = [...new Set(found.map((f) => f.file.full))].filter((p) => !onDisk.has(p));
    if (ask.length) {
        pendingLinks.push({ show, paths: ask });
        vscode.postMessage({ type: 'files', paths: ask });
    }
    show();
}
/** Links waiting for the extension's answer about their files. */
let pendingLinks = [];

// A path in a call's head sits in the line that opens and closes it: a click on the path opens the file instead.
document.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target.closest('.kp-file') : null;
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    vscode.postMessage({ type: 'openFile', path: el.dataset.path, line: el.dataset.line ? Number(el.dataset.line) : null });
}, true);

/**
 * The head's way back into the session's agent, as the KeepPlain app's Session screen has it: "Open in Claude" /
 * "Open in Codex" (its conversation in the agent's own app), "Continue in Claude Code" or, beside the app's, "In a
 * terminal" (the editor's terminal in its folder, with the agent's resume command), "Copy command". The one used last
 * for this agent goes first. No way: nothing. A way that cannot work here: why, in words.
 */
function resumeHtml() {
    if (!way) return '';
    const off = busy ? 'disabled' : '';
    const kind = (place) => (place === way.first ? 'primary' : 'secondary');
    const inApp = way.app ? `<button class="${kind('app')}" id="resume-app" ${off} title="${esc(`Opens this conversation in the ${way.app.name} app`)}">Open in ${esc(way.app.name)}</button>` : '';
    const terminalTitle = way.app
        ? `Opens a terminal in ${way.folder} and runs: ${way.line}. If it is still open in the ${way.app.name} app, both would write to it.`
        : `Opens a terminal in ${way.folder} and runs: ${way.line}`;
    const inTerminal = way.open ? `<button class="${kind('terminal')}" id="resume-terminal" ${off} title="${esc(terminalTitle)}">${way.app ? 'In a terminal' : `Continue in ${esc(way.name)}`}</button>` : '';
    const copy = way.line ? `<button class="secondary" id="resume-copy" title="${esc(`The command for a terminal of your own: ${way.line}`)}">Copy command</button>` : '';
    const buttons = (way.first === 'terminal' ? [inTerminal, inApp] : [inApp, inTerminal]).join('') + copy;
    // The agents' commands are still being read (the first time in a while: seconds): said, not left blank.
    const why = way.why ? `<p class="kp-why">${esc(way.why)}</p>` : way.pending ? `<p class="kp-why kp-pending">Looking for ${esc(way.name)} on this computer…</p>` : '';
    const note = said ? `<p class="kp-said${said.ok ? '' : ' bad'}" role="status">${esc(said.text)}</p>` : '';

    return `${buttons ? `<div class="kp-resume-row">${buttons}</div>` : ''}${why}${note}`;
}

function showWay() {
    const box = document.getElementById('resume');
    if (!box) return;
    box.innerHTML = resumeHtml();
    for (const where of ['app', 'terminal', 'copy'])
        document.getElementById(`resume-${where}`)?.addEventListener('click', () => {
            if (where !== 'copy') {
                busy = true;
                showWay();
            }
            vscode.postMessage({ type: 'resume', where });
        });
}

const countBefore = (cursors, at) => cursors.filter((c) => c < at).length;

function day(iso) {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** The turns of one part as blocks, each wrapped with the cursors it spans. */
function blocksHtml(turns) {
    const subagents = info.subagents ? { ...info.subagents, subagents: info.subagents.subagents.map((s) => ({ ...s, turns: [] })), price: () => null } : undefined;
    let html = '';
    for (const [a, b] of transcriptBlocks(turns)) {
        const slice = turns.slice(a, b);
        const start = slice[0].cursor;
        const end = slice.at(-1).cursor;
        const context = { agent: info.agent, prompts: info.prompts, before: countBefore(info.promptCursors, start), beforeMessages: countBefore(info.messageCursors, start), ...(subagents ? { subagents } : {}) };
        html += `<div class="kp-block" data-from="${start}" data-to="${end}">${renderTurns(slice, context)}</div>`;
    }

    return html;
}

function render(part) {
    learnFiles(part.turns);
    from = part.from;
    to = part.to;
    app.innerHTML = `<header class="kp-head">
  <h1>${esc(info.title)}</h1>
  <p class="kp-meta"><span class="kp-agent">${esc(info.agent)}</span>${info.project ? ` · ${esc(info.project)}` : ''}${info.started_at ? ` · ${esc(day(info.started_at))}` : ''} · ${info.prompts} ${info.prompts === 1 ? 'prompt' : 'prompts'} · ${info.total} turns</p>
  <div class="kp-resume" id="resume"></div>
</header>
<div class="kp-more" id="above">${part.before !== null && from > 0 ? `<button id="earlier">Show earlier turns (${from} above)</button>` : ''}</div>
<div class="kt-doc" id="turns">${blocksHtml(part.turns)}</div>
<div class="kp-more" id="below">${part.next_cursor !== null ? `<button id="later">Show more (${info.total - to} below)</button>` : ''}</div>`;
    wire();
    showWay();
    linkFiles(document.getElementById('turns'));
    if (target !== null) {
        const block = [...document.querySelectorAll('.kp-block')].find((b) => Number(b.dataset.from) <= target && target <= Number(b.dataset.to));
        if (block) {
            block.classList.add('kp-target');
            mark(block, query);
            requestAnimationFrame(() => block.scrollIntoView({ block: 'start' }));
        }
    }
}

function wire() {
    document.getElementById('earlier')?.addEventListener('click', () => vscode.postMessage({ type: 'more', before: from }));
    document.getElementById('later')?.addEventListener('click', () => vscode.postMessage({ type: 'more', cursor: to }));
}

function add(where, part) {
    learnFiles(part.turns);
    const turns = document.getElementById('turns');
    if (where === 'above') {
        const keep = turns.firstElementChild;
        const top = keep?.getBoundingClientRect().top ?? 0;
        turns.insertAdjacentHTML('afterbegin', blocksHtml(part.turns.filter((t) => t.cursor < from)));
        from = Math.min(from, part.from);
        document.getElementById('above').innerHTML = from > 0 ? `<button id="earlier">Show earlier turns (${from} above)</button>` : '';
        if (keep) window.scrollBy(0, keep.getBoundingClientRect().top - top);
    } else {
        turns.insertAdjacentHTML('beforeend', blocksHtml(part.turns.filter((t) => t.cursor >= to)));
        to = Math.max(to, part.to);
        document.getElementById('below').innerHTML = part.next_cursor !== null ? `<button id="later">Show more (${info.total - to} below)</button>` : '';
    }
    wire();
    linkFiles(turns);
}

/** Marks the query's words in an element's text, any case, at the start of words. */
function mark(root, q) {
    const words = q.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}_-]/gu, '')).filter((w) => w.length > 1);
    if (!words.length) return;
    const re = new RegExp(`(?<![\\p{L}\\p{N}_])(${words.map((w) => w.replace(/-/g, '\\-')).join('|')})`, 'giu');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) if (re.test(walker.currentNode.nodeValue)) nodes.push(walker.currentNode);
    for (const node of nodes) {
        re.lastIndex = 0;
        const span = document.createElement('span');
        span.innerHTML = esc(node.nodeValue).replace(re, '<mark>$1</mark>');
        node.replaceWith(...span.childNodes);
    }
}

window.addEventListener('message', ({ data: m }) => {
    if (m.type === 'session') {
        info = m.info;
        target = m.target;
        query = m.query;
        render(m.part);
    } else if (m.type === 'part') add(m.where, m.part);
    else if (m.type === 'files') {
        for (const [p, here] of Object.entries(m.files)) onDisk.set(p, here);
        for (const { show } of pendingLinks) show();
        pendingLinks = pendingLinks.filter(({ paths }) => paths.some((p) => !onDisk.has(p)));
    }
    else if (m.type === 'way') {
        way = m.way;
        busy = false;
        showWay();
    } else if (m.type === 'resumed') {
        busy = false;
        said = { ok: m.ok, text: m.text };
        showWay();
    }
    else if (m.type === 'error') app.insertAdjacentHTML('afterbegin', `<p class="note">${esc(m.message)}</p>`);
});
vscode.postMessage({ type: 'ready' });

// The Sessions view's page: the way in (program, first reading) and the search. Everything shown is escaped; the
// extension does the asking (src/search-view.js) and sends the answers here.
const vscode = acquireVsCodeApi();
const app = document.getElementById('app');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const mb = (bytes) => `${Math.round(bytes / 1048576)} MB`;

let saved = vscode.getState() ?? { text: '', scope: null };
let state = null;
let workspace = null;
let seq = 0;
let shownSeq = 0;
let timer = null;

/** The words of a query, for marking them in an excerpt: whole words' starts, any case. */
function marked(text, query) {
    const words = query.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}_-]/gu, '')).filter((w) => w.length > 1);
    if (!words.length) return esc(text);
    const re = new RegExp(`(${words.map((w) => w.replace(/[-]/g, '\\-')).join('|')})`, 'giu');

    return esc(text).replace(re, '<mark>$1</mark>');
}

function frame(inner) {
    app.innerHTML = inner;
}

function renderGate() {
    if (state.kind === 'missing' || state.kind === 'old') {
        const a = state.asset;
        frame(`<section class="gate">
  <h2>Search every coding agent's sessions</h2>
  <p>KeepPlain reads the sessions Claude Code, Codex, Cursor, Pi and other agents keep on this computer, and searches them here. It needs the KeepPlain program, which is not here yet.</p>
  ${state.kind === 'old' ? `<p class="note">${esc(state.message)}</p>` : ''}
  ${a ? `<button id="download" class="primary">Download KeepPlain ${esc(state.pinned)} (${mb(a.bytes)})</button>
  <p class="small">One file from the project's GitHub releases (<code>${esc(a.name)}</code>), checked against its SHA-256 before it is used, saved as <code>${esc(state.home)}</code>. Nothing else is installed, your PATH is not changed, and no account is needed. It is open source (MIT).</p>` : `<p class="note">There is no ready-made program for this computer yet.</p>`}
  <p class="small"><a href="#" id="choose">Use a keepplain program I already have…</a></p>
</section>`);
        document.getElementById('download')?.addEventListener('click', () => vscode.postMessage({ type: 'download' }));
        document.getElementById('choose').addEventListener('click', (e) => {
            e.preventDefault();
            vscode.postMessage({ type: 'choose' });
        });
        return true;
    }
    if (state.kind === 'downloading') {
        const pct = state.total ? Math.floor((state.done / state.total) * 100) : 0;
        frame(`<section class="gate"><h2>Downloading KeepPlain</h2><div class="bar"><span style="width:${pct}%"></span></div><p class="small">${mb(state.done)} of ${mb(state.total)} · checked against its SHA-256 when it is done</p></section>`);
        return true;
    }
    if (state.kind === 'no-index') {
        frame(`<section class="gate">
  <h2>Read your sessions</h2>
  <p>KeepPlain reads the sessions your coding agents keep on this computer into a search index in <code>.keepplain</code> in your home folder. It reads, it never changes the agents' files, and nothing leaves the computer.</p>
  <button id="read" class="primary">Read my sessions</button>
</section>`);
        document.getElementById('read').addEventListener('click', () => vscode.postMessage({ type: 'read' }));
        return true;
    }
    if (state.kind === 'indexing') {
        const r = state.run ?? {};
        const pct = r.total ? Math.floor((r.done / r.total) * 100) : 0;
        frame(`<section class="gate"><h2>Reading your sessions</h2><div class="bar"><span style="width:${pct}%"></span></div><p class="small">${r.status === 'listing' || !r.total ? 'Looking for the agents’ sessions…' : `${r.done} of ${r.total} sessions`}</p></section>`);
        return true;
    }
    if (state.kind === 'error') {
        frame(`<section class="gate"><h2>KeepPlain could not answer</h2><p class="note">${esc(state.message)}</p><button id="retry">Try again</button></section>`);
        document.getElementById('retry').addEventListener('click', () => vscode.postMessage({ type: 'retry' }));
        return true;
    }

    return false;
}

function renderSearch() {
    if (document.getElementById('q')) {
        renderHead();
        return;
    }
    frame(`<div class="search">
  <input id="q" type="search" placeholder="Search sessions of every agent" spellcheck="false" autocomplete="off" value="${esc(saved.text)}">
  <div class="scope" id="scope"></div>
</div>
<div class="head" id="head"></div>
<ol class="results" id="results"></ol>`);
    const q = document.getElementById('q');
    q.addEventListener('input', () => {
        saved.text = q.value;
        vscode.setState(saved);
        clearTimeout(timer);
        timer = setTimeout(ask, 120);
    });
    q.focus();
    renderHead();
    ask();
}

function scope() {
    return saved.scope ?? (workspace ? 'workspace' : 'all');
}

function renderHead() {
    const s = document.getElementById('scope');
    const idx = state.index;
    s.innerHTML = workspace
        ? `<button data-scope="workspace" class="${scope() === 'workspace' ? 'on' : ''}">${esc(workspace.name)}</button><button data-scope="all" class="${scope() === 'all' ? 'on' : ''}">All projects</button>`
        : `<span class="small">All projects</span>`;
    s.insertAdjacentHTML('beforeend', `<span class="small count">${idx ? `${idx.sessions} sessions · ${idx.agents.map((a) => esc(a.agent_name)).join(', ')}` : ''}${state.run ? ' · reading new…' : ''}</span>`);
    for (const b of s.querySelectorAll('button')) {
        b.addEventListener('click', () => {
            saved.scope = b.dataset.scope;
            vscode.setState(saved);
            renderHead();
            ask();
        });
    }
}

function ask() {
    seq += 1;
    vscode.postMessage({ type: 'query', seq, text: saved.text, scope: scope() });
}

function renderResults(m) {
    if (m.seq < shownSeq) return;
    shownSeq = m.seq;
    const head = document.getElementById('head');
    const list = document.getElementById('results');
    if (!head) return;
    head.textContent = m.status === 'recent' ? 'Recent sessions' : m.items.length ? '' : m.status === 'not_found_in_project' ? 'Nothing in this project. Try All projects.' : 'Nothing found.';
    // Which query the list answers (none for the recent sessions): the live run waits for it.
    list.dataset.query = m.status === 'recent' ? '' : (m.query ?? '');
    list.innerHTML = m.items
        .map(
            (it, i) => `<li><button class="hit" data-i="${i}">
  <span class="title">${marked(it.title, m.query)}</span>
  <span class="meta"><span class="agent">${esc(it.agent)}</span> · ${esc(it.when)}${it.project ? ` · ${esc(it.project)}` : ''}${it.sub ? ` · ${esc(it.sub)}` : ''}</span>
  ${it.excerpt && it.excerpt !== it.title ? `<span class="excerpt">${marked(it.excerpt, m.query)}</span>` : ''}
</button></li>`,
        )
        .join('');
    for (const b of list.querySelectorAll('.hit')) {
        const it = m.items[Number(b.dataset.i)];
        b.addEventListener('click', () => vscode.postMessage({ type: 'open', session: it.session, cursor: it.cursor, query: m.query }));
    }
}

window.addEventListener('message', ({ data: m }) => {
    if (m.type === 'state') {
        state = m.state;
        workspace = m.workspace;
        if (!renderGate()) renderSearch();
    } else if (m.type === 'results') renderResults(m);
    else if (m.type === 'error') {
        const head = document.getElementById('head');
        if (head) head.textContent = m.message;
    }
});
vscode.postMessage({ type: 'ready' });

// The Sessions view in KeepPlain's own place on the activity bar: the way in (the program, then the first reading of
// the sessions) and then the search over every agent's sessions on this computer.
'use strict';

const vscode = require('vscode');
const { agentName, ago, gist } = require('./format');
const { projectOf } = require('./workspace');
const { webviewHtml } = require('./webview');

/** Whether an excerpt is a piece of the title (or the title a piece of it), ellipses and end stops aside. */
function sameWords(excerpt, title) {
    if (!excerpt || !title) return false;
    const bare = (t) => t.replace(/^[…\s]+|[….\s]+$/g, '').replace(/\s+/g, ' ');
    const a = bare(excerpt);
    const b = bare(title);

    return a.length > 0 && b.length > 0 && (a.includes(b) || b.includes(a));
}

class SearchView {
    /** onShown: the view came into sight (a session is likely to be opened from it next). */
    constructor(context, host, openSession, onShown = () => {}) {
        this.context = context;
        this.host = host;
        this.openSession = openSession;
        this.onShown = onShown;
        this.view = null;
        this.project = undefined;
        host.changed.event(() => this.push());
    }

    resolveWebviewView(view) {
        this.view = view;
        view.webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'media')] };
        view.webview.html = webviewHtml(view.webview, this.context.extensionUri, { script: 'search.js', styles: ['search.css'], title: 'KeepPlain sessions' });
        view.webview.onDidReceiveMessage((m) => this.onMessage(m).catch((e) => this.post({ type: 'error', message: e.message })));
        view.onDidChangeVisibility(() => {
            if (!view.visible) return;
            this.push(true);
            this.onShown();
        });
        this.onShown();
    }

    post(message) {
        this.view?.webview.postMessage(message);
    }

    /** The project of this window's folder in the index (sessions.projects), or null. */
    async workspaceProject() {
        if (this.project !== undefined) return this.project;
        const folders = (vscode.workspace.workspaceFolders ?? []).filter((f) => f.uri.scheme === 'file').map((f) => f.uri.fsPath);
        if (!folders.length) return (this.project = null);
        const { projects } = await this.host.request('sessions.projects');
        this.project = projectOf(projects, folders);

        return this.project;
    }

    async push(opened = false) {
        if (!this.view) return;
        const state = await this.host.state();
        let workspace = null;
        if (state.kind === 'ready') {
            this.project = undefined;
            const p = await this.workspaceProject().catch(() => null);
            workspace = p ? { key: p.key, name: p.name } : null;
            if (opened) this.host.readIfStale();
        }
        this.post({ type: 'state', state, workspace });
    }

    async onMessage(m) {
        switch (m.type) {
            case 'ready':
                return this.push(true);
            case 'download':
                try {
                    await this.host.download();
                } catch (e) {
                    vscode.window.showErrorMessage(`KeepPlain: ${e.message}`);
                }
                return this.push();
            case 'choose': {
                const picked = await vscode.window.showOpenDialog({ canSelectMany: false, openLabel: 'Use this program', title: 'The keepplain program' });
                if (!picked?.[0]) return;
                await vscode.workspace.getConfiguration('keepplain').update('path', picked[0].fsPath, vscode.ConfigurationTarget.Global);
                this.host.find(true);
                await this.host.client.restart();
                this.host.hello = null;
                return this.push();
            }
            case 'read':
                await this.host.readSessions();
                return this.push();
            case 'retry':
                this.host.find(true);
                this.host.hello = null;
                return this.push();
            case 'query':
                return this.query(m);
            case 'open':
                return this.openSession(m.session, { cursor: m.cursor, query: m.query });
        }
    }

    async query({ seq, text, scope }) {
        const project = scope === 'workspace' ? await this.workspaceProject() : null;
        const words = String(text ?? '').trim();
        let items;
        let status = 'found';
        if (!words) {
            const r = await this.host.request('sessions.list', { limit: 40, ...(project ? { project: project.key } : {}) });
            items = r.sessions.map((s) => ({ session: s.id, title: s.title || s.first_prompt_title || 'Untitled session', agent: agentName(s.agent, s.agent_name), when: ago(s.at), project: s.project?.name ?? '', excerpt: '', cursor: null }));
            status = 'recent';
        } else {
            const r = await this.host.request('search.query', { query: words, ...(project ? { project: project.key, scope: 'project' } : { scope: 'all' }), limit: 10 });
            status = r.status;
            items = [];
            for (const task of r.tasks ?? []) {
                for (const s of task.matched_sessions ?? []) {
                    const ex = s.excerpt;
                    items.push({
                        session: s.session_id,
                        title: gist(s.title || task.title, 140) || 'Untitled session',
                        agent: agentName(s.agent, s.agent_name),
                        when: ago(s.at),
                        project: task.project?.name ?? '',
                        // An excerpt that is only the title again says nothing the line above does not.
                        excerpt: sameWords(ex?.text, s.title) ? '' : (ex?.text ?? (s.change ? `Changed ${s.change.path}` : '')),
                        role: ex?.role ?? null,
                        cursor: ex?.cursor ?? s.change?.cursor ?? null,
                        sub: ex?.subagent ? `Subagent · ${ex.subagent.description}` : null,
                    });
                }
            }
        }
        this.post({ type: 'results', seq, status, items, query: words, scope: project ? 'workspace' : 'all' });
    }
}

module.exports = { SearchView };

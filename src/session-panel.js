// A session in an editor tab, opened at a turn (a search hit, the edit behind a line): sessions.get for its head,
// sessions.turns for its turns a part at a time, drawn by the site's own renderer (media/vendor/transcript-html.js).
'use strict';

const vscode = require('vscode');
const { existsSync, statSync } = require('node:fs');
const { agentName, gist } = require('./format');
const program = require('./program');
const { APPS, handlerCheck, isAppLink, resumeWay, terminalOptions } = require('./resume');
const { webviewHtml } = require('./webview');

const PART = 60;
/** Where the person went on last with each agent's sessions, app or terminal: that one goes first next time. */
const FIRST = 'keepplain.resumeFirst';
/** How long the agents' commands (status --json) are kept before they are asked again. */
const AGENTS_FOR_MS = 10 * 60_000;
/** The agents' commands as last read, kept for the next window: {list: [{id, resume}]}. */
const AGENTS = 'keepplain.agents';

/** A path from the root: C:\…, \\server\…, or /…. */
const ABSOLUTE = /^(?:[A-Za-z]:[\\/]|\\\\[^\\]|\/)/;

/** Whether $p is a file on this computer (a path the session named, from the root; a folder is not one). */
function isFileHere(p) {
    if (typeof p !== 'string' || p.length > 1000 || !ABSOLUTE.test(p)) return false;
    try {
        return statSync(p).isFile();
    } catch {
        return false;
    }
}

/**
 * A file a session names, opened in the editor beside the session's tab, at $line when the session pointed at one. Only
 * a file on this computer: the page asks for nothing else, and it is checked again here.
 */
async function openFile(p, line) {
    if (!isFileHere(p)) return vscode.window.showWarningMessage(`KeepPlain: ${typeof p === 'string' ? p : 'That file'} is not on this computer (any more).`);
    const at = Number.isInteger(line) && line > 0 ? new vscode.Range(line - 1, 0, line - 1, 0) : undefined;
    // vscode.open, not showTextDocument: a picture or a notebook opens in its own editor too.
    await vscode.commands.executeCommand('vscode.open', vscode.Uri.file(p), { viewColumn: vscode.ViewColumn.Beside, preview: true, ...(at ? { selection: at } : {}) });
}

class SessionPanels {
    constructor(context, host) {
        this.context = context;
        this.host = host;
        /** session id → panel */
        this.open = new Map();
        /** session id → the head's fields a way rests on, for a press of a button */
        this.heads = new Map();
        /** {at, list} of `keepplain status --json`'s agents, as this window read them */
        this.agents = null;
        /** the question to the program while it is out */
        this.asking = null;
        /** scheme → Promise<boolean>: an app opens its links here */
        this.handlers = new Map();
    }

    /** Whether this window read the agents' commands a short while ago. */
    fresh() {
        return Boolean(this.agents) && Date.now() - this.agents.at < AGENTS_FOR_MS;
    }

    /**
     * The agents' commands known at once, without asking the program: this window's last answer, else the one kept from
     * an earlier window, if every program it names is still there (an agent's update moves its program). Null if none.
     */
    agentsNow() {
        const list = this.agents?.list ?? this.context.globalState.get(AGENTS)?.list ?? null;
        if (!Array.isArray(list)) return null;
        const gone = list.some((a) => Array.isArray(a?.resume) && typeof a.resume[0] === 'string' && !existsSync(a.resume[0]));

        return gone ? null : list;
    }

    /**
     * The agents the program found, with their resume commands: `keepplain status --json`. It asks each agent's own
     * program for its plugins, which takes seconds (about ten on a computer with several agents), so the answer is kept
     * for a while, one question at a time, and also kept for the next window (agentsNow).
     */
    agentsFound() {
        if (this.fresh()) return Promise.resolve(this.agents.list);
        if (this.asking) return this.asking;
        const found = this.host.find();
        if (found.kind !== 'ready') return Promise.resolve(this.agentsNow() ?? []);
        this.asking = program.runJson(found.program, ['status'], { timeoutMs: 120_000 }).then(
            (r) => {
                const list = Array.isArray(r?.agents) ? r.agents.map((a) => ({ id: a?.id, resume: a?.resume ?? null })) : [];
                this.agents = { at: Date.now(), list };
                this.asking = null;
                this.context.globalState.update(AGENTS, { list });
                return list;
            },
            (e) => {
                this.asking = null;
                this.log(`keepplain status --json failed: ${e.message}`);
                return this.agentsNow() ?? [];
            },
        );

        return this.asking;
    }

    /** Before a session is opened (the Sessions view shown): its buttons then come with the session. */
    warm() {
        if (this.host.find().kind !== 'ready') return;
        this.agentsFound();
        for (const agent of Object.keys(APPS)) this.appsFor(agent);
    }

    /** The schemes of the agents' apps an app opens on this computer, for $agent's. */
    async appsFor(agent) {
        const known = APPS[agent];
        if (!known) return new Set();
        if (!this.handlers.has(known.scheme)) {
            this.handlers.set(
                known.scheme,
                handlerCheck(known.scheme).catch((e) => ({ ok: false, detail: e.message })).then((r) => {
                    this.log(`${known.scheme}: links: ${r.ok ? 'an app opens them' : 'no app opens them'} (${r.detail})`);
                    return r.ok;
                }),
            );
        }
        const here = await this.handlers.get(known.scheme);
        // Only a yes is kept: a no (the app not installed yet, the check slow at the editor's start) is asked again.
        if (!here) this.handlers.delete(known.scheme);

        return here ? new Set([known.scheme]) : new Set();
    }

    /**
     * How session $id goes on in its agent (resume.js), from its head as read last, this computer looked at now. agents:
     * the commands to use (null: not known yet); left out, the freshest known, asked for if none is.
     */
    async wayOf(id, agents) {
        const head = this.heads.get(id);
        if (!head) return null;
        const list = agents !== undefined ? agents : this.fresh() ? this.agents.list : (this.agentsNow() ?? (await this.agentsFound()));
        const apps = await this.appsFor(head.agent);

        return resumeWay(head, list, { apps, first: this.context.globalState.get(FIRST) ?? {} });
    }

    /** A line in the KeepPlain output channel (View → Output → KeepPlain). */
    log(line) {
        this.output ??= vscode.window.createOutputChannel('KeepPlain', { log: true });
        this.output.info(line);
    }

    /**
     * The head's buttons. With the agents' commands known (this window's, or kept from the last one), at once; then,
     * where those were not this window's own fresh answer, again once the program answered, if it changed anything.
     */
    async sendWay(id, panel) {
        const post = async (agents, from) => {
            const way = await this.wayOf(id, agents).catch((e) => {
                this.log(`session ${id}: its way could not be made: ${e.message}`);
                return null;
            });
            // What the buttons rest on, for when they are not what one expects: the session's head as the program gave
            // it, the agent's command, and the answer.
            const head = this.heads.get(id);
            const told = agents?.find((a) => a?.id === head?.agent);
            this.log(
                `session ${id} (${head?.agent}), agents ${from}: app_conversation ${JSON.stringify(head?.app_conversation ?? null)}, started_in ${JSON.stringify(head?.started_in ?? null)}, source_present ${JSON.stringify(head?.source_present ?? null)}, cwd ${JSON.stringify(head?.cwd ?? null)}; resume ${JSON.stringify(agents ? (told ? (told.resume ?? null) : 'agent not in status') : 'not read yet')} → ${way ? `app ${way.app ? way.app.url : 'none'}, terminal ${way.open ? 'yes' : way.pending ? 'pending' : 'no'}${way.why ? `, why: ${way.why}` : ''}` : 'no way'}`,
            );
            panel.webview.postMessage({ type: 'way', way });
            return way;
        };
        if (this.fresh()) return post(this.agents.list, 'read in this window');
        const asking = this.agentsFound();
        const known = this.agentsNow();
        const first = await post(known, known ? 'kept from before' : 'not read yet');
        const list = await asking;
        const again = await this.wayOf(id, list).catch(() => null);
        if (JSON.stringify(again) !== JSON.stringify(first)) await post(list, 'just read');
    }

    /** A press of Open in <app>, Continue in <agent> / In a terminal, or Copy command. */
    async resume(id, panel, where) {
        const way = await this.wayOf(id);
        const said = (ok, text) => panel.webview.postMessage({ type: 'resumed', ok, text });
        const keep = async (place) => {
            await this.context.globalState.update(FIRST, { ...(this.context.globalState.get(FIRST) ?? {}), [way.agent]: place });
            this.sendWay(id, panel);
        };
        if (where === 'copy') {
            if (!way?.line) return said(false, way?.why ?? 'There is no command for it.');
            await vscode.env.clipboard.writeText(way.line);
            return said(true, `Copied: ${way.line}`);
        }
        if (where === 'app') {
            if (!way?.app || !isAppLink(way.app.url)) return said(false, way?.why ?? 'It cannot be opened in the agent’s app.');
            const sent = await vscode.env.openExternal(vscode.Uri.parse(way.app.url, true));
            if (!sent) return said(false, `Could not hand it to the ${way.app.name} app.`);
            await keep('app');
            return said(true, `Sent to the ${way.app.name} app: it shows the conversation, or says why it cannot.`);
        }
        if (!way?.open) return said(false, way?.why ?? 'This session cannot go on from here.');
        const plan = terminalOptions(way, { unset: program.AGENT_VARIABLES });
        if (plan.error) return said(false, `Could not open a terminal: ${plan.error} Copy the command instead.`);
        const terminal = vscode.window.createTerminal(plan.options);
        terminal.show();
        await keep('terminal');
        return said(true, `A terminal opened in ${way.folder} with ${way.name}’s command. What it says stays in that terminal.`);
    }

    async show(id, { cursor = null, query = '' } = {}) {
        let panel = this.open.get(id);
        if (!panel) {
            panel = vscode.window.createWebviewPanel('keepplain.session', 'Session', vscode.ViewColumn.Active, {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'media')],
            });
            panel.iconPath = vscode.Uri.joinPath(this.context.extensionUri, 'media', 'icon.png');
            panel.webview.html = webviewHtml(panel.webview, this.context.extensionUri, { script: 'session.js', styles: ['session.css'], title: 'Session' });
            panel.onDidDispose(() => this.open.delete(id));
            panel.webview.onDidReceiveMessage((m) => this.onMessage(id, panel, m).catch((e) => panel.webview.postMessage({ type: 'error', message: e.message })));
            this.open.set(id, panel);
            panel.pending = { cursor, query };
        } else {
            panel.reveal();
            if (panel.ready) await this.load(id, panel, { cursor, query });
            else panel.pending = { cursor, query };
        }
    }

    async onMessage(id, panel, m) {
        if (m.type === 'ready') {
            panel.ready = true;
            return this.load(id, panel, panel.pending ?? {});
        }
        if (m.type === 'more') {
            const part = await this.host.request('sessions.turns', { id, ...(m.before !== undefined ? { before: m.before } : { cursor: m.cursor }), limit: PART });
            panel.webview.postMessage({ type: 'part', where: m.before !== undefined ? 'above' : 'below', part });
        }
        if (m.type === 'resume' && ['app', 'terminal', 'copy'].includes(m.where)) return this.resume(id, panel, m.where);
        if (m.type === 'files' && Array.isArray(m.paths)) {
            const files = Object.fromEntries(m.paths.slice(0, 500).filter((p) => typeof p === 'string').map((p) => [p, isFileHere(p)]));
            return panel.webview.postMessage({ type: 'files', files });
        }
        if (m.type === 'openFile') return openFile(m.path, m.line);
    }

    async load(id, panel, { cursor, query }) {
        const info = await this.host.request('sessions.get', { id });
        const s = info.session;
        // What its way back into the agent rests on, kept for a press of a button: the press does not wait behind the
        // turns being read.
        const { agent, cwd, started_by, source_present, app_conversation, started_in } = s;
        this.heads.set(s.id, { id: s.id, agent, cwd, started_by, source_present, app_conversation, started_in });
        if (this.heads.size > 50) this.heads.delete(this.heads.keys().next().value);
        panel.title = gist(s.title || s.first_prompt_title || 'Session', 40);
        // A few turns above the one asked for, so it does not open on the very first line of the tab.
        const from = Number.isInteger(cursor) ? Math.max(0, cursor - 2) : 0;
        const part = await this.host.request('sessions.turns', { id, cursor: from, limit: PART });
        panel.webview.postMessage({
            type: 'session',
            info: {
                id: s.id,
                title: s.title || s.first_prompt_title || 'Untitled session',
                agent: agentName(s.agent, s.agent_name),
                project: s.project?.name ?? null,
                // Where its relative paths start (a Codex patch names files from it).
                cwd: typeof s.cwd === 'string' ? s.cwd : null,
                started_at: s.started_at,
                prompts: info.stats?.prompts ?? 0,
                total: info.total,
                promptCursors: info.prompts.filter((p) => p.kind === 'prompt').map((p) => p.cursor),
                messageCursors: info.prompts.filter((p) => p.kind === 'message').map((p) => p.cursor),
                subagents: info.subagents && (info.subagents.subagents.length || info.subagents.workflows.length) ? info.subagents : null,
            },
            part,
            target: Number.isInteger(cursor) ? cursor : null,
            query: query ?? '',
        });
        // The buttons come after the turns: the agents' commands may take a while to be read the first time.
        this.sendWay(s.id, panel);
    }
}

module.exports = { SessionPanels };

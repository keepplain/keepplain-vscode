// "Which session wrote this line?": blame.file then blame.edits for the open file (the program's two steps, the same
// the KeepPlain app's Blame screen and `keepplain blame` take), kept per file until it is saved again. The current
// line gets a quiet note at its end when an agent's edit is behind it; the command opens that session at the edit.
'use strict';

const vscode = require('vscode');
const { agentName, ago, gist, noneWords } = require('./format');

/** The site the program asked in team blame (blame.edits team.site): the only one whose pages are opened from here. */
let knownSite = null;

/** A file's answer: {lines: Map(n → LineEdit), edits, commits, error?} for the version of the file on the disk. */
class BlameCache {
    constructor(host) {
        this.host = host;
        this.files = new Map();
    }

    async get(document) {
        const key = document.uri.toString();
        const hit = this.files.get(key);
        if (hit && hit.version === document.version) return hit.answer;
        const answer = this.ask(document.uri.fsPath);
        this.files.set(key, { version: document.version, answer });

        return answer;
    }

    async ask(file) {
        try {
            const first = await this.host.request('blame.file', { file }, { timeoutMs: 60_000 });
            const second = await this.host.request('blame.edits', { ticket: first.ticket }, { timeoutMs: 60_000 });
            const commitOf = new Map(first.lines.map((l) => [l.n, l.commit]));
            if (second.team?.site) knownSite = second.team.site;
            return { lines: new Map(second.lines.map((l) => [l.n, l])), edits: second.edits ?? {}, commits: second.commits ?? {}, commitOf, indexing: second.indexing, team: second.team ?? null };
        } catch (e) {
            // -32006: not in git, binary, not found…; -32005: no index yet; no program: nothing to say on the line.
            return { error: e.message, code: e.code, why: e.data?.why ?? null };
        }
    }

    forget(document) {
        this.files.delete(document.uri.toString());
    }
}

/** What is behind line n (1-based): {edit, words} for an agent's edit, else {why, commitSessions}. */
function behind(answer, n) {
    if (!answer || answer.error) return null;
    const line = answer.lines.get(n);
    if (!line) return null;
    if (line.edit && answer.edits[line.edit]) return { edit: answer.edits[line.edit], match: line.match };
    const sha = answer.commitOf.get(n);
    const commit = answer.commits[sha];
    // Team blame: the site's session behind the commit (a teammate's, or the person's own from another computer), one
    // they read (team) or may only see (closed). Its words come from the network: drawn as text only.
    const team = line.none === 'team_session' ? (commit?.team?.[0] ? { ...commit.team[0], closed: false } : commit?.closed?.[0] ? { ...commit.closed[0], closed: true } : null) : null;

    return { why: line.none ?? null, commitSessions: commit?.sessions ?? [], team, site: answer.team?.site ?? null };
}

/** Whose the site's session is, as said. */
const teamWho = (t) => (t.mine ? 'You, on another computer' : (t.author ?? 'A teammate'));

function teamLabel(t) {
    return `${teamWho(t)} · ${agentName(t.agent)} · ${t.closed ? 'a session you may not read' : gist(t.title || 'Untitled session', 60)}`;
}

/** A page of the site from the answer, or null: the same origin the program asked (answer.team.site), a session's page. */
function sitePage(url, site) {
    try {
        const u = new URL(url);
        return site && u.origin === new URL(site).origin && /^\/b\/[^/]+$/.test(u.pathname) && !u.username && !u.password ? u.href : null;
    } catch {
        return null;
    }
}

function hoverForTeam(t, site) {
    const md = new vscode.MarkdownString('', true);
    md.isTrusted = { enabledCommands: ['keepplain.openSitePage'] };
    md.appendMarkdown('**');
    md.appendText(teamWho(t));
    md.appendMarkdown('** · ');
    md.appendText(agentName(t.agent));
    md.appendMarkdown('\n\n');
    if (t.closed) md.appendText('This commit came from a teammate’s session. The team’s settings let you see that it is there, not read it.');
    else {
        md.appendMarkdown('Session: ');
        md.appendText(gist(t.title || 'Untitled session', 120));
        md.appendMarkdown('\n\n');
        md.appendText('Its turns are on the site, not on this computer: which of its edits wrote this line is not known here.');
    }
    const page = sitePage(t.url, site);
    if (page) {
        const args = encodeURIComponent(JSON.stringify([page]));
        md.appendMarkdown(`\n\n[Open on ${new URL(page).host}](command:keepplain.openSitePage?${args})`);
    }

    return md;
}

function editLabel(edit) {
    const said = edit.request?.text ?? edit.title ?? '';
    return `${agentName(edit.agent)} · ${gist(said, 60)} · ${ago(edit.at)}`;
}

function hoverFor(edit, match) {
    const md = new vscode.MarkdownString('', true);
    md.isTrusted = { enabledCommands: ['keepplain.openSession'] };
    md.appendMarkdown(`**${agentName(edit.agent)}** wrote this line ${ago(edit.at)}${match && match !== 'text' ? ` *(${match === 'script' ? 'by a command, not checked' : 'likely, not checked'})*` : ''}\n\n`);
    if (edit.request?.text) {
        md.appendMarkdown(`${edit.request.from === 'session' ? 'Asked by another session' : 'Asked'}${edit.request.prompt && edit.prompts ? ` (prompt ${edit.request.prompt} of ${edit.prompts})` : ''}:\n\n`);
        md.appendText(gist(edit.request.text, 400));
        md.appendMarkdown('\n\n');
    }
    if (edit.title && edit.title !== edit.request?.text) {
        md.appendMarkdown('Session: ');
        md.appendText(gist(edit.title, 120));
        md.appendMarkdown('\n\n');
    }
    const args = encodeURIComponent(JSON.stringify([edit.session, { cursor: edit.cursor }]));
    md.appendMarkdown(`[Open the session at this edit](command:keepplain.openSession?${args})`);

    return md;
}

class BlameLine {
    constructor(context, host, openSession) {
        this.host = host;
        this.openSession = openSession;
        this.cache = new BlameCache(host);
        this.type = vscode.window.createTextEditorDecorationType({
            after: { color: new vscode.ThemeColor('editorCodeLens.foreground'), margin: '0 0 0 3em', fontStyle: 'normal' },
            rangeBehavior: vscode.DecorationRangeBehavior.ClosedOpen,
        });
        this.timer = null;
        context.subscriptions.push(
            this.type,
            vscode.window.onDidChangeTextEditorSelection((e) => this.later(e.textEditor)),
            vscode.window.onDidChangeActiveTextEditor((e) => this.later(e)),
            vscode.workspace.onDidSaveTextDocument((d) => {
                this.cache.forget(d);
                this.later(vscode.window.activeTextEditor);
            }),
            vscode.workspace.onDidChangeTextDocument((e) => {
                const ed = vscode.window.activeTextEditor;
                if (ed && e.document === ed.document) ed.setDecorations(this.type, []);
            }),
            host.notified.event(({ method }) => {
                if (method === 'index.finished') {
                    this.cache.files.clear();
                    this.later(vscode.window.activeTextEditor);
                }
            }),
        );
        this.later(vscode.window.activeTextEditor);
    }

    later(editor) {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.show(editor).catch(() => {}), 250);
    }

    async show(editor) {
        if (!editor) return;
        editor.setDecorations(this.type, []);
        const doc = editor.document;
        if (doc.uri.scheme !== 'file' || doc.isDirty || doc.isUntitled) return;
        if (!vscode.workspace.getConfiguration('keepplain').get('blame.currentLine')) return;
        if (this.host.find().kind !== 'ready') return;
        const n = editor.selection.active.line + 1;
        const found = behind(await this.cache.get(doc), n);
        if (!(found?.edit || found?.team) || vscode.window.activeTextEditor !== editor || editor.selection.active.line + 1 !== n || doc.isDirty) return;
        const end = doc.lineAt(n - 1).range.end;
        const [hoverMessage, contentText] = found.edit ? [hoverFor(found.edit, found.match), editLabel(found.edit)] : [hoverForTeam(found.team, found.site), teamLabel(found.team)];
        editor.setDecorations(this.type, [{ range: new vscode.Range(end, end), hoverMessage, renderOptions: { after: { contentText } } }]);
    }

    /** The command: the session behind the current line, opened at its edit, or why there is none. */
    async command() {
        const editor = vscode.window.activeTextEditor;
        if (!editor || editor.document.uri.scheme !== 'file') return vscode.window.showInformationMessage('KeepPlain: open a file to see the session behind a line.');
        if (editor.document.isDirty) return vscode.window.showInformationMessage('KeepPlain: save the file first: blame reads it from the disk.');
        if (this.host.find().kind !== 'ready') return vscode.commands.executeCommand('workbench.view.extension.keepplain');
        const n = editor.selection.active.line + 1;
        const answer = await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: 'KeepPlain: blame' }, () => this.cache.get(editor.document));
        if (answer?.error) return vscode.window.showInformationMessage(`KeepPlain: ${answer.error}`);
        const found = behind(answer, n);
        if (found?.edit) return this.openSession(found.edit.session, { cursor: found.edit.cursor });
        if (found?.team) {
            const page = sitePage(found.team.url, found.site);
            const open = page ? `Open on ${new URL(page).host}` : null;
            const pick = await vscode.window.showInformationMessage(`KeepPlain, line ${n}: ${teamLabel(found.team)}.`, ...(open ? [open] : []));
            if (pick && pick === open) openSitePage(page, found.site);
            return;
        }
        const sessions = found?.commitSessions ?? [];
        const words = noneWords(found?.why);
        if (!sessions.length) return vscode.window.showInformationMessage(`KeepPlain, line ${n}: ${words}`);
        const open = `Open ${agentName(sessions[0].agent)} session`;
        const pick = await vscode.window.showInformationMessage(`KeepPlain, line ${n}: ${words} Its commit came from a session: ${gist(sessions[0].title, 80)}`, open);
        if (pick === open) this.openSession(sessions[0].id, { cursor: sessions[0].cursor });
    }

    dispose() {
        clearTimeout(this.timer);
    }
}

/** Opens a session's page of the site in the browser, only when it is one (the program's site, /b/…). */
function openSitePage(url, site) {
    // Only the site the program named in a blame's answer: the command can be called with any address.
    const page = sitePage(url, site ?? knownSite);
    return page ? vscode.env.openExternal(vscode.Uri.parse(page, true)) : false;
}

module.exports = { BlameLine, behind, editLabel, teamLabel, sitePage, openSitePage };

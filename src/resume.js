// A session continued in its own agent, as the KeepPlain app does it (keepplain-desktop src/main/resume.mjs, the same
// rules): its conversation in the agent's own app, a terminal in the session's folder running the agent's resume
// command, or that command to copy. Here the terminal is the editor's own (the integrated terminal), not a new window.
//
// The command is the program's: `keepplain status --json`, agents[].resume, an argv with '{session}' in place of the
// session's id; taken only as the app takes it (toldCommand). Nothing goes through a shell line built of the session's
// words: the id is a UUID or nothing, the folder is the terminal's cwd, the program is the absolute path the program
// gave, its arguments [A-Za-z0-9-]. On Windows the terminal runs Windows PowerShell with the line Copy command gives
// (each value a PowerShell literal string), as the app's terminal does; elsewhere it runs the agent's program directly
// with its arguments, no shell between.
'use strict';

const { execFile } = require('node:child_process');
const { existsSync, statSync } = require('node:fs');
const { homedir } = require('node:os');
const { join, win32 } = require('node:path');

/** The agents with a confirmed way back into a session (the app's RESUME: Claude Code, Codex, Pi). */
const RESUME = { 'claude-code': { name: 'Claude Code' }, codex: { name: 'Codex' }, pi: { name: 'Pi' } };

/** These agents name their sessions by a UUID; anything else never reaches a command. */
const SESSION_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A conversation of the Claude app: local_ and a UUID. */
const CLAUDE_CONVERSATION = /^local_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A path from the root: C:\…, \\server\…, or /…. */
const ABSOLUTE = /^(?:[A-Za-z]:[\\/]|\\\\[^\\]|\/)/;

/** PowerShell's literal string: each quote doubled, the typographic ones too (PowerShell reads them as quotes). */
const psQuote = (text) => `'${text.replace(/['\u2018\u2019\u201A\u201B]/g, '$&$&')}'`;
/** A POSIX shell's literal string. */
const shQuote = (text) => `'${text.replace(/'/g, `'\\''`)}'`;

/** The line for a terminal of one's own: into the folder, then the agent by its path. */
function commandLine({ folder, program, args }, platform = process.platform) {
    if (platform === 'win32') return `Set-Location -LiteralPath ${psQuote(folder)}; & ${psQuote(program)} ${args.join(' ')}`;

    return `cd ${shQuote(folder)} && ${shQuote(program)} ${args.join(' ')}`;
}

/**
 * The agents' own apps and the link that opens a session's conversation there, only where the app confirmed it: the
 * Claude app's claude://claude.ai/epitaxy/<local_…> for a Claude Code session it ran (sessions.get app_conversation);
 * the Codex app's codex://threads/<uuid> for a thread begun in the app (started_in "app"). scheme: the protocol the
 * system must have an app for; bundle: the app's name on macOS.
 */
const APPS = {
    'claude-code': { name: 'Claude', scheme: 'claude', bundle: 'Claude.app', link: (s) => (typeof s.app_conversation === 'string' && CLAUDE_CONVERSATION.test(s.app_conversation) ? `claude://claude.ai/epitaxy/${s.app_conversation}` : null) },
    codex: { name: 'Codex', scheme: 'codex', bundle: 'Codex.app', link: (s) => (s.started_in === 'app' && SESSION_UUID.test(s.id) ? `codex://threads/${s.id}` : null) },
};

/** Whether $url is one APPS makes, and nothing else: the only links opened for this. */
function isAppLink(url) {
    if (typeof url !== 'string') return false;
    const local = /^claude:\/\/claude\.ai\/epitaxy\/(local_[^/?#]+)$/.exec(url);
    if (local) return CLAUDE_CONVERSATION.test(local[1]);
    const thread = /^codex:\/\/threads\/([^/?#]+)$/.exec(url);

    return Boolean(thread) && SESSION_UUID.test(thread[1]);
}

/**
 * The program's command for a session (agents[].resume): the program by its full path, then arguments of [A-Za-z0-9-]
 * only, the id's place exactly once. {program, args} with the id put in; false where the program says there is none;
 * null otherwise (it does not know, or said something this does not take).
 */
function toldCommand(resume, id) {
    if (resume === false) return false;
    if (!Array.isArray(resume) || resume.length < 2 || !SESSION_UUID.test(String(id))) return null;
    const [program, ...rest] = resume;
    if (typeof program !== 'string' || !ABSOLUTE.test(program)) return null;
    if (rest.filter((a) => a === '{session}').length !== 1) return null;
    if (!rest.every((a) => a === '{session}' || (typeof a === 'string' && /^[A-Za-z0-9-]+$/.test(a)))) return null;

    return { program, args: rest.map((a) => (a === '{session}' ? id : a)) };
}

const isDirectory = (p) => {
    try {
        return statSync(p).isDirectory();
    } catch {
        return false;
    }
};

/**
 * How this session can go on (the app's resumeWay), from its head (sessions.get's session), the agents the program
 * found (status --json: agents, each {id, resume}; null while they are being read, and then pending: true and no
 * terminal yet), what is on this computer (isDir; apps: the schemes an app opens) and
 * where the person went on last with this agent (first: {agent: 'app' | 'terminal'}). Null when there is nothing to
 * speak of (an agent with no way, an id that is not a UUID): no button and no words. Else
 * {agent, name, folder, program, args, line, open, why, app: {name, url} | null, first: 'app' | 'terminal'}.
 */
function resumeWay(session, agents = [], { isDir = isDirectory, platform = process.platform, apps = new Set(), first = {} } = {}) {
    const way = RESUME[session?.agent];
    if (!way || typeof session.id !== 'string' || !SESSION_UUID.test(session.id)) return null;
    const base = { agent: session.agent, name: way.name, folder: null, program: null, args: [], line: null, open: false, why: null };
    const terminal = (() => {
        const no = (why, app = true) => ({ ...base, why, app });
        // A Codex subagent is a thread of its own, but its parent thread runs it.
        if (session.started_by?.kind === 'subagent') return no('It is a subagent’s session: it goes on only within the session that started it.', false);
        if (session.source_present === false) return no(`Its file is no longer on this computer (${way.name} removed it), so it cannot go on.`, false);
        const folder = typeof session.cwd === 'string' && ABSOLUTE.test(session.cwd) ? session.cwd : null;
        if (!folder) return no('KeepPlain does not know which folder it ran in, so it cannot go on from here.');
        if (!isDir(folder)) return no(`Its folder is no longer on this computer: ${folder}`);
        // The agents' commands not read yet (status --json takes seconds): the app's button can be shown already.
        if (agents === null) return { ...base, folder, pending: true, app: true };
        const found = agents.find((a) => a?.id === session.agent);
        const told = toldCommand(found?.resume, session.id);
        if (told === false) return no(`No program of ${way.name} on this computer can continue it in a terminal.`);
        if (!told) return no('KeepPlain does not know how to continue it in a terminal on this computer.');

        return { ...base, folder, program: told.program, args: told.args, line: commandLine({ folder, program: told.program, args: told.args }, platform), open: true, app: true };
    })();
    const known = APPS[session.agent];
    const url = known && terminal.app ? known.link(session) : null;
    const app = url && apps.has(known.scheme) ? { name: known.name, url } : null;
    const place = app && (terminal.open || terminal.pending) ?(first[session.agent] === 'terminal' ? 'terminal' : 'app') : app ? 'app' : 'terminal';

    return { ...terminal, why: app ? null : terminal.why, app, first: place };
}

/** Where Windows keeps Windows PowerShell: by its full path. */
const systemRoot = (env) => env.SystemRoot || env.windir || 'C:\\Windows';
const powershell = (env) => win32.join(systemRoot(env), 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

/**
 * Windows' own answer to "which app opens $scheme: links": AssocQueryString with ASSOCF_IS_PROTOCOL (0x1000) and
 * ASSOCSTR_FRIENDLYAPPNAME (4), the lookup the shell makes when a link is opened, and the one behind Electron's
 * app.getApplicationNameForProtocol in the KeepPlain app. Not HKCR\<scheme>: an app installed as a package (MSIX, as the
 * Claude app is) declares its links in its manifest, and HKCR has no key for them outside the package's own processes.
 * Prints the app's name, or nothing (0x80070483: no app).
 */
const assocScript = (scheme) =>
    [
        "$ErrorActionPreference = 'Stop'",
        `Add-Type -Namespace KP -Name Assoc -MemberDefinition '[DllImport("shlwapi.dll", CharSet = CharSet.Unicode)] public static extern int AssocQueryStringW(int flags, int str, string assoc, string extra, System.Text.StringBuilder outBuf, ref int outLen);'`,
        '$n = 2048; $b = New-Object System.Text.StringBuilder 2048',
        `$hr = [KP.Assoc]::AssocQueryStringW(0x1000, 4, '${scheme}', $null, $b, [ref]$n)`,
        "if ($hr -eq 0) { $b.ToString() } else { 'none {0:X8}' -f $hr }",
    ].join('\n');

/**
 * Whether an app opens $scheme: links on this computer (the agent's app is installed). Only read, never changed:
 *   - Windows: Windows' association for the protocol (assocScript), as the system finds the app for the link;
 *   - macOS: the app in /Applications or ~/Applications (not run: no Mac here);
 *   - Linux: xdg-mime's default handler for x-scheme-handler/<scheme> (not run).
 */
function hasHandler(scheme, options) {
    return handlerCheck(scheme, options).then((r) => r.ok);
}

/** hasHandler with what was asked and what came back, for the log: {ok, detail}. */
function handlerCheck(scheme, { platform = process.platform, env = process.env } = {}) {
    if (!/^[a-z]+$/.test(scheme)) return Promise.resolve({ ok: false, detail: 'not a scheme' });
    // Windows PowerShell compiles the call to shlwapi first, which takes a second or more on a busy start.
    const run = (file, args, said, seconds) =>
        new Promise((done) =>
            execFile(file, args, { timeout: seconds * 1000, windowsHide: true }, (e, out, err) => {
                if (e) done({ ok: false, detail: `${said}: ${e.killed ? `no answer in ${seconds} s` : `code ${e.code ?? '?'}`}${String(err || e.message).trim() ? ` (${String(err || e.message).trim().split('\n')[0]})` : ''}` });
                else done({ ok: true, out: String(out).trim(), detail: `${said}: ${String(out).trim().split('\n').at(-1).trim()}` });
            }),
        );
    if (platform === 'win32') {
        const script = Buffer.from(assocScript(scheme), 'utf16le').toString('base64');
        return run(powershell(env), ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', script], `Windows' association for ${scheme}`, 20).then((r) => ({
            ok: r.ok && r.out !== '' && !/^none /.test(r.out),
            detail: r.detail,
        }));
    }
    if (platform === 'darwin') {
        const bundle = Object.values(APPS).find((a) => a.scheme === scheme)?.bundle;
        const found = bundle ? [join('/Applications', bundle), join(homedir(), 'Applications', bundle)].find((p) => existsSync(p)) : null;
        return Promise.resolve({ ok: Boolean(found), detail: found ?? `no ${bundle} in /Applications or ~/Applications` });
    }

    return run('xdg-mime', ['query', 'default', `x-scheme-handler/${scheme}`], `xdg-mime query default x-scheme-handler/${scheme}`, 5).then((r) => ({ ok: r.ok && Boolean(r.out), detail: r.detail }));
}

/**
 * The integrated terminal's options for a way that can open: {options} for vscode.window.createTerminal, or {error}.
 * Windows: Windows PowerShell, -NoExit, running the copied line, so the terminal stays in the session's folder when the
 * agent ends, as in the app's terminal window. Elsewhere: the agent's program itself with its arguments.
 */
function terminalOptions(way, { platform = process.platform, env = process.env, unset = [] } = {}) {
    const { program, args, folder } = way ?? {};
    if (!program || !ABSOLUTE.test(program) || !folder || !ABSOLUTE.test(folder)) return { error: 'Nothing to start.' };
    if (!args.every((a) => /^[A-Za-z0-9-]+$/.test(a))) return { error: 'That is not a session’s id.' };
    const name = `${way.name} · resumed`;
    // Variables an agent sets for the commands it runs: not passed on, so the agent does not take itself for a child.
    const clean = Object.fromEntries(unset.map((k) => [k, null]));
    if (platform === 'win32') {
        if (!/\.(exe|com|cmd|bat)$/i.test(program)) return { error: `Cannot start ${program}: not a program Windows starts.` };
        return { options: { name, cwd: folder, shellPath: powershell(env), shellArgs: ['-NoLogo', '-NoExit', '-Command', commandLine(way, 'win32')], env: clean } };
    }

    return { options: { name, cwd: folder, shellPath: program, shellArgs: args, env: clean } };
}

module.exports = { RESUME, SESSION_UUID, APPS, isAppLink, toldCommand, commandLine, resumeWay, hasHandler, handlerCheck, terminalOptions };

// The plan's usage limits in the status bar, and a small page of them on a click. The figures are the KeepPlain
// program's: `keepplain limits status --json` (Claude Code, from what its recording kept) and `--agent=codex` (Codex,
// from its own session files), the same commands the KeepPlain app's Plan limits screen runs. `serve` has no method
// for them yet (docs/design.md, section 3): when it has, read() asks it instead.
//
// Claude Code's limits are recorded only once recording is on. The page offers it, says what it changes, and on the
// person's click runs the program's own `keepplain limits install` (as the app's "Start recording" does); "Turn off"
// runs `keepplain limits uninstall`. The extension writes nothing of Claude Code's itself: it only reads Claude Code's
// settings.json to say, before the click, what is in it now and what will change.
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vscode = require('vscode');
const program = require('./program');
const { agentName, ago, pickAgent, planName, statusText, windowNow } = require('./format');
const { webviewHtml } = require('./webview');

const EVERY_MS = 60_000;
const HIDE_OFFER = 'keepplain.limits.claudeOfferHidden';

/** Claude Code's folder, as the program takes it (limits/cli.mjs claudeDir): CLAUDE_CONFIG_DIR, else ~/.claude. */
const claudeDir = (env = process.env) => env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
/** The program's limits folder (limits/samples.mjs limitsDir). */
const limitsDir = (env = process.env) => path.join(env.KEEPPLAIN_HOME || path.join(os.homedir(), '.keepplain'), 'limits');
const slash = (p) => p.replace(/\\/g, '/');

/** What Claude Code's settings.json holds now, read only: {path, exists, parses, statusLine}. */
function claudeSettings(env = process.env) {
    const file = path.join(claudeDir(env), 'settings.json');
    let text = null;
    try {
        text = fs.readFileSync(file, 'utf8');
    } catch {
        return { path: file, exists: false, parses: true, statusLine: null };
    }
    try {
        const json = JSON.parse(text);
        return { path: file, exists: true, parses: Boolean(json) && typeof json === 'object' && !Array.isArray(json), statusLine: json?.statusLine ?? null };
    } catch {
        return { path: file, exists: true, parses: false, statusLine: null };
    }
}

/**
 * Where Claude Code's recording stands: 'absent' (no Claude Code folder here), 'unreadable' (its settings.json is not
 * JSON), 'off', 'unhooked' (on, but the status line is not KeepPlain's any more: changed by hand), 'waiting' (on, no
 * reading yet) or 'on'.
 */
function claudeState(status, settings, present) {
    if (!status || status.error) return status?.error ? 'error' : 'absent';
    if (status.installed && status.statusLine === false) return 'unhooked';
    if (status.installed) return status.samples ? 'on' : 'waiting';
    if (!present) return 'absent';

    return settings.parses ? 'off' : 'unreadable';
}

/** What `limits install` will do, in its own steps (limits/cli.mjs install), for the settings.json there is now. */
function installWords(settings, exe, env = process.env) {
    const dir = limitsDir(env);
    const mine = settings.statusLine && typeof settings.statusLine === 'object' ? settings.statusLine : null;
    const command = `"${slash(exe)}" limits record`;
    const extra = mine ? Object.keys(mine).filter((k) => k !== 'type' && k !== 'command') : [];
    return {
        settings: settings.path,
        command,
        current: mine?.command ?? null,
        steps: [
            mine
                ? `In ${settings.path}, "statusLine" gets "type": "command" and the command \`${command}\`${extra.length ? `; its other fields (${extra.join(', ')}) stay` : ''}.`
                : settings.exists
                  ? `In ${settings.path}, a "statusLine" entry is added: "type": "command" and the command \`${command}\`.`
                  : `${settings.path} is not there yet: it is made, with only a "statusLine" entry: "type": "command" and the command \`${command}\`.`,
            settings.exists ? `Nothing else in that file changes, nor its indent and line endings. A copy of the file as it is now is kept in ${path.join(dir, 'settings.json.bak')}.` : null,
            mine
                ? `Your status line now, \`${mine.command ?? ''}\`, is kept in ${path.join(dir, 'chain.json')}. After each reading KeepPlain runs it with the same input, so Claude Code's status line goes on showing what it shows now.`
                : 'You have no status line now: Claude Code\'s status line will show the two windows, like "5h 34% · week 61%".',
            `After every answer Claude Code gives its status line the percent used of the five-hour and weekly windows. KeepPlain keeps them, with when each window resets, the session's first 8 characters, the model and Claude Code's version, in ${path.join(dir, 'samples.jsonl')}. Nothing is sent anywhere.`,
            `A mark that recording is on, ${path.join(dir, 'enabled')}: the KeepPlain plugin, where the Claude app has it, records there too from its next session (the Claude app runs no status line).`,
        ].filter(Boolean),
        short: 'Turn off (it runs `keepplain limits uninstall`) puts the status line you had back as it was, or takes the entry away if you had none. The readings stay.',
        off: 'Turn off runs `keepplain limits uninstall`: the status line you had comes back as it was (with none, the entry goes, and the file too if KeepPlain made it and nothing else came into it), and the kept copy of it is removed. The readings stay. If you change the status line by hand in between, turning off leaves the file as it is.',
    };
}

class Limits {
    constructor(context, host) {
        this.context = context;
        this.host = host;
        this.item = vscode.window.createStatusBarItem('keepplain.limits', vscode.StatusBarAlignment.Right, 100);
        this.item.name = 'KeepPlain: Plan Usage Limits';
        this.item.command = 'keepplain.showLimits';
        this.statuses = {};
        this.claude = { state: 'absent', settings: null, words: null };
        this.busy = null;
        this.problem = null;
        this.panel = null;
        this.timer = setInterval(() => {
            if (vscode.window.state.focused) this.refresh();
        }, EVERY_MS);
        this.refresh();
    }

    /** Both agents' `limits status`, or {} when the program is not here. */
    async read() {
        const found = this.host.find();
        if (found.kind !== 'ready') return {};
        const out = {};
        for (const [agent, args] of [['claude', ['limits', 'status']], ['codex', ['limits', 'status', '--agent=codex']]]) {
            try {
                out[agent] = await program.runJson(found.program, args);
            } catch (e) {
                out[agent] = { error: e.message };
            }
        }

        return out;
    }

    async refresh() {
        const config = vscode.workspace.getConfiguration('keepplain');
        this.statuses = await this.read();
        const found = this.host.find();
        if (found.kind === 'ready') {
            const settings = claudeSettings();
            const present = fs.existsSync(claudeDir());
            const state = claudeState(this.statuses.claude, settings, present);
            this.claude = { state, settings, words: ['off', 'unhooked'].includes(state) ? installWords(settings, found.program) : null };
        }
        if (this.panel) this.panel.webview.postMessage({ type: 'limits', ...this.page() });
        if (!config.get('limits.statusBar') || !Object.keys(this.statuses).length) {
            this.item.hide();
            return;
        }
        const setting = config.get('limits.agent');
        const offer = ['off', 'unhooked'].includes(this.claude.state) && !this.context.globalState.get(HIDE_OFFER);
        this.item.backgroundColor = undefined;
        if (setting !== 'codex' && (offer || this.claude.state === 'waiting')) {
            // Claude Code is here and not measured yet: the bar says so rather than show nothing.
            this.item.text = this.claude.state === 'waiting' ? '$(pulse) Claude: waiting for a reading' : '$(pulse) Claude limits: turn on';
        } else {
            const agent = pickAgent(this.statuses, setting);
            if (!agent) this.item.text = '$(pulse) Limits';
            else {
                const { text, level } = statusText(agent, this.statuses[agent]);
                this.item.text = `$(pulse) ${text}`;
                this.item.backgroundColor = level === 'bad' ? new vscode.ThemeColor('statusBarItem.errorBackground') : level === 'warn' ? new vscode.ThemeColor('statusBarItem.warningBackground') : undefined;
            }
        }
        this.item.tooltip = this.tooltip();
        this.item.show();
    }

    /** Each agent as the page and the tooltip show it. */
    view() {
        const now = Date.now();
        return ['claude', 'codex'].map((agent) => {
            const s = this.statuses[agent] ?? {};
            const name = agentName(agent);
            if (s.error) return { agent, name, note: s.error };
            const windows = [['Five hours', windowNow(s.fiveHour, now)], ['This week', windowNow(s.week, now)]];
            const none = !s.fiveHour && !s.week;
            let note = null;
            if (agent === 'claude') {
                const state = this.claude.state;
                if (state === 'absent') note = 'Claude Code is not on this computer.';
                else if (state === 'off') note = 'Not recorded on this computer yet.';
                else if (state === 'unreadable') note = `Claude Code's settings file, ${this.claude.settings.path}, does not read as JSON. KeepPlain does not offer to change it: the program would write it anew with only the status line. Fix the file, then read again.`;
                else if (state === 'unhooked') note = "Recording is on, but Claude Code's status line is no longer KeepPlain's: it was changed since. Turn recording on again to read the limits.";
                else if (state === 'waiting') note = "Recording is on. Waiting for Claude Code's next answer: its status line gives the first reading. Claude Code runs the status line in the terminal; the Claude app runs none.";
            } else if (none) note = 'No Codex session of the last four weeks says its limits.';
            return { agent, name, plan: planName(agent, s.plan), last: s.last ? ago(s.last, now) : null, windows: none ? [] : windows, note };
        });
    }

    /** The page's data: the agents, and Claude Code's offer or its "turn off". */
    page() {
        const st = this.claude.state;
        return {
            agents: this.view(),
            offer: ['off', 'unhooked'].includes(st) ? this.claude.words : null,
            recording: ['on', 'waiting'].includes(st) ? { off: installWords(this.claude.settings ?? claudeSettings(), this.host.find().program ?? 'keepplain').short } : null,
            busy: this.busy,
            problem: this.problem,
        };
    }

    tooltip() {
        const md = new vscode.MarkdownString('', true);
        md.isTrusted = false;
        for (const a of this.view()) {
            md.appendMarkdown(`**${a.name}**${a.plan ? ` · ${a.plan}` : ''}${a.last ? ` · read ${a.last}` : ''}\n\n`);
            if (a.note) md.appendText(`${a.note}${a.agent === 'claude' && ['off', 'unhooked'].includes(this.claude.state) ? ' Click to turn recording on.' : ''}\n\n`);
            for (const [label, w] of a.windows ?? []) {
                md.appendMarkdown(!w ? `${label}: —\n\n` : w.reset ? `${label}: reset since the last reading\n\n` : `${label}: **${w.percent}%** used${w.resets ? `, resets ${w.resets}` : ''}\n\n`);
            }
        }
        md.appendMarkdown('Read on this computer by the KeepPlain program. Click for details.');

        return md;
    }

    /** `keepplain limits install` or `uninstall`, on the person's click on the page. */
    async run(what) {
        const found = this.host.find();
        if (found.kind !== 'ready' || this.busy) return;
        this.busy = what;
        this.problem = null;
        this.panel?.webview.postMessage({ type: 'limits', ...this.page() });
        try {
            await program.runJson(found.program, ['limits', what]);
            if (what === 'install') await this.context.globalState.update(HIDE_OFFER, undefined);
        } catch (e) {
            this.problem = `keepplain limits ${what} did not finish: ${e.message}`;
        }
        this.busy = null;
        await this.refresh();
    }

    async show() {
        await this.refresh();
        if (this.panel) return this.panel.reveal();
        this.panel = vscode.window.createWebviewPanel('keepplain.limits', 'Plan Usage Limits', vscode.ViewColumn.Active, { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'media')] });
        this.panel.iconPath = vscode.Uri.joinPath(this.context.extensionUri, 'media', 'icon.png');
        this.panel.webview.html = webviewHtml(this.panel.webview, this.context.extensionUri, { script: 'limits.js', styles: ['limits.css'], title: 'Plan usage limits' });
        this.panel.webview.onDidReceiveMessage(async (m) => {
            if (m.type === 'ready') this.panel?.webview.postMessage({ type: 'limits', ...this.page() });
            if (m.type === 'refresh') this.refresh();
            if (m.type === 'install' || m.type === 'uninstall') this.run(m.type);
            if (m.type === 'hide') {
                await this.context.globalState.update(HIDE_OFFER, true);
                this.refresh();
            }
        });
        this.panel.onDidDispose(() => (this.panel = null));
    }

    dispose() {
        clearInterval(this.timer);
        this.item.dispose();
        this.panel?.dispose();
    }
}

module.exports = { Limits, claudeState, installWords };

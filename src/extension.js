// KeepPlain for VS Code: a window over the keepplain program on this computer. Search of every coding agent's
// sessions, the plan's usage limits in the status bar, and the session behind a line. No account, no telemetry:
// everything shown comes from the program (`keepplain serve --stdio`, and `limits status`).
'use strict';

const vscode = require('vscode');
const { Host } = require('./host');
const { SearchView } = require('./search-view');
const { SessionPanels } = require('./session-panel');
const { Limits } = require('./limits');
const { BlameLine, openSitePage } = require('./blame');
const program = require('./program');

function activate(context) {
    const version = context.extension?.packageJSON?.version ?? '0';
    const host = new Host(context, version);
    const sessions = new SessionPanels(context, host);
    const openSession = (id, options) => sessions.show(id, options ?? {}).catch((e) => vscode.window.showErrorMessage(`KeepPlain: ${e.message}`));
    const search = new SearchView(context, host, openSession, () => sessions.warm());
    const limits = new Limits(context, host);
    const blame = new BlameLine(context, host, openSession);

    context.subscriptions.push(
        host,
        limits,
        blame,
        vscode.window.registerWebviewViewProvider('keepplain.search', search, { webviewOptions: { retainContextWhenHidden: true } }),
        vscode.commands.registerCommand('keepplain.search', () => vscode.commands.executeCommand('keepplain.search.focus')),
        vscode.commands.registerCommand('keepplain.openSession', (id, options) => openSession(id, options)),
        vscode.commands.registerCommand('keepplain.blameLine', () => blame.command()),
        // From a line's hover: a session's page of the site, checked again there (blame.js, sitePage).
        vscode.commands.registerCommand('keepplain.openSitePage', (url) => openSitePage(typeof url === 'string' ? url : '', null)),
        vscode.commands.registerCommand('keepplain.showLimits', () => limits.show()),
        vscode.commands.registerCommand('keepplain.refreshIndex', async () => {
            if (host.find().kind !== 'ready') return vscode.commands.executeCommand('keepplain.search.focus');
            await host.readSessions();
        }),
        vscode.commands.registerCommand('keepplain.downloadProgram', async () => {
            const asset = program.assetFor();
            if (!asset) return vscode.window.showWarningMessage(`KeepPlain has no ready-made program for ${process.platform}-${process.arch} yet.`);
            const yes = `Download (${Math.round(asset.bytes / 1048576)} MB)`;
            const pick = await vscode.window.showInformationMessage(
                `Download the KeepPlain program ${program.PINNED.version}?`,
                { modal: true, detail: `${asset.name} from the project's GitHub releases, checked against its SHA-256 and saved as ${program.installedPath()}. Nothing else is installed and PATH is not changed.` },
                yes,
            );
            if (pick !== yes) return;
            await host.download().catch((e) => vscode.window.showErrorMessage(`KeepPlain: ${e.message}`));
        }),
        host.changed.event(() => {
            if (host.program?.kind === 'ready' && !limits.seen) {
                limits.seen = true;
                limits.refresh();
            }
        }),
        vscode.workspace.onDidChangeConfiguration((e) => {
            if (e.affectsConfiguration('keepplain.path')) {
                host.find(true);
                host.hello = null;
                host.client.restart();
                host.changed.fire();
            }
            if (e.affectsConfiguration('keepplain.limits')) limits.refresh();
        }),
    );

    return { host };
}

function deactivate() {}

module.exports = { activate, deactivate };

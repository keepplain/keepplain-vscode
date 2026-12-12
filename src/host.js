// The window's KeepPlain: the program found (or not), its one `serve`, the index's state, and the notifications the
// views listen to. Every view asks through here; nothing else starts the program.
'use strict';

const vscode = require('vscode');
const program = require('./program');
const { createServeClient, ServeError } = require('./serve-client');

/** Methods the extension calls: a program without one of them is too old for it. */
const NEEDED = ['serve.hello', 'index.status', 'index.run', 'search.query', 'sessions.projects', 'sessions.list', 'sessions.get', 'sessions.turns', 'blame.file', 'blame.edits'];
/** An index read longer ago than this is read again when the Sessions view opens (keepplain.index.readOnOpen). */
const STALE_MS = 10 * 60_000;

class Host {
    constructor(context, version) {
        this.context = context;
        this.version = version;
        /** {kind: 'missing' | 'old' | 'ready' | 'error', program?, version?, message?} */
        this.program = null;
        /** index.status's last answer, or null. */
        this.index = null;
        /** The run going on (index.progress / index.finished), or null. */
        this.run = null;
        this.changed = new vscode.EventEmitter();
        this.notified = new vscode.EventEmitter();
        this.downloading = null;
        this.client = createServeClient({
            start: async () => {
                const found = this.find();
                if (found.kind !== 'ready') throw new ServeError('missing', found.message ?? 'The KeepPlain program is not installed.');
                return { program: found.program, args: ['serve', '--stdio'], env: program.programEnv() };
            },
            onNotification: (m) => this.onNotification(m),
        });
        this.hello = null;
    }

    /** The program, looked up once and again after a download or a change of keepplain.path. */
    find(again = false) {
        if (this.program && !again) return this.program;
        const setting = vscode.workspace.getConfiguration('keepplain').get('path') || '';
        const found = program.locate({ setting });
        this.program = found.missing
            ? { kind: 'missing', message: setting ? `keepplain.path points to ${setting}, which does not run.` : 'The KeepPlain program is not on this computer yet.' }
            : found.old
              ? { kind: 'old', program: found.old.path, version: found.old.version, message: `keepplain ${found.old.version} at ${found.old.path} is older than this extension needs (${program.MIN_VERSION}). Update it in the KeepPlain app, or download the current one here.` }
              : { kind: 'ready', program: found.path, version: found.version, from: found.from };

        return this.program;
    }

    async request(method, params, options) {
        if (!this.hello) {
            const hello = await this.client.request('serve.hello', { app: `vscode-${this.version}` });
            const lacking = NEEDED.filter((m) => !hello.methods?.includes(m));
            if (lacking.length) throw new ServeError('old', `This keepplain (${hello.version}) has no ${lacking.join(', ')}: update it.`);
            this.hello = hello;
        }

        return this.client.request(method, params, options);
    }

    onNotification({ method, params }) {
        if (method === 'index.progress') this.run = params.run;
        if (method === 'index.finished') {
            this.run = null;
            this.refreshStatus();
        }
        this.notified.fire({ method, params });
        if (method === 'index.progress' || method === 'index.finished') this.changed.fire();
    }

    /** What the Sessions view should show: program, then index. */
    async state() {
        const found = this.find();
        if (this.downloading) return { kind: 'downloading', ...this.downloading };
        if (found.kind !== 'ready') return { kind: found.kind === 'old' ? 'old' : 'missing', message: found.message, asset: program.assetFor(), pinned: program.PINNED.version, home: program.installedPath() };
        try {
            this.index = await this.request('index.status');
        } catch (e) {
            return { kind: 'error', message: e.message };
        }
        if (this.index.newer) return { kind: 'error', message: 'This index was written by a newer version of KeepPlain: update the KeepPlain program.' };
        const going = this.run ?? (this.index.run && ['starting', 'listing', 'running'].includes(this.index.run.status) ? this.index.run : null);
        if (!this.index.built) return going ? { kind: 'indexing', run: going, first: true } : { kind: 'no-index' };

        return { kind: 'ready', index: this.index, run: going, program: found };
    }

    async refreshStatus() {
        try {
            this.index = await this.request('index.status');
        } catch {
            // the next state() says why
        }
        this.changed.fire();
    }

    /** Starts an index run (the person pressed "Read my sessions", or the view opened on an old index). */
    async readSessions() {
        const r = await this.request('index.run', {});
        this.run = r.run;
        this.changed.fire();

        return r;
    }

    /** Reads new sessions when the last run is older than STALE_MS: the agents' hooks may not be keeping the index. */
    async readIfStale() {
        if (!vscode.workspace.getConfiguration('keepplain').get('index.readOnOpen')) return;
        const idx = this.index;
        if (!idx?.built || this.run) return;
        const last = idx.run?.finished_at ? Date.parse(idx.run.finished_at) : 0;
        if (Date.now() - last > STALE_MS) await this.readSessions().catch(() => {});
    }

    /** Downloads the pinned program after the person said yes, with a progress notification. */
    async download() {
        if (this.downloading) return;
        const asset = program.assetFor();
        if (!asset) throw new Error(`KeepPlain has no ready-made program for ${process.platform}-${process.arch} yet.`);
        this.downloading = { done: 0, total: asset.bytes, name: asset.name };
        this.changed.fire();
        const controller = new AbortController();
        try {
            await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Downloading KeepPlain ${program.PINNED.version}`, cancellable: true }, async (progress, token) => {
                token.onCancellationRequested(() => controller.abort());
                let shown = 0;
                await program.download({
                    signal: controller.signal,
                    onBytes: (bytes) => {
                        this.downloading.done = bytes;
                        const pct = Math.floor((bytes / asset.bytes) * 100);
                        if (pct > shown) {
                            progress.report({ increment: pct - shown, message: `${Math.round(bytes / 1048576)} of ${Math.round(asset.bytes / 1048576)} MB` });
                            shown = pct;
                            this.changed.fire();
                        }
                    },
                });
            });
        } finally {
            this.downloading = null;
        }
        await this.client.restart();
        this.hello = null;
        this.find(true);
        this.changed.fire();
    }

    dispose() {
        this.client.stop();
        this.changed.dispose();
        this.notified.dispose();
    }
}

module.exports = { Host };

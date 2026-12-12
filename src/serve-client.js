// One long-lived `keepplain serve --stdio` for the window: JSON-RPC 2.0 over the child's stdin and stdout, one message
// a line, no port (the program's contract: the header of scripts/local/serve.mjs in keepplain-plugin). Modelled on the
// KeepPlain app's client (keepplain-desktop src/main/serve.mjs): a request gets its own id and the answer with that id,
// or an error after its timeout; lines without an id are notifications; the program starts on the first request and
// starts again on the next one after it stopped, but not in a loop. No vscode here: the unit tests drive it under Node.
'use strict';

const { spawn } = require('node:child_process');

class ServeError extends Error {
    /** code: the program's JSON-RPC error code (a number), or timeout | stopped | unavailable. */
    constructor(code, message, data = null) {
        super(message);
        this.code = code;
        this.data = data;
    }
}

/**
 * @param {object} deps
 * @param {() => Promise<{program: string, args: string[], env?: object}>} deps.start  what to run (may throw)
 * @param {(m: {method: string, params: any}) => void} [deps.onNotification]
 */
function createServeClient({ start, onNotification = () => {}, timeoutMs = 30_000, maxCrashes = 3, crashWindowMs = 60_000, cooldownMs = 30_000, now = Date.now }) {
    let proc = null;
    let starting = null;
    let nextId = 0;
    let crashes = [];
    let resting = null;
    let closed = false;

    function onLine(p, line) {
        const text = line.trim();
        if (!text.startsWith('{')) return;
        let m;
        try {
            m = JSON.parse(text);
        } catch {
            return;
        }
        if (m.id === undefined || m.id === null) {
            if (typeof m.method === 'string') onNotification({ method: m.method, params: m.params });
            return;
        }
        const r = p.pending.get(m.id);
        if (!r) return;
        p.pending.delete(m.id);
        clearTimeout(r.timer);
        if (m.error) r.reject(new ServeError(typeof m.error.code === 'number' ? m.error.code : 'error', String(m.error.message ?? 'keepplain could not answer.'), m.error.data ?? null));
        else r.resolve(m.result ?? null);
    }

    async function launch() {
        const how = await start();
        const child = spawn(how.program, how.args, { env: how.env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
        const p = { child, pending: new Map(), stderr: '', ended: false, error: null };
        let buffer = '';
        child.stdout.setEncoding('utf8').on('data', (chunk) => {
            buffer += chunk;
            let at;
            while ((at = buffer.indexOf('\n')) !== -1) {
                const line = buffer.slice(0, at);
                buffer = buffer.slice(at + 1);
                onLine(p, line);
            }
        });
        child.stderr.setEncoding('utf8').on('data', (c) => (p.stderr = (p.stderr + c).slice(-8000)));
        child.stdin.on('error', () => {});
        const end = (code, spawnError) => {
            if (p.ended) return;
            p.ended = true;
            if (proc === p) proc = null;
            const last = p.stderr.trim().split('\n').at(-1) ?? '';
            p.error = spawnError
                ? new ServeError('stopped', `Could not start keepplain: ${spawnError.message}`)
                : closed
                  ? new ServeError('unavailable', 'KeepPlain is closing.')
                  : new ServeError('stopped', `keepplain serve stopped with code ${code}${last ? `: ${last}` : '.'}`, p.stderr || null);
            for (const [, r] of p.pending) {
                clearTimeout(r.timer);
                r.reject(p.error);
            }
            p.pending.clear();
            if (closed || code === 0) return;
            const at = now();
            crashes = [...crashes.filter((t) => at - t < crashWindowMs), at];
            if (crashes.length >= maxCrashes) {
                resting = { error: new ServeError('unavailable', `keepplain serve stopped ${crashes.length} times in a row; it is started again in ${Math.round(cooldownMs / 1000)} seconds.${last ? ` Last: ${last}` : ''}`), until: at + cooldownMs };
                crashes = [];
            }
        };
        child.on('error', (e) => end(null, e));
        child.on('close', (code) => end(code, null));

        return p;
    }

    async function running() {
        if (proc) return proc;
        if (starting) return starting;
        if (closed) throw new ServeError('unavailable', 'KeepPlain is closing.');
        if (resting && now() < resting.until) throw resting.error;
        resting = null;
        starting = launch().then(
            (p) => {
                starting = null;
                if (!p.ended) proc = p;
                return p;
            },
            (e) => {
                starting = null;
                throw e;
            },
        );

        return starting;
    }

    return {
        async request(method, params = {}, options = {}) {
            const p = await running();
            const id = ++nextId;
            const wait = options.timeoutMs ?? timeoutMs;

            return new Promise((resolve, reject) => {
                if (p.ended) return reject(p.error);
                const timer = wait ? setTimeout(() => {
                    p.pending.delete(id);
                    reject(new ServeError('timeout', `keepplain did not answer ${method} within ${Math.round(wait / 1000)} seconds.`));
                }, wait) : null;
                p.pending.set(id, { resolve, reject, timer });
                p.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
            });
        },
        running: () => Boolean(proc),
        /** Ends the program (its stdin closes; killed after graceMs) and lets the next request start it again. */
        async restart(graceMs = 2000) {
            const p = proc ?? (starting ? await starting.catch(() => null) : null);
            proc = null;
            resting = null;
            if (!p || p.ended) return;
            p.child.stdin.end();
            const kill = setTimeout(() => p.child.kill(), graceMs);
            await new Promise((r) => (p.ended ? r() : p.child.once('close', r)));
            clearTimeout(kill);
        },
        async stop(graceMs = 2000) {
            closed = true;
            const p = proc ?? (starting ? await starting.catch(() => null) : null);
            if (!p || p.ended) return;
            p.child.stdin.end();
            const kill = setTimeout(() => p.child.kill(), graceMs);
            await new Promise((r) => (p.ended ? r() : p.child.once('close', r)));
            clearTimeout(kill);
        },
    };
}

module.exports = { createServeClient, ServeError };

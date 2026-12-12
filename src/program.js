// The keepplain program the extension runs: where it is, whether it is new enough, and, on the person's yes, the
// download of the pinned release into ~/.keepplain/bin (where install.ps1, install.sh and the KeepPlain app put it).
// No vscode here: the unit tests load this file under Node.
'use strict';

const { spawn, spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');

/** The oldest program the extension was checked against (search.query, sessions.turns, blame.file/edits, index.*). */
const MIN_VERSION = '0.20.1';

/**
 * The release the extension downloads, and each file's SHA-256 as the release's SHA256SUMS gave it on 06.12.2026. The
 * sums live here, in the extension, so a release changed after the extension was published is refused, not installed.
 */
const PINNED = {
    version: '0.21.0',
    base: 'https://github.com/keepplain/keepplain-plugin/releases/download/keepplain--v0.21.0/',
    files: {
        'keepplain-windows-x64.exe': { sha256: '235f246f152f90faac45e30d3fc61c26425d934cebc012f4800e1124ddfe9943', bytes: 117033984 },
        'keepplain-darwin-arm64': { sha256: 'e1988f2de7b5cfd476cfafa2671eeb24b47120cf4b19637df05cf1174bcef72c', bytes: 90317872 },
        'keepplain-darwin-x64': { sha256: '5b5c66c8c8918da5c691fb23805becb8567f80f40fa869c2168e98d501722c22', bytes: 99917600 },
        'keepplain-linux-arm64': { sha256: '7a47a3efde6c4ceef066cf2df6bc663dd73513fd8171945a98a5a00ee2157543', bytes: 110939128 },
        'keepplain-linux-x64': { sha256: 'db183e6d06663fd92469bcbf9950bc7d5fac196d243e579b3cc6e6ee641204bc', bytes: 110872752 },
    },
};

/** Variables an agent sets for the commands it runs (the KeepPlain app removes the same: src/main/cli.mjs there). */
const AGENT_VARIABLES = ['CLAUDECODE', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_CODE_ENTRYPOINT', 'CODEX_THREAD_ID', 'PI_SESSION_ID', 'PI_SESSION_FILE', 'CURSOR_AGENT', 'CURSOR_TRACE_ID', 'CURSOR_TRANSCRIPT_PATH', 'ANTIGRAVITY_CONVERSATION_ID', 'ELECTRON_RUN_AS_NODE'];

const exeName = (platform = process.platform) => (platform === 'win32' ? 'keepplain.exe' : 'keepplain');

/**
 * The environment the program runs in: the editor's own, without an agent's variables (with them, `serve` would take
 * this window for an agent's shell and refuse the person's decisions) and without the update notice.
 */
function programEnv(env = process.env) {
    const out = {};
    for (const [k, v] of Object.entries(env)) if (!AGENT_VARIABLES.includes(k)) out[k] = v;
    out.KEEPPLAIN_NO_UPDATE_CHECK = '1';

    return out;
}

const keepplainHome = (env = process.env) => env.KEEPPLAIN_HOME || path.join(env.USERPROFILE && process.platform === 'win32' ? env.USERPROFILE : env.HOME || os.homedir(), '.keepplain');
const installedPath = (env = process.env, platform = process.platform) => path.join(keepplainHome(env), 'bin', exeName(platform));

/** Whether version $a is newer than $b (x.y.z). */
function newer(a, b) {
    const [x, y] = [a, b].map((v) => String(v).split('.').map((n) => parseInt(n, 10) || 0));
    for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);

    return false;
}

/** The version a keepplain file says it is ("keepplain 0.21.0"), or null when it does not run. */
function versionOf(file, env = process.env) {
    if (!file || !fs.existsSync(file)) return null;
    const r = spawnSync(file, ['version'], { encoding: 'utf8', timeout: 20_000, windowsHide: true, env: programEnv(env) });

    return r.status === 0 ? (r.stdout.match(/keepplain (\d+\.\d+\.\d+)/)?.[1] ?? null) : null;
}

/** keepplain on PATH, or null. */
function onPath(env = process.env, platform = process.platform) {
    const dirs = (env.PATH ?? env.Path ?? '').split(path.delimiter).filter(Boolean);
    for (const dir of dirs) {
        const file = path.join(dir, exeName(platform));
        if (fs.existsSync(file)) return file;
    }

    return null;
}

/**
 * The program to run: {path, version, from: setting | home | path} when one is found and new enough; {missing: true}
 * when none is; {old: {path, version}} when the one found is older than MIN_VERSION.
 */
function locate({ setting = '', env = process.env, platform = process.platform } = {}) {
    const candidates = setting ? [[setting, 'setting']] : [[installedPath(env, platform), 'home'], [onPath(env, platform), 'path']];
    let old = null;
    for (const [file, from] of candidates) {
        if (!file || !fs.existsSync(file)) continue;
        const version = versionOf(file, env);
        if (!version) continue;
        if (newer(MIN_VERSION, version)) {
            old ??= { path: file, version };
            continue;
        }

        return { path: file, version, from };
    }

    return old ? { old } : { missing: true };
}

/** The release file for this computer, or null where the release has none. */
function assetFor(platform = process.platform, arch = process.arch) {
    const name = platform === 'win32' ? 'keepplain-windows-x64.exe' : platform === 'darwin' || platform === 'linux' ? `keepplain-${platform}-${arch === 'arm64' ? 'arm64' : arch === 'x64' ? 'x64' : arch}` : null;

    return name && PINNED.files[name] ? { name, url: PINNED.base + name, ...PINNED.files[name] } : null;
}

/** GET $url to $file, following redirects, through `https` (which the editor's proxy settings apply to). */
function fetchTo(url, file, { onBytes = () => {}, signal = null, redirects = 5, get = https.get } = {}) {
    return new Promise((resolve, reject) => {
        const req = get(url, { headers: { 'User-Agent': 'keepplain-vscode' } }, (res) => {
            if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
                res.resume();
                if (redirects <= 0) return reject(new Error('Too many redirects.'));
                return resolve(fetchTo(new URL(res.headers.location, url).toString(), file, { onBytes, signal, redirects: redirects - 1, get }));
            }
            if (res.statusCode !== 200) {
                res.resume();
                return reject(new Error(`The download answered ${res.statusCode}.`));
            }
            const out = fs.createWriteStream(file);
            const hash = createHash('sha256');
            let bytes = 0;
            res.on('data', (chunk) => {
                hash.update(chunk);
                bytes += chunk.length;
                onBytes(bytes);
            });
            res.pipe(out);
            out.on('finish', () => resolve({ sha256: hash.digest('hex'), bytes }));
            out.on('error', reject);
            res.on('error', reject);
        });
        req.on('error', reject);
        signal?.addEventListener('abort', () => req.destroy(new Error('The download was cancelled.')));
    });
}

/**
 * Downloads the pinned release into ~/.keepplain/bin and checks it. Nothing is put in place unless its SHA-256 is the
 * one pinned above: a file that differs is deleted and the error says so. A program already there is moved aside
 * (<file>.old; a running .exe cannot be overwritten on Windows, but it can be renamed) and keepplain removes it at its
 * next start. PATH is not changed. Resolves to {path, version}.
 */
async function download({ env = process.env, platform = process.platform, arch = process.arch, onBytes, signal, get, asset = assetFor(platform, arch) } = {}) {
    if (!asset) throw new Error(`KeepPlain has no ready-made program for ${platform}-${arch} yet.`);
    const target = installedPath(env, platform);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const part = `${target}.download`;
    fs.rmSync(part, { force: true });
    let got;
    try {
        got = await fetchTo(asset.url, part, { onBytes, signal, get });
    } catch (e) {
        fs.rmSync(part, { force: true });
        throw e;
    }
    if (got.sha256 !== asset.sha256) {
        fs.rmSync(part, { force: true });
        throw new Error(`The downloaded ${asset.name} is not the file this extension expects (SHA-256 ${got.sha256}, expected ${asset.sha256}). Nothing was installed.`);
    }
    if (platform !== 'win32') fs.chmodSync(part, 0o755);
    if (fs.existsSync(target)) {
        fs.rmSync(`${target}.old`, { force: true });
        fs.renameSync(target, `${target}.old`);
    }
    fs.renameSync(part, target);

    return { path: target, version: PINNED.version };
}

/** Runs `keepplain <args> --json` and resolves to the last JSON line it printed. */
function runJson(program, args, { env = process.env, timeoutMs = 20_000 } = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn(program, [...args, '--json'], { env: programEnv(env), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
        let out = '';
        let err = '';
        const timer = setTimeout(() => child.kill(), timeoutMs);
        child.stdout.setEncoding('utf8').on('data', (c) => (out += c));
        child.stderr.setEncoding('utf8').on('data', (c) => (err += c));
        child.on('error', (e) => {
            clearTimeout(timer);
            reject(e);
        });
        child.on('close', (code) => {
            clearTimeout(timer);
            const last = out.trim().split('\n').filter((l) => l.trim().startsWith('{')).at(-1);
            try {
                const value = JSON.parse(last);
                if (value?.error) return reject(new Error(value.error));
                resolve(value);
            } catch {
                reject(new Error(`keepplain ${args.join(' ')} ended with code ${code}${err.trim() ? `: ${err.trim().split('\n').at(-1)}` : ''}`));
            }
        });
    });
}

module.exports = { MIN_VERSION, PINNED, AGENT_VARIABLES, programEnv, keepplainHome, installedPath, newer, versionOf, locate, assetFor, fetchTo, download, runJson };

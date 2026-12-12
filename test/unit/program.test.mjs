// Requirements: nothing is installed unless its SHA-256 is the pinned one; a program already there is kept aside, not
// lost; the program never runs with an agent's variables (it would refuse the person's decisions).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import test from 'node:test';

const require = createRequire(import.meta.url);
const program = require('../../src/program.js');

/** An https.get that answers every URL with $body (after one redirect, as GitHub does). */
function serving(body) {
    return (url, options, onResponse) => {
        const res = new PassThrough();
        const req = new PassThrough();
        req.destroy = () => {};
        setImmediate(() => {
            if (url.includes('github.com')) {
                res.statusCode = 302;
                res.headers = { location: 'https://objects.example/file' };
            } else {
                res.statusCode = 200;
                res.headers = {};
            }
            onResponse(res);
            res.end(res.statusCode === 200 ? body : undefined);
        });
        return req;
    };
}

const home = () => mkdtempSync(join(tmpdir(), 'kp-vscode-'));
const sha = (b) => createHash('sha256').update(b).digest('hex');

test('a file whose SHA-256 is not the pinned one is not installed', async () => {
    const kp = home();
    const env = { KEEPPLAIN_HOME: kp };
    const asset = { name: 'keepplain-test', url: 'https://github.com/x', sha256: sha('the real one'), bytes: 12 };
    await assert.rejects(program.download({ env, platform: 'linux', asset, get: serving(Buffer.from('a changed one')) }), /not the file this extension expects/);
    assert.equal(existsSync(join(kp, 'bin', 'keepplain')), false);
    assert.equal(existsSync(join(kp, 'bin', 'keepplain.download')), false);
});

test('a file whose SHA-256 matches is installed, and the one there before is kept aside', async () => {
    const kp = home();
    mkdirSync(join(kp, 'bin'), { recursive: true });
    writeFileSync(join(kp, 'bin', 'keepplain.exe'), 'older');
    const body = Buffer.from('the real one');
    const asset = { name: 'keepplain-windows-x64.exe', url: 'https://github.com/x', sha256: sha(body), bytes: body.length };
    const r = await program.download({ env: { KEEPPLAIN_HOME: kp }, platform: 'win32', asset, get: serving(body) });
    assert.equal(r.path, join(kp, 'bin', 'keepplain.exe'));
    assert.equal(readFileSync(r.path, 'utf8'), 'the real one');
    assert.equal(readFileSync(`${r.path}.old`, 'utf8'), 'older');
});

test('every platform the release has is pinned with a sum, and each URL is the pinned release', () => {
    for (const [platform, arch] of [['win32', 'x64'], ['darwin', 'arm64'], ['darwin', 'x64'], ['linux', 'x64'], ['linux', 'arm64']]) {
        const a = program.assetFor(platform, arch);
        assert.match(a.sha256, /^[0-9a-f]{64}$/);
        assert.ok(a.url.startsWith(`https://github.com/keepplain/keepplain-plugin/releases/download/keepplain--v${program.PINNED.version}/`));
    }
    assert.equal(program.assetFor('freebsd', 'x64'), null);
});

test("the program runs without an agent's variables", () => {
    const env = program.programEnv({ PATH: '/bin', CLAUDECODE: '1', CODEX_THREAD_ID: 't', CURSOR_AGENT: '1', ELECTRON_RUN_AS_NODE: '1', HOME: '/h' });
    assert.deepEqual(Object.keys(env).sort(), ['HOME', 'KEEPPLAIN_NO_UPDATE_CHECK', 'PATH']);
});

test('versions compare by number, not by text', () => {
    assert.equal(program.newer('0.21.0', '0.20.1'), true);
    assert.equal(program.newer('0.9.0', '0.20.1'), false);
    assert.equal(program.newer('0.20.1', '0.20.1'), false);
});

// Requirements (the KeepPlain app's, keepplain-desktop src/main/resume.mjs): nothing the session's own words say ever
// becomes part of a command (the id is a UUID or nothing, arguments are the program's and plain); only the agents'
// confirmed app links are opened; where a session cannot go on, the person is told why instead of a button that fails.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { resumeWay, terminalOptions, isAppLink, toldCommand } = require('../../src/resume.js');

const ID = '9e3779b1-4c1d-4e8a-9b2f-0001a7c3e5d1';
const FOLDER = 'C:\\dev\\shop';
const CLAUDE = 'C:\\bin\\claude.exe';
const agents = [{ id: 'claude-code', resume: [CLAUDE, '--resume', '{session}'] }, { id: 'codex', resume: false }];
const here = { isDir: () => true, platform: 'win32' };

test('an id that is not a UUID gets no way at all', () => {
    assert.equal(resumeWay({ id: `${ID}; calc`, agent: 'claude-code', cwd: FOLDER }, agents, here), null);
});

test('a command the program gives is taken only with an absolute program and plain arguments', () => {
    assert.deepEqual(toldCommand([CLAUDE, '--resume', '{session}'], ID), { program: CLAUDE, args: ['--resume', ID] });
    assert.equal(toldCommand(['claude', '--resume', '{session}'], ID), null);
    assert.equal(toldCommand([CLAUDE, '--resume', '{session}', '&', 'calc'], ID), null);
    assert.equal(toldCommand([CLAUDE, '{session}', '{session}'], ID), null);
});

test('a folder with quotes stays a literal string in the copied line', () => {
    const way = resumeWay({ id: ID, agent: 'claude-code', cwd: "C:\\it's ’x" }, agents, here);
    assert.equal(way.line, `Set-Location -LiteralPath 'C:\\it''s ’’x'; & '${CLAUDE}' --resume ${ID}`);
});

test('the terminal runs the copied line in the session folder, without the agent variables', () => {
    const { options } = terminalOptions(resumeWay({ id: ID, agent: 'claude-code', cwd: FOLDER }, agents, here), { platform: 'win32', env: { SystemRoot: 'C:\\Windows' }, unset: ['CLAUDECODE'] });
    assert.equal(options.cwd, FOLDER);
    assert.equal(options.shellArgs.at(-1), `Set-Location -LiteralPath '${FOLDER}'; & '${CLAUDE}' --resume ${ID}`);
    assert.deepEqual(options.env, { CLAUDECODE: null });
});

test('only the confirmed app links, and only when an app opens them here', () => {
    const app = 'local_3c8e1f52-7a4b-4d29-8e61-0f9b2c7d4a15';
    const head = { id: ID, agent: 'claude-code', cwd: FOLDER, app_conversation: app };
    assert.deepEqual(resumeWay(head, agents, { ...here, apps: new Set(['claude']) }).app, { name: 'Claude', url: `claude://claude.ai/epitaxy/${app}` });
    assert.equal(resumeWay(head, agents, { ...here, apps: new Set() }).app, null);
    assert.equal(resumeWay({ ...head, app_conversation: 'local_x/../../evil' }, agents, { ...here, apps: new Set(['claude']) }).app, null);
    assert.equal(isAppLink('claude://claude.ai/epitaxy/local_x?open=1'), false);
    assert.equal(isAppLink('https://example.com'), false);
});

test('while the agents are being read, the app button is there at once and the terminal waits', () => {
    const app = 'local_3c8e1f52-7a4b-4d29-8e61-0f9b2c7d4a15';
    const way = resumeWay({ id: ID, agent: 'claude-code', cwd: FOLDER, app_conversation: app }, null, { ...here, apps: new Set(['claude']) });
    assert.equal(way.app?.url, `claude://claude.ai/epitaxy/${app}`);
    assert.equal(way.pending, true);
    assert.equal(way.open, false);
    assert.equal(way.line, null);
    assert.equal(way.why, null);
    // A session that cannot go on still says why at once: that does not wait for the agents.
    assert.match(resumeWay({ id: ID, agent: 'claude-code', cwd: FOLDER, source_present: false }, null, here).why, /no longer on this computer/);
});

test('where it cannot go on, why in words, and no button', () => {
    const cases = [
        [{ agent: 'codex', cwd: FOLDER }, 'No program of Codex'],
        [{ agent: 'claude-code', cwd: FOLDER, source_present: false }, 'no longer on this computer'],
        [{ agent: 'codex', cwd: FOLDER, started_by: { kind: 'subagent' } }, 'subagent'],
        [{ agent: 'claude-code', cwd: null }, 'which folder'],
    ];
    for (const [head, words] of cases) {
        const way = resumeWay({ id: ID, ...head }, agents, here);
        assert.equal(way.open, false);
        assert.equal(way.app, null);
        assert.match(way.why, new RegExp(words));
    }
    assert.match(resumeWay({ id: ID, agent: 'claude-code', cwd: FOLDER }, agents, { ...here, isDir: () => false }).why, /folder is no longer/);
});

test('Cursor and Antigravity sessions get nothing', () => {
    assert.equal(resumeWay({ id: ID, agent: 'cursor', cwd: FOLDER }, agents, here), null);
    assert.equal(resumeWay({ id: ID, agent: 'antigravity', cwd: FOLDER }, agents, here), null);
});

// Requirements: the status bar shows what the KeepPlain app's Plan limits screen shows (its thresholds 75 % and 95 %),
// never a percent from before a window's reset as if it held now, and the agent with the newest reading.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const f = require('../../src/format.js');
const NOW = Date.UTC(2026, 11, 6, 12, 0, 0);
const sec = (ms) => Math.floor(ms / 1000);

test('a window after its reset time is "reset", not its old percent', () => {
    assert.deepEqual(f.windowNow([88, sec(NOW - 60_000)], NOW), { reset: true });
    const w = f.windowNow([34.4, sec(NOW + 2 * 3600_000 + 18 * 60_000)], NOW);
    assert.equal(w.percent, 34);
    assert.equal(w.resets, 'in 2 h 18 min');
});

test("the app's thresholds: attention from 75 %, at the limit from 95 %", () => {
    assert.equal(f.level(74), null);
    assert.equal(f.level(75), 'warn');
    assert.equal(f.level(95), 'bad');
    const later = sec(NOW + 3600_000);
    assert.deepEqual(f.statusText('codex', { fiveHour: [96, later], week: [40, later] }, NOW), { text: 'Codex 5h 96% · wk 40%', level: 'bad' });
});

test('auto shows the agent read last; a chosen agent without readings shows none', () => {
    const statuses = { claude: { fiveHour: [10, 1], last: 100 }, codex: { week: [20, 1], last: 200 } };
    assert.equal(f.pickAgent(statuses, 'auto'), 'codex');
    assert.equal(f.pickAgent({ claude: { installed: false }, codex: { week: [1, 1], last: 5 } }, 'claude'), null);
    assert.equal(f.pickAgent({}, 'auto'), null);
});

test('times are said relative to now', () => {
    assert.equal(f.ago(NOW - 8 * 86_400_000, NOW), '8 days ago');
    assert.equal(f.ago(new Date(NOW - 30_000).toISOString(), NOW), 'just now');
});

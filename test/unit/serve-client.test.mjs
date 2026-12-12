// Requirements: a request gets its own answer; the program's errors keep their code and data (-32005: no index yet,
// which the view turns into "Read my sessions"); notifications reach the views; a program that stopped is started
// again on the next request.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { createServeClient } = require('../../src/serve-client.js');
const FAKE = join(import.meta.dirname, 'fake-serve.mjs');

test('answers, errors with their code, notifications, and a start again after a stop', async () => {
    const notes = [];
    let starts = 0;
    const client = createServeClient({
        start: async () => {
            starts += 1;
            return { program: process.execPath, args: [FAKE], env: process.env };
        },
        onNotification: (m) => notes.push(m.method),
    });
    const hello = await client.request('serve.hello', {});
    assert.equal(hello.server, 'keepplain');
    await assert.rejects(client.request('search.query', { query: 'x' }), (e) => e.code === -32005 && e.data.built === false);
    await client.request('index.run', {});
    await new Promise((r) => setTimeout(r, 100));
    assert.deepEqual(notes, ['index.progress', 'index.finished']);
    await assert.rejects(client.request('crash', {}), (e) => e.code === 'stopped');
    assert.equal((await client.request('serve.hello', {})).server, 'keepplain');
    assert.equal(starts, 2);
    await client.stop();
});

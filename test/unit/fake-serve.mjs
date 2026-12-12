// A stand-in for `keepplain serve --stdio` in the client's test: answers as the program's contract says, no index.
import { createInterface } from 'node:readline';

const send = (m) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`);
for await (const line of createInterface({ input: process.stdin })) {
    const { id, method } = JSON.parse(line);
    if (method === 'serve.hello') send({ id, result: { server: 'keepplain', version: '0.21.0', protocol: 1, methods: [] } });
    else if (method === 'index.run') {
        send({ id, result: { started: true, run: { status: 'starting' } } });
        send({ method: 'index.progress', params: { run: { status: 'running', done: 1, total: 2 } } });
        send({ method: 'index.finished', params: { run: { status: 'done' }, index: null } });
    } else if (method === 'crash') process.exit(3);
    else send({ id, error: { code: -32005, message: 'The index is not built yet.', data: { built: false } } });
}

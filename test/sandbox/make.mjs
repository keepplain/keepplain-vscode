// Makes the sandbox from nothing: the agents' invented sessions (sessions.mjs), the three projects' files, and a git
// repository for each, committed on the day its session's work was done, so Blame has commits to look behind.
// `node test/sandbox/make.mjs` (the folder: KEEPPLAIN_VSCODE_SANDBOX, else .sandbox in this repository).
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SB, sandboxEnv } from './env.mjs';

const env = sandboxEnv();
execFileSync(process.execPath, [join(import.meta.dirname, 'sessions.mjs'), SB], { stdio: ['ignore', 'ignore', 'inherit'] });

const dev = join(SB, 'dev');
const put = (path, text) => {
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, text);
};
mkdirSync(join(dev, 'shop-site', 'src', 'webhooks'), { recursive: true });
copyFileSync(join(import.meta.dirname, 'payment.ts'), join(dev, 'shop-site', 'src', 'webhooks', 'payment.ts'));
put(join(dev, 'shop-site', 'src', 'pages', 'checkout.tsx'), '<button onClick={pay} disabled={paying}>{paying ? "Paying…" : "Pay"}</button>\n');
put(join(dev, 'api-gateway', 'limiter', 'limiter.go'), 'package limiter\n');
put(join(dev, 'dana-blog', 'src', 'feed.ts'), 'export const feed = "/feed.xml";\n');

const DAY = 86_400_000;
const git = (cwd, args, extra = {}) => execFileSync('git', ['-c', 'user.name=Dana', '-c', 'user.email=dana@example.com', '-c', 'commit.gpgsign=false', '-c', `core.hooksPath=${join(SB, 'no-hooks')}`, '-c', 'core.autocrlf=false', ...args], { cwd, env: { ...env, ...extra }, stdio: ['ignore', 'ignore', 'inherit'] });
for (const [name, days, subject] of [
    ['shop-site', 8, 'Retry the payment webhook three times with backoff'],
    ['api-gateway', 6, 'Limit each API key to 100 requests a minute'],
    ['dana-blog', 10, 'Add an RSS feed'],
]) {
    const cwd = join(dev, name);
    const when = new Date(Date.now() - days * DAY).toISOString();
    git(cwd, ['init', '-q', '-b', 'main']);
    git(cwd, ['remote', 'add', 'origin', `https://github.com/dana-okafor/${name}.git`]);
    git(cwd, ['add', '-A']);
    git(cwd, ['commit', '-q', '-m', subject], { GIT_AUTHOR_DATE: when, GIT_COMMITTER_DATE: when });
}
console.log(`Sandbox made in ${SB}`);

// The live run: a fresh sandbox (test/sandbox), VS Code from @vscode/test-electron with its own user data and
// extensions folders, the built .vsix installed into it, and the editor driven by Playwright (no real mouse or keyboard):
// the program downloaded through the extension's own button, the sessions read, a search that finds a sandbox session,
// the session opened at the hit, Claude Code's limits turned on and off from the extension (with and without a status line
// of the person's), a reading as Claude Code gives it shown in the status bar, and the session behind a line of payment.ts.
// Screenshots go to media/screenshots (the store card) and .sandbox/shots (every step).
//
//   node test/live/run.mjs [--keep-sandbox] [--program=<keepplain to copy in instead of downloading>]
import { execFileSync, execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { CLAUDE_SETTINGS, SANDBOX, SB, sandboxEnv } from '../sandbox/env.mjs';

const require = createRequire(import.meta.url);
const { downloadAndUnzipVSCode, resolveCliArgsFromVSCodeExecutablePath } = require('@vscode/test-electron');
const { _electron } = require('playwright-core');

const ROOT = join(import.meta.dirname, '..', '..');
const args = process.argv.slice(2);
const option = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? null;
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const VSIX = join(ROOT, `${pkg.name}-${pkg.version}.vsix`);
const SHOTS = join(SANDBOX, 'shots');
const STORE = join(ROOT, 'media', 'screenshots');
const USER_DATA = join(SANDBOX, 'vscode-user');
const EXTENSIONS = join(SANDBOX, 'vscode-extensions');
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

if (!existsSync(VSIX)) throw new Error(`Build it first: npx vsce package (${VSIX})`);

// 1. The sandbox, from nothing: sessions, repositories, Claude Code's settings.json. No KeepPlain program in it.
if (!args.includes('--keep-sandbox')) {
    rmSync(SANDBOX, { recursive: true, force: true });
    execFileSync(process.execPath, [join(ROOT, 'test', 'sandbox', 'make.mjs')], { stdio: 'inherit' });
} else {
    // A kept sandbox: Claude Code's limits back to where a new sandbox starts (not recorded, settings.json without a
    // status line), so the limits steps run from the same state. The sessions, the index and the program stay.
    rmSync(join(SB, 'kp', 'limits'), { recursive: true, force: true });
    writeFileSync(join(SB, 'claude', 'settings.json'), CLAUDE_SETTINGS);
    // The editor's own state too (where the person went on last with an agent's sessions, the offer hidden): a new
    // profile, as in a fresh run. And no starts of the Claude Code stand-in from before.
    if (!existsSync(join(SB, 'bin', 'claude.cmd'))) throw new Error('This sandbox has no Claude Code stand-in: run without --keep-sandbox once.');
    rmSync(join(SANDBOX, 'vscode-user'), { recursive: true, force: true });
    rmSync(join(SB, 'bin', 'started.txt'), { force: true });
}
mkdirSync(SHOTS, { recursive: true });
mkdirSync(STORE, { recursive: true });
const env = sandboxEnv();
if (option('program')) {
    mkdirSync(join(SB, 'kp', 'bin'), { recursive: true });
    copyFileSync(option('program'), join(SB, 'kp', 'bin', process.platform === 'win32' ? 'keepplain.exe' : 'keepplain'));
}

// 2. VS Code, and the .vsix installed into this run's own extensions folder.
const code = await downloadAndUnzipVSCode({ version: 'stable', cachePath: join(ROOT, '.vscode-test') });
log('VS Code', code);
const [cli, ...cliArgs] = resolveCliArgsFromVSCodeExecutablePath(code);
const run = (extra) => execFileSync(cli, [...cliArgs.filter((a) => !a.startsWith('--user-data-dir') && !a.startsWith('--extensions-dir')), `--user-data-dir=${USER_DATA}`, `--extensions-dir=${EXTENSIONS}`, ...extra], { env, encoding: 'utf8', shell: process.platform === 'win32' });
log(run(['--install-extension', VSIX, '--force']).trim());
log('installed:', run(['--list-extensions', '--show-versions']).trim());
mkdirSync(join(USER_DATA, 'User'), { recursive: true });
writeFileSync(
    join(USER_DATA, 'User', 'settings.json'),
    JSON.stringify(
        {
            'window.dialogStyle': 'custom',
            'window.titleBarStyle': 'custom',
            'window.commandCenter': false,
            'telemetry.telemetryLevel': 'off',
            'update.mode': 'none',
            'extensions.autoUpdate': false,
            'extensions.autoCheckUpdates': false,
            'workbench.startupEditor': 'none',
            'workbench.tips.enabled': false,
            'workbench.enableExperiments': false,
            'security.workspace.trust.enabled': false,
            'chat.disableAIFeatures': true,
            'git.openRepositoryInParentFolders': 'never',
            'editor.minimap.enabled': false,
            'editor.fontSize': 14,
            'window.zoomLevel': 0,
            'workbench.layoutControl.enabled': false,
            'workbench.secondarySideBar.defaultVisibility': 'hidden',
            'chat.commandCenter.enabled': false,
            'typescript.validate.enable': false,
            'git.blame.statusBarItem.enabled': false,
            'git.decorations.enabled': false,
            // The terminal's text in the page (the DOM renderer), to be read back.
            'terminal.integrated.gpuAcceleration': 'off',
            'terminal.integrated.enablePersistentSessions': false,
        },
        null,
        2,
    ),
);

// 3. The editor, on the sandbox's shop-site, opened through a junction to the folder the sessions ran in (sb\via →
// sb\dev): one folder, two spellings, as on the owner's computer (E:\dev → F:\dev, 07.12). workspace is the real one,
// the sessions' own.
const workspace = join(SB, 'dev', 'shop-site');
const via = join(SB, 'via');
if (!existsSync(via)) symlinkSync(join(SB, 'dev'), via, process.platform === 'win32' ? 'junction' : 'dir');
const app = await _electron.launch({
    executablePath: code,
    args: [join(via, 'shop-site'),`--user-data-dir=${USER_DATA}`, `--extensions-dir=${EXTENSIONS}`, '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--disable-telemetry', '--new-window', '--disable-gpu-sandbox'],
    env,
    timeout: 90_000,
});
const page = await app.firstWindow();
await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    w.setSize(1440, 900);
    w.center();
});
await page.waitForSelector('.monaco-workbench', { timeout: 90_000 });
await page.waitForTimeout(3000);
const shot = async (name, store = false) => {
    await page.screenshot({ path: join(SHOTS, `${name}.png`) });
    if (store) copyFileSync(join(SHOTS, `${name}.png`), join(STORE, `${name}.png`));
    log('shot', name);
};
const results = {};
/** Focus out of a webview (it keeps the keys it is given) onto the workbench: the Explorer's place in the activity bar. */
const toWorkbench = async () => {
    await page.click('.activitybar [aria-label^="Explorer"]');
    await page.waitForTimeout(300);
};
const command = async (title) => {
    await toWorkbench();
    await page.keyboard.press('F1');
    await page.waitForSelector('.quick-input-widget input', { state: 'visible' });
    await page.keyboard.type(title);
    await page.waitForTimeout(400);
    await page.keyboard.press('Enter');
};
/** The frame of a webview whose page holds $selector. */
async function frameWith(selector, timeout = 60_000) {
    const until = Date.now() + timeout;
    while (Date.now() < until) {
        for (const f of page.frames()) {
            try {
                if (await f.$(selector)) return f;
            } catch {
                // a frame going away
            }
        }
        await page.waitForTimeout(300);
    }
    throw new Error(`No webview shows ${selector}`);
}

try {
    // 4. KeepPlain in the activity bar: the program is not here, so the view offers to download it.
    await page.click('.activitybar [aria-label^="KeepPlain"]');
    let view = await frameWith('#download, #q, #read');
    await shot('01-welcome');
    if (await view.$('#download')) {
        log('downloading the program through the view');
        await view.click('#download');
        view = await frameWith('#read, #q', 600_000);
        await shot('02-downloaded');
    }
    if (await view.$('#read')) {
        await view.click('#read');
        view = await frameWith('#q', 120_000);
    }
    await page.waitForTimeout(1500);
    await shot('03-recent');

    // 6b. By default the view shows this window's project only (the owner's request of 08.12), found through the
    // junction; All projects shows the others, and the project's button brings it back.
    results.scopeChecks = [];
    const checkScope = (what, ok, detail) => {
        results.scopeChecks.push({ what, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) });
        log(ok ? 'ok  ' : 'FAIL', what);
    };
    const listed = async () => {
        await page.waitForTimeout(1200);
        return {
            on: await view.$eval('#scope', (e) => e.querySelector('button.on')?.innerText.trim() ?? null),
            projects: await view.$$eval('.hit .meta', (e) => e.map((x) => x.innerText.split(' · ').at(-1).trim())),
        };
    };
    results.scopeDefault = await listed();
    checkScope('by default: this folder\'s project, and only its sessions', results.scopeDefault.on === 'shop-site' && results.scopeDefault.projects.length > 0 && results.scopeDefault.projects.every((p) => p === 'shop-site'), results.scopeDefault);
    await view.click('#scope button[data-scope="all"]');
    results.scopeAll = await listed();
    checkScope('All projects: the other projects\' sessions too', results.scopeAll.on === 'All projects' && results.scopeAll.projects.some((p) => p !== 'shop-site'), results.scopeAll);
    await view.click('#scope button[data-scope="workspace"]');
    results.scopeBack = await listed();
    checkScope('the project\'s button: its sessions only again', results.scopeBack.on === 'shop-site' && results.scopeBack.projects.every((p) => p === 'shop-site'), results.scopeBack);

    // 7. Claude Code's limits, turned on from the extension (keepplain limits install) and off again, in both cases the
    // program knows: a settings.json without a status line, and one with the person's own. Each time the file is read
    // back and compared with what the page said before the click.
    const claudeSettings = join(SB, 'claude', 'settings.json');
    const limitsDir = join(SB, 'kp', 'limits');
    const exe = join(SB, 'kp', 'bin', process.platform === 'win32' ? 'keepplain.exe' : 'keepplain');
    const ours = `"${exe.replace(/\\/g, '/')}" limits record`;
    const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
    const check = (what, ok, detail) => {
        results.limitsChecks.push({ what, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) });
        log(ok ? 'ok  ' : 'FAIL', what);
    };
    results.limitsChecks = [];
    const barText = async (words) => (await page.waitForSelector(`.statusbar-item:has-text("${words}")`, { timeout: 60_000 })).innerText().then((t) => t.trim());
    const pageText = async (f) => f.$eval('#app', (e) => e.innerText.replace(/\s+/g, ' ').trim());

    // 7a. Claude Code is here, not recorded: the status bar offers, the page says what Turn on changes.
    results.limitsBarOff = await barText('Claude limits: turn on');
    check('status bar offers to turn Claude Code limits on', results.limitsBarOff.includes('turn on'), results.limitsBarOff);
    const plainBefore = readFileSync(claudeSettings, 'utf8');
    await command('KeepPlain: Show Plan Usage Limits');
    let limits = await frameWith('#offer', 30_000);
    await page.waitForTimeout(600);
    results.offerPlain = await limits.$eval('#offer', (e) => e.innerText);
    check('the offer names the command it will write', results.offerPlain.includes(ours), ours);
    await shot('limits-1-offer');
    await limits.click('#install');
    limits = await frameWith('#uninstall', 60_000);
    await page.waitForTimeout(600);
    const plainOn = readJson(claudeSettings);
    const plainWas = JSON.parse(plainBefore);
    check('without a status line: statusLine is added, exactly as the offer said', JSON.stringify(plainOn.statusLine) === JSON.stringify({ type: 'command', command: ours }), plainOn.statusLine);
    check('nothing else in settings.json changed', JSON.stringify({ ...plainOn, statusLine: undefined }) === JSON.stringify({ ...plainWas, statusLine: undefined }));
    check('a copy of settings.json as it was is kept', readFileSync(join(limitsDir, 'settings.json.bak'), 'utf8') === plainBefore);
    check('no chain.json: there was no status line to keep', !existsSync(join(limitsDir, 'chain.json')));
    check('recording is marked on', existsSync(join(limitsDir, 'enabled')));
    results.limitsBarWaiting = await barText('waiting for a reading');
    results.limitsWaiting = await pageText(limits);
    check('until a reading: waiting, said in the bar and on the page', results.limitsWaiting.includes('Waiting for Claude Code'), results.limitsBarWaiting);
    await shot('limits-2-waiting');
    await limits.click('#uninstall');
    limits = await frameWith('#install', 60_000);
    await page.waitForTimeout(600);
    check('turned off: settings.json is byte for byte as it was', readFileSync(claudeSettings, 'utf8') === plainBefore);
    await shot('limits-3-off');

    // 7b. The person has a status line of their own (with a field of its own).
    const own = { type: 'command', command: 'echo my status line', padding: 1 };
    const ownBefore = `${JSON.stringify({ ...JSON.parse(plainBefore), statusLine: own }, null, 2)}\n`;
    writeFileSync(claudeSettings, ownBefore);
    await limits.click('#refresh');
    await limits.waitForSelector('#offer:has-text("echo my status line")', { timeout: 30_000 });
    await page.waitForTimeout(600);
    results.offerOwn = await limits.$eval('#offer', (e) => e.innerText);
    check('the offer names the person\'s status line and says it is kept', results.offerOwn.includes('echo my status line') && results.offerOwn.includes('chain.json') && results.offerOwn.includes('padding'));
    await shot('limits-4-offer-own');
    await limits.click('#install');
    limits = await frameWith('#uninstall', 60_000);
    await page.waitForTimeout(600);
    const ownOn = readJson(claudeSettings);
    check('with a status line: its command is KeepPlain\'s, its padding stays', JSON.stringify(ownOn.statusLine) === JSON.stringify({ ...own, type: 'command', command: ours }), ownOn.statusLine);
    check('the person\'s status line is kept in chain.json', JSON.stringify(readJson(join(limitsDir, 'chain.json')).statusLine) === JSON.stringify(own));

    // 7c. A reading, given as Claude Code gives it: the status line command from settings.json, run by a shell, with
    // Claude Code's JSON on stdin. The person's own line still prints.
    const sec = (ms) => Math.floor(ms / 1000);
    const input = {
        hook_event_name: 'Status',
        session_id: '5f1e2d3c-1111-4e8a-9b2f-00a7c3e5d1aa',
        transcript_path: join(SB, 'claude', 'projects', 'x.jsonl'),
        cwd: workspace,
        model: { id: 'claude-opus-5-5', display_name: 'Opus' },
        workspace: { current_dir: workspace, project_dir: workspace },
        version: '2.1.340',
        rate_limits: { five_hour: { used_percentage: 34, resets_at: sec(Date.now() + 2.3 * 3600_000) }, seven_day: { used_percentage: 61, resets_at: sec(Date.now() + 3.2 * 86400_000) } },
    };
    const printed = execSync(ownOn.statusLine.command, { input: JSON.stringify(input), env, encoding: 'utf8' }).trim();
    check('the status line still prints the person\'s own line', printed === 'my status line', printed);
    check('the reading is kept in samples.jsonl', readFileSync(join(limitsDir, 'samples.jsonl'), 'utf8').includes('"h":[34,'));
    await limits.click('#refresh');
    results.limitsBar = await barText('Claude 5h 34%');
    check('the status bar shows the percents', results.limitsBar.includes('5h 34%') && results.limitsBar.includes('wk 61%'), results.limitsBar);
    await limits.waitForSelector('#agent-claude .win', { timeout: 30_000 });
    await page.waitForTimeout(600);
    results.limits = await pageText(limits);
    await shot('limits', true);

    // 7d. Off again: the person's status line back, byte for byte.
    await limits.click('#uninstall');
    limits = await frameWith('#install', 60_000);
    await page.waitForTimeout(600);
    check('turned off: the person\'s settings.json is byte for byte as it was', readFileSync(claudeSettings, 'utf8') === ownBefore);
    check('chain.json is gone', !existsSync(join(limitsDir, 'chain.json')));
    check('the readings stay', existsSync(join(limitsDir, 'samples.jsonl')));
    await shot('limits-5-off-own');
    await command('View: Close All Editors');
    await page.waitForTimeout(500);

    // 7e. On again, with the person's status line, and a reading: the rest of the run (and the store pictures) has the
    // percents in the status bar.
    await command('KeepPlain: Show Plan Usage Limits');
    limits = await frameWith('#install', 30_000);
    await limits.click('#install');
    limits = await frameWith('#uninstall', 60_000);
    execSync(readJson(claudeSettings).statusLine.command, { input: JSON.stringify(input), env, encoding: 'utf8' });
    await limits.click('#refresh');
    results.limitsBarAgain = await barText('Claude 5h 34%');
    check('on again, the status bar shows the percents', results.limitsBarAgain.includes('wk 61%'), results.limitsBarAgain);
    await command('View: Close All Editors');
    await page.waitForTimeout(500);
    await command('KeepPlain: Search Coding Agent Sessions');
    view = await frameWith('#q', 30_000);

    // 7f. The search, and a hit opened beside it at the turn found: the store card's first picture. The words are in
    // a Cursor session and two Claude Code ones; the Claude Code webhook session opens at the reply that has them.
    const search = async (query, pick, head) => {
        await view.fill('#q', query);
        // The recent sessions are .hit too: wait for the list that answers this query.
        await view.waitForSelector(`#results[data-query="${query}"] .hit`, { timeout: 20_000 });
        await page.waitForTimeout(800);
        const hits = await view.$$eval('.hit', (els) => els.map((e) => e.innerText.replace(/\s+/g, ' ').trim()));
        await view.click(`.hit:has-text("${pick}")`);
        const opened = await frameWith(`.kp-head:has-text("${head}")`, 30_000);
        await opened.waitForSelector('.kp-target', { timeout: 30_000 });
        await page.waitForTimeout(1200);
        return {
            query,
            hits,
            session: await opened.$eval('.kp-head', (e) => e.innerText.replace(/\s+/g, ' ').trim()),
            target: await opened.$eval('.kp-target', (e) => e.innerText.replace(/\s+/g, ' ').trim().slice(0, 300)),
        };
    };
    results.search = await search(option('query') ?? 'idempotency key', 'webhook', 'webhook');
    log('search:', results.search);

    // The session's way back into its agent, as the KeepPlain app's Session screen has it. The sandbox's Claude Code
    // is a stand-in (sessions.mjs) that only says what it was started with; the session ids are the files' names.
    results.resumeChecks = [];
    const checkResume = (what, ok, detail) => {
        results.resumeChecks.push({ what, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) });
        log(ok ? 'ok  ' : 'FAIL', what);
    };
    const claudeFile = (words) => {
        const dir = join(SB, 'claude', 'projects', workspace.replace(/[^A-Za-z0-9]/g, '-'));
        return readdirSync(dir).find((f) => readFileSync(join(dir, f), 'utf8').includes(words))?.replace(/\.jsonl$/, '');
    };
    const standIn = join(SB, 'bin', 'claude.cmd');
    const resumeOf = (f) =>
        f.$eval('#resume', (box) => ({
            buttons: [...box.querySelectorAll('button')].map((b) => b.innerText.trim()),
            first: box.querySelector('button.primary')?.innerText.trim() ?? null,
            copy: box.querySelector('#resume-copy')?.title ?? null,
            why: box.querySelector('.kp-why')?.innerText.trim() ?? null,
            said: box.querySelector('.kp-said')?.innerText.trim() ?? null,
        }));
    // An app opens claude: links on this computer (Windows' association, asked as the extension asks it): the Claude app is
    // installed, so a session it ran has Open in Claude. It is never pressed here: it would start that real app.
    const { hasHandler } = require(join(ROOT, 'src', 'resume.js'));
    results.claudeAppHere = await hasHandler('claude');
    const retryId = claudeFile('The payment webhook sometimes fails');
    let opened = await frameWith('#resume-terminal', 60_000);
    results.resumeApp = await resumeOf(opened);
    const line = (id) => `Set-Location -LiteralPath '${workspace}'; & '${standIn}' --resume ${id}`;
    if (results.claudeAppHere) checkResume('a session the Claude app ran: Open in Claude first, then In a terminal and Copy command', JSON.stringify(results.resumeApp.buttons) === JSON.stringify(['Open in Claude', 'In a terminal', 'Copy command']) && results.resumeApp.first === 'Open in Claude', results.resumeApp);
    else checkResume('no app opens claude: links here: Continue in Claude Code and Copy command', JSON.stringify(results.resumeApp.buttons) === JSON.stringify(['Continue in Claude Code', 'Copy command']), results.resumeApp);
    checkResume('Copy command: into its folder, then the Claude Code the program found with --resume and its id', results.resumeApp.copy?.endsWith(line(retryId)), results.resumeApp.copy);
    await shot('search', true);

    // 7g. Another search: a Claude Code answer and a Codex one; the Claude Code question opened at its answer. Begun in
    // a terminal, not in the Claude app: Continue in Claude Code, which opens the editor's terminal with its command.
    results.session = await search('cents', 'prices in cents', 'prices in cents');
    log('session:', results.session);
    const centsId = claudeFile('prices in cents');
    // The agents' commands were read while the Sessions view was in sight: the buttons come with the session, not
    // seconds after it (the owner's complaint of 07.12: about ten seconds on his computer).
    const shown = Date.now();
    opened = await frameWith('.kp-head:has-text("prices in cents") #resume-terminal', 60_000);
    results.resumeTerminalMs = Date.now() - shown;
    checkResume('the buttons come with the session (within 2 s of it showing)', results.resumeTerminalMs < 2000, results.resumeTerminalMs);
    results.resumeTerminal = await resumeOf(opened);
    checkResume('a session begun in a terminal: Continue in Claude Code, then Copy command', JSON.stringify(results.resumeTerminal.buttons) === JSON.stringify(['Continue in Claude Code', 'Copy command']), results.resumeTerminal.buttons);
    await shot('session', true);
    await opened.click('#resume-terminal');
    await opened.waitForSelector('.kp-said', { timeout: 30_000 });
    results.resumeTerminal.said = (await resumeOf(opened)).said;
    checkResume('it says a terminal opened in the session\'s folder', results.resumeTerminal.said?.startsWith(`A terminal opened in ${workspace}`), results.resumeTerminal.said);
    const started = join(SB, 'bin', 'started.txt');
    for (const until = Date.now() + 30_000; !existsSync(started) && Date.now() < until; ) await page.waitForTimeout(300);
    results.standInStarted = existsSync(started) ? readFileSync(started, 'utf8').trim() : null;
    checkResume('the agent\'s program ran once, with --resume and the session\'s id, in its folder', results.standInStarted === `claude --resume ${centsId}|${workspace}`, results.standInStarted);
    results.terminalText = await page
        // The agent's lines and then PowerShell's prompt after it: they may come a moment apart.
        .waitForSelector('.xterm-rows:has-text("In the folder"):has-text("PS ")', { timeout: 30_000 })
        .then((e) => e.innerText())
        .catch(() => null);
    checkResume('the editor\'s terminal shows what the agent printed, and stays open', results.terminalText?.includes(`started as: claude --resume ${centsId}`) && results.terminalText?.includes('PS '), results.terminalText);
    await page.waitForTimeout(800);
    await shot('resume-terminal');
    await command('View: Close All Editors');
    await page.waitForTimeout(500);

    // 7h. The terminal was used last for Claude Code: the session the app ran now has In a terminal first. (A command
    // goes through the Explorer, which takes the side bar: the search view is shown again.)
    await command('KeepPlain: Search Coding Agent Sessions');
    view = await frameWith('#q', 30_000);
    await search(option('query') ?? 'idempotency key', 'webhook', 'webhook');
    opened = await frameWith('#resume-terminal', 60_000);
    results.resumeAfter = await resumeOf(opened);
    if (results.claudeAppHere) checkResume('the one used last goes first: In a terminal, then Open in Claude', JSON.stringify(results.resumeAfter.buttons) === JSON.stringify(['In a terminal', 'Open in Claude', 'Copy command']) && results.resumeAfter.first === 'In a terminal', results.resumeAfter);

    // 7h2. A file the session names opens from its page (the owner's request of 08.12): the path in a call's head, shown
    // short ("…/src/webhooks/payment.ts" when long), is a link to the whole file on this computer; a click opens it
    // beside the session and does not fold or unfold the call.
    results.fileChecks = [];
    const checkFile = (what, ok, detail) => {
        results.fileChecks.push({ what, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) });
        log(ok ? 'ok  ' : 'FAIL', what);
    };
    opened = await frameWith('code.kp-file', 30_000).catch(() => null);
    results.fileLinks = opened ? await opened.$$eval('code.kp-file', (e) => e.map((x) => ({ shown: x.textContent, path: x.dataset.path, inSummary: Boolean(x.closest('summary')) }))) : [];
    const paymentFile = join(workspace, 'src', 'webhooks', 'payment.ts');
    const link = results.fileLinks.find((l) => l.inSummary && l.path?.toLowerCase() === paymentFile.toLowerCase());
    checkFile('the path in a call\'s head is a link to the whole file', link, results.fileLinks);
    if (link) {
        const before = await opened.$eval(`summary code.kp-file[data-path="${link.path.replace(/\\/g, '\\\\')}"]`, (e) => e.closest('details').open);
        await opened.click(`summary code.kp-file[data-path="${link.path.replace(/\\/g, '\\\\')}"]`);
        const tab = await page.waitForSelector('.tabs-container .tab[aria-label^="payment.ts"]', { timeout: 15_000 }).catch(() => null);
        results.fileOpened = tab ? await tab.getAttribute('aria-label') : null;
        checkFile('a click opens the file in the editor', results.fileOpened, results.fileOpened);
        results.fileGroups = await page.$$eval('.editor-group-container', (g) => g.length);
        checkFile('beside the session: the session stays in its own group', results.fileGroups >= 2, results.fileGroups);
        const after = await opened.$eval(`summary code.kp-file[data-path="${link.path.replace(/\\/g, '\\\\')}"]`, (e) => e.closest('details').open);
        checkFile('the call is neither folded nor unfolded by it', before === after, { before, after });
        await page.waitForTimeout(600);
        await shot('session-file', true);
    }

    // 7i. Codex: its program is not in the sandbox, so there is no command, and the page says why. Cursor: no way to
    // continue its sessions is confirmed, so nothing at all.
    await search('partial refund', 'refund one line', 'refund one line');
    opened = await frameWith('.kp-head:has-text("refund one line") .kp-why:not(.kp-pending)', 60_000);
    results.resumeCodex = await resumeOf(opened);
    checkResume('Codex without its program: no buttons, and why', results.resumeCodex.buttons.length === 0 && results.resumeCodex.why === 'No program of Codex on this computer can continue it in a terminal.', results.resumeCodex);
    await shot('resume-codex');
    await search('nightly report', 'nightly report', 'nightly report');
    opened = await frameWith('.kp-head:has-text("nightly report")', 30_000);
    await page.waitForTimeout(3000);
    results.resumeCursor = await opened.$eval('#resume', (e) => e.innerHTML.trim());
    checkResume('Cursor: no buttons and no words', results.resumeCursor === '', results.resumeCursor);
    await command('View: Close All Editors');
    await page.waitForTimeout(500);
    await command('View: Hide Panel');
    await page.waitForTimeout(500);

    // 8. The session behind line 15 of payment.ts: the note at the end of the line, and its hover.
    await toWorkbench();
    await page.keyboard.press('Control+P');
    await page.waitForSelector('.quick-input-widget input', { state: 'visible' });
    await page.keyboard.type('payment.ts');
    await page.waitForTimeout(600);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1200);
    await page.waitForSelector('.quick-input-widget', { state: 'hidden' });
    await page.click('.monaco-editor .view-lines');
    await page.keyboard.press('Control+G');
    await page.waitForSelector('.quick-input-widget input', { state: 'visible' });
    await page.waitForTimeout(300);
    results.goTo = await page.inputValue('.quick-input-widget input');
    await page.keyboard.type('15');
    await page.waitForTimeout(300);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    results.cursorLine = await page.locator('.statusbar-item:has-text("Ln ")').first().innerText().catch(() => null);
    // The note is a decoration's text after the line: VS Code draws it as the ::after of an empty span.
    const findNote = () =>
        page.evaluate(() => {
            for (const s of document.querySelectorAll('.view-lines span')) {
                const text = getComputedStyle(s, '::after').content;
                if (text && text.includes('Claude Code')) {
                    const r = s.getBoundingClientRect();
                    return { text: JSON.parse(text), x: r.x, y: r.y, width: r.width, height: r.height };
                }
            }
            return null;
        });
    let note = null;
    for (const until = Date.now() + 60_000; !note && Date.now() < until; ) note = (await findNote()) ?? (await page.waitForTimeout(500), null);
    results.blame = note?.text ?? null;
    log('blame:', results.blame);
    if (note) {
        await page.mouse.move(note.x + Math.max(note.width, 200) / 2, note.y + note.height / 2);
        results.hover = await page
            .waitForSelector('.monaco-hover:has-text("Open the session")', { timeout: 10_000 })
            .then((h) => h.innerText())
            .catch(() => null);
        await page.waitForTimeout(600);
    }
    await shot('blame', true);
    if (results.hover) {
        // The hover's link opens that session at the edit.
        await page.click('.monaco-hover a:has-text("Open the session")');
        const opened = await frameWith('.kp-target', 30_000);
        await page.waitForTimeout(800);
        results.blameOpened = await opened.$eval('.kp-head', (e) => e.innerText.replace(/\s+/g, ' ').trim());
        results.blameTarget = await opened.$eval('.kp-target', (e) => e.innerText.slice(0, 300));
        log('blame opened:', results.blameOpened);
        await shot('blame-opened');
    }
} finally {
    writeFileSync(join(SHOTS, 'results.json'), JSON.stringify(results, null, 2));
    await app.close().catch(() => {});
}
log('done', JSON.stringify(results, null, 2));
const failed = [...(results.limitsChecks ?? []), ...(results.scopeChecks ?? []), ...(results.resumeChecks ?? []), ...(results.fileChecks ?? [])].filter((c) => !c.ok);
if (!results.fileChecks?.length) failed.push({ what: 'the file steps did not run' });
if (!results.resumeChecks?.length) failed.push({ what: 'the resume steps did not run' });
if (!results.scopeChecks?.length) failed.push({ what: 'the project steps did not run' });
if (failed.length || !results.blame || !results.blameOpened) {
    console.error('FAILED:', failed.map((c) => c.what).join('; ') || 'blame');
    process.exitCode = 1;
}

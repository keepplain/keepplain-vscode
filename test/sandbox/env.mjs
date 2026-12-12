// The environment every program of a sandbox run gets: KeepPlain, the agents, the home folder and the app data all point
// into the sandbox, the time zone is UTC, and PATH holds only the sandbox's stand-in for Claude Code (bin, sessions.mjs),
// Windows' own folders and Git. Nothing of the person's own folders or profile is reachable through it; the system's
// app associations only where a program asks them (the extension asks whether an app opens claude: links). Used by make.mjs, probe.mjs
// and live.mjs.
import { join } from 'node:path';

/** The sandbox folder: KEEPPLAIN_VSCODE_SANDBOX, else .sandbox beside this repository's test folder. */
export const SANDBOX = process.env.KEEPPLAIN_VSCODE_SANDBOX || join(import.meta.dirname, '..', '..', '.sandbox');
export const SB = join(SANDBOX, 'sb');

/** Claude Code's settings.json in the sandbox, without a status line, as a person keeps it (two spaces, LF, a last newline). */
export const CLAUDE_SETTINGS = `${JSON.stringify({ model: 'opus', permissions: { allow: ['Bash(npm test:*)', 'Bash(git status)'] }, includeCoAuthoredBy: false }, null, 2)}
`;

/** Variables an agent sets for the commands it runs: kept out, so nothing here passes for an agent's shell. */
const AGENT_VARIABLES = ['CLAUDECODE', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_SESSION_ID', 'CLAUDE_CODE_ENTRYPOINT', 'CODEX_THREAD_ID', 'PI_SESSION_ID', 'PI_SESSION_FILE', 'CURSOR_AGENT', 'CURSOR_TRACE_ID', 'CURSOR_TRANSCRIPT_PATH', 'ANTIGRAVITY_CONVERSATION_ID', 'ELECTRON_RUN_AS_NODE'];

export function sandboxEnv(sb = SB) {
    const keep = ['SystemRoot', 'SYSTEMROOT', 'windir', 'ComSpec', 'TEMP', 'TMP', 'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'OS', 'PATHEXT', 'SystemDrive', 'ProgramData', 'ProgramFiles', 'ProgramFiles(x86)', 'CommonProgramFiles'];
    const env = Object.fromEntries(keep.filter((k) => process.env[k] && !AGENT_VARIABLES.includes(k)).map((k) => [k, process.env[k]]));
    const home = join(sb, 'home');

    return {
        ...env,
        PATH: process.platform === 'win32' ? `${join(sb, 'bin')};C:\\Windows\\System32;C:\\Windows;C:\\Windows\\System32\\WindowsPowerShell\\v1.0;C:\\Program Files\\Git\\cmd` : `${join(sb, 'bin')}:/usr/bin:/bin`,
        KEEPPLAIN_HOME: join(sb, 'kp'),
        CLAUDE_CONFIG_DIR: join(sb, 'claude'),
        CODEX_HOME: join(sb, 'codex'),
        CURSOR_CONFIG_DIR: join(sb, 'cursor'),
        PI_CODING_AGENT_DIR: join(sb, 'pi'),
        USERPROFILE: home,
        HOME: home,
        HOMEDRIVE: home.slice(0, 2),
        HOMEPATH: home.slice(2),
        APPDATA: join(sb, 'appdata'),
        LOCALAPPDATA: join(sb, 'local'),
        KEEPPLAIN_APP_DATA: join(sb, 'appdata', 'KeepPlain'),
        KEEPPLAIN_NO_UPDATE_CHECK: '1',
        GIT_CONFIG_NOSYSTEM: '1',
        TZ: 'UTC',
    };
}

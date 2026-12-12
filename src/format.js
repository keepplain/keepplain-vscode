// Words and numbers the views show, as pure functions (the unit tests load this file under Node).
'use strict';

const AGENTS = { 'claude-code': 'Claude Code', claude: 'Claude Code', codex: 'Codex', cursor: 'Cursor', pi: 'Pi', antigravity: 'Antigravity' };
const agentName = (id, given) => given || AGENTS[id] || id || 'Agent';

/** "3 days ago", "just now": from an ISO time or ms. Dates are said relative, never in the computer's time zone. */
function ago(at, now = Date.now()) {
    const t = typeof at === 'number' ? at : Date.parse(at);
    if (!Number.isFinite(t)) return '';
    const s = Math.max(0, Math.round((now - t) / 1000));
    if (s < 60) return 'just now';
    const m = Math.round(s / 60);
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} h ago`;
    const d = Math.round(h / 24);
    if (d < 45) return d === 1 ? 'yesterday' : `${d} days ago`;
    const mo = Math.round(d / 30);

    return mo < 12 ? `${mo} months ago` : `${Math.round(mo / 12)} years ago`;
}

/** The first line of a text, cut at n characters with an ellipsis. */
function gist(text, n = 80) {
    const line = String(text ?? '').split('\n').find((l) => l.trim()) ?? '';
    const t = line.trim().replace(/\s+/g, ' ');

    return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
}

/** "in 2 h 18 min", "in 3 days": until an epoch-seconds reset. */
function resetsIn(seconds, now = Date.now()) {
    if (!Number.isFinite(seconds)) return '';
    const min = Math.max(0, Math.round((seconds * 1000 - now) / 60_000));
    if (min < 60) return `in ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 48) return `in ${h} h${min % 60 ? ` ${min % 60} min` : ''}`;

    return `in ${Math.round(h / 24)} days`;
}

/** The KeepPlain app's thresholds (keepplain-desktop src/renderer/limits.js): attention from 75 %, an error from 95 %. */
const LIMIT_WARN = 75;
const LIMIT_BAD = 95;
const level = (p) => (!Number.isFinite(p) ? null : p >= LIMIT_BAD ? 'bad' : p >= LIMIT_WARN ? 'warn' : null);

const PLANS = {
    claude: { pro: 'Pro', max_5x: 'Max 5x', max_20x: 'Max 20x', max: 'Max', team: 'Team', enterprise: 'Enterprise' },
    codex: { free: 'Free', go: 'Go', plus: 'Plus', pro: 'Pro', team: 'Team', business: 'Business', enterprise: 'Enterprise', edu: 'Edu' },
};
const planName = (agent, plan) => PLANS[agent]?.[plan] ?? (plan ? String(plan).replace(/_/g, ' ') : null);

/**
 * A window of `keepplain limits status` ([percent, resets_at seconds] | null) as it stands now: {percent, resets, level}
 * or {reset: true} when its reset time has passed (what it is now is not known: the old percent is not shown), or null.
 */
function windowNow(w, now = Date.now()) {
    if (!Array.isArray(w) || !Number.isFinite(Number(w[0]))) return null;
    const resetAt = Number(w[1]);
    if (Number.isFinite(resetAt) && resetAt * 1000 <= now) return { reset: true };
    const percent = Math.round(Number(w[0]));

    return { percent, resets: resetsIn(resetAt, now), level: level(percent) };
}

/** Which agent the status bar shows: the setting's, or (auto) the one whose last reading is the newest. */
function pickAgent(statuses, setting = 'auto') {
    const has = (s) => s && (s.fiveHour || s.week);
    if (setting !== 'auto') return has(statuses[setting]) ? setting : null;
    const ready = Object.entries(statuses).filter(([, s]) => has(s));
    if (!ready.length) return null;

    return ready.sort((a, b) => (b[1].last ?? 0) - (a[1].last ?? 0))[0][0];
}

const short = { claude: 'Claude', codex: 'Codex' };
const part = (label, w) => (!w ? `${label} —` : w.reset ? `${label} reset` : `${label} ${w.percent}%`);

/** The status bar's text and level for one agent's status: "Claude 5h 34% · wk 61%". */
function statusText(agent, status, now = Date.now()) {
    const h = windowNow(status.fiveHour, now);
    const w = windowNow(status.week, now);
    const levels = [h?.level, w?.level];

    return { text: `${short[agent]} ${part('5h', h)} · ${part('wk', w)}`, level: levels.includes('bad') ? 'bad' : levels.includes('warn') ? 'warn' : null };
}

/** Why no agent edit is behind a line, in words (blame.edits LineEdit.none; serve.mjs, the blame section). */
const NONE = {
    by_hand: 'Changed by hand: the snapshots saw it change while no agent was at work.',
    between_turns: 'Changed between the agent’s turns: by hand, or by another session at work then.',
    during_turns: 'Changed while the agent was at work, by no edit of its own: its agent or another session.',
    not_in_edits: 'No agent edit on this computer wrote this line.',
    cut: 'An agent edit is kept only in part here: not checked.',
    withheld: 'The file may hold secrets: its edits are not kept.',
    before_index: 'Committed before KeepPlain held any session of this project.',
    no_session: 'No session behind its commit, in the time KeepPlain holds.',
    session_gone: 'Its commit names a session that is not on this computer.',
    not_indexed_yet: 'Its session is on this computer but not read yet.',
    not_read_yet: 'KeepPlain has not read the sessions of that time yet.',
    not_asked: 'Older than the commits looked at.',
    uncommitted: 'Not committed, and no agent edit wrote it.',
    team_session: 'Its commit came from a session on the site, not on this computer.',
};
const noneWords = (why) => NONE[why] ?? 'No agent session is known to have written this line.';

module.exports = { AGENTS, agentName, ago, gist, resetsIn, LIMIT_WARN, LIMIT_BAD, level, planName, windowNow, pickAgent, statusText, noneWords };

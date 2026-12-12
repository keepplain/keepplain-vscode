// The Plan usage limits page: each agent's two windows as bars, as the KeepPlain app's Plan limits screen shows them now;
// for Claude Code, recording turned on or off here, with what it changes said before the click.
const vscode = acquireVsCodeApi();
const app = document.getElementById('app');
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** `code` in a sentence, the rest escaped. */
const words = (t) => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>');

function windowHtml(label, w) {
    if (!w) return `<div class="win"><div class="small">${label}</div><div class="big faint">—</div></div>`;
    if (w.reset) return `<div class="win"><div class="small">${label}</div><div class="big faint">reset</div><div class="small">The window reset since the last reading.</div></div>`;
    const word = w.level === 'bad' ? '<span class="badge bad">At the limit</span>' : w.level === 'warn' ? '<span class="badge warn">Close to the limit</span>' : '';
    return `<div class="win"><div class="small">${label}</div><div class="big">${w.percent}%${word}</div><div class="meter ${w.level ?? ''}"><span style="width:${Math.min(100, Math.max(0, w.percent))}%"></span></div><div class="small">${100 - w.percent}% left${w.resets ? ` · resets ${esc(w.resets)}` : ''}</div></div>`;
}

function offerHtml(o, busy) {
    return `<div class="offer" id="offer">
<h3>Record Claude Code's limits on this computer</h3>
<p class="small">Claude Code tells its status line, after every answer, how much of the plan's two windows is used. To read it, KeepPlain becomes that status line. <strong>Turn on</strong> runs <code>keepplain limits install</code>, the same as the KeepPlain app's Plan limits, and changes this:</p>
<ul class="small">${o.steps.map((s) => `<li>${words(s)}</li>`).join('')}</ul>
<p class="small">${words(o.off)}</p>
<div class="actions"><button class="primary" id="install" ${busy ? 'disabled' : ''}>${busy === 'install' ? 'Turning on…' : 'Turn on'}</button><button id="hide">Not now</button></div>
</div>`;
}

window.addEventListener('message', ({ data: m }) => {
    if (m.type !== 'limits') return;
    app.innerHTML = `<h1>Plan usage limits</h1>${m.problem ? `<p class="problem">${esc(m.problem)}</p>` : ''}${m.agents
        .map(
            (a) => `<section id="agent-${esc(a.agent)}"><h2>${esc(a.name)}${a.plan ? ` <span class="small">· ${esc(a.plan)}</span>` : ''}${a.last ? ` <span class="small">· read ${esc(a.last)}</span>` : ''}</h2>
${a.note ? `<p class="small note">${esc(a.note)}</p>` : ''}
${a.windows?.length ? `<div class="grid">${a.windows.map(([label, w]) => windowHtml(label, w)).join('')}</div>` : ''}
${a.agent === 'claude' && m.offer ? offerHtml(m.offer, m.busy) : ''}
${a.agent === 'claude' && m.recording ? `<p class="small recording">Recorded through Claude Code's status line. <a href="#" id="uninstall">${m.busy === 'uninstall' ? 'Turning off…' : 'Turn off'}</a> ${words(m.recording.off.replace(/^Turn off /, ''))}</p>` : ''}</section>`,
        )
        .join('')}<p class="small">Read on this computer by the KeepPlain program, from what Claude Code and Codex write. Nothing is sent anywhere. <a href="#" id="refresh">Read again</a></p>`;
    const on = (id, type) =>
        document.getElementById(id)?.addEventListener('click', (e) => {
            e.preventDefault();
            vscode.postMessage({ type });
        });
    on('refresh', 'refresh');
    on('install', 'install');
    on('uninstall', 'uninstall');
    on('hide', 'hide');
});
vscode.postMessage({ type: 'ready' });

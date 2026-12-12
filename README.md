All your coding agents' sessions in one searchable place, on your computer. No account.

![A search on the left; on the right, the Claude Code session it found, opened at the reply that matched](media/screenshots/search.png)

KeepPlain brings the session history of Claude Code, Codex, Cursor, Pi and other coding agents into your editor:

- **Search every agent's history.** Type what you remember: a word from your prompt, an error, a file. KeepPlain finds the sessions of every agent on this computer and opens the one you pick at the very turn that matched. The sessions of the folder you have open come first; All projects shows the rest. A file the session read or changed opens with a click on its path.
- **Pick a session up where it stopped.** Continue a Claude Code, Codex or Pi session in the editor's terminal, open it in the Claude or Codex app, or copy the command.
- **Usage limits in the status bar.** How much of the five-hour and weekly windows of your Claude Code and Codex plans is used, and when each resets.
- **The session behind a line of code.** Put the cursor on a line an agent wrote: its end shows which agent wrote it, and the request it answered. One click opens that session at the edit.

## Search

![A search finds a Claude Code question and a Codex answer; the question is open at its answer](media/screenshots/session.png)

The Sessions view searches this project, or all of them. Results show the agent, when, the project and the words around the match. A session opens in an editor tab, drawn turn by turn: the prompts, the replies, the tool calls and the diffs.

## Continue a session

At the top of a session, the same buttons as in the KeepPlain app:

- **Continue in Claude Code** (Codex, Pi) opens the editor's terminal in the session's folder and runs the agent's own resume command there (`claude --resume <id>`, `codex resume <id>`, `pi --session <id>`), with the agent's program that KeepPlain found on this computer.
- **Open in Claude** / **Open in Codex** opens the conversation in the agent's desktop app, when that app ran it and is installed. Beside it the terminal button reads **In a terminal**; the one you used last for that agent goes first.
- **Copy command** copies the same command, for a terminal of your own.

When a session cannot go on (its file or folder is gone, it is a subagent's, the agent's program is not on this computer), the page says why instead. Cursor and Antigravity sessions have no button: neither has a confirmed way to resume a session from outside.

## Usage limits

![Claude Code and Codex limits in the status bar and on the limits page](media/screenshots/limits.png)

The status bar turns yellow at 75 % and red at 95 %. Codex writes its limits into its own session files, so they show up as soon as you have a Codex session from the last four weeks.

Claude Code tells its limits only to its status line, so recording them needs your yes. Until then the status bar says *Claude limits: turn on*, and the limits page says exactly what turning on changes before you click:

- KeepPlain becomes Claude Code's status line: one entry, `statusLine`, in Claude Code's `settings.json`. Nothing else in the file changes, and a copy of it is kept.
- A status line you already have is kept and still shows what it shows now.
- After each answer KeepPlain keeps the two percents and when each window resets, on this computer.

The percents show from Claude Code's next answer in the terminal. *Turn off* on the same page puts your status line back as it was.

## The session behind a line

![The agent and the request behind the current line](media/screenshots/blame.png)

KeepPlain matches the lines of a saved file in a git repository with the edits agents made in their sessions on this computer. It says how sure it is, and when no agent wrote a line it says why (by hand, before KeepPlain read the project, and so on).

## Getting started

1. Open KeepPlain in the activity bar.
2. The first time, it offers to download the KeepPlain program: one file from the project's GitHub releases, checked against its SHA-256 before it is used. Nothing is downloaded until you press the button, nothing else is installed, and your PATH stays as it is. If you already have the KeepPlain app or program, it is found and used.
3. Press **Read my sessions**. KeepPlain reads the sessions your agents keep on this computer into a local index (a few seconds for hundreds of sessions), then the search is ready.

Agents read: Claude Code, Codex, Cursor, Pi, Antigravity, and others the KeepPlain program supports. Windows, macOS and Linux.

## Privacy

- No account, no sign-in, no telemetry. The extension sends nothing anywhere.
- Your sessions are read on this computer and stay there. KeepPlain reads the agents' session files and never changes them. The one file of an agent it writes is Claude Code's `settings.json`, and only when you turn on recording Claude Code's limits (see Usage limits).
- An agent's program or app is started only when you press Continue or Open in a session. To know whether the Claude or Codex app is installed, the extension asks the system which app opens `claude:` or `codex:` links (on Windows through the system's own file association lookup; nothing is written).
- The index lives in `.keepplain` in your home folder, with the KeepPlain program.
- The one request the KeepPlain program makes on its own: while it runs, it fetches the public table of model prices from keepplain.com (no token, nothing about you or your sessions). The KeepPlain app has a switch to turn it off.
- The program download comes from GitHub, and only when you press the button.

## Open source

MIT. The extension: [github.com/keepplain/keepplain-vscode](https://github.com/keepplain/keepplain-vscode). The program it runs: [github.com/keepplain/keepplain-plugin](https://github.com/keepplain/keepplain-plugin). More at [keepplain.com](https://keepplain.com).

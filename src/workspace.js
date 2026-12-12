// Which project of the index this window's folder is: a project whose root holds the folder (or is it). The paths are
// compared where they really are (realpath), not as written: the index keeps a project's root as the agent saw it, and
// one folder has several spellings on Windows: a junction (E:\dev pointing at F:\dev), a mapped drive, a short 8.3
// name, a letter's case. Without this a window on F:\dev\shop found no project for sessions run in E:\dev\shop and
// showed every project's sessions.
'use strict';

const { realpathSync } = require('node:fs');
const path = require('node:path');

/** A folder as it really is, in one spelling: through links and junctions, long names, the case folded where the system folds it. */
function realFolder(p, { platform = process.platform, realpath = realpathSync.native } = {}) {
    let s = path.resolve(String(p));
    try {
        s = realpath(s);
    } catch {
        // Not on this computer (any more): compared as written.
    }
    s = s.replace(/\\/g, '/').replace(/\/+$/, '');

    return platform === 'win32' || platform === 'darwin' ? s.toLowerCase() : s;
}

/**
 * The project of $folders among $projects (sessions.projects: {key, name, root}), or null. Where several hold a folder
 * (a repository inside another), the deepest root.
 */
function projectOf(projects, folders, options = {}) {
    const here = folders.map((f) => realFolder(f, options));
    const inside = (root, folder) => folder === root || folder.startsWith(`${root}/`);
    let best = null;
    for (const p of projects ?? []) {
        if (!p?.root) continue;
        const root = realFolder(p.root, options);
        if (here.some((f) => inside(root, f)) && (!best || root.length > best.root.length)) best = { project: p, root };
    }

    return best?.project ?? null;
}

module.exports = { realFolder, projectOf };

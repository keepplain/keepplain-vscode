// From the requirement: the Sessions view shows this window's project by default, whichever spelling of its folder the
// window and the index use (on 07.12 the owner's window on F:\dev\coders.talk found nothing because the index kept
// E:\dev\coders.talk, E:\dev being a junction to F:\dev). A real junction (a symlink elsewhere) in a temporary folder.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { projectOf } = require('../../src/workspace.js');

test('a project kept under a junction is this window\'s, and the other way round', (t) => {
    const top = mkdtempSync(join(tmpdir(), 'kp-ws-'));
    t.after(() => rmSync(top, { recursive: true, force: true }));
    const real = join(top, 'real');
    mkdirSync(join(real, 'shop', 'src'), { recursive: true });
    mkdirSync(join(real, 'shop-site'), { recursive: true });
    const link = join(top, 'link');
    symlinkSync(real, link, process.platform === 'win32' ? 'junction' : 'dir');
    const shop = { key: 'shop', name: 'shop', root: join(link, 'shop') };
    const site = { key: 'site', name: 'shop-site', root: join(link, 'shop-site') };

    assert.equal(projectOf([site, shop], [join(real, 'shop')])?.key, 'shop');
    assert.equal(projectOf([site, shop], [join(real, 'shop', 'src')])?.key, 'shop');
    assert.equal(projectOf([{ ...shop, root: join(real, 'shop') }], [join(link, 'shop')])?.key, 'shop');
    // A name that only begins the same is another folder.
    assert.equal(projectOf([shop], [join(real, 'shop-site')]), null);
});

test('a repository inside another: the deepest root; a folder of no project: none', () => {
    const outer = { key: 'outer', root: 'C:\\dev\\mono' };
    const inner = { key: 'inner', root: 'C:\\dev\\mono\\packages\\api' };
    const win = { platform: 'win32', realpath: (p) => p };
    assert.equal(projectOf([outer, inner], ['C:\\dev\\mono\\packages\\api\\src'], win)?.key, 'inner');
    assert.equal(projectOf([outer, inner], ['c:\\DEV\\Mono\\docs'], win)?.key, 'outer');
    assert.equal(projectOf([outer, inner], ['C:\\dev\\other'], win), null);
});

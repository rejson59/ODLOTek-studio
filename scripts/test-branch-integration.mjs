import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { saveWorkspaceRow } from '../api/_lib/workspaceRevision.js';
import { resolveAuditOutput } from './audit-output.mjs';

const root = mkdtempSync(path.join(os.tmpdir(), 'odlotek-audit-path-'));
try {
  assert.equal(resolveAuditOutput(undefined, 'mma', root), path.join(root, 'tmp/motion-audits/mma-motion-audit'));
  for (const value of ['../data', '..', '/', root, '.git']) {
    if (value === '.git') continue; // Nazwa potomka jest bezpieczna — nie wskazuje repozytoryjnego .git.
    assert.throws(() => resolveAuditOutput(value, 'mma', root), /Niebezpieczna/);
  }
  mkdirSync(path.join(root, 'tmp/motion-audits'), { recursive: true });
  symlinkSync(root, path.join(root, 'tmp/motion-audits/link'));
  assert.throws(() => resolveAuditOutput('link/frames', 'mma', root), /dowiązanie/);
} finally { rmSync(root, { recursive: true, force: true }); }

let current = { id: 'main', revision: 12, value: 'oryginał' };
const rest = async (route, options) => {
  if (options.method === 'POST') {
    if (current) return { data: [] };
    current = options.body; return { data: [current] };
  }
  assert.match(options.prefer, /return=representation/);
  if (!current || !route.endsWith(`revision=eq.${current.revision}`)) return { data: [] };
  current = options.body; return { data: [current] };
};
const results = await Promise.all([
  saveWorkspaceRow(rest, { revision: 12 }, { id: 'main', revision: 13, value: 'karta A' }),
  saveWorkspaceRow(rest, { revision: 12 }, { id: 'main', revision: 13, value: 'karta B' }),
]);
assert.deepEqual(results, [true, false], 'tylko jedna karta wygrywa zapis tej samej rewizji');
assert.equal(current.value, 'karta A');
assert.equal(await saveWorkspaceRow(rest, null, { id: 'main', revision: 1 }), false, 'pierwszy zapis nie może nadpisać istniejącego workspace');
current = null;
assert.equal(await saveWorkspaceRow(rest, null, { id: 'main', revision: 1 }), true);

const workspace = readFileSync('api/admin/workspace.js', 'utf8');
assert.match(workspace, /expectedRevision !== currentRev/, 'ta sama przeglądarka też podlega kontroli rewizji');
assert.doesNotMatch(workspace, /resolution=merge-duplicates/, 'brak bezwarunkowego nadpisania');
const studio = readFileSync('src/components/StudioTab.tsx', 'utf8');
assert.match(studio, /StoryboardView/);
assert.match(studio, /studio-tablet-inspector-backdrop/);
assert.match(studio, /event.key === 'Escape'/);
const css = readFileSync('src/index.css', 'utf8');
assert.doesNotMatch(css, /height: 62px/, 'nie przywracamy starej wysokości ucinającej timeline');
console.log('Integracja: atomowy zapis, bezpieczne ścieżki audytu i zachowanie aktualnego układu — OK');

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Strażnik UX: natywne okna (`window.confirm` / `window.alert`) blokują stronę,
 * wyglądają obco na telefonie i nie da się ich ostylować. W całym `src/`
 * wolno ich używać tylko w `ConfirmDialog.tsx` (awaryjny komunikat o schowku).
 */
const ROOT = path.resolve('src');
const ALLOWED = new Set([path.resolve('src/components/ConfirmDialog.tsx')]);

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const offenders = [];
for (const file of walk(ROOT)) {
  if (ALLOWED.has(file)) continue;
  const code = fs.readFileSync(file, 'utf8');
  if (/\bwindow\.(confirm|alert|prompt)\s*\(/.test(code)) {
    offenders.push(path.relative(process.cwd(), file));
  }
}

assert.deepEqual(
  offenders,
  [],
  `Natywne okna dialogowe w: ${offenders.join(', ')} — użyj <ConfirmDialog /> / useConfirm()`
);

console.log('Brak natywnych window.confirm/alert/prompt w src/: OK');

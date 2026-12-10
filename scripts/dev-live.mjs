#!/usr/bin/env node
// Studio lokalnie, ale na PRAWDZIWYCH danych: dev-server Vite + proxy /api do produkcji.
//
// Po co: gdy deploy na Vercelu jest zablokowany (limit 100 deployów/dobę), a trzeba
// nagrywać z nowym interfejsem. Dzięki proxy logujesz się swoim hasłem studia,
// widzisz swój workspace z Supabase i nagrywasz do tych samych zasobów co zwykle —
// po odblokowaniu limitu produkcja pokaże dokładnie to samo.
//
// Użycie:
//   npm run dev:live                       # celuje w https://odlotek.vercel.app
//   ODLOTEK_API_PROXY=http://127.0.0.1:3000 npm run dev:live

import { spawn } from 'node:child_process';

const target = (process.env.ODLOTEK_API_PROXY || 'https://odlotek.vercel.app').replace(/\/+$/, '');
const port = process.env.PORT || '5173';

console.log('');
console.log('  ODLOTek Studio — tryb LIVE');
console.log(`  dane i nagrania: ${target}/api`);
console.log(`  otwórz:          http://localhost:${port}/studio`);
console.log('  (Ctrl+C kończy; mocki z pamięci są wyłączone)');
console.log('');

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const child = spawn(npx, ['vite', '--host', '0.0.0.0', '--port', port], {
  stdio: 'inherit',
  env: { ...process.env, ODLOTEK_API_PROXY: target },
});

child.on('close', (code) => process.exit(code ?? 0));
child.on('error', (err) => {
  console.error('[live] Nie udało się uruchomić Vite:', err.message);
  process.exit(1);
});

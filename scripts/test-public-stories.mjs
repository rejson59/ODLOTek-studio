import assert from 'node:assert/strict';
import { publicStory, safeVideoUrl, sortByStatusPriority } from '../api/_lib/publicStories.js';
import handler from '../api/stories.js';

assert.equal(safeVideoUrl('javascript:alert(1)'), null);
assert.equal(safeVideoUrl('https://youtube.com.evil.example/watch'), null);
assert.equal(safeVideoUrl('https://youtube.com@evil.example/watch'), null);
assert.equal(safeVideoUrl('https://youtu.be/abc'), 'https://youtu.be/abc');
const privateRow = { id: '12345678-1234-1234-1234-123456789012', status: 'planned', title: 'tajny tytuł', content: 'prywatna treść', author_name: 'autor', ip_hash: 'hash', admin_note: 'notatka', video_url: 'https://youtu.be/abc' };
// Tytuł jest zawsze publiczny: wystarczy `title`, nie trzeba `public_title`.
assert.deepEqual(publicStory(privateRow), { title: 'tajny tytuł', status: 'planned', videoUrl: null });
assert.deepEqual(publicStory({ ...privateRow, public_title: 'Tytuł' }), { title: 'Tytuł', status: 'planned', videoUrl: null });
assert.equal(publicStory({ ...privateRow, status: 'recorded', public_title: 'Za zgodą' }).videoUrl, 'https://youtu.be/abc');
assert.equal(publicStory({ ...privateRow, status: 'new', title: '   ' }), null);
assert.equal(publicStory({ ...privateRow, status: 'rejected' }), null);
process.env.SUPABASE_URL = 'https://example.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
/** @type {any} */
let inserted;
let spamEvents = [];
globalThis.fetch = async (url, options = {}) => {
  if (url.includes('odlotek_workspace')) return new Response('[]');
  // Antyspam czyta ostatnie zgłoszenia i zdarzenia spamowe tego IP.
  if (url.includes('odlotek_spam_events')) {
    if (options.method === 'POST') { spamEvents.push(JSON.parse(options.body)); return new Response('[]'); }
    return new Response('[]');
  }
  if (url.includes('ip_hash=') && options.method !== 'POST' && url.includes('select=title,content,created_at')) return new Response('[]');
  if (options.method === 'POST') { inserted = JSON.parse(options.body); return new Response(JSON.stringify([{ id: privateRow.id, created_at: '2026-01-01' }])); }
  if (url.includes('ip_hash')) return new Response('[]', { headers: { 'content-range': '*/0' } });
  return new Response(JSON.stringify([{ ...privateRow, public_title: 'Tytuł' }]), { headers: { 'content-range': '0-0/1' } });
};
async function run(method, body) {
  const result = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(v) { this.body = JSON.parse(v); } };
  await handler({ method, url: '/api/stories?page=0', body, headers: {}, socket: {} }, result);
  return result;
}
const get = await run('GET');
assert.equal(get.statusCode, 200);
assert.deepEqual(get.body.stories, [publicStory({ ...privateRow, public_title: 'Tytuł' })]);
assert(!JSON.stringify(get.body).includes('tajny'));
const base = { storyType: 'real', isAnonymous: true, title: 'Prywatny tytuł', content: 'To jest wystarczająco długa testowa historia.', consentYoutube: true };
assert.equal((await run('POST', base)).statusCode, 201);
// Każdy tytuł jest publiczny — bez pytania o zgodę.
assert.equal(inserted?.public_title, base.title);
// ── Antyspam w praktyce ────────────────────────────────────────────────────
// Honeypot: bot wypełnia ukryte pole → dostaje 201, ale NIC nie trafia do bazy.
inserted = undefined;
assert.equal((await run('POST', { ...base, website: 'http://spam.example' })).statusCode, 201);
assert.equal(inserted, undefined);
assert.ok(spamEvents.some((e) => e.reason === 'honeypot'));

// Formularz wysłany w 1 sekundę → ciche przyjęcie, bez zapisu.
inserted = undefined;
assert.equal((await run('POST', { ...base, formOpenedAt: Date.now() - 1000 })).statusCode, 201);
assert.equal(inserted, undefined);

// Prawdziwa historia (człowiek pisze 30 s) nadal przechodzi.
inserted = undefined;
assert.equal((await run('POST', { ...base, formOpenedAt: Date.now() - 30_000 })).statusCode, 201);
assert.equal(inserted?.title, base.title);

// Wklejone w kółko → odrzucone z komunikatem, bez zapisu.
inserted = undefined;
const spam = await run('POST', {
  ...base,
  title: 'kiedy waliem koniakiedy waliem konia',
  content: 'kiedy waliem konia kiedy waliem konia kiedy waliem konia kiedy waliem konia',
  formOpenedAt: Date.now() - 30_000,
});
assert.equal(spam.statusCode, 429);
assert.ok(spam.body?.error?.length > 10);
assert.equal(inserted, undefined);

console.log('Public story projection, link validation, always-public title, antyspam: OK');

// Kolejność na stronie głównej: robiące się → w planach → nowe.
{
  const ordered = sortByStatusPriority([
    { title: 'Nowa A', status: 'new' },
    { title: 'W planach', status: 'planned' },
    { title: 'Robi się', status: 'processing' },
    { title: 'Nowa B', status: 'new' },
    { title: 'W planach 2', status: 'planned' },
  ]);
  assert.deepEqual(ordered.map((s) => s.status), ['processing', 'planned', 'planned', 'new', 'new']);
  // Stabilnie: w obrębie grupy zostaje kolejność wejściowa (najnowsze pierwsze).
  assert.deepEqual(ordered.map((s) => s.title), ['Robi się', 'W planach', 'W planach 2', 'Nowa A', 'Nowa B']);
}

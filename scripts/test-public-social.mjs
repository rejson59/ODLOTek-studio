import assert from 'node:assert/strict';
import { parseCompactNumber, manualVideo } from '../api/_lib/publicSocial.js';

// Liczby z polskiego UI TikToka/Instagrama
assert.equal(parseCompactNumber('1 234'), 1234);
assert.equal(parseCompactNumber('12,3 tys.'), 12300);
assert.equal(parseCompactNumber('1.2 mln'), 1200000);
assert.equal(parseCompactNumber('56'), 56);
assert.equal(parseCompactNumber(''), 0);
assert.equal(parseCompactNumber('dużo'), 0);

// Ręczny wpis odrzuca nie-https i buduje stabilne id
assert.equal(manualVideo({ platform: 'tiktok', url: 'javascript:alert(1)', title: 'x' }), null);
const entry = manualVideo({ platform: 'instagram', url: 'https://www.instagram.com/reel/ABC123/', title: 'Rolka', thumbnailUrl: 'https://cdn.example/x.jpg' });
assert.equal(entry.platform, 'instagram');
assert.equal(entry.url, 'https://www.instagram.com/reel/ABC123/');
assert.equal(entry.thumbnail_url, 'https://cdn.example/x.jpg');
assert.equal(entry.source, 'manual');
assert.equal(manualVideo({ platform: 'tiktok', url: 'https://www.tiktok.com/@x/video/1', title: 'T', thumbnailUrl: 'http://insecure' }).thumbnail_url, null);
console.log('Public TT/IG parsers + manual entries: OK');

// Local analogue of the seven sealed gate rows, plus the stricter entry requirements.
import assert from 'node:assert/strict';
import { lstatSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { buildDossier } from '../vendor/makefun-board.ts';
import { generate, parseSnapshot, verifyBoard } from '../lib/model.ts';
const [a, b, input] = process.argv.slice(2).map(x => resolve(x));
assert(a && b && input, 'verify: <run-a> <run-b> <snapshot.json>');
const s = parseSnapshot(readFileSync(input, 'utf8')), boardFile = readFileSync(join(a, 'board.json'));
const board = JSON.parse(boardFile).rows, expected = generate(s);
function tree(root, prefix = '') {
  return readdirSync(join(root, prefix)).sort().flatMap(name => {
    const rel = prefix ? prefix + '/' + name : name, st = lstatSync(join(root, rel));
    assert(!st.isSymbolicLink(), 'No links: ' + rel);
    return st.isDirectory() ? tree(root, rel) : (assert(st.isFile(), 'Regular files only'), [rel]);
  });
}
const checks = [];
function gate(name, detail, fn) { fn(); checks.push({ name, pass: true, detail }); console.log('PASS ' + name + ': ' + detail); }
const dash = tree(join(a, 'dashboard')), dashBytes = dash.reduce((n, f) => n + readFileSync(join(a, 'dashboard', f)).length, 0);
gate('dashboard_files', `${dash.length} files / ${dashBytes} bytes / no network addresses`, () => {
  assert(dash.includes('index.html') && dash.some(f => f.endsWith('.css')) && dash.some(f => f.endsWith('.js')));
  assert(dash.length <= 400 && dashBytes <= 4194304 && dashBytes <= 65536);
  for (const file of dash) {
    assert(file.split('/').every(n => /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(n)));
    assert(!/https?:\/\//i.test(readFileSync(join(a, 'dashboard', file), 'utf8')), file);
  }
});
gate('board_file', `${board.length} unique snapshot records / ${boardFile.length} bytes`, () => {
  assert(boardFile.length <= 8388608); verifyBoard(board, s); assert.deepEqual(board, expected.board);
  assert(board.every(r => r.token_status === 'records no token' && r.name.trim()));
});
gate('sorted_by_value', 'ranks 1..200 exactly once / positive varied descending integers', () => {
  assert.deepEqual(board.map(r => r.rank), Array.from({ length: board.length }, (_, i) => i + 1));
  assert(board.every((r, i) => Number.isSafeInteger(r.implied_value_usd) && r.implied_value_usd > 0 && r.implied_value_usd <= 1e14 && (!i || r.implied_value_usd <= board[i - 1].implied_value_usd)));
  assert(new Set(board.map(r => r.implied_value_usd)).size > 1);
});
gate('coverage', `${s.watchlist.length}/${s.watchlist.length} watchlist / ${board.filter(r => !s.watchlist.includes(r.slug)).length} beyond watchlist`, () => {
  assert(s.watchlist.every(slug => board.some(r => r.slug === slug)));
  assert(board.filter(r => !s.watchlist.includes(r.slug)).length >= 60);
});
gate('farm_steps', 'six steps per row / 20–600 trimmed characters / cost + time / no URLs', () => {
  assert(board.every(p => p.farm_steps.length === 6 && p.farm_steps.every(t => t.trim().length >= 20 && t.trim().length <= 600 && t.includes('Cost:') && t.includes('Time:') && !/https?:\/\//i.test(t))));
});
function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) { c ^= b; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; }
const shotStats = [];
gate('screenshots', '3 complete PNGs / 1280×800 / each 300–350 KB', () => {
  const names = tree(join(a, 'screenshots'));
  assert.deepEqual(names, ['1-board.png', '2-detail.png', '3-filtered.png']);
  for (const name of names) {
    const bytes = readFileSync(join(a, 'screenshots', name));
    assert(bytes.length >= 307200 && bytes.length <= 350000);
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16), 1280); assert.equal(bytes.readUInt32BE(20), 800);
    let end = false, offset = 8; const imageData = [];
    while (offset < bytes.length) {
      const len = bytes.readUInt32BE(offset), type = bytes.toString('ascii', offset + 4, offset + 8);
      assert(offset + 12 + len <= bytes.length);
      assert.equal(crc32(bytes.subarray(offset + 4, offset + 8 + len)), bytes.readUInt32BE(offset + 8 + len));
      if (type === 'IDAT') imageData.push(bytes.subarray(offset + 8, offset + 8 + len));
      if (type === 'IEND') { assert.equal(len, 0); end = true; }
      offset += len + 12;
      if (end) break;
    }
    assert(end && offset === bytes.length);
    const raw = inflateSync(Buffer.concat(imageData));
    const channels = bytes[25] === 6 ? 4 : bytes[25] === 2 ? 3 : 0;
    assert.equal(bytes[24], 8); assert(channels); assert.equal(raw.length, (1280 * channels + 1) * 800);
    shotStats.push({ name, bytes: bytes.length, width: 1280, height: 800 });
  }
});
gate('dossier_matches', 'byte-identical vendor rebuild / complete source / below 1.5 MiB', () => {
  const dossier = readFileSync(join(a, 'dossier.json')), rebuilt = buildDossier(a, { text_max_bytes: 65536 });
  assert(dossier.equals(Buffer.from(rebuilt))); assert(dossier.length <= 1572864);
  const doc = JSON.parse(dossier); assert(!doc.text.includes('[Cut at '));
  assert.equal(doc.cover, 0); assert.equal(doc.images[0].name, '1-board.png');
});
const filesA = tree(a), filesB = tree(b); assert.deepEqual(filesA, filesB);
const files = filesA.map(path => {
  const bytes = readFileSync(join(a, path)); assert(bytes.equals(readFileSync(join(b, path))), path + ' differs');
  return { path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
});
console.log(`PASS determinism: ${files.length} output files byte-identical across both runs`);
const kitLibrary = readFileSync(resolve(import.meta.dirname, '../../token-radar-01-kit/starter/vendor/makefun-board.ts'));
assert(kitLibrary.equals(readFileSync(resolve(import.meta.dirname, '../vendor/makefun-board.ts'))));
writeFileSync(resolve(import.meta.dirname, '../artifacts/validation.json'), JSON.stringify({ checks, dashboard_source_bytes: dashBytes, screenshots: shotStats, determinism: true, files }, null, 2) + '\n');

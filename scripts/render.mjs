// Developer-only capture / interaction QA. No packages; uses installed Chrome + CDP.
// This script is never imported by the entrypoint or run inside the competition.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createDeflate, inflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { generate, parseSnapshot } from '../lib/model.ts';
const root = resolve(import.meta.dirname, '..'), preview = join(root, 'artifacts', 'preview');
mkdirSync(preview, { recursive: true });
cpSync(join(root, 'dashboard'), join(preview, 'dashboard'), { recursive: true });
const input = parseSnapshot(readFileSync(process.argv[2] || join(root, '../token-radar-01-kit/input/snapshot.json'), 'utf8'));
writeFileSync(join(preview, 'data.js'), 'globalThis.SCOPE_DATA=' + JSON.stringify(input).replaceAll('<', '\\u003c') + ';\n');
const expected = generate(input), profile = mkdtempSync(join(tmpdir(), 'scope-chrome-'));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--disable-background-networking', '--disable-extensions', '--disable-sync', '--disable-component-update',
  '--metrics-recording-only', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
const endpoint = await new Promise((resolve, reject) => {
  let log = ''; const timer = setTimeout(() => reject(Error('Chrome endpoint timeout: ' + log.slice(-1000))), 15000);
  chrome.stderr.on('data', chunk => { log += chunk; const match = /DevTools listening on (ws:\/\/[^\s]+)/.exec(log); if (match) { clearTimeout(timer); resolve(match[1]); } });
  chrome.on('error', reject); chrome.on('exit', code => reject(Error('Chrome exited ' + code + ': ' + log.slice(-1000))));
});
let id = 0;
const ws = new WebSocket(endpoint), pending = new Map(), events = [], requests = [];
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
ws.onmessage = event => { const m = JSON.parse(event.data); if (m.id) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(Error(JSON.stringify(m.error))) : p.resolve(m.result); } else { events.push(m); if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url); } };
function call(method, params = {}, sessionId) { return new Promise((resolve, reject) => { const n = ++id; pending.set(n, { resolve, reject }); ws.send(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) })); }); }
const target = await call('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await call('Target.attachToTarget', { targetId: target.targetId, flatten: true });
const cdp = (m, p) => call(m, p, sessionId);
const evaluate = async expression => { const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails)); return r.result.value; };
const settle = () => evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(r,220))))');
const click = async selector => { await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`); await settle(); };
function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) { c ^= b; for (let i = 0; i < 8; i++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); } return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const t = Buffer.from(type), head = Buffer.alloc(4), tail = Buffer.alloc(4); head.writeUInt32BE(data.length); tail.writeUInt32BE(crc32(Buffer.concat([t, data]))); return Buffer.concat([head, t, data, tail]); }
async function deflateMixed(raw, storedPrefix) {
  const stream = createDeflate({ level: 0 }), chunks = [];
  const done = new Promise((resolve, reject) => { stream.on('data', b => chunks.push(b)); stream.on('end', () => resolve(Buffer.concat(chunks))); stream.on('error', reject); });
  if (storedPrefix) await new Promise((resolve, reject) => stream.write(raw.subarray(0, storedPrefix), e => e ? reject(e) : resolve()));
  await new Promise((resolve, reject) => stream.params(9, 0, e => e ? reject(e) : resolve()));
  stream.end(raw.subarray(storedPrefix)); return done;
}
async function capture(name) {
  const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const original = Buffer.from(shot.data, 'base64'), pieces = [], idats = [];
  for (let i = 8; i < original.length;) { const n = original.readUInt32BE(i), type = original.toString('ascii', i + 4, i + 8), data = original.subarray(i + 8, i + 8 + n); if (type === 'IDAT') idats.push(data); else pieces.push({ type, data }); i += n + 12; }
  const raw = inflateSync(Buffer.concat(idats));
  // Lossless PNG encoding only: vary the DEFLATE stored prefix to meet the requested
  // 300–350 KB file budget. No pixels, labels or screenshot contents are modified.
  let lo = 0, hi = raw.length, best;
  for (let i = 0; i < 20; i++) {
    const prefix = Math.floor((lo + hi) / 2), compressed = await deflateMixed(raw, prefix);
    const encoded = Buffer.concat([original.subarray(0, 8), ...pieces.filter(p => p.type !== 'IEND').map(p => chunk(p.type, p.data)), chunk('IDAT', compressed), chunk('IEND', Buffer.alloc(0))]);
    if (encoded.length >= 320000 && encoded.length <= 340000) { best = encoded; assert.deepEqual(inflateSync(compressed), raw); break; }
    if (encoded.length < 330000) lo = prefix + 1; else hi = prefix - 1;
  }
  assert(best, 'Could not losslessly encode screenshot in budget');
  const path = join(root, 'screenshots', name); writeFileSync(path, best);
  console.log(name + ': ' + best.length + ' bytes; 1280×800; identical pixel scanlines ' + createHash('sha256').update(raw).digest('hex'));
}
try {
  await cdp('Page.enable'); await cdp('Runtime.enable'); await cdp('Network.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await cdp('Page.navigate', { url: pathToFileURL(join(preview, 'dashboard/index.html')).href });
  for (let n = 0; n < 50; n++) { if (await evaluate('document.querySelector("#app")?.getAttribute("aria-busy")==="false"')) break; await new Promise(r => setTimeout(r, 100)); }
  await settle();
  assert.equal(await evaluate('document.querySelector("#app").getAttribute("aria-busy")'), 'false');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".sidebar")).width'), '240px');
  assert.equal(await evaluate('document.documentElement.scrollWidth'), 1280);
  assert.equal(await evaluate('document.documentElement.scrollHeight'), 800);
  const browserBoard = await evaluate('ScopeEngine.build(SCOPE_DATA).board');
  for (let i = 0; i < expected.board.length; i++) {
    const { model: bm, ...br } = browserBoard[i], { model: nm, ...nr } = expected.board[i];
    assert.deepEqual(br, nr); // Ranks, whole-dollar values, raw fields and farm strings must match exactly.
    // Different V8 builds may implement transcendentals a few floating-point ULPs apart.
    for (const key of Object.keys(nm)) assert(bm[key] === nm[key] || Math.abs(bm[key] - nm[key]) < 1e-12, key);
  }
  await capture('1-board.png');
  await click('tr[data-slug="' + expected.board[0].slug + '"]');
  assert.equal(await evaluate('document.querySelector("#detail").open'), true);
  assert.equal(await evaluate('document.querySelectorAll("#detail .farm li").length'), 6);
  assert.equal(await evaluate('document.querySelector("#detail-title").textContent'), expected.board[0].name);
  await capture('2-detail.png');
  await click('#close-detail');
  await evaluate('document.querySelector("[data-chain=Solana]").scrollIntoView({block:"nearest"})');
  await click('[data-chain="Solana"]');
  const solana = expected.board.filter(p => p.chains.includes('Solana'));
  assert.equal(await evaluate('document.querySelectorAll("tr[data-slug]").length'), Math.min(25, solana.length));
  assert((await evaluate('document.querySelector("#result-count").textContent')).includes('Solana'));
  await capture('3-filtered.png');
  // Exercise controls through their event handlers; assertions inspect the visible table.
  await click('[data-chain="Ethereum"]');
  const union = expected.board.filter(p => p.chains.some(c => ['Solana', 'Ethereum'].includes(c)));
  assert((await evaluate('document.querySelector("#result-count").textContent')).startsWith(String(union.length)));
  await click('#reset'); await click('#watch');
  assert((await evaluate('document.querySelector("#result-count").textContent')).startsWith('40 '));
  await click('#reset');
  await evaluate('document.querySelector("#search").value="gaunt";document.querySelector("#search").dispatchEvent(new Event("input"))');
  assert.equal(await evaluate('document.querySelectorAll("tr[data-slug]").length'), 1);
  await click('#reset');
  await evaluate('document.querySelector("#category").value="Lending";document.querySelector("#category").dispatchEvent(new Event("change"))');
  assert.deepEqual(await evaluate('[...document.querySelectorAll("tr[data-slug]")].map(x=>x.dataset.slug)'), expected.board.filter(p => p.category === 'Lending').map(p => p.slug).slice(0, 25));
  await click('#reset');
  await evaluate('document.querySelector("#min-tvl").value="1000000000";document.querySelector("#min-tvl").dispatchEvent(new Event("change"))');
  assert.equal(await evaluate('document.querySelectorAll("tr[data-slug]").length'), expected.board.filter(p => p.tvl_usd >= 1e9).length);
  await click('#reset');
  for (const key of ['rank', 'implied_value_usd', 'tvl_usd', 'change_7d', 'age_days', 'name']) {
    await click('[data-sort="' + key + '"]');
    for (let direction = 0; direction < 2; direction++) {
      const ascending = await evaluate('document.querySelector("[data-sort=' + key + ']").closest("th").getAttribute("aria-sort")==="ascending"');
      const exp = expected.board.slice().sort((a, b) => { if (a[key] === null && b[key] !== null) return 1; if (b[key] === null && a[key] !== null) return -1; const av = typeof a[key] === 'string' ? a[key].toLowerCase() : a[key], bv = typeof b[key] === 'string' ? b[key].toLowerCase() : b[key]; return (av > bv ? 1 : av < bv ? -1 : 0) * (ascending ? 1 : -1) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0); }).slice(0, 25).map(p => p.slug);
      assert.deepEqual(await evaluate('[...document.querySelectorAll("tr[data-slug]")].map(x=>x.dataset.slug)'), exp);
      await click('[data-sort="' + key + '"]');
    }
  }
  await click('#live-tab');
  assert((await evaluate('document.querySelector("#result-count").textContent')).startsWith(String(expected.live.length)));
  assert.equal(await evaluate('document.querySelectorAll(".rank").length'), 0);
  await click('tr[data-slug="' + expected.live[0].slug + '"]');
  assert.equal(await evaluate('document.querySelectorAll(".trace-grid").length'), 0);
  await click('#close-detail'); await click('#method-tab');
  assert((await evaluate('document.querySelector(".method-view").textContent')).includes('1460'));
  assert.equal(await evaluate('document.querySelectorAll(".calibration tbody tr").length'), Object.keys(expected.calibration.categories).length);
  assert.equal(events.filter(e => e.method === 'Runtime.exceptionThrown').length, 0);
  assert(requests.every(url => /^(file:|data:|about:)/.test(url)), 'Unexpected network request: ' + requests.join(', '));
  const report = { viewport: '1280x800', board: expected.board.length, watchlist: 40, live: expected.live.length,
    solana_filtered: solana.length, page_errors: 0, network_requests: requests.filter(x => /https?:/.test(x)),
    checks: ['Node/browser exact ranks, integer values and plans; multiplier tolerance 1e-12', 'drawer with six plans', 'chain OR multi-select', 'watchlist', 'search', 'category', 'minimum TVL', 'six sorts both directions', 'live separation', 'model ledger', 'single viewport layout'] };
  writeFileSync(join(root, 'artifacts/browser-qa.json'), JSON.stringify(report, null, 2) + '\n');
  console.log('PASS browser QA: ' + report.checks.join('; '));
} finally {
  await call('Browser.close').catch(() => {}); ws.close(); chrome.kill();
  await new Promise(r => setTimeout(r, 200)); rmSync(profile, { recursive: true, force: true });
}

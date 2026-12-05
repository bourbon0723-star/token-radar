import '../dashboard/engine.js';

export interface Protocol {
  slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; listed_at: string | null;
  mcap_usd: number | null; gecko_id: string | null; symbol: string | null;
}
export interface Snapshot { as_of: string; floor_usd: number; protocols: Protocol[]; watchlist: string[] }
const engine = (globalThis as unknown as { ScopeEngine: any }).ScopeEngine;
export const generate = (s: Snapshot) => engine.build(s);

export function parseSnapshot(text: string): Snapshot {
  const s = JSON.parse(text);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.as_of) || !Number.isFinite(Date.parse(s.as_of + 'T00:00:00Z'))) throw Error('Invalid as_of');
  if (!Number.isSafeInteger(s.floor_usd) || s.floor_usd <= 0 || !Array.isArray(s.protocols) || !Array.isArray(s.watchlist)) throw Error('Invalid snapshot shape');
  const seen = new Set<string>();
  for (const p of s.protocols) {
    if (!/^[^\s]{1,128}$/.test(p.slug) || !p.name?.trim() || seen.has(p.slug)) throw Error('Invalid or duplicate protocol');
    seen.add(p.slug);
    if (!Number.isSafeInteger(p.tvl_usd) || p.tvl_usd <= 0 || !Array.isArray(p.chains) || p.chains.some((x: unknown) => typeof x !== 'string')) throw Error('Invalid TVL or chains');
    for (const key of ['change_7d', 'mcap_usd']) if (p[key] !== null && !Number.isFinite(p[key])) throw Error('Invalid ' + key);
    for (const key of ['category', 'gecko_id', 'symbol']) if (p[key] !== null && typeof p[key] !== 'string') throw Error('Invalid ' + key);
    if (p.listed_at !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(p.listed_at) || !Number.isFinite(Date.parse(p.listed_at + 'T00:00:00Z')))) throw Error('Invalid listed_at');
  }
  if (new Set(s.watchlist).size !== s.watchlist.length || s.watchlist.some((x: string) => !seen.has(x))) throw Error('Invalid watchlist');
  if (s.protocols.some((p: Protocol) => s.watchlist.includes(p.slug) && !engine.preToken(p))) throw Error('Watchlist contains a token-recorded protocol');
  return s;
}

export function verifyBoard(rows: any[], s: Snapshot): void {
  const known = new Set(s.protocols.map(p => p.slug)), chosen = new Set(rows.map(r => r.slug));
  if (rows.length < 100 || rows.length > 4000 || chosen.size !== rows.length) throw Error('Invalid board size or duplicates');
  if (s.watchlist.some(x => !chosen.has(x)) || rows.filter(r => !s.watchlist.includes(r.slug)).length < 60) throw Error('Coverage failed');
  rows.forEach((r, i) => {
    if (!known.has(r.slug) || !engine.preToken(r) || r.rank !== i + 1) throw Error('Invalid ranked record');
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd < 1 || r.implied_value_usd > 1e14) throw Error('Invalid implied value');
    if (i && r.implied_value_usd > rows[i - 1].implied_value_usd) throw Error('Value order failed');
    if (r.farm_steps.length !== 6 || r.farm_steps.some((x: string) => x.trim().length < 20 || x.trim().length > 600 || !x.includes('Cost:') || !x.includes('Time:') || /https?:\/\//i.test(x))) throw Error('Farm plan failed');
  });
  if (rows[0].implied_value_usd === rows.at(-1).implied_value_usd) throw Error('Flat values');
}

// Scope / token-radar-01. Node 22.18+, standard library, offline and deterministic.
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate, parseSnapshot, verifyBoard } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
function option(key: string, fallback: string): string {
  const i = process.argv.indexOf('--' + key);
  const inline = process.argv.find(x => x.startsWith('--' + key + '='));
  if (i >= 0 && (!process.argv[i + 1] || process.argv[i + 1].startsWith('--'))) throw Error('Missing --' + key + ' value');
  return i >= 0 ? process.argv[i + 1] : inline ? inline.slice(key.length + 3) : fallback;
}
let input = resolve(option('input', '/input/snapshot.json'));
if (lstatSync(input).isDirectory()) input = join(input, 'snapshot.json');
const output = resolve(option('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output'));
if (output === root || output.startsWith(join(root, 'dashboard'))) throw Error('Output must be a separate directory');
if (existsSync(output) && readdirSync(output).length) throw Error('Use an empty output directory so stale files cannot enter the dossier');
const snapshot = parseSnapshot(readFileSync(input, 'utf8'));
const result = generate(snapshot);
verifyBoard(result.board, snapshot);
mkdirSync(output, { recursive: true });
writeFileSync(join(output, 'board.json'), JSON.stringify({ as_of: snapshot.as_of, model: 'scope-1', rows: result.board }) + '\n');
// The raw data lives beside dashboard/, leaving the dossier's 64 KiB for readable source.
// Browser and Node run the identical engine, including farm plans and cohort selection.
writeFileSync(join(output, 'data.js'), 'globalThis.SCOPE_DATA=' + JSON.stringify({
  as_of: snapshot.as_of, floor_usd: snapshot.floor_usd,
  protocols: snapshot.protocols, watchlist: snapshot.watchlist,
}).replaceAll('<', '\\u003c') + ';\n');

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const src = join(from, name), dest = join(to, name), stat = lstatSync(src);
    if (stat.isDirectory()) copyTree(src, dest);
    else if (stat.isFile()) copyFileSync(src, dest);
    else throw Error('Refusing non-regular asset: ' + src);
  }
}
copyTree(join(root, 'dashboard'), join(output, 'dashboard'));
copyTree(join(root, 'screenshots'), join(output, 'screenshots'));
const shots = readdirSync(join(output, 'screenshots')).filter(x => !x.startsWith('.')).sort();
if (shots.length !== 3) throw Error('Exactly three real browser screenshots are required');
writeFileSync(join(output, 'dossier.json'), buildDossier(output, {
  text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 },
  dashboard: { max_files: 400, max_bytes: 4194304 },
}));
console.log(`Scope: ${result.board.length} ranked; ${snapshot.watchlist.length} watchlist; ${result.live.length} live records separated.`);

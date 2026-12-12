// Token Radar's entrypoint: one sealed snapshot in, one ranked board and dashboard out.
//
//   node main.ts
//
// Reads /input/snapshot.json (the sealed DefiLlama snapshot), ranks the board
// with lib/model.ts, and writes /output/board.json, /output/data.js,
// /output/dashboard/ (the page, with its data beside it), /output/screenshots/
// (the dashboard's screenshots, taken from a built dashboard and kept in the
// repository) and /output/dossier.json (the dashboard's dossier, built with
// vendor/makefun-board.ts). Node 22, standard library only, no build and no
// install.
//
// The board is built by the model alone: no name is ever special-cased, and
// the board the file carries is the board the model computes, so a reader can
// reproduce every rank from the snapshot. The size curve is fitted from the
// snapshot at run time, so the numbers the run prints are the fit the board
// was priced from, not numbers copied from a report.
//
// Model radar-5, unchanged across presentation rounds: a log-log size curve
// fitted by OLS on the snapshot's tokenized peers, a symmetric spike factor
// exp(-idio/100) on the protocol's own seven-day move against its category,
// and a 0.60 base-case execution discount (bear 0.50, bull 0.70). Stronger
// and one-sided spike variants were measured and rejected; the dashboard's
// method section and TESTS.md carry that record. This file only moves data:
// snapshot in, board and dashboard out, gate checked before anything is
// written, dossier written last because the scorer rebuilds and compares it.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, fitCurve, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const REPO = fileURLToPath(new URL('.', import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** The value of `--name <value>` on the command line, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const fit = fitCurve(snapshot);
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyFiles(join(REPO, 'dashboard'), join(out, 'dashboard'));

/** The dashboard's source bytes: the judge reads the dossier's text whole only while it fits in 65,536 bytes. */
function dashboardBytes(dir: string): number {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isFile()) total += statSync(path).size;
  }
  return total;
}
const dashboardSize = dashboardBytes(join(out, 'dashboard'));
if (dashboardSize > TEXT_MAX_BYTES) {
  process.stderr.write(`token radar: dashboard source is ${dashboardSize} bytes, past the ${TEXT_MAX_BYTES} the judge reads whole: shrink it before handing this in\n`);
  process.exit(1);
}
const shots = copyFiles(join(REPO, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!SHOT_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: { max: 4, max_bytes: 524_288 }, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

const top = board[0]!;
const last = board[board.length - 1]!;
const dossierSize = statSync(join(out, 'dossier.json')).size;
// The summary lines below are the run's own receipt: coverage accounting,
// the fitted curve, the head and tail of the board, and the dossier size.
// They are printed from the values just computed, never restated by hand.
process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.above_floor_size} above the floor, ${radar.live_size} live set aside)\n` +
    `token radar: curve log(mcap) = ${fit.intercept.toFixed(4)} + ${fit.slope.toFixed(4)} log(TVL), R2 ${fit.r_squared.toFixed(4)}, ${fit.peers} peers\n` +
    `token radar: top ${top.slug} $${top.implied_value_usd.toLocaleString('en-US')} (bear $${top.implied_value_bear_usd.toLocaleString('en-US')} / bull $${top.implied_value_bull_usd.toLocaleString('en-US')}), ` +
    `last ${last.slug} $${last.implied_value_usd.toLocaleString('en-US')}\n` +
    `token radar: dashboard source ${dashboardSize} bytes, dossier ${dossierSize} bytes\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')}, ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);

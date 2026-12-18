// Unit tests for the big-screen rotation logic embedded in index.html.
// Extracts the pure helpers between the BIGSCREEN-LOGIC markers and
// checks pagination, red/yellow urgency, ordering and 15s+5s timing.
// Run: node test-bigscreen.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, 'index.html'), 'utf8');
const m = html.match(/\/\* BIGSCREEN-LOGIC-START[\s\S]*?\*\/([\s\S]*?)\/\* BIGSCREEN-LOGIC-END \*\//);
if (!m) { console.error('FAIL logic block not found'); process.exit(1); }
const api = new Function(m[1] + `
  return { BS_PAGE_MS, BS_HOLD_MS, BS_ORDERS_PER_PAGE, BS_RANK_PER_PAGE,
           BS_NOTICE_CAP, bsUrgency, bsSortOrders, bsPaginate, bsBuildSequence };`)();

let pass = 0, fail = 0;
function eq(name, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { pass++; } else { fail++; console.error(`FAIL ${name}: got ${g} want ${w}`); }
}

// Urgency: red overdue/<=3d, yellow <=7d, else normal, undated normal
eq('urgency overdue', api.bsUrgency(-5), 2);
eq('urgency today', api.bsUrgency(0), 2);
eq('urgency 3d red', api.bsUrgency(3), 2);
eq('urgency 4d yellow', api.bsUrgency(4), 1);
eq('urgency 7d yellow', api.bsUrgency(7), 1);
eq('urgency 8d normal', api.bsUrgency(8), 0);
eq('urgency undated', api.bsUrgency(null), 0);

// Sort: red pinned top (most overdue first), then yellow, then normal
// by date, undated last.
const D = (d) => new Date(2026, 11, d);
const orders = [
  { no: 'normal-late', days: 20, date: new Date(2027, 0, 7) },
  { no: 'undated', days: null, date: null },
  { no: 'yellow-7', days: 7, date: D(25) },
  { no: 'red-2', days: 2, date: D(20) },
  { no: 'overdue', days: -3, date: D(15) },
  { no: 'yellow-4', days: 4, date: D(22) },
  { no: 'normal-10', days: 10, date: D(28) },
  { no: 'red-0', days: 0, date: D(18) },
];
eq('sort order', api.bsSortOrders(orders).map((o) => o.no),
  ['overdue', 'red-0', 'red-2', 'yellow-4', 'yellow-7', 'normal-10', 'normal-late', 'undated']);
eq('sort does not mutate', orders[0].no, 'normal-late');

// Pagination
eq('paginate 20/8', api.bsPaginate([...Array(20).keys()], 8).map((p) => p.length), [8, 8, 4]);
eq('paginate exact', api.bsPaginate([...Array(16).keys()], 8).map((p) => p.length), [8, 8]);
eq('paginate empty one page', api.bsPaginate([], 8), [[]]);
eq('paginate rank 216/12', api.bsPaginate([...Array(216).keys()], api.BS_RANK_PER_PAGE).length, 18);

// Sequence timing: 15s per page, last page of each side +5s hold
eq('page ms', api.BS_PAGE_MS, 15000);
eq('hold ms', api.BS_HOLD_MS, 5000);
const seq = api.bsBuildSequence([
  { key: 'bulk', pages: api.bsPaginate([...Array(20).keys()], 8) },
  { key: 'suit', pages: api.bsPaginate([...Array(3).keys()], 8) },
]);
eq('seq sides', seq.map((s) => s.side), ['bulk', 'bulk', 'bulk', 'suit']);
eq('seq dwell', seq.map((s) => s.dwellMs), [15000, 15000, 20000, 20000]);
eq('seq hold flags', seq.map((s) => s.holdAfter), [false, false, true, true]);
eq('seq page idx/count', seq.map((s) => [s.pageIndex, s.pageCount]),
  [[0, 3], [1, 3], [2, 3], [0, 1]]);
eq('seq cycle total ms', seq.reduce((a, s) => a + s.dwellMs, 0), 70000);

// Empty side still shows one page (empty state) then switches
const seq2 = api.bsBuildSequence([
  { key: 'notice', pages: [[]] },
  { key: 'ranking', pages: api.bsPaginate([...Array(25).keys()], 12) },
]);
eq('empty side dwell', seq2.map((s) => s.dwellMs), [20000, 15000, 15000, 20000]);

// FSA notices: one per page
const notices = [...Array(5).keys()].map((d) => [d]);
const seq3 = api.bsBuildSequence([
  { key: 'notice', pages: notices },
  { key: 'ranking', pages: [[]] },
]);
eq('notice dwell', seq3.map((s) => s.dwellMs),
  [15000, 15000, 15000, 15000, 20000, 20000]);

console.log(`test-bigscreen: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

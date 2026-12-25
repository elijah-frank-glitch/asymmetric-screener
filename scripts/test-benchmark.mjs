// node scripts/test-benchmark.mjs [--coverage]
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { decodeCore } from "../src/corebin.js";
import {
  businessLens, compareMetric, metricValue, percentile, referenceGroup, MIN_PEERS, sameCurrencyOnly,
} from "../src/benchmark.js";

// Los duplicados, otros sectores y otras clases no deben entrar en la referencia.
const fixture = {
  n: 11,
  industries: ["Airlines", "Major Banks", "—"], industry: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2],
  countries: ["A", "B"], country: [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  sectors: ["Transportation", "Finance"], sector: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
  common: [1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1],
  name: ["A", "B", "C", "D", "E", "F", " a ", "G", "H", "I", "J"],
  isin: ["s1", "s2", null, null, "s5", "s6", "s7", "s2", null, null, null],
  cur: ["BRL", "USD", "BRL", "USD", "BRL", "USD", "BRL", "USD", "USD", "USD", "BRL"],
  cols: {
    mcap: Array(11).fill(50),
    revenue: [100, 25, 100, 400, 401, 24, 105, 114, 112, 100, 100],
    gm: [2, -5, 0, 2, 2, 11],
    price: [1, 2, 3, 4, 5, 6],
    founder: [0, 0, 0, 1, 1, 1],
    pt_upside: [-98, 8],
    runway: [50, 50],
    fcf: [0, -1],
    net_cash_pct: [100, 0], cash: [null, 0], debt: [100, 0],
    de: [-1, 0],
  },
};
const { peers } = referenceGroup(fixture, 0);
assert.deepEqual(peers.toSorted(), [1, 2, 3, 4, 5]);
// Al limitar el país se conserva el único registro local del ISIN s2.
assert.deepEqual(referenceGroup(fixture, 0, "country").peers.toSorted(), [2, 3, 4, 5, 7]);
assert.deepEqual(referenceGroup(fixture, 0, "size").peers.toSorted(), [1, 2, 3]);
assert.deepEqual(referenceGroup(fixture, 10).peers, []);
assert.equal(peers[0], 2);
assert.equal(businessLens(fixture, 9).financial, true);
const dist = compareMetric(fixture, "gm", 0, peers);
assert.deepEqual([dist.n, dist.q1, dist.median, dist.q3, dist.pct], [5, 0, 2, 2, 60]);
assert.equal(percentile([-4, -4, -4, -4, -4], -4), 50);
assert.equal(percentile([0, 1, 2, 3, 4], 0), 10);
assert.equal(percentile([0, 1, 2, 3, 4], null), null);
assert.equal(compareMetric(fixture, "founder", 0, peers).share, 60);
const prices = compareMetric(fixture, "price", 0, peers);
assert.deepEqual([prices.n, prices.median, prices.pct], [2, null, null]);
assert.equal(metricValue(fixture, "pt_upside", 0, 0), null);
assert.equal(metricValue(fixture, "net_cash_pct", 0, 0), null);
assert.equal(metricValue(fixture, "net_cash_pct", 1, 1), 0);
assert.equal(metricValue(fixture, "runway", 0, 0), null);
assert.equal(metricValue(fixture, "runway", 1, 1), 50);
assert.equal(metricValue(fixture, "de", 0, 0), null);
assert.equal(metricValue(fixture, "de", 1, 1), 0);
console.log("OK · exclusiones, empates, signos, ceros, moneda, cobertura y datos ausentes.");

// Reproduce la carga del navegador y comprueba medianas y posiciones con
// observaciones reales de los bloques publicados, sin depender de derived.json.
const root = new URL("../public/data/", import.meta.url);
const read = (file) => JSON.parse(readFileSync(new URL(file, root)));
if (existsSync(new URL("meta.json", root))) {
  const meta = read("meta.json");
  const D = { ...meta, ...decodeCore(readFileSync(new URL(meta.coreFile, root))) };
  for (const { id } of meta.catalog) {
    D.cols[id] ??= read("m/" + id + ".json");
    assert.equal(D.cols[id].length, meta.n, id);
  }
  const totals = process.argv.includes("--coverage") ? coverage(D) : null;
  for (const symbol of ["BMFBOVESPA:AZUL3", "NASDAQ:NVDA", "BME:SAN"]) {
    const i = D.sym.indexOf(symbol);
    if (i < 0) continue;
    const { peers } = referenceGroup(D, i);
    assert(!peers.includes(i));
    assert(peers.every((j) => D.industry[i] === D.industry[j] && D.common[j] && D.cols.mcap[j] > 0));
    const block = read("rows/" + Math.floor(i / meta.rowsBlock) + ".json");
    let covered = 0;
    for (const { id } of meta.catalog) {
      const s = compareMetric(D, id, i, peers);
      assert.equal(D.cols[id][i], block.vals[id][i % meta.rowsBlock], id + " · " + symbol);
      assert(s.n <= peers.length);
      assert(s.pct == null || (s.pct >= 0 && s.pct <= 100));
      if (s.n >= 5 && s.value != null) covered++;
      if (s.n >= 5) assert(s.q1 <= s.median && s.q3 >= s.median);
      else assert.equal(s.median, null);
      if (["roic", "om", "fcf_m", "roe", "roa", "rev_cagr5"].includes(id) && s.n >= 5) {
        const v = peers.map((j) => D.cols[id][j]).filter(Number.isFinite).sort((a, b) => a - b);
        assert.equal(s.n, v.length);
        const middle = Math.floor(v.length / 2);
        const expected = v.length % 2 ? v[middle] : (v[middle - 1] + v[middle]) / 2;
        assert(Math.abs(s.median - expected) < 1e-9);
        if (s.value != null) {
          const le = v.filter((x) => x <= s.value).length, lt = v.filter((x) => x < s.value).length;
          assert(Math.abs(s.pct - 50 * (le + lt) / v.length) < 1e-9);
        }
      }
    }
    if (totals) assert.equal(totals[i], covered);
    console.log(symbol, peers.length, "pares,", covered + "/" + meta.catalog.length, "métricas comparables.");
  }
}

// Para una empresa sin duplicados basta descontarla del total de su industria.
// Si se repite el nombre o ISIN se recalcula el conjunto exacto sin esa empresa.
function coverage(D) {
  const ids = D.catalog.map((m) => m.id);
  const counts = new Uint16Array(D.n), byMetric = Object.fromEntries(ids.map((id) => [id, 0]));
  const eligible = (j) => D.common[j] && D.cols.mcap[j] > 0;
  const key = (id, j) => sameCurrencyOnly(id) ? id + "|" + D.cur[j] : id;
  const name = (j) => D.name[j]?.trim().toLowerCase();
  const groups = D.industries.map(() => []);
  for (let j = 0; j < D.n; j++) groups[D.industry[j]].push(j);

  function duplicates(values) {
    const seen = new Set(), repeated = new Set();
    for (const x of values) {
      if (x && seen.has(x)) repeated.add(x);
      seen.add(x);
    }
    return repeated;
  }
  function tally(peers) {
    const reference = new Map();
    for (const j of peers) for (const id of ids) {
      if (metricValue(D, id, j, j) == null || (sameCurrencyOnly(id) && !D.cur[j])) continue;
      const k = key(id, j);
      reference.set(k, (reference.get(k) || 0) + 1);
    }
    return reference;
  }
  let available = 0;
  for (const [k, members] of groups.entries()) {
    const names = duplicates(members.map(name)), isins = duplicates(members.map((j) => D.isin[j]));
    const repeat = (j) => names.has(name(j)) || isins.has(D.isin[j]);
    const anchor = members.find((j) => !repeat(j) && eligible(j));
    const standard = anchor == null || D.industries[k] === "—" ? null :
      tally([anchor, ...referenceGroup(D, anchor).peers]);
    for (const i of members) {
      const direct = !standard || repeat(i);
      const reference = direct ? tally(referenceGroup(D, i).peers) : standard;
      const self = !direct && eligible(i) ? 1 : 0;
      for (const id of ids) {
        if (metricValue(D, id, i, i) == null) continue;
        available++;
        if ((reference.get(key(id, i)) || 0) - self < MIN_PEERS) continue;
        counts[i]++;
        byMetric[id]++;
      }
    }
  }
  const sorted = counts.slice().sort();
  const percentileAt = (p) => sorted[Math.floor((D.n - 1) * p)];
  console.log({
    fetchedAt: D.fetchedAt, companies: D.n, metrics: ids.length, cells: D.n * ids.length,
    minPeers: MIN_PEERS, available, comparable: counts.reduce((a, b) => a + b, 0),
    companiesWithoutComparison: counts.filter((x) => x === 0).length,
    q1: percentileAt(.25), median: percentileAt(.5), q3: percentileAt(.75), max: sorted.at(-1),
    leastCovered: Object.entries(byMetric).sort((a, b) => a[1] - b[1]).slice(0, 10),
  });
  return counts;
}

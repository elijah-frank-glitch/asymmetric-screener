// Pruebas de las piezas que dan vida a la galaxia, las fichas y las guías: historia anual, constelación, identidad y conceptos.
import assert from "node:assert/strict";
import { annualMetrics, timeline, worstYear, streak, growths } from "../src/annual.js";
import { constellation } from "../src/world/constellation.js";
import { identityOf, vitals, storyOf, IDENTITY_IDS, KINDS } from "../src/world/identity.js";
import { CONCEPTS, conceptById } from "../src/search/concepts.js";
import { TABS } from "../src/tabs.js";
import { TABS as SHARED } from "../src/share.js";
let n = 0; const test = (name, fn) => { fn(); n++; console.log("✓", name); };

test("un año que falta corta la racha en vez de saltarse", () => {
  assert.equal(worstYear([144, 120, 100], 3, 3), null); assert.ok(Math.abs(worstYear([172.8, 144, 120, 100], 3, 3) - 20) < 1e-9);
  assert.equal(worstYear([200, null, 100, 50, 25], 5, 3), null); assert.equal(streak([4, 3, 2, 5]), 2); assert.deepEqual(growths([110, 0]), [null]);
});
test("las métricas anuales no se inventan sin datos", () => { assert.ok(Object.values(annualMetrics(null)).every((x) => x === null)); });
test("la línea de tiempo va del pasado al presente y convierte con un solo factor", () => {
  const t = timeline([2025, [200, 100], [20, -5], [10, null], [120, 50], [0, 30]], 2); assert.deepEqual(t.map((x) => x.year), [2024, 2025]); assert.equal(t[1].rev, 400); assert.equal(t[1].g, 100); assert.equal(t[0].nm, -5); assert.equal(t[0].fcf, null); assert.equal(t[1].debt, 0);
});
// universo pequeño y conocido
const N = 60, col = (f) => Float64Array.from({ length: N }, (_, i) => f(i)), D = { n: N, ticker: Array.from({ length: N }, (_, i) => "T" + i), name: Array.from({ length: N }, (_, i) => "Empresa " + i), sym: Array.from({ length: N }, (_, i) => "X:T" + i),
  sectors: ["Technology Services", "Finance", "Energy Minerals"], industries: ["Packaged Software", "Major Banks", "Integrated Oil"], sector: Array.from({ length: N }, (_, i) => i % 3), industry: Array.from({ length: N }, (_, i) => i % 3), country: Array(N).fill(0),
  cols: { mcap: col((i) => 1e9 * (i + 1)), rev_g: col((i) => i), gm: col(() => 70), nm: col(() => 10), roic: col(() => 12), revenue: col(() => 1e9), fcf_m: col(() => 9), nd_ebitda: col(() => 6), beta: col(() => 1), rev_min5: col(() => NaN) } };
test("cada empresa ocupa un lugar propio en la galaxia", () => {
  const c = constellation(D); assert.equal(c.n, N); const at = new Set(); for (let i = 0; i < N; i++) { const p = [c.a[3 * i], c.a[3 * i + 1], c.a[3 * i + 2]]; assert.ok(p.every(Number.isFinite)); at.add(p.map((x) => x.toFixed(3)).join()); } assert.equal(at.size, N);
  assert.equal(c.sectors.reduce((s, x) => s + x.count, 0), N); assert.deepEqual([...constellation(D).a], [...c.a]);
});
test("la identidad es estable, y dos empresas del mismo sector no son iguales", () => {
  const a = identityOf(D, 3), b = identityOf(D, 6); assert.deepEqual(a.look, identityOf(D, 3).look); assert.notDeepEqual(a.look, b.look); assert.ok(a.look.kind >= 0 && a.look.kind < KINDS.length); assert.ok(a.catch.title.length > 8);
});
test("un rasgo sin dato no se dibuja, y un banco no se agrieta por su deuda", () => {
  const none = vitals(() => NaN); assert.equal(none.ring, 0); assert.equal(none.crack, 0); assert.equal(none.light, 0); assert.ok(identityOf(D, 0).look.crack > 0); assert.equal(identityOf(D, 1).look.crack, 0);
  assert.equal(storyOf(D, 0, () => NaN).id, "unknown"); assert.ok(IDENTITY_IDS.includes("rev_min5"));
});
test("un titular no usa en un banco medidas de fábrica", () => { const vals = { fcf_m: 60 }; const E = { ...D, cols: { ...D.cols, fcf_m: undefined, roic: undefined } }; assert.notEqual(identityOf(E, 1, vals).catch.id, "fcf_m"); assert.equal(identityOf(E, 0, vals).catch.id, "fcf_m"); });
test("el titular evita repetir la condición buscada", () => { const vals = { fcf_m: 60 }, E = { ...D, cols: { ...D.cols, fcf_m: undefined } }; assert.notEqual(identityOf(E, 0, vals, ["fcf_m"]).catch.id, "fcf_m"); });
test("cada concepto se explica y se puede cumplir", () => { for (const c of CONCEPTS) { assert.ok(c.why && c.miss && c.label, c.id); assert.ok(c.need >= 1 && c.need <= c.tests.length, c.id); assert.ok(c.tests.every((t) => t.say), c.id); assert.equal(conceptById[c.id].id, c.id); } });
test("las pestañas tienen nombre, propósito y enlace compartible", () => { assert.deepEqual([...TABS.map((t) => t[0])].sort(), [...SHARED].sort()); for (const [, label, why] of TABS) { assert.ok(label && why.length > 20); assert.ok(!/backtest|track|screener|\bml\b/i.test(label), label); } });
console.log(`${n} pruebas de mundos: bien`);

// Lógica de la portada y la ficha visual: ancla del precio y listas guardadas (datos no confiables).
import assert from "node:assert/strict";
import { priceHistory, timeOf } from "../src/priceHistory.js";

// Precio que sube 1 % al mes y cae 30 % después del último cierre mensual: la caída debe verse en el último tramo.
const date = "2026-11-18T00:00:00Z", now = timeOf(date), end = Math.floor(now) - 1, R = 0.01;
const before = (t) => 100 * (1 + R) ** (t - (end + 1)), price = 70;
const perf = (id) => { const m = { perf_1m: 1, perf_6m: 6, perf_1y: 12, perf_3y: 36, perf_5y: 60 }[id]; return 100 * (price / before(now - m) - 1); };
const returns = { end, rows: { "NYSE:X": ["ISIN", Array(60).fill(R * 1e6)] } }, base = { returns, sym: "NYSE:X", isin: "ISIN", price, perf, date };
const h = priceHistory(base);
assert.equal(h.rough, false); assert.deepEqual(h.pts.at(-1), [now, price]);
assert(Math.abs(h.pts.at(-2)[1] - 100) < 0.01, "el último cierre no debe coincidir con el precio actual"); assert.equal(h.pts.at(-2)[0], end + 1);
assert(h.pts.every((p, k) => !k || p[0] > h.pts[k - 1][0]));
const far = priceHistory({ ...base, sym: "TSE:1" }); assert.equal(far.rough, true); assert.equal(far.pts.length, 6);
assert.equal(priceHistory({ ...base, sym: "TSE:1", perf: () => NaN }), null); assert.equal(priceHistory({ ...base, price: NaN }), null);

// Listas: el contenido de localStorage puede venir roto o manipulado
const box = new Map([["asymmetric.watch.v1", '["NYSE:KO","NYSE:KO",5,null]'], ["asymmetric.lists.v1", '[{"id":"main","name":"x"},{"id":"l1","name":" Mi   lista ","syms":["A:B"]},{"id":"l1","name":"dup"},null,{"id":"l2","name":""}]'], ["asymmetric.recent.v1", "{roto"]]);
globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
const w = await import("../src/watch.js"), stored = () => JSON.parse(box.get("asymmetric.lists.v1")), main = () => JSON.parse(box.get("asymmetric.watch.v1"));
w.toggleWatch("NASDAQ:NVDA"); assert.deepEqual(main(), ["NASDAQ:NVDA", "NYSE:KO"]); // conserva lo que ya se seguía en el Screener
assert.deepEqual(stored(), [{ id: "l1", name: "Mi lista", syms: ["A:B"] }]);
w.toggleWatch("NYSE:KO"); assert.deepEqual(main(), ["NASDAQ:NVDA"]);
assert.equal(w.createList("  "), null); const id = w.createList("Otra"); w.addWatch("A:C", id); assert.deepEqual(stored()[1].syms, ["A:C"]);
w.removeList("main"); w.removeList("l1"); assert.equal(stored().length, 1);
while (w.createList("n")); assert.equal(stored().length, w.MAX_LISTS - 1);
for (let k = 0; k < 20; k++) w.visit("S:" + k); assert.equal(JSON.parse(box.get("asymmetric.recent.v1")).length, w.MAX_RECENT);
console.log("OK · historia de precio y listas de seguimiento");

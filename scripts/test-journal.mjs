// Diario personal, copia de seguridad, refinado de ideas y mapa de la portada. Sin red.
import assert from "node:assert/strict";
const box = new Map([["asymmetric.journal.v1", JSON.stringify({ "NYSE:KO": { note: "ok", price: 50, at: 5 }, "a b": { note: "x" }, "X:Y": { note: "  ", price: -3 }, "Z:Z": 7, "P:Q": { price: "9", note: 4 } })]]);
globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
const J = await import("../src/journal.js"), W = await import("../src/watch.js"), saved = () => JSON.parse(box.get("asymmetric.journal.v1"));
J.saveEntry("NASDAQ:NVDA", { note: "Esperar margen", price: 120 });
assert.deepEqual(Object.keys(saved()).sort(), ["NASDAQ:NVDA", "NYSE:KO"]); // lo roto se descarta, lo válido se conserva
J.saveEntry("NASDAQ:NVDA", { price: null }); assert.equal(saved()["NASDAQ:NVDA"].note, "Esperar margen"); assert.equal(saved()["NASDAQ:NVDA"].price, null);
J.saveEntry("NYSE:KO", { note: "", price: null }); assert.equal(saved()["NYSE:KO"], undefined); // vaciar es borrar
J.saveEntry("NYSE:KO", { note: "n".repeat(9000) }); assert.equal(saved()["NYSE:KO"].note.length, J.MAX_NOTE);
for (const [t, x] of [["1.234,56", 1234.56], ["1,234.56", 1234.56], ["12,5", 12.5], ["12.5", 12.5], ["$ 1.000.000", 1e6], ["", null], ["0", null], ["abc", null]]) assert.equal(J.readPrice(t), x, t);
assert(Math.abs(J.gapTo(110, 100) - 10) < 1e-9); assert(J.gapTo(90, 100) < 0); assert(Number.isNaN(J.gapTo(NaN, 5)));
// copia: ida y vuelta, y archivos hostiles
W.toggleWatch("A:B"); const l = W.createList("Mía"); W.addWatch("C:D", l);
const copy = J.makeBackup(), lists = () => JSON.parse(box.get("asymmetric.lists.v1"));
W.removeList(l); W.toggleWatch("A:B"); J.saveEntry("NASDAQ:NVDA", { note: "", price: null });
const r = J.restoreBackup(copy); assert.equal(r.notes, 2); assert.deepEqual(JSON.parse(box.get("asymmetric.watch.v1")), ["A:B"]); assert.deepEqual(lists()[0].syms, ["C:D"]); assert.equal(saved()["NASDAQ:NVDA"].note, "Esperar margen");
J.restoreBackup(copy); assert.equal(lists().length, 1, "restaurar dos veces no duplica listas");
const before = JSON.stringify([...box]);
for (const bad of ["", "{", "null", "[]", '{"app":"otra","v":1}', '{"app":"asymmetric","v":9}', 5, "x".repeat(4e6)]) assert.equal(J.restoreBackup(bad), null);
assert.equal(JSON.stringify([...box]), before, "un archivo inválido no cambia nada");
J.restoreBackup('{"app":"asymmetric","v":1,"journal":{"__proto__":{"note":"x"},"constructor":{"note":{}}},"lists":[null,{"name":5,"syms":"x"}],"main":{"a":1}}'); assert.equal({}.note, undefined);
// refinar
const { refine } = await import("../src/search/refine.js"), { parseIdea } = await import("../src/search/parse.js");
const idea = { ...parseIdea("software con margen bruto mayor a 40% y P/E menor a 30") }, more = refine(idea, parseIdea("margen bruto mayor a 60%"));
assert.equal(more.added.length, 1); assert.equal(more.replaced.length, 1); assert.equal(more.idea.criteria.length, idea.criteria.length); assert.equal(more.idea.criteria.find((c) => c.id === "gm").a, 60);
assert.equal(refine(idea, parseIdea("ROIC mayor a 15%")).idea.criteria.length, idea.criteria.length + 1);
assert.equal(refine(idea, parseIdea("software")).changed, false); assert.equal(refine(idea, parseIdea("hola")).changed, false);
// mapa
const F = await import("../src/cover/field.js"), f = F.buildField({ n: 5, ranked: [3, 1, 4], base: [9, 2.5, 9, 1.2, NaN], bear: [1, 0.5, 1, 1.1, 1], mcap: [1, 1e9, 1, 1e12, 1], sector: [0, 1, 2, 3, 4] });
assert.equal(f.m, 2); assert.equal(f.doubles, 1); assert.equal(f.holds, 1); assert.deepEqual([...f.rest], [0, 2, 4]); assert.deepEqual([...f.id], [3, 1]);
assert(f.my[1] < f.my[0], "más múltiplo base = más arriba"); assert(f.mx[0] > f.mx[1], "más múltiplo bajista = más a la derecha");
const b = { x: 0, y: 0, w: 1000, h: 500 }; assert.equal(F.nearest(f, f.mx[1] * 1000 + 3, f.my[1] * 500, b), 1); assert.equal(F.nearest(f, -500, -500, b), -1); assert.equal(F.nearest(f, f.mx[1] * 1000, f.my[1] * 500, b, 14, 3), -1);
let sum = 0; for (let i = 0; i < 5000; i++) { const x = F.scatter(i, 1); assert(x >= 0 && x < 1); sum += x; } assert(Math.abs(sum / 5000 - 0.5) < 0.02);
assert.equal(F.ramp(0, 0.2, 0.4), 0); assert.equal(F.ramp(1, 0.2, 0.4), 1); assert(Math.abs(F.ramp(0.3, 0.2, 0.4) - 0.5) < 1e-9);
console.log("OK · diario, copia de seguridad, refinado y mapa de la portada");

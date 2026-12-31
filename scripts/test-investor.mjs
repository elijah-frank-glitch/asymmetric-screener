// Cartera personal: datos guardados hostiles, divisas, riesgo, avisos, calculadoras, embudo e instrumentos. Sin red.
import assert from "node:assert/strict";
const near = (a, b, e = 1e-6) => assert(Math.abs(a - b) < e, `${a} no es ${b}`);
const box = new Map([["asymmetric.investor.v1", JSON.stringify({ positions: [{ sym: "A:B", qty: 10, cost: 5 }, { sym: "A:B", qty: 1 }, { sym: "<x>", qty: 1 }, { sym: "C:D", qty: -4 }, { sym: "E:F", qty: "9" }, { sym: "G:H", qty: 2, cost: "z" }, null], alerts: [{ sym: "A:B", kind: "below", value: 4 }, { sym: "A:B", kind: "constructor", value: 4 }, { sym: "A:B", kind: "above", value: null }], rules: { maxPos: 900, maxSector: 30 }, goal: { years: 0, target: "x" }, cash: -5, seen: { cut: 5 } })]]);
globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
const S = await import("../src/investor/store.js"), K = await import("../src/investor/risk.js"), J = await import("../src/journal.js");

// ---- guardado
let s = S.getInvestor();
assert.deepEqual(s.positions.map((p) => [p.sym, p.qty, p.cost]), [["A:B", 10, 5], ["G:H", 2, null]]); assert.equal(s.alerts.length, 1);
assert.deepEqual(s.rules, { ...S.RULES, maxSector: 30 }); assert.equal(s.goal.years, 1); assert.equal(s.goal.target, S.GOAL.target); assert.equal(s.cash, 0); assert.equal(s.seen, null);
for (const bad of [null, 5, "x", [], { positions: {}, alerts: "a", seen: { cut: "a", vals: { "__proto__": [1, 1], "A:B": 3 } } }]) assert.deepEqual(S.cleanInvestor(bad).positions, []);
assert.equal(S.cleanInvestor({ positions: Array.from({ length: 999 }, (_, k) => ({ sym: "S:" + k, qty: 1 })) }).positions.length, S.MAX_POSITIONS);
S.addPosition({ sym: "A:B", qty: 10, cost: 15 }); near(S.getInvestor().positions.find((p) => p.sym === "A:B").cost, 10); // comprar más promedia
S.addPosition({ sym: "A:B", qty: 3, cost: 7 }, true); assert.equal(S.getInvestor().positions.find((p) => p.sym === "A:B").qty, 3); // corregir reemplaza
S.addAlert("A:B", "below", 9); assert.equal(S.getInvestor().alerts.length, 1); assert.equal(S.getInvestor().alerts[0].value, 9);
S.addAlert("A:B", "nada", 9); assert.equal(S.getInvestor().alerts.length, 1);
// corte nuevo: la foto anterior queda para comparar; el mismo corte no la pisa
S.noteCut("2026-01-01", { "A:B": [100, 0.5] }); S.noteCut("2026-01-01", { "A:B": [100, 0.5], "G:H": [1, null] }); assert.equal(S.getInvestor().seen.prev, null);
S.noteCut("2026-01-02", { "A:B": [110, 0.6], "G:H": [1, null] }); const ch = K.changes(S.getInvestor().seen); assert.equal(ch[0].sym, "A:B"); near(ch[0].dp, 0.1); near(ch[0].ds, 10); assert(Number.isNaN(ch.find((c) => c.sym === "G:H").ds));
assert.deepEqual(K.changes(null), []);
// copia de seguridad: ida y vuelta, y lo que ya hay gana
const copy = J.makeBackup(); assert.equal(JSON.parse(copy).investor.seen, null); S.removePosition("G:H"); S.addPosition({ sym: "A:B", qty: 77, cost: null }, true);
assert.equal(J.restoreBackup(copy).positions, 2); s = S.getInvestor(); assert.equal(s.positions.length, 2); assert.equal(s.positions.find((p) => p.sym === "A:B").qty, 77);
assert.equal(J.restoreBackup('{"app":"asymmetric","v":1}').positions, 0); assert.equal(S.getInvestor().positions.length, 2, "una copia antigua, sin cartera, no borra nada");

// ---- valor y riesgo: 8 acciones en dólares y 8 en una moneda a 4 por dólar, con un dato roto
const n = 16, cur = Array.from({ length: n }, (_, i) => (i < 8 ? "USD" : "XXX")), price = cur.map((c, i) => (c === "USD" ? 10 + i : 40 + 4 * i)), shares = Array(n).fill(1e6);
const D = { n, sym: cur.map((_, i) => "T:" + i), ticker: cur.map((_, i) => "K" + i), name: cur.map((_, i) => "Empresa " + i), cur, sector: cur.map((_, i) => i % 2), country: cur.map((_, i) => (i < 8 ? 0 : 1)), cols: { price, shares, mcap: price.map((p, i) => (i === 9 ? 1 : (p * 1e6) / (i < 8 ? 1 : 4))), beta: Array(n).fill(1) } }, meta = { sectorEs: ["Uno", "Dos"], countries: ["Japan", "Chile"] };
near(K.fxTable(D).XXX, 4); assert.equal(K.fxTable(D).USD, 1);
const b = K.valueBook(D, [{ sym: "T:0", qty: 100, cost: 5 }, { sym: "T:8", qty: 100, cost: null }, { sym: "NO:EXISTE", qty: 5 }], 200);
near(b.total, 1000 + (100 * price[8]) / 4 + 200); near(b.gainPct, 1); assert.equal(b.missing, 1); near(b.rows.reduce((t, r) => t + (r.w || 0), 0) + b.cashW, 1);
near(K.effectiveN([{ w: 0.25 }, { w: 0.25 }, { w: 0.25 }, { w: 0.25 }]), 4); assert(K.effectiveN([{ w: 0.9 }, { w: 0.1 }]) < 1.3); assert.equal(K.effectiveN([]), 0);
const st = K.storms(D, { bear: Array(n).fill(0.5) }, meta, b.rows, b.cashW, 0.4), market = st.find((x) => x.id === "market"); near(market.loss, -0.4 * (1 - b.cashW)); assert(st.every((x, k) => !k || x.loss >= st[k - 1].loss)); assert(st.some((x) => x.name.includes("Chile"))); assert(st.every((x) => x.loss >= -1 && x.loss <= 0));
assert.deepEqual(K.storms(D, null, meta, [], 0), []); assert.equal(K.checkRules(D, meta, b, S.RULES, market.loss).length, 4); assert.deepEqual(K.checkRules(D, meta, { rows: [] }, S.RULES), []);
const dd = K.drawdown([0.1, -0.5, 0.2]); near(dd.worst, -0.5); near(dd.total, 1.1 * 0.5 * 1.2 - 1);
const now = Date.UTC(2026, 0, 1), A = { ...D, cols: { ...D.cols, perf_1m: Array(n).fill(-12), next_earn: Array(n).fill(now / 1000 + 5 * 86400) } }, R = { score: Array(n).fill(0.4) }, hit = (kind, value) => K.checkAlert(A, R, 0, { kind, value }, now).hit;
assert.deepEqual([hit("below", 10), hit("below", 9), hit("above", 10), hit("score", 41), hit("score", 39), hit("move", 10), hit("move", 13), hit("earn", 5), hit("earn", 4)], [true, false, true, true, false, true, false, true, false]);
assert.equal(K.checkAlert(A, R, -1, { kind: "below", value: 1 }, now).hit, false); A.cols.price = Array(n).fill(null); assert.equal(hit("above", 1), false); assert.equal(hit("below", 1), false, "sin precio no hay aviso");
console.log("OK · cartera: guardado hostil, copia, divisas, pesos, tormentas, reglas y avisos");

// ---- calculadoras
const p = K.positionSize({ capital: 10000, risk: 0.01, entry: 50, stop: 42 }); near(p.qty, 12.5); near(p.lose, 100); assert.equal(p.capped, false);
assert.equal(K.positionSize({ capital: 100, risk: 0.5, entry: 50, stop: 49 }).capped, true); for (const x of [{ capital: 0, risk: 0.1, entry: 5, stop: 1 }, { capital: 10, risk: 0.1, entry: 5, stop: 5 }, {}]) assert.equal(K.positionSize(x), null);
const g = { start: 10000, monthly: 200, target: 100000, years: 10 }, rate = K.goalRate(g); near(K.futureValue(rate, g), g.target, 0.5); near(K.goalRate({ start: 100, monthly: 0, target: 200, years: 1 }), 1, 1e-6);
assert.equal(K.goalRate({ start: 1, monthly: 0, target: 1e12, years: 1 }), Infinity); assert.equal(K.goalRate({ start: 0, monthly: 0, target: 5, years: 1 }), null); near(K.futureValue(0, g), 34000);
near(K.kelly(0.5, 1, 1), 0); near(K.kelly(0.6, 1, 1), 0.2); assert.equal(K.kelly(1.2, 1, 1), null);

// ---- instrumentos
const { ridges, HI, LO } = await import("../src/sections/ridges.js"), rr = ridges({ sector: Array(200).fill(0).map((_, i) => i % 2) }, { base: Array(200).fill(0).map((_, i) => (i % 2 ? 4 : 1.1)) }, Array.from({ length: 200 }, (_, i) => i));
assert.equal(rr.length, 2); assert.equal(rr[0].double, 0); assert.equal(rr[1].double, 1); assert(HI > LO); assert(rr.every((r) => r.y.every(Number.isFinite)));
const { quintiles } = await import("../src/sections/quintiles.js"), N = 500, H = { year: Array(N).fill(2015), cols: { roic: Array.from({ length: N }, (_, i) => i) }, m: { 5: Array.from({ length: N }, (_, i) => (i >= 400 ? 2500 : i < 100 ? 500 : 1500)) } }, q = quintiles(H, "roic", 5, 2);
assert.deepEqual(q.rows.map((r) => r.hit), [0, 0, 0, 0, 1]); assert.deepEqual(q.rows.map((r) => r.loss), [1, 0, 0, 0, 0]); assert.equal(q.n, N); assert.equal(quintiles(H, "otra", 5, 2), false);
const { paceOf } = await import("../src/sections/pace.js"), snap = { days: 365.25, theories: { a: { portfolio: { ret: 0.2, cash: 0.5, picks: [{ weight: 0.5, expCagr: 0.3 }] } }, b: { portfolio: { ret: null, picks: [] } } } }, pace = paceOf(snap, [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }]);
assert.equal(pace.length, 1); near(pace[0].plan, 0.5 * 0.3 + 0.5 * 0.03); assert.deepEqual(paceOf(null, []), []); assert.deepEqual(paceOf({ days: 0 }, []), []);
console.log("OK · tamaño, meta, Kelly, cordillera, quintiles y ritmo");

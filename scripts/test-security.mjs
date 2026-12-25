// Pruebas de seguridad automatizadas. Sin red. Fallan el build de CI si algo se rompe.
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { applyShared, decodeHash, encodeState, PREFIX, TABS } from "../src/share.js";
import { strategies } from "../src/adaptive.js";
import { DEFAULT_FILTERS } from "../src/engine.js";
import { validML } from "../src/ml/research.js";
import { parseIdea } from "../src/search/parse.js";

const root = new URL("../", import.meta.url), text = (f) => readFileSync(new URL(f, root), "utf8");
const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: root, encoding: "utf8", maxBuffer: 1e8 }).split("\n").filter((f) => f && existsSync(new URL(f, root)));

// 1) Inyección de HTML o código: React escapa todo lo que se muestra; se prohíben las vías que lo evitan
for (const f of files.filter((x) => /^(src\/|index\.html)/.test(x))) {
  const s = text(f);
  assert(!/dangerouslySetInnerHTML|\.innerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function\(|srcdoc|javascript:/i.test(s), "patrón inseguro en " + f);
  for (const m of s.matchAll(/<a [^>]*target="_blank"[^>]*>/g)) assert(/rel="[^"]*no(?:referrer|opener)/.test(m[0]), "enlace sin rel en " + f);
  assert(!/http:\/\/(?!www\.w3\.org)/.test(s), "enlace sin cifrar en " + f);
}
// 2) Cabeceras de producción
const headers = Object.fromEntries(JSON.parse(text("vercel.json")).headers.find((h) => h.source === "/(.*)").headers.map((h) => [h.key, h.value])), csp = headers["Content-Security-Policy"];
for (const d of ["default-src 'self'", "script-src 'self'", "connect-src 'self'", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'", "form-action 'self'"]) assert(csp.includes(d), "falta en CSP: " + d);
assert(!/script-src[^;]*unsafe/.test(csp) && !/https:|\*/.test(csp), "CSP demasiado abierta");
assert.equal(headers["X-Content-Type-Options"], "nosniff"); assert.equal(headers["X-Frame-Options"], "DENY"); assert(headers["Referrer-Policy"] && headers["Permissions-Policy"]);
assert(!/<script(?![^>]*src=)/.test(text("index.html")), "script en línea");
// 3) Links compartidos: datos no confiables que llegan por la URL
const defaults = { preset: "adaptive", weights: {}, params: { ...strategies.adaptive.params }, horizon: 5, nPicks: 5, weighting: "kelly", distMode: "cal", maxW: 0.4, rankBy: "score", capital: 1e4, maxPerIndustry: 2, excluded: [], columns: ["gm"], filters: { ...DEFAULT_FILTERS } };
const meta = { catalog: [{ id: "gm" }, { id: "pe" }] }, D = { sym: ["NASDAQ:NVDA", "NYSE:KO"] };
const enc = (o) => "#" + PREFIX + Buffer.from(typeof o === "string" ? o : JSON.stringify(o)).toString("base64url");
const check = (hash) => {
  const o = decodeHash(hash); if (!o) return null;
  const r = applyShared(o, defaults, meta, D), s = r.settings;
  assert(r.tab === null || TABS.includes(r.tab)); assert(!r.sym || D.sym.includes(r.sym)); assert(r.cmp.length <= 4);
  if (s) {
    assert.equal(Object.getPrototypeOf(s.params), Object.prototype, "prototipo alterado"); assert.equal(Object.getPrototypeOf(s.weights), Object.prototype); assert.equal(Object.getPrototypeOf(s.filters), Object.prototype);
    for (const k of Object.keys(strategies.adn.params)) if (typeof strategies.adn.params[k] === "number") assert(Number.isFinite(s.params[k]), "parámetro inválido " + k);
    for (const [k, v] of Object.entries(s.weights)) assert(["gm", "pe"].includes(k) || Object.hasOwn(strategies[s.preset]?.weights ?? {}, k)), assert(v >= 0 && v <= 1000);
    assert(s.horizon > 0 && s.horizon <= 20 && s.nPicks >= 1 && s.nPicks <= 30 && Number.isFinite(s.capital));
  }
  assert.equal({}.polluted, undefined); const ml = validML(o.ml); assert.equal(Object.getPrototypeOf(ml), Object.prototype);
  return r;
};
const evil = ['{"S":{"pa":{"__proto__":{"polluted":1,"shrink":99}}}}', '{"S":{"w":{"__proto__":{"polluted":1}},"f":{"__proto__":{"polluted":1}}}}', '{"__proto__":{"polluted":1},"S":{"p":"__proto__"}}', '{"S":{"p":"constructor","rb":"__proto__","wt":"toString"}}',
  '{"t":"javascript:alert(1)","s":"<img src=x onerror=alert(1)>","k":["<script>"],"q":"<svg onload=alert(1)>"}', '{"S":{"h":1e999,"n":-5,"c":"NaN","pa":{"shrink":"x","gT":1e308}}}', '{"S":[],"ml":{"__proto__":{"polluted":1},"country":"<b>"}}', '{"S":{"f":{"ranges":[{"id":"__proto__","min":1}],"sectors":[{}],"search":{}}}}', "[1,2]", "null", "7", "{", ""];
for (const e of evil) check(enc(e));
let seed = 11; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296), pick = (a) => a[Math.floor(rnd() * a.length)];
const atoms = [0, -1, 1e308, null, true, "", "x", "__proto__", "constructor", "<script>", [], {}, "NASDAQ:NVDA", "gm"], keys = ["S", "p", "w", "pa", "f", "h", "n", "wt", "t", "s", "k", "cv", "q", "ml", "ranges", "sectors", "__proto__", "gm", "shrink", "gT", "search", "mi", "c", "x", "cl", "rb", "dm"];
const junk = (d) => (d <= 0 || rnd() < 0.3 ? pick(atoms) : rnd() < 0.3 ? Array.from({ length: Math.floor(rnd() * 4) }, () => junk(d - 1)) : "{" + "}");
const build = (d) => { const parts = Array.from({ length: 1 + Math.floor(rnd() * 5) }, () => JSON.stringify(pick(keys)) + ":" + (d > 0 && rnd() < 0.55 ? build(d - 1) : JSON.stringify(junk(1)))); return "{" + parts.join(",") + "}"; };
for (let k = 0; k < 6000; k++) check(enc(build(3)));
for (let k = 0; k < 1500; k++) check("#" + PREFIX + Array.from({ length: Math.floor(rnd() * 80) }, () => pick([..."ABCabc012-_=%&<>é"])).join(""));
{ globalThis.btoa ??= (s) => Buffer.from(s, "binary").toString("base64"); const h = encodeState(defaults, defaults, { tab: "ideas", q: "oro en Canadá <b>" }), r = check("#" + h); assert.equal(r.tab, "ideas"); assert.equal(decodeHash("#" + h).q, "oro en Canadá <b>"); }
// 4) Buscador: ninguna frase puede colgar el navegador (expresiones regulares con retroceso)
const vocab = "crecimiento ventas margen bruto mayor a de entre y 5 10% anos millones p/e sin no excepto como parecidas software oro deuda caja , . 1.000.000 0,5 que puedan hacer x en small caps $ < > ( ) * + ? \\ | ñ é 日本 😀".split(" ");
let worst = 0, slowest = "";
const once = (q) => { const t = performance.now(); parseIdea(q); return performance.now() - t; };
// el mejor de tres intentos: mide la expresión regular y no la carga de la máquina
const time = (q) => { let t = once(q); if (t > 25) t = Math.min(t, once(q), once(q)); if (t > worst) { worst = t; slowest = q.slice(0, 60); } };
for (let k = 0; k < 4000; k++) time(Array.from({ length: Math.floor(rnd() * 40) }, () => pick(vocab)).join(pick([" ", " ", ""])));
for (const w of ["crecimiento de ", "de de ", " de", "1.000", "0,", "mayor ", "que que ", "   ", "margen bruto de del ", "a", "no ", "entre 1 y ", "%", "small "]) time(w.repeat(400));
assert(worst < 120, `consulta lenta: ${worst.toFixed(0)} ms «${slowest}»`);
// 5) Secretos y datos personales en lo que se publica
const secret = /-----BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9_-]{24,}|AKIA[0-9A-Z]{16}|xox[baprs]-|AIza[0-9A-Za-z_-]{35}|[a-z0-9._%+-]+@(?:gmail|hotmail|outlook)\.com|C:\\{1,2}Users\\/i;
for (const f of files.filter((x) => !/\.(gz|xlsx|png)$|^data\/profiles\.json$|package-lock/.test(x))) assert(!secret.test(text(f)), "posible secreto o dato personal en " + f);
assert(!files.some((f) => /(^|\/)\.env/.test(f)), ".env versionado");
// 6) Automatización: permisos mínimos y sin interpolar datos externos en comandos
for (const f of readdirSync(new URL(".github/workflows/", root))) { const s = text(".github/workflows/" + f); assert(/^permissions:/m.test(s), f + " sin permisos explícitos"); assert(!/pull_request_target|\$\{\{\s*github\.event\./.test(s), f); assert(!/npm (?:ci|install)(?!.*--ignore-scripts)/.test(s), f + ": npm ejecuta scripts de terceros"); }
// 7) Bundle: sin mapas de código fuente
if (existsSync(new URL("dist/assets/", root))) assert(!readdirSync(new URL("dist/assets/", root)).some((f) => f.endsWith(".map")));
console.log(`OK · seguridad: ${files.length} archivos, CSP, 7.500 links hostiles, 4.000 consultas (peor caso ${worst.toFixed(1)} ms «${slowest.trim()}»), secretos y workflows`);

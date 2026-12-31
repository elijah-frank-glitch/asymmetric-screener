// Sirve dist/ en local con las MISMAS cabeceras de vercel.json (CSP incluida). Solo escucha en 127.0.0.1.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../dist/", import.meta.url)), port = Number(process.argv[2]) || 5175;
const all = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url))).headers.find((h) => h.source === "/(.*)").headers;
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".svg": "image/svg+xml", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" };
createServer((req, res) => {
  for (const h of all) res.setHeader(h.key, h.value);
  let path; try { path = normalize(join(root, decodeURIComponent(new URL(req.url, "http://x").pathname))); } catch { res.writeHead(400).end(); return; }
  if (!path.startsWith(root.endsWith(sep) ? root : root + sep) && path !== root) { res.writeHead(403).end(); return; }
  if (existsSync(path) && statSync(path).isDirectory()) path = join(path, "index.html");
  if (!existsSync(path)) { res.writeHead(404, { "content-type": "text/plain" }).end("404"); return; }
  res.writeHead(200, { "content-type": types[extname(path)] || "application/octet-stream" }).end(readFileSync(path));
}).listen(port, "127.0.0.1", () => console.log("dist con cabeceras de producción en http://localhost:" + port));

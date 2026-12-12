// Role: turns a fetched source's bytes into the text a receipt's offset counts in, one method per kind of
//   file, so anyone holding the same bytes reproduces the same text and finds the quote at the same offset.
// Contract: extract(method, bytes) -> string. Methods: "text-v1" (UTF-8, whitespace runs collapsed to one
//   space, trimmed); "html-text-v1" (script and style removed, tags to spaces, the common entities decoded,
//   then text-v1); "pdftotext-layout-v1" (poppler pdftotext -layout, then text-v1; needs pdftotext on PATH);
//   "json-path" is not text: jsonAt(bytes, path) returns the value at a dotted path, indices as numbers.
// Invariant: deterministic for a given method and bytes; the method name is recorded with every receipt.
import { execFileSync } from "node:child_process";

const collapse = (s) => s.replace(/\s+/g, " ").trim();
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", copy: "©", ndash: "-", mdash: "-", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', hellip: "..." };
function decode(s) {
  return s.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
    return ENT[e.toLowerCase()] ?? m;
  });
}
export function extract(method, bytes) {
  const s = Buffer.from(bytes).toString("utf8");
  if (method === "text-v1") return collapse(s);
  if (method === "html-text-v1") return collapse(decode(s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")));
  if (method === "pdftotext-layout-v1") return collapse(execFileSync("pdftotext", ["-layout", "-", "-"], { input: Buffer.from(bytes), maxBuffer: 1 << 28 }).toString("utf8"));
  throw new Error(`unknown extraction method ${method}`);
}
export function jsonAt(bytes, path) {
  let v = JSON.parse(Buffer.from(bytes).toString("utf8"));
  for (const k of path.split(".")) { if (v == null) return undefined; v = v[/^\d+$/.test(k) ? Number(k) : k]; }
  return v;
}

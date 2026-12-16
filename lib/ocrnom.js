// Llig el nom de l'anvers d'un diploma (PDF generat per l'app) amb OCR
import jpeg from "jpeg-js";
import { createWorker } from "tesseract.js";
import { createRequire } from "module";
const require = createRequire(import.meta.url);

export function primerJpeg(buf) {
  const s = buf.toString("latin1");
  const i = s.indexOf("/DCTDecode"); if (i < 0) return null;
  const st = s.indexOf("stream", i);
  let a = st + 6; if (s[a] === "\r") a++; if (s[a] === "\n") a++;
  return buf.subarray(a, s.indexOf("endstream", a));
}
// Retalla la zona del nom i cognoms (a resolució completa, en grisos)
export function retallNom(jpg) {
  const { width: W, height: H, data } = jpeg.decode(jpg, { useTArray: true, maxMemoryUsageInMB: 512 });
  const x0 = Math.round(W * 0.1), x1 = Math.round(W * 0.9), y0 = Math.round(H * 0.32), y1 = Math.round(H * 0.45);
  const w = x1 - x0, h = y1 - y0, out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = ((y0 + y) * W + (x0 + x)) * 4, di = (y * w + x) * 4;
    const g = Math.round(0.3 * data[si] + 0.59 * data[si + 1] + 0.11 * data[si + 2]);
    const v = g < 150 ? 0 : 255;   // text blau fosc sobre fons clar
    out[di] = out[di + 1] = out[di + 2] = v; out[di + 3] = 255;
  }
  return Buffer.from(jpeg.encode({ data: out, width: w, height: h }, 92).data);
}
const norm = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim();
function lev(a, b) {
  const m = a.length, n = b.length; const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}
// Puntuació de semblança entre el text llegit i un nom (0 = idèntic)
export function distancia(text, nom) {
  const t = norm(text).replace(/ /g, ""), n = norm(nom).replace(/ /g, "");
  return lev(t, n) / Math.max(1, n.length);
}
let worker = null;
export async function ocr(img) {
  if (!worker) {
    const langPath = require.resolve("@tesseract.js-data/eng/4.0.0/eng.traineddata.gz").replace(/\/eng\.traineddata\.gz$/, "");
    worker = await createWorker("eng", 1, { langPath, cachePath: "/tmp", gzip: true });
  }
  const { data } = await worker.recognize(img);
  return data.text;
}

// N-èsima imatge JPEG del PDF (1 = anvers, 2 = revers)
export function nJpeg(buf, n) {
  const s = buf.toString("latin1"); let pos = 0, img = null;
  for (let k = 0; k < n; k++) {
    const i = s.indexOf("/DCTDecode", pos); if (i < 0) return null;
    const st = s.indexOf("stream", i); let a = st + 6; if (s[a] === "\r") a++; if (s[a] === "\n") a++;
    const b = s.indexOf("endstream", a); img = buf.subarray(a, b); pos = b;
  }
  return img;
}
// Pàgina sencera en grisos (per a llegir el revers)
export function grisos(jpg) {
  const { width: W, height: H, data } = jpeg.decode(jpg, { useTArray: true, maxMemoryUsageInMB: 512 });
  const out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) { const g = Math.round(0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2]); out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = g; out[i * 4 + 3] = 255; }
  return Buffer.from(jpeg.encode({ data: out, width: W, height: H }, 90).data);
}
// Conté el text el nom complet (permet alguna lletra mal llegida)?
export function conteNom(text, nom) {
  const t = norm(text), parts = norm(nom).split(" ").filter((p) => p.length > 2);
  if (!parts.length) return false;
  const words = t.split(" ");
  const hit = parts.filter((p) => words.some((w) => lev(w, p) <= Math.floor(p.length / 5)));
  return hit.length >= Math.ceil(parts.length * 0.67);
}

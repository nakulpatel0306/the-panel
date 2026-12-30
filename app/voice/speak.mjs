// The real voices. Runs beside The Panel on your Mac, reads one line of JSON at a time and answers with sound. Nothing leaves the computer.
// The model is Kokoro 82M (Apache 2.0). Number cleanup follows kokoro-js (Apache 2.0).
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import readline from "node:readline"; import { fileURLToPath } from "node:url";
import ortAll from "onnxruntime-node"; import { phonemize as say } from "./phonemizer.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)), ort = ortAll.default ?? ortAll, send = o => process.stdout.write(JSON.stringify(o) + "\n");
const sounds = JSON.parse(fs.readFileSync(path.join(here, "sounds.json"))), styles = {}; let model, gen = 0;
const style = v => styles[v] ??= (b => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)))(fs.readFileSync(path.join(here, v + ".bin")));
const year = e => { if (e.includes(".")) return e; if (e.includes(":")) { const [h, m] = e.split(":").map(Number); return m === 0 ? `${h}` : m < 10 ? `${h} oh ${m}` : `${h} ${m}`; } const y = parseInt(e.slice(0, 4), 10); if (y < 1100 || y % 1000 < 10) return e; const l = e.slice(0, 2), r = parseInt(e.slice(2, 4), 10), s = e.endsWith("s") ? "s" : ""; if (y % 1000 >= 100) { if (r === 0) return `${l} hundred${s}`; if (r < 10) return `${l} oh ${r}${s}`; } return `${l} ${r}${s}`; };
const money = e => { const u = e[0] === "$" ? "dollar" : "pound"; if (isNaN(Number(e.slice(1)))) return `${e.slice(1)} ${u}s`; if (!e.includes(".")) return `${e.slice(1)} ${u}${e.slice(1) === "1" ? "" : "s"}`; const [a, b] = e.slice(1).split("."), n = parseInt(b.padEnd(2, "0"), 10); return `${a} ${u}${a === "1" ? "" : "s"} and ${n} cents`; };
const tidy = t => t.replace(/[‘’]/g, "'").replace(/[“”"()]/g, " ").replace(/\s*[—–]\s*/g, ", ").replace(/\bvs\.?\b/gi, "versus").replace(/&/g, " and ").replace(/%/g, " percent").replace(/\+/g, " plus ").replace(/\//g, " ").replace(/\bMr\./g, "Mister").replace(/\bDr\./g, "Doctor").replace(/\betc\./gi, "etcetera")
  .replace(/\b(1[0-2]|[1-9])(?::([0-5]\d))? ?([ap])\.?m\b\.?/gi, (m, h, n, p) => `${n ? year(h + ":" + n) : h} ${p.toUpperCase()} M`).replace(/\d*\.\d+|\b\d{4}s?\b|(?<!:)\b(?:[1-9]|1[0-2]):[0-5]\d\b(?!:)/g, year).replace(/(?<=\d),(?=\d)/g, "").replace(/[$£]\d+(?:\.\d+)?/g, money).replace(/\d*\.\d+/g, e => { const [a, b] = e.split("."); return `${a} point ${b.split("").join(" ")}`; }).replace(/(?<=\d)-(?=\d)/g, " to ").replace(/\s+/g, " ").trim();
async function toSounds(text, uk) {
  let out = ""; for (const p of tidy(text).split(/(\s*[;:,.!?…]+\s*)/)) out += /^\s*[;:,.!?…]+\s*$/.test(p) ? p : p.trim() ? (await say(p, uk ? "en" : "en-us")).join(" ") : p;
  { out = out.replace(/ʲ/g, "j").replace(/r/g, "ɹ").replace(/x/g, "k").replace(/ɬ/g, "l").replace(/(?<=[a-zɹː])(?=hˈʌndɹɪd)/g, " ").replace(/ z(?=[;:,.!?… ]|$)/g, "z"); if (!uk) out = out.replace(/(?<=nˈaɪn)ti(?!ː)/g, "di"); }
  return out.trim();
}
// Cuts the quiet ends and brings every voice to the same loudness.
function polish(w) {
  let a = 0, b = w.length - 1; while (a < b && Math.abs(w[a]) < .012) a++; while (b > a && Math.abs(w[b]) < .012) b--; a = Math.max(0, a - 960); b = Math.min(w.length, b + 1900); const o = w.slice(a, b);
  let s = 0, n = 0, top = 0; for (const v of o) { const x = Math.abs(v); if (x > .02) { s += v * v; n++; } if (x > top) top = x; } const g = Math.min(.13 / Math.sqrt(s / Math.max(1, n) || 1), .95 / (top || 1)); for (let i = 0; i < o.length; i++) o[i] *= g; return o;
}
async function speak({ text, voice, speed }) {
  const ids = [...await toSounds(text, voice[0] === "b")].map(c => sounds[c]).filter(i => i != null).slice(0, 505); if (!ids.length) return new Float32Array(0);
  const st = style(voice), k = Math.min(ids.length, st.length / 256 - 1) * 256, t = [0, ...ids, 0];
  const r = await model.run({ tokens: new ort.Tensor("int64", BigInt64Array.from(t, BigInt), [1, t.length]), style: new ort.Tensor("float32", st.slice(k, k + 256), [1, 256]), speed: new ort.Tensor("float32", Float32Array.of(speed), [1]) });
  return polish(r[model.outputNames[0]].data);
}
let chain = ort.InferenceSession.create(path.join(here, "model.onnx"), { intraOpNumThreads: Math.max(2, Math.min(6, Math.floor(os.cpus().length / 2))), logSeverityLevel: 3 }).then(m => { model = m; send({ ready: true }); }, e => { send({ failed: String(e?.message ?? e).slice(0, 200) }); process.exit(1); });
readline.createInterface({ input: process.stdin }).on("line", l => {
  let m; try { m = JSON.parse(l); } catch { return; } if (m.drop) { gen = m.drop; return; }
  chain = chain.then(async () => {
    if (m.gen < gen) return; const t = performance.now(); let a; try { a = await speak(m); } catch (e) { a = new Float32Array(0); send({ trouble: String(e?.message ?? e).slice(0, 160) }); }
    const p = new Int16Array(a.length); for (let i = 0; i < a.length; i++) p[i] = Math.max(-1, Math.min(1, a[i])) * 32767; send({ job: m.job, gen: m.gen, ms: performance.now() - t, pcm: Buffer.from(p.buffer).toString("base64") });
  });
}).on("close", () => process.exit(0));

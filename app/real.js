// Sets up and runs the real voices on your Mac. It keeps everything in one folder of its own, and nothing you say or hear leaves the computer.
function realVoices(mac, desktop, note) {
  const { fs, childProcess: cp } = desktop, PKG = "onnxruntime-node@1.31.1", SUM = "c1610a859f3bdea01107e73e50100685af38fff88f5cd8e5c56df109ec880204", SIZE = 177464787, URL_ = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.fp16.onnx";
  const VOICES = Object.values(CAST).map(c => c.real), dir = () => mac.home + "/Library/Application Support/The Panel/voice"; let node = null;
  async function findNode() { return node ??= (await mac.sh('command -v node || ls -t "$HOME"/.nvm/versions/node/*/bin/node /opt/homebrew/bin/node /usr/local/bin/node 2>/dev/null | head -1', [], { ms: 12000 })).out.trim().split("\n").pop() || null; }
  async function has() { try { await mac.ready(false); return await fs.exists(dir() + "/done.txt") && await fs.exists(dir() + "/model.onnx") && !!await findNode(); } catch { return false; } }
  // The small files come with the page, so they are refreshed on every version.
  async function small() {
    await fs.mkdir(dir(), { recursive: true }); const get = f => fetch(f).then(r => { if (!r.ok) throw Error(f + " " + r.status); return r.arrayBuffer(); }).then(b => new Uint8Array(b));
    for (const [from, to] of [["voice/speak.mjs", "speak.mjs"], ["voice/phonemizer.js", "phonemizer.mjs"], ["real/sounds.json", "sounds.json"], ["real/kokoro-license.txt", "kokoro-license.txt"], ...VOICES.map(v => [`real/${v}.bin`, v + ".bin"])]) await fs.writeFile(`${dir()}/${to}`, await get(from));
  }
  async function setup(step) {
    await mac.ready(); const n = await findNode(); if (!n) throw Object.assign(Error("no node"), { said: "I can't find Node on this Mac, and the real voices need it. Get it from nodejs.org, then press Set up again." });
    step("Getting the pieces ready"); await small(); await fs.writeFile(dir() + "/package.json", '{"name":"the-panel-voices","private":true,"type":"module"}');
    step("Adding the voice engine, about a minute"); const i = await mac.sh('PATH="$2:$PATH" npm install "$3" --prefix "$1" --no-audit --no-fund --ignore-scripts --loglevel=error', [dir(), n.slice(0, n.lastIndexOf("/")), PKG], { ms: 420000 }); if (i.code !== 0) throw Object.assign(Error(i.err.slice(-160)), { said: "The voice engine didn't install. Check your internet and press Set up again." });
    const model = dir() + "/model.onnx", part = model + ".part"; if ((await fs.stat(model).catch(() => null))?.size !== SIZE) {
      let on = true; (async () => { while (on) { const s = (await fs.stat(part).catch(() => null))?.size ?? 0; step(`Downloading the voices, ${Math.min(99, Math.round(s / SIZE * 100))}%`); await new Promise(r => setTimeout(r, 900)); } })();
      const d = await mac.run("/usr/bin/curl", ["-L", "--fail", "-C", "-", "--retry", "3", "-o", part, URL_], { ms: 1500000 }); on = false; const sum = d.code ? "" : (await mac.run("/usr/bin/shasum", ["-a", "256", part], { ms: 60000 })).out.slice(0, 64);
      if (sum !== SUM) { if (!d.code) await fs.rm(part, { force: true }).catch(() => {}); throw Object.assign(Error("model " + (d.code ?? "late") + " " + sum.slice(0, 8)), { said: "The voices didn't finish downloading. Press Set up again and it carries on." }); } await fs.rename(part, model);
    }
    const me = await desktop.os.platform();
    // Only this Mac's part of the engine is needed.
    for (const o of ["win32", "linux", "darwin"]) if (o !== me) await fs.rm(`${dir()}/node_modules/onnxruntime-node/bin/napi-v6/${o}`, { recursive: true, force: true }).catch(() => {});
    step("Trying them out"); return true;
  }
  // Looks like a web worker, so voices.js can use it the same way as the light voices.
  function worker() {
    const w = { onmessage: null, onerror: null, terminate() { p?.kill().catch(() => {}); p = null; } }; let p, buf = "", queue = [], up = false;
    const give = m => { if (m.pcm != null) { const b = atob(m.pcm), i = new Int16Array(b.length >> 1), a = new Float32Array(i.length); for (let k = 0; k < i.length; k++) { let v = b.charCodeAt(k * 2) | b.charCodeAt(k * 2 + 1) << 8; if (v > 32767) v -= 65536; a[k] = v / 32768; } m = { job: m.job, gen: m.gen, ms: m.ms, audio: a }; } w.onmessage?.({ data: m }); };
    w.postMessage = m => { if (m.names) return start(); const s = JSON.stringify(m) + "\n"; if (!up) queue.push(s); else p?.stdin.write(s).catch(() => {}); };
    async function start() {
      try {
        const n = await findNode(); if (store_v() !== VER) { await small(); set_v(); } let log = ""; p = cp.spawn(n, [dir() + "/speak.mjs"], { cwd: dir() });
        p.stdout.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l) continue; try { give(JSON.parse(l)); } catch { /* half a line */ } } }); p.stderr.on("data", d => { log = (log + d).slice(-300); });
        p.on("error", e => w.onerror?.({ message: String(e.message) })); p.on("close", c => { if (p) { p = null; note("real", "closed " + c + " " + log.slice(-120)); w.onerror?.({ message: "the voices stopped" }); } }); up = true; queue.forEach(s => p.stdin.write(s).catch(() => {})); queue = [];
      } catch (e) { w.onerror?.({ message: String(e?.message ?? e) }); }
    }
    return w;
  }
  const VER = "4", store_v = () => { try { return localStorage.getItem("panel.realVer"); } catch { return VER; } }, set_v = () => { try { localStorage.setItem("panel.realVer", VER); } catch { /* fine */ } };
  const mark = ok => ok ? fs.writeFile(dir() + "/done.txt", PKG) : fs.rm(dir() + "/done.txt", { force: true }).catch(() => {});
  return { has, setup, worker, mark };
}

// Two ways to listen, one shape. Both call onWords(text, final), onState(true or false) and onLevel(0 to 1).
// 1. Claude's dictation, where the page is beside a chat or in Chrome.
// 2. A small speech model that runs on this computer, for the desktop window. The sound never leaves it.
function claudeEar(d, on) {
  let heard = "", quiet;
  const end = async () => { clearTimeout(quiet); await d.stop().catch(() => {}); const t = heard.trim(); heard = ""; if (t) on.words(t, true); };
  d.onState(({ state }) => { if (state === "listening") on.state(true); if (state === "idle") on.state(false); });
  d.onPartial(({ text }) => { if (text) clearTimeout(quiet); on.words((heard + text).trim(), false); });
  d.onFinal(({ text }) => { heard += text; on.words(heard.trim(), false); clearTimeout(quiet); quiet = setTimeout(end, 1500); });
  return { kind: "claude", canReopen: false, start: () => { heard = ""; return d.start(); }, finish: end, cancel: () => { heard = ""; clearTimeout(quiet); return d.stop().catch(() => {}); } };
}

function localEar(on) {
  const RATE = 16000; let worker, ready, stream, ctx, node, live = false, chunks = [], size = 0, speech = 0, still = 0, floor = .004, lastTry = 0, job = 0, waiting = null, startedAt = 0, giveUp = 8000;
  function boot() {
    return ready ??= new Promise((ok, no) => {
      worker = new Worker("ear/ear.js");
      worker.onerror = e => no(Error(e.message || "the speech model did not load"));
      worker.onmessage = ({ data: m }) => {
        if (m.ready) return ok(); if (m.error && m.id == null) return no(Error(m.error));
        if (m.last) { const f = waiting; waiting = null; f?.(m.text); } else if (live && m.id === job) on.words(clean(m.text), false);
      };
    });
  }
  // The model writes small words for noise when nobody is talking.
  const clean = t => { t = String(t).replace(/["“”]/g, "").trim(); return /^(you|thank you|thanks|bye|uh|um|hmm|\W*)[.!?]*$/i.test(t) ? "" : t; };
  const all = () => { const a = new Float32Array(size); let p = 0; for (const c of chunks) { a.set(c, p); p += c.length; } return a; };
  function shut() { live = false; node?.disconnect(); node = null; ctx?.close().catch(() => {}); ctx = null; stream?.getTracks().forEach(t => t.stop()); stream = null; on.level(0); on.state(false); }
  async function finish() {
    if (!live) return; const a = all(), said = speech > RATE * .2; shut();
    if (!said) return on.words("", true);
    const text = await new Promise(r => { waiting = r; worker.postMessage({ id: ++job, audio: a, last: true }); setTimeout(() => { if (waiting === r) { waiting = null; r(""); } }, 20000); });
    on.words(clean(text), true);
  }
  function feed(buf) {
    if (!live) return; const c = new Float32Array(buf); let s = 0; for (const v of c) s += v * v; const rms = Math.sqrt(s / c.length), now = performance.now();
    floor = rms < floor ? floor * .7 + rms * .3 : floor * .998 + rms * .002; const loud = rms > Math.max(.009, floor * 3.2);
    on.level(Math.min(1, rms * 9));
    if (loud) { speech += c.length; still = 0; } else still += c.length;
    chunks.push(c); size += c.length;
    if (speech < RATE * .12) while (size > RATE * .6 && chunks.length > 1) size -= chunks.shift().length; // keep a little from before you start
    const talked = speech > RATE * .2;
    if (talked && now - lastTry > 700 && still < RATE * .7) { lastTry = now; worker.postMessage({ id: ++job, audio: all(), last: false }); }
    if (talked && still > RATE * 1.15 || size > RATE * 55) finish(); else if (!talked && now - startedAt > giveUp) { shut(); on.words("", true); }
  }
  async function start(wait = 8000) {
    if (live) return; giveUp = wait;
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    try { await boot(); } catch (e) { stream.getTracks().forEach(t => t.stop()); stream = null; throw e; }
    ctx = new AudioContext({ sampleRate: RATE }); await ctx.resume().catch(() => {});
    chunks = []; size = speech = still = 0; floor = .004; lastTry = startedAt = performance.now(); live = true;
    node = ctx.createScriptProcessor(2048, 1, 1); node.onaudioprocess = e => feed(e.inputBuffer.getChannelData(0));
    ctx.createMediaStreamSource(stream).connect(node); node.connect(ctx.destination); on.state(true);
  }
  return { kind: "local", canReopen: true, check: boot, warm: () => boot().catch(() => {}), start, finish, cancel: async () => { if (live) shut(); } };
}

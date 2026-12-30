// The self check. Open the page with #check. It says lines silently, listens to them with the app's own ears and notes how fast and how clear they were.
async function selfCheck(note) {
  const e = new Worker("ear/ear.js"); await new Promise(r => { e.onmessage = r; });
  const hear = async a => { const o = new OfflineAudioContext(1, Math.ceil(a.length / 1.5) + 8000, 16000), b = o.createBuffer(1, a.length, 24000); b.copyToChannel(a, 0); const s = o.createBufferSource(); s.buffer = b; s.connect(o.destination); s.start(.1); const d = (await o.startRendering()).getChannelData(0).slice(); return new Promise(r => { e.onmessage = x => r(x.data.text); e.postMessage({ id: 1, audio: d, last: true }); }); };
  for (const [kind, names] of [["light", Object.values(CAST).map(c => c.light)]]) {
    const t0 = performance.now(), w = new Worker("voice/voice.js"); const next = () => new Promise(r => { w.onmessage = m => r(m.data); w.onerror = m => r({ failed: m.message }); }); let p = next(); w.postMessage({ names }); let m = await p;
    if (m.failed) { note(kind, m.failed); w.terminate(); continue; } const load = Math.round(performance.now() - t0), T = ["Hey, I'm listening. What do you need?", "Okay so, Dex wants the resume first, and honestly he's right.", "Three things are due today, and one of them matters more than the rest."], out = [];
    for (const [i, v] of [...names, names[0]].entries()) { p = next(); w.postMessage({ job: 1, gen: 1, text: T[i % 3], voice: v, speed: 1 }); m = await p; if (m.trouble) { out.push(m.trouble); await next(); continue; } out.push(`${v} ${(m.ms / 1000 / (m.audio.length / 24000)).toFixed(2)}x ${await hear(m.audio)}`); }
    note(kind, `load ${load} ms. ` + out.join(" / ")); w.terminate();
  }
  note("isolated", String(self.crossOriginIsolated));
}

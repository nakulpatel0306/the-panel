// The five characters, drawn the same way the app draws them: a turning sprite with a live face on its visor.
const CAST = {
  sol: { name: "Sol", color: "#ffb45e", zoom: 1.08, track: [[0.5, 0.5313]] },
  dex: { name: "Dex", color: "#7aa2ff", zoom: 1.24, track: [[0.4622, 0.5719], [0.472, 0.5742], [0.4811, 0.5763], [0.4889, 0.578], [0.4949, 0.5793], [0.4987, 0.5801], [0.5, 0.5804], [0.4987, 0.5801], [0.4949, 0.5793], [0.4889, 0.578], [0.4811, 0.5763], [0.472, 0.5742], [0.4622, 0.5719], [0.4525, 0.5695], [0.4435, 0.5672], [0.4359, 0.5652], [0.43, 0.5637], [0.4264, 0.5627], [0.4252, 0.5624], [0.4264, 0.5627], [0.43, 0.5637], [0.4359, 0.5652], [0.4435, 0.5672], [0.4525, 0.5695]] },
  milo: { name: "Milo", color: "#cfd6ff", zoom: 1.16, track: [[0.501, 0.5032], [0.5084, 0.5059], [0.5153, 0.5083], [0.5212, 0.5104], [0.5256, 0.512], [0.5284, 0.513], [0.5292, 0.5133], [0.5281, 0.513], [0.525, 0.512], [0.5202, 0.5104], [0.514, 0.5083], [0.5068, 0.5059], [0.499, 0.5032], [0.4914, 0.5005], [0.4843, 0.498], [0.4783, 0.4958], [0.4739, 0.4941], [0.4712, 0.493], [0.4706, 0.4926], [0.4719, 0.493], [0.4752, 0.4941], [0.48, 0.4958], [0.4863, 0.498], [0.4934, 0.5005]] },
  juno: { name: "Juno", color: "#ff8ad0", zoom: 1.3, track: [[0.5, 0.5179]] },
  remy: { name: "Remy", color: "#4ff0cf", zoom: 1.3, track: [[0.5, 0.4497]] }
};
const FRAMES = 24, COLS = 6, CELL = 300, calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const sprites = {}, actors = [];
const pointer = { x: innerWidth / 2, y: innerHeight / 3 };
addEventListener("pointermove", e => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });

function sprite(id) {
  if (!sprites[id]) { sprites[id] = new Image(); sprites[id].src = `media/${id}.webp`; }
  return sprites[id];
}

function face(g, x, y, W, c, { mode, gx, gy, lid, t }) {
  g.save(); g.shadowColor = c; g.shadowBlur = W * .045; g.fillStyle = "#fff";
  const pill = (cx, cy, w, h) => { g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, Math.min(w, h) / 2); g.fill(); };
  const twice = f => { f(); g.globalAlpha *= .6; f(); }; // drawn twice so the glow is strong
  if (mode === "talk") twice(() => { for (const k of [-1, 1]) for (const b of [-1, 0, 1]) { const v = .35 + .65 * Math.abs(Math.sin(t * (9 + b * 2.3) + k * 1.1 + b * 2) * Math.sin(t * 4.1 + b)); pill(x + k * W * .08 + b * W * .024 + gx * W * .035, y + gy * W * .012, W * .014, W * .088 * v); } });
  else twice(() => { for (const k of [-1, 1]) pill(x + k * W * .072 + gx * W * .055, y + gy * W * .018, W * .044, W * .074 * Math.max(.12, lid)); });
  g.restore();
}

// Puts one character on a canvas. Set .talking or .lookAt (another canvas) on what comes back.
function actor(canvas, id) {
  const a = { canvas, id, g: canvas.getContext("2d"), gx: 0, gy: 0, blink: 0, next: 2 + Math.random() * 4, off: Math.random() * 9, seen: false, talking: false, lookAt: null };
  new ResizeObserver(() => { const n = Math.round(canvas.clientWidth * Math.min(3, devicePixelRatio)); if (n && n !== canvas.width) { canvas.width = canvas.height = n; paint(a, performance.now()); } }).observe(canvas);
  new IntersectionObserver(([e]) => a.seen = e.isIntersecting).observe(canvas);
  sprite(id).decode().then(() => paint(a, performance.now()), () => {});
  actors.push(a); return a;
}

function paint(a, ms) {
  const img = sprite(a.id), c = CAST[a.id], g = a.g, W = a.canvas.width, t = ms / 1000;
  if (!img.complete || !img.naturalWidth || !W) return;
  const f = calm ? 0 : Math.floor((t * (a.talking ? 9 : 6) + a.off) % FRAMES), beat = a.talking && !calm ? Math.max(0, Math.sin(t * 9 + a.off) * .5 + Math.sin(t * 5.3) * .4) : 0;
  const r = a.canvas.getBoundingClientRect(), to = a.lookAt?.getBoundingClientRect(), px = to ? to.left + to.width / 2 : pointer.x, py = to ? to.top + to.height / 2 : pointer.y;
  const lim = v => Math.max(-1, Math.min(1, v));
  a.gx += (lim((px - r.left - r.width / 2) / 320) - a.gx) * .14; a.gy += (lim((py - r.top - r.height / 2) / 260) - a.gy) * .14;
  if (t > a.next) { a.blink = 1; a.next = t + 2.4 + Math.random() * 4; } a.blink = Math.max(0, a.blink - .13);
  const br = calm ? 0 : Math.sin(t * 1.9 + a.off) * .012;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, W); g.imageSmoothingQuality = "high";
  g.translate(W / 2, W * .52); g.scale((1 - br - beat * .006) * c.zoom, (1 + br + beat * .012) * c.zoom); g.translate(-W / 2, -W * .52);
  g.drawImage(img, (f % COLS) * CELL, Math.floor(f / COLS) * CELL, CELL, CELL, 0, 0, W, W);
  const [ex, ey] = c.track[f % c.track.length];
  face(g, ex * W, ey * W, W, c.color, { mode: a.talking ? "talk" : "idle", gx: a.gx, gy: a.gy, lid: calm ? 1 : 1 - Math.sin(Math.min(1, a.blink) * Math.PI), t: t + a.off });
}

let last = 0;
function loop(ms) {
  requestAnimationFrame(loop);
  if (ms - last < (calm ? 120 : 15)) return; last = ms;
  for (const a of actors) if (a.seen) paint(a, ms);
}
requestAnimationFrame(loop);

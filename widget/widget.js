const { painted, GROUND } = (() => {
  const front = null, places = () => [];
  // The art only draws: these names are empty in it.
  const art = (function (fetch, connector, claude, storage, location, app, widget, globalThis, action, openUrl, Painting) { return (() => {
// THE PIECE: two slabs of clay leaning on one another, seen straight on, close up.
// Composition: a raw sand-coloured slab (his voice) under a glazed one (hers), a wandering lip between them, a porcelain ring pressed over both.
// Light: one window that follows the day: from the left in the morning, high after noon, warm from the right at dusk, cool at night.
// Lettering: his word cut into raw clay with a point, in italic; hers brushed in cream slip on the glaze.
// Data: a dull thread fills the joint as far as the share its own hand declares verified, bright gold only as far as another named hand confirmed it; the glaze is the state; the ring opens by presence; the seed is raw until money comes.
// Each thumb dent under the joint is one real reading, the newest last: pressed when she was awake, a raised lump when slow, untouched when unread.
// The glaze dries with the reading: wet and bright while it is fresh, then matt, with fine cracks that open as it ages (d.dry, 0 to 3).
// The slab is modelled, not combed: four fingers swept it round one corner while it was soft; the glaze lip rolls thick and thin.
// The ring is a turned body of porcelain that takes the green of the glaze from below; a breath goes round it, one step with the atoms' clock.
// A payment from outside comes out of the kiln hot: its seed glows, and cools in 24 h, four steps (d.heat). Only a payment read in the register heats it.
// 5 details: thumb prints along the joint, grog specks in the raw body, glaze pooling dark at the lip and breaking pale on the edge, throwing marks, a gold line that stands proud.
const GROUND = "#4A3A2C";
const GLAZE = { ok: [0.075, 0.335, 0.225], slow: [0.45, 0.29, 0.04], none: [0.29, 0.31, 0.3] };
const INK = "#35190D", SLIP = "#FFF6E2";
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
// The joint, along its length t (px): a hand's wander, never a ruler's.
// While the reading is young it is a slow wave, one step with the atoms' clock (d.step); then it sets.
let flow = 0;
const wander = (pos, amp, d) => { flow = (d.step ?? 0) % 6283; return t => pos + amp * Math.sin(t / 61 + 0.6 + flow * 0.24) + amp * 0.45 * Math.sin(t / 23 + 2 - flow * 0.17); };
const WET = [0.36, 0.2, 0.1, 0.03];
const SUNS = [[1, 0.72, [1, 1, 1]], [0.35, 0.95, [1.02, 1, 0.97]], [-1, 0.62, [1.07, 0.96, 0.84]], [-0.55, 0.8, [0.8, 0.87, 0.98]]], STEP = 27;
let sun = SUNS[0];
function slabs(c, w, h, d, s, vert, from, to, [rx, ry, rr]) {
  sun = SUNS[d.sun] ?? SUNS[0];
  const [lx, ly, tint] = sun, marks = (d.marks ?? []).slice(-(Math.floor((to - from) / STEP) + 1));
  const print = r2 => { const r = Math.sqrt(r2) - 1.5; return -3.7 * Math.exp(-r2 * 0.9) + 0.9 * Math.exp(-r * r * 6); };
  const g = GLAZE[d.tone] ?? GLAZE.none, P = 44, along = (x, y) => (vert ? y : x), off = (x, y) => (vert ? x : y) - s(along(x, y));
  const lip = t => 19 + 11 * c.noise(t / 34 + flow * 0.09, 5);
  // the ring was pushed in while all was soft: the clay it drove away stands as a soft swell around it
  const swell = (x, y) => { const q = Math.hypot(x - rx, y - ry) - rr * 1.13, z = 9 + rr * 0.16; return q > z * 3.2 || q < -z * 2 ? 0 : (1.9 + rr * 0.055) * Math.exp(-((q - z * 0.7) * (q - z * 0.7)) / (z * z * 0.8)); };
  const high = (x, y) => {
    const up = swell(x, y);
    const k = off(x, y), t = along(x, y);
    if (k >= 0) { const e = cl(k / lip(t)); return up * 0.45 + 11.5 * Math.sqrt(1 - (1 - e) * (1 - e)) + 1.1 * Math.sin((k + 9 * c.noise(t / 90, 3)) / 13) * cl(k / 40) + 1.5 * c.noise(x / 60, y / 46); }
    const i = Math.floor((t - from) / STEP), dk = (k + 22) / 14; let dent = 0;
    if (k > -62) for (const n of [i, i + 1]) { const m = marks[n], dt = (t - from - n * STEP) / 10.5, r2 = dt * dt + dk * dk; if (m === 1) dent += print(r2); else if (m === 0) dent += 3.4 * Math.exp(-r2 * 1.5); }
    return up + dent + 5.4 * c.noise(x / 74, y / 58) + 2 * c.noise(x / 38 + 7, y / 30);
  };
  c.shade(-P, -P, w + 2 * P, h + 2 * P, (x, y) => {
    const z = high(x, y), nx = z - high(x + 1.6, y), ny = z - high(x, y + 1.6), k = off(x, y), l = 1 / Math.sqrt(nx * nx + ny * ny + 2.6);
    const lit = cl((-nx * 0.62 * lx - ny * ly + 1.32) * l * 1.02, 0.3, 1.6), glow = 1.08 - 0.3 * cl(Math.hypot(x - w * (0.5 - 0.2 * lx), y - h * 0.2) / Math.hypot(w, h));
    if (k >= 0) {
      const pool = 1 - 0.34 * Math.exp(-((k - 19) * (k - 19)) / 90), rim = Math.exp(-(k * k) / 14) * 0.34, sh = Math.pow(cl((-nx * 0.5 * lx - ny * 0.62 + 1.45) * l), 26) * WET[d.dry ?? 0] + 0.02 * c.noise(x / 50, y / 40);
      return g.map((v, i) => cl(v * tint[i] * lit * glow * pool * 1.12 + rim * [0.95, 0.86, 0.68][i] + sh * 0.9));
    }
    const shade = 1 - 0.5 * Math.exp(k / 7), body = [0.86, 0.695, 0.52];
    return body.map((v, i) => cl(v * tint[i] * lit * glow * shade * (1 + 0.05 * c.noise(x / 50, y / 40)) * 1.04));
  }, 13000);
  // four fingers swept the slab round one corner while it was soft: each furrow a shadowed wall, a floor and a lit far edge
  if (h > 240 || (vert && h > 130)) {
    const fx = vert ? s(h) - 2 : w + 6, fy = vert ? h + 14 : -10, R = vert ? 112 : w > 240 ? 120 : 74, gap = w > 240 ? 17 : 12;
    const [a0, a1] = vert ? [Math.PI * 1.04, Math.PI * 1.44] : [Math.PI * 0.55, Math.PI * 0.95], turn = sun[0] > 0 ? 1 : -1;
    const sweep = (dr, lw, col, blur) => c.layer({ filter: `blur(${blur}px)`, globalAlpha: String(d.word ?? "").length > 18 ? 0.28 : 0.85 }, () => { c.lineCap = "round"; c.lineWidth = lw; c.strokeStyle = col; for (let i = 0; i < 4; i++) { const o = [0.1, 0, 0.03, 0.13][i], q = R - i * gap + dr; c.beginPath(); c.arc(fx, fy, q, a0 + o, a1 - o * 0.8); c.stroke(); } });
    // a long word needs the clay: there the furrows were smoothed over
    c.save(); c.beginPath(); if (vert) c.rect(-40, -40, s(h * 0.6) + 34, h + 90); else c.rect(-40, -40, w + 80, s(w) + 34); c.clip();
    sweep(0, gap * 0.52, "rgba(112,66,34,.34)", 1.6); sweep(gap * 0.2 * turn, gap * 0.2, "rgba(66,32,12,.5)", 1.1); sweep(-gap * 0.32 * turn, gap * 0.17, "rgba(255,236,204,.72)", 0.9);
    c.restore();
  }
  // grog in the raw body, iron spots in the glaze
  c.seed(7);
  const dark = new Path2D(), pale = new Path2D(), iron = new Path2D();
  for (let i = 0; i < 420; i++) {
    const x = c.random() * (w + 40) - 20, y = c.random() * (h + 40) - 20, r = 0.3 + c.random() * 0.75, k = off(x, y);
    const p = k > 24 ? (i % 5 ? null : iron) : k < -6 ? (i % 3 ? dark : pale) : null;
    if (p) { p.moveTo(x + r, y); p.arc(x, y, r, 0, 7); }
  }
  c.fillStyle = "rgba(92,48,24,.42)"; c.fill(dark); c.fillStyle = "rgba(255,240,214,.6)"; c.fill(pale); c.fillStyle = "rgba(10,18,12,.35)"; c.fill(iron);
  // the crackle: a net of bent cells, of which more threads are open the older the reading is. Never over the lip.
  if (d.dry > 0) {
    c.seed(11);
    const Q = 23, cols = Math.ceil(w / Q) + 2, rows = Math.ceil(h / Q) + 2, net = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) net.push([(i - 0.5 + (j % 2) * 0.5 + (c.random() - 0.5) * 0.75) * Q, (j - 0.5 + (c.random() - 0.5) * 0.75) * Q]);
    const crack = new Path2D(), open = [0, 0.3, 0.62, 0.95][d.dry];
    net.forEach(([x, y], n) => { for (const m of [n % cols < cols - 1 ? n + 1 : -1, n + cols]) {
      const to = net[m], luck = c.random(), bend = (c.random() - 0.5) * 7;
      if (!to || luck > open || off(x, y) < 14 || off(...to) < 14) continue;
      crack.moveTo(x, y); crack.quadraticCurveTo((x + to[0]) / 2 + bend, (y + to[1]) / 2 - bend, to[0], to[1]);
    } });
    c.save(); c.translate(0.7, 0.9); c.strokeStyle = "rgba(255,246,222,.2)"; c.lineWidth = 0.8; c.stroke(crack); c.restore();
    c.strokeStyle = "rgba(6,14,8,.5)"; c.lineWidth = 0.9; c.stroke(crack);
  }
  // the wooden rib's long strokes, drawn while the clay was soft: fine lines that follow the joint
  for (const [seed, col, lw] of [[3, "rgba(88,46,20,.12)", 0.8], [5, "rgba(255,238,208,.16)", 0.7]]) {
    c.seed(seed); c.beginPath();
    for (let i = 0; i < 9; i++) {
      const v = -10 - c.random() * (vert ? w : h) * 0.8, a = c.random() * (vert ? h : w) - 30, n = 5 + Math.floor(c.random() * 9);
      for (let j = 0; j <= n; j++) { const t = a + j * 9, u = s(t) * 0.8 + s(0) * 0.2 + v + 1.6 * c.noise(t / 40, i); vert ? (j ? c.lineTo(u, t) : c.moveTo(u, t)) : (j ? c.lineTo(t, u) : c.moveTo(t, u)); }
    }
    c.strokeStyle = col; c.lineWidth = lw; c.stroke();
  }
  // the window, lying in the wet lip: broken where the roll turns away, and gone once the clay is dry
  if ((d.dry ?? 0) < 3) {
    const len = vert ? h : w, shine = new Path2D();
    for (let t = -10, on = false; t < len + 10; t += 3) {
      const v = s(t) + lip(t) * 0.36, open = c.noise(t / 27, 14) > -0.34;
      if (open) { const q = vert ? [v, t] : [t, v]; on ? shine.lineTo(...q) : shine.moveTo(...q); } on = open;
    }
    c.lineCap = "round"; c.lineJoin = "round"; const g = [0.8, 0.5, 0.25][d.dry ?? 0];
    c.strokeStyle = `rgba(226,255,236,${g * 0.3})`; c.lineWidth = 4.6; c.stroke(shine);
    c.strokeStyle = `rgba(255,255,248,${g})`; c.lineWidth = 1.5; c.stroke(shine);
  }
  // the skin of the thumb, left in each pressed dent
  c.beginPath();
  marks.forEach((m, n) => { if (m === 1) for (const q of [2.4, 4.8, 7.2]) for (let a = 0; a <= 12; a++) {
    const u = Math.PI * (0.92 + a * 0.097), t = from + n * STEP + q * Math.cos(u), v = s(from + n * STEP) - 20 + q * 1.35 * Math.sin(u), X = vert ? v : t, Y = vert ? t : v;
    a ? c.lineTo(X, Y) : c.moveTo(X, Y);
  } });
  c.strokeStyle = "rgba(84,42,18,.46)"; c.lineWidth = 0.9; c.stroke();
  // the joint: a bare dark crack, and gold laid into it from its start as far as the share goes
  const len = vert ? h : w, line = (a, b, o) => { c.beginPath(); for (let t = a; t <= b; t += 3) { const v = s(t) + o + 0.7 * c.noise(t / 5, 9); vert ? c.lineTo(v, t) : c.lineTo(t, v); } };
  c.lineCap = "round"; c.lineJoin = "round";
  line(-40, len + 40, 0); c.strokeStyle = "rgba(38,18,8,.85)"; c.lineWidth = 2.2; c.stroke();
  const reach = (v, least) => { const n = Math.max(len * v, least); return vert ? [len - n, len + 40] : [-40, n]; };
  if (d.ver > 0) { // declared by the hand that wrote it: fired clay, no shine
    const [a, b] = reach(d.ver, 0);
    line(a, b, 1.2); c.strokeStyle = "rgba(30,14,4,.5)"; c.lineWidth = 5; c.stroke();
    line(a, b, 0); c.strokeStyle = "#8F7146"; c.lineWidth = 3; c.stroke();
  }
  if (d.au > 0) { // confirmed by another hand: gold. The first one is a fleck of 9 px, so that it can be seen
    const [a, b] = reach(d.au, 9);
    line(a, b, 1.6); c.strokeStyle = "rgba(30,14,4,.55)"; c.lineWidth = 7; c.stroke();
    const G = c.createLinearGradient(0, 0, vert ? 0 : w, vert ? h : 40);
    [[0, "#F6D680"], [0.2, "#C98F2B"], [0.38, "#FBE7A6"], [0.6, "#B97C1E"], [0.8, "#F1CB6B"], [1, "#C08326"]].forEach(([o, v]) => G.addColorStop(o, v));
    line(a, b, 0); c.strokeStyle = G; c.lineWidth = 5; c.stroke();
    line(a, b, -1.2); c.strokeStyle = "rgba(255,249,220,.85)"; c.lineWidth = 1; c.stroke();
  }
}
// The ring of porcelain pressed over both slabs, open towards the seed.
function seal(c, x, y, r, d) {
  const gap = (d.p === null ? 90 : 56 + (1 - d.p) * 120) * Math.PI / 180, a = -Math.PI / 4 + gap / 2, sweep = Math.PI * 2 - gap, W = r * 0.27;
  const end = a + sweep, beat = (d.step ?? 0) * 0.55, half = v => W * 0.5 * (1.04 + 0.05 * Math.sin(2 * v + 1) + 0.13 * Math.max(0, Math.cos(v - beat)) ** 6);
  const body = grow => { // the coil's own outline, with round ends
    const p = new Path2D(), n = 72, cap = (v, dir) => { const z = half(v) + grow, X = x + r * Math.cos(v), Y = y + r * Math.sin(v); for (let i = 1; i < 10; i++) { const u = v + (dir > 0 ? 0 : Math.PI) + Math.PI * i / 10; p.lineTo(X + z * Math.cos(u), Y + z * Math.sin(u)); } };
    for (let i = 0; i <= n; i++) { const v = a + sweep * i / n, z = r + half(v) + grow; p[i ? "lineTo" : "moveTo"](x + z * Math.cos(v), y + z * Math.sin(v)); }
    cap(end, 1);
    for (let i = n; i >= 0; i--) { const v = a + sweep * i / n, z = r - half(v) - grow; p.lineTo(x + z * Math.cos(v), y + z * Math.sin(v)); }
    cap(a, -1); p.closePath(); return p;
  };
  c.layer({ filter: `blur(${r * 0.1}px)` }, () => { c.save(); c.translate(r * 0.1 * sun[0], r * 0.16); c.fillStyle = "rgba(18,8,2,.66)"; c.fill(body(1)); c.restore(); });
  const skin = body(0), B = r + W * 0.75, [lx, ly, tint] = sun, dim = lx === SUNS[3][0] ? 0.86 : 1, warm = d.paid > 0 || d.btc > 0 ? a + sweep * cl(Math.max(d.paid / 100, d.btc / 130000), 0.02) : -9;
  const n0 = Math.hypot(0.62 * lx, 0.72 * ly, 0.62), Lx = -0.62 * lx / n0, Ly = -0.72 * ly / n0, Lz = 0.62 / n0, hz = Math.hypot(Lx, Ly, Lz + 1);
  c.save(); c.fillStyle = "#CFC4AE"; c.fill(skin); c.clip(skin);
  c.shade(x - B, y - B, 2 * B, 2 * B, (X, Y) => {
    let v = Math.atan2(Y - y, X - x); while (v < a) v += Math.PI * 2;
    if (v > end) v = v - end < a + Math.PI * 2 - v ? end : a;
    const z = half(v), dx = (X - x - r * Math.cos(v)) / z, dy = (Y - y - r * Math.sin(v)) / z, q = Math.min(dx * dx + dy * dy, 1), nz = Math.sqrt(1 - q);
    const lit = Math.max(0, dx * Lx + dy * Ly + nz * Lz), gloss = Math.max(0, (dx * Lx + dy * Ly + nz * (Lz + 1)) / hz) ** 46, under = Math.max(0, dy) * (1 - nz), base = v <= warm ? [0.97, 0.53, 0.1] : [0.985, 0.94, 0.855];
    return base.map((m, i) => cl(m * tint[i] * dim * (0.52 + 0.62 * lit) + under * [0.05, 0.3, 0.2][i] + gloss * 0.6));
  }, 5000);
  c.restore();
  c.strokeStyle = "rgba(60,38,18,.35)"; c.lineWidth = 0.7; c.stroke(skin);
  // the seed: a dent while nothing came, a raw pellet while something waits, orange glaze once it is confirmed
  const sx = x + r * Math.SQRT1_2 * 1.04, sy = y - r * Math.SQRT1_2 * 1.04, q = r * 0.2, ball = (hi, mid, lo) => {
    c.beginPath(); c.arc(sx + q * 0.25, sy + q * 0.35, q * 1.08, 0, 7); c.fillStyle = "rgba(24,10,2,.45)"; c.fill();
    const G = c.createRadialGradient(sx - q * 0.4, sy - q * 0.45, q * 0.1, sx, sy, q * 1.1); G.addColorStop(0, hi); G.addColorStop(0.45, mid); G.addColorStop(1, lo);
    c.beginPath(); c.arc(sx, sy, q, 0, 7); c.fillStyle = G; c.fill();
  };
  if (d.heat > 0) { // the glow lies on what is around the seed: the porcelain ends and the clay
    const k = d.heat / 4, R = q * (2.2 + 1.5 * k), G = c.createRadialGradient(sx, sy, q * 0.7, sx, sy, R);
    G.addColorStop(0, `rgba(255,150,40,${0.85 * k})`); G.addColorStop(0.45, `rgba(255,120,20,${0.34 * k})`); G.addColorStop(1, "rgba(255,110,10,0)");
    c.fillStyle = G; c.beginPath(); c.arc(sx, sy, R, 0, 7); c.fill();
  }
  if (d.paid > 0 || d.btc > 0) ball(d.heat > 2 ? "#FFFBEA" : "#FFE0AE", d.heat > 2 ? "#FFA62E" : "#F7931A", d.heat > 2 ? "#D9600A" : "#9E4704");
  else if (d.waits > 0) ball("#E6E3DC", "#A6A39C", "#5F5C56");
  else if (d.paid === 0) {
    const G = c.createLinearGradient(sx - q, sy - q, sx + q, sy + q); G.addColorStop(0, "#5B3218"); G.addColorStop(0.6, "#B07D50"); G.addColorStop(1, "#E9C79C");
    c.beginPath(); c.arc(sx, sy, q, 0, 7); c.fillStyle = G; c.fill(); c.lineWidth = 1.1; c.strokeStyle = "rgba(255,238,208,.75)"; c.beginPath(); c.arc(sx, sy, q + 0.7, 0.1, 1.7); c.stroke();
  } else { c.beginPath(); c.arc(sx, sy, q * 0.35, 0, 7); c.fillStyle = "#5B3218"; c.fill(); }
}
// The net: six pellets, three green (presence) and three orange (sustenance). The form is the state: glazed when awake, dull when late,
// a hollow with its colour's lip for a read zero, raw clay when someone passed, lit orange only for confirmed money, a faint ring when unread.
const LIP = ["#C6F07A", "#FF9A4D"];
function beads(c, d, at) {
  (d.net ?? []).forEach((st, i) => {
    const [x, y] = at(i), R = 6, g = i < 3 ? 0 : 1;
    const ball = (a, b, e) => { c.beginPath(); c.arc(x + 0.8, y + 1.8, R + 0.6, 0, 7); c.fillStyle = "rgba(20,10,2,.5)"; c.fill(); const G = c.createRadialGradient(x - 2.2, y - 2.6, 0.5, x, y, R + 0.6); G.addColorStop(0, a); G.addColorStop(0.42, b); G.addColorStop(1, e); c.beginPath(); c.arc(x, y, R, 0, 7); c.fillStyle = G; c.fill(); };
    if (st === "vivo") ball("#FBFFE8", "#A9E03F", "#3F7A18");
    else if (st === "atrasado") ball("#D9DECB", "#8C9A6C", "#4C5838");
    else if (st === "houve_passagem") ball("#FFFAEC", "#DDBD95", "#8A6038");
    else if (st === "aceso") ball("#FFF0CE", "#FF8A1E", "#A34404");
    else if (st === "zero") { c.beginPath(); c.arc(x, y, R - 0.4, 0, 7); c.fillStyle = "rgba(32,14,4,.72)"; c.fill(); c.lineWidth = 1.7; c.strokeStyle = LIP[g]; c.stroke(); }
    else { c.beginPath(); c.arc(x, y, R - 1, 0, 7); c.lineWidth = 1; c.strokeStyle = "rgba(255,246,226,.6)"; c.stroke(); }
  });
}
// The swarm: one atom for each declared name of the last 24 h (one name can come from 96 origins); an old beat without names still counts origins. Green ones on the raw clay only came to the door; orange ones on the glaze
// reached the paid door; a fused one (a confirmed payment) sits gold on the joint. They run along the joint, round the ring: out on one slab,
// back on the other. Each step is 5 minutes of the clock (d.step), and they stand still, without tails, once the reading is old.
const ATOMS = [["#1F5A16", "#4F9A22", "#E4FFB0", -1], ["#8A3A02", "#FF9126", "#FFF0CE", 1]];
function swarm(c, w, h, s, vert, raw, glaze, d) {
  if (!d.sw) return;
  const [all, asked, fused] = d.sw, len = (vert ? h : w) + 24, R = (vert ? 1.5 : 1.75) * (all > 70 ? 1 : 1.65);
  [Math.min(all - asked, 220), Math.min(asked, 220)].forEach((n, side) => {
    const [dark, body, light, dir] = ATOMS[side], [near, far] = side ? glaze : raw;
    const tail = new Path2D(), under = new Path2D(), ball = new Path2D(), spark = new Path2D();
    c.seed(31 + side);
    for (let i = 0; i < n; i++) {
      const lane = c.random(), pace = 2.5 + 5 * c.random(), a = c.random() * len, r = R * (0.8 + 0.5 * c.random()), sway = c.random() * 6;
      const at = t => { const u = near + (far - near) * cl(lane + 0.12 * Math.sin(t / 31 + sway)), v = s(t) + dir * u; return vert ? [v, t] : [t, v]; };
      const t = (((a + (side ? -1 : 1) * pace * d.step) % len) + len) % len - 12, [x, y] = at(t);
      if (d.dry < 3) { const back = side ? 1 : -1; tail.moveTo(x, y); for (const q of [0.35, 0.7]) tail.lineTo(...at(t + back * pace * 2.4 * q)); }
      for (const [p, dx, dy, z] of [[under, 0.5, 0.9, r + 0.4], [ball, 0, 0, r], [spark, -r * 0.3, -r * 0.35, r * 0.36]]) { p.moveTo(x + dx + z, y + dy); p.arc(x + dx, y + dy, z, 0, 7); }
    }
    c.lineCap = "round"; c.globalAlpha = 0.42; c.strokeStyle = body; c.lineWidth = 1.1; c.stroke(tail); c.globalAlpha = 1;
    c.fillStyle = side ? "rgba(4,14,8,.6)" : dark; c.fill(under); c.fillStyle = body; c.fill(ball); c.fillStyle = light; c.fill(spark);
  });
  for (let i = 0, n = Math.min(fused, 24); i < n; i++) {
    const t = len * (i + 0.5) / n - 12, x = vert ? s(t) : t, y = vert ? t : s(t);
    for (const [z, col] of [[4.4, "rgba(30,14,4,.7)"], [3.6, "#E9B53C"], [1.3, "#FFF6D0"]]) { c.beginPath(); c.arc(x, y, z, 0, 7); c.fillStyle = col; c.fill(); }
  }
}
// The body: 107 cells, one for each work, in the order of the register. A cell is a hollow until its work was answered (green);
// an orange ring only for a confirmed outside payment of that work, a blue heart only for a proven use by someone else.
function cells(c, d, x, y, W, R) {
  if (!d.cel) return;
  const n = Math.ceil(d.cel.length / R), q = W / n, z = q * 0.43, sets = [new Path2D(), new Path2D(), new Path2D(), new Path2D()], fall = new Path2D(), spark = new Path2D(), deep = new Path2D();
  [...d.cel].forEach((v, i) => {
    const X = x + q * (i % n + 0.5), Y = y + Math.floor(i / n) * q * 1.04 + 1.8 * Math.sin((i % n) * q / 36 + flow * 0.45), put = (p, r, dx = 0, dy = 0) => { p.moveTo(X + dx + r, Y + dy); p.arc(X + dx, Y + dy, r, 0, 7); };
    if (v & 1) { put(fall, z * 1.05, z * 0.22, z * 0.42); put(sets[1], z); put(spark, z * 0.3, -z * 0.3, -z * 0.36); } else { put(sets[0], z * 0.84); put(deep, z * 0.6, z * 0.1, z * 0.16); }
    if (v & 2) put(sets[2], z * 0.98); if (v & 4) put(sets[3], z * 0.55);
  });
  c.fillStyle = "rgba(3,12,7,.5)"; c.fill(sets[0]); c.fillStyle = "rgba(1,7,4,.55)"; c.fill(deep); c.strokeStyle = "rgba(214,246,226,.5)"; c.lineWidth = 0.7; c.stroke(sets[0]);
  c.fillStyle = "rgba(2,10,6,.6)"; c.fill(fall); const G = c.createLinearGradient(0, y - 5, 0, y + R * q); G.addColorStop(0, "#C4F05E"); G.addColorStop(1, "#7FC22B");
  c.fillStyle = G; c.fill(sets[1]); c.fillStyle = "#FAFFE4"; c.fill(spark); c.strokeStyle = "#FF8A1E"; c.lineWidth = Math.max(1.4, z * 0.55); c.stroke(sets[2]); c.fillStyle = "#2F7BFF"; c.fill(sets[3]);
}
function wrap(c, text, W) {
  const out = []; let row = "";
  for (const t of String(text).split(" ")) { const n = row ? row + " " + t : t; if (row && c.measureText(n).width > W) { out.push(row); row = t; } else row = n; }
  if (row) out.push(row); return out;
}
// The largest size at which the whole text stands in its box.
function fit(c, text, W, H, from, to, font, lead) {
  let z = from, rows = [];
  for (; z >= to; z -= 0.5) { c.font = font(z); rows = wrap(c, text, W); if (rows.length * z * lead <= H && rows.every(r => c.measureText(r).width <= W)) break; }
  return { z: Math.max(z, to), rows };
}
const cut = (c, t, x, y, W) => { c.fillStyle = "rgba(255,242,216,.8)"; c.ornament = true; c.fillText(t, x + 0.7, y + 0.9, W); c.ornament = false; c.fillStyle = INK; c.fillText(t, x, y, W); };
const slip = (c, t, x, y, W, ink = SLIP) => { c.fillStyle = "rgba(4,14,8,.6)"; c.ornament = true; c.fillText(t, x + 0.6, y + 1.1, W); c.ornament = false; c.fillStyle = ink; c.fillText(t, x, y, W); };
const warm = d => (d.paid > 0 || d.btc > 0 ? "#FFC27A" : SLIP); // money is orange only when it came from outside and was confirmed
// The bridge: a coil twisted by hand and pressed down on both slabs, from his word to what was made of it. Its body is the state of that entry:
// 1 only announced, or stopped: it stands halfway. 2 done: whole, of raw clay. 3 declared verified by its own hand: whole, fired. 4 confirmed by another named hand: gold.
const COIL = [null, ["#F3DBB4", "#C99B69", "#6B4223"], ["#F3DBB4", "#C99B69", "#6B4223"], ["#D9A877", "#9A5F35", "#45210E"], ["#FFF3BF", "#E3AC38", "#7E4F0C"]];
function bridge(c, d, x0, y0, x1, y1, bow) {
  if (!d.way) return;
  const [hi, mid, lo] = COIL[d.way], n = 34, end = d.way === 1 ? 0.5 : 1, l = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / l, uy = (y1 - y0) / l;
  const at = t => { const b = bow * Math.sin(Math.PI * t); return [x0 + (x1 - x0) * t - uy * b, y0 + (y1 - y0) * t + ux * b]; };
  const path = () => { c.beginPath(); for (let i = 0; i <= n; i++) c[i ? "lineTo" : "moveTo"](...at(end * i / n)); };
  c.lineCap = "round"; c.lineJoin = "round";
  // it stands off the joint: its shadow falls away from the window, furthest at the crown
  c.layer({ filter: "blur(2.4px)" }, () => { c.save(); c.translate(3.4 * sun[0], 4.6); path(); c.strokeStyle = "rgba(16,8,2,.62)"; c.lineWidth = 10; c.stroke(); c.restore(); });
  const foot = ([x, y]) => { for (const [dx, dy, q, col] of [[0.8, 1.6, 8.6, "rgba(20,9,2,.5)"], [0, 0, 8, lo], [-0.4, -0.6, 7, mid]]) { c.beginPath(); c.arc(x + dx, y + dy, q, 0, 7); c.fillStyle = col; c.fill(); } };
  foot(at(0)); if (end === 1) foot(at(1));
  else { // where it still has to go: the far foot's hollow, waiting
    const [x, y] = at(1); c.beginPath(); c.arc(x, y, 5.4, 0, 7); c.fillStyle = "rgba(3,10,6,.5)"; c.fill(); c.strokeStyle = "rgba(255,240,210,.6)"; c.lineWidth = 1; c.stroke();
  }
  path(); c.strokeStyle = lo; c.lineWidth = 9.6; c.stroke(); path(); c.strokeStyle = mid; c.lineWidth = 7.8; c.stroke();
  // the twist: one dark furrow and one lit back for each turn
  const furrow = new Path2D(), back = new Path2D(), turns = Math.round(l * end / 6);
  for (let i = 0; i < turns; i++) for (const [q, o] of [[furrow, 0], [back, 0.5]]) {
    const t = end * (i + 0.25 + o) / turns, [ax, ay] = at(t), [bx, by] = at(Math.min(t + 0.02, 1)), k = Math.hypot(bx - ax, by - ay) || 1, tx = (bx - ax) / k, ty = (by - ay) / k;
    const a = o ? 2.5 : 3.7, e = o ? 1.5 : 2.4;
    q.moveTo(ax - ty * a - tx * e, ay + tx * a - ty * e); q.quadraticCurveTo(ax + tx * 0.8, ay + ty * 0.8, ax + ty * a + tx * e, ay - tx * a + ty * e);
  }
  c.strokeStyle = lo; c.lineWidth = 1.3; c.stroke(furrow); c.strokeStyle = hi; c.lineWidth = 1.5; c.stroke(back);
}
const it = z => `italic 600 ${z}px serif`, sans = z => `600 ${z}px sans-serif`, big = z => `700 ${z}px serif`;
function voice(c, d, x, y, W, H, from, to) { // his word, cut into the raw clay
  c.font = sans(13); c.letterSpacing = "1.5px"; cut(c, d.a, x, y + 11, W);
  const e = x + c.measureText(d.a).width + 4; c.letterSpacing = "0px";
  if (d.ways > 1) for (const [o, col] of [[0.8, "rgba(255,242,216,.8)"], [0, INK]]) { c.beginPath(); c.moveTo(e + o, y + 2.6 + o); c.lineTo(e + 3.8 + o, y + 6.4 + o); c.lineTo(e + o, y + 10.2 + o); c.lineCap = "round"; c.lineJoin = "round"; c.lineWidth = 1.8; c.strokeStyle = col; c.stroke(); }
  const f = fit(c, d.word || "—", W, H - 20, from, to, it, 1.14);
  c.font = it(f.z); f.rows.forEach((r, i) => cut(c, r, x, y + 17 + f.z * (0.92 + i * 1.14), W));
}
// Seven marks pressed in his clay, one for each day, the newest last with a stroke under it: a hollow for a day that brought nothing,
// an orange pellet for a day with payments from outside, larger with more of them; a faint ring for a day that was not read.
function week(c, d, right, y, gap, label) {
  const at = i => right - (6 - i) * gap; if (label) { c.font = sans(12.5); c.textAlign = "right"; cut(c, "7 dias", at(0) - 12, y + 4.5); c.textAlign = "left"; }
  (d.week ?? Array(7).fill(null)).forEach((n, i) => {
    const x = at(i), disc = (dx, dy, r, col) => { c.beginPath(); c.arc(x + dx, y + dy, r, 0, 7); c.fillStyle = col; c.fill(); };
    if (n === null) { c.beginPath(); c.arc(x, y, 3.4, 0, 7); c.lineWidth = 0.9; c.strokeStyle = "rgba(84,42,18,.5)"; c.stroke(); }
    else if (n === 0) { disc(0.6, 0.9, 4.1, "rgba(255,240,214,.75)"); disc(0, 0, 3.8, "#6E4122"); disc(0.7, 1, 2.6, "#8E5A33"); }
    else { const R = 3.6 + 0.75 * Math.min(n, 3), G = c.createRadialGradient(x - R * 0.35, y - R * 0.4, 0.4, x, y, R); G.addColorStop(0, "#FFE9C4"); G.addColorStop(0.4, "#FF9A2E"); G.addColorStop(1, "#B04C05"); disc(0.8, 1.6, R + 0.4, "rgba(48,20,6,.55)"); disc(0, 0, R, G); }
  });
  c.beginPath(); c.moveTo(right - 3.6, y + 9.4); c.lineTo(right + 3.6, y + 9.4); c.lineCap = "round"; c.lineWidth = 1.4; c.strokeStyle = INK; c.stroke();
}
// Who paid: one pellet for each payer from outside, those who paid again on another day first, each closed in a gold ring. All of them or none.
function payers(c, d, x, y, room) {
  if (!d.who) return;
  const [all, back] = d.who, gap = Math.min(14, (room - 12) / Math.max(all - 1, 1)); if (gap < 9) return;
  for (let i = 0; i < all; i++) {
    const X = x + 6 + i * gap, R = 3.7, G = c.createRadialGradient(X - 1.2, y - 1.4, 0.3, X, y, R); G.addColorStop(0, "#FFE9C4"); G.addColorStop(0.4, "#FF9A2E"); G.addColorStop(1, "#B04C05");
    c.beginPath(); c.arc(X + 0.7, y + 1.4, i < back ? 6 : R + 0.4, 0, 7); c.fillStyle = "rgba(3,10,6,.55)"; c.fill();
    if (i < back) { c.beginPath(); c.arc(X, y, 5.4, 0, 7); c.lineWidth = 1.5; c.strokeStyle = "#F6D680"; c.stroke(); }
    c.beginPath(); c.arc(X, y, i < back ? 3.1 : R, 0, 7); c.fillStyle = G; c.fill();
  }
}
function title(c, d, x, y, W, z, mid) { let q = z; c.font = big(q); while (q > 15 && c.measureText(d.state).width > W) c.font = big(--q); slip(c, d.state, x, y, mid ? undefined : W); }
function fact(c, v, l, x, y, W) { let q = 17; c.font = sans(q); while (q > 13 && c.measureText(v).width > W) c.font = sans(--q); slip(c, v, x, y, W); c.font = sans(12.5); slip(c, l, x, y + 16, W); }
function button(c, x, y) { // a pellet of orange glaze that takes a thumb; the open arrow is cut in it
  c.beginPath(); c.arc(x + 1.5, y + 3, 18, 0, 7); c.fillStyle = "rgba(4,10,6,.5)"; c.fill();
  const G = c.createRadialGradient(x - 7, y - 8, 2, x, y, 19); G.addColorStop(0, "#FFC070"); G.addColorStop(0.4, "#F7931A"); G.addColorStop(1, "#B95C08");
  c.beginPath(); c.arc(x, y, 17, 0, 7); c.fillStyle = G; c.fill(); c.strokeStyle = "rgba(255,232,190,.6)"; c.lineWidth = 0.9; c.beginPath(); c.arc(x, y, 16, 3.3, 5.2); c.stroke();
  c.lineCap = "butt"; c.strokeStyle = "#2A1003"; c.lineWidth = 2.6; c.beginPath(); c.arc(x, y, 7, 0.5, 5.35); c.stroke();
  c.fillStyle = "#2A1003"; c.beginPath(); c.moveTo(x + 8.4, y - 1.6); c.lineTo(x + 7.9, y - 9.4); c.lineTo(x + 0.9, y - 3); c.closePath(); c.fill();
}
// The two hands: who signed, which entry, and its first sentence. The newest stands whole; the other keeps only its name line where its sentence has no room.
function hands(c, list, x, y, W, H) {
  if (!list.length) { c.font = sans(12.5); slip(c, "—", x, y + 11, W); return; }
  const set = z => { c.font = sans(z); return list.map(e => wrap(c, e.deed, W)); }, tall = (rows, z) => rows.reduce((sum, r) => sum + 17 + r.length * z * 1.2, 2 * (rows.length - 1));
  let z = 15, rows = set(z);
  while (z > 12.5 && tall(rows, z) > H) rows = set(z -= 0.5);
  if (tall(rows, z) > H) rows[1] = [];
  // a name line that would touch the beads below is left out, and so is a deed: never drawn over them
  if (tall(rows, z) > H) list = list.slice(0, 1);
  if (tall(rows.slice(0, 1), z) > H) rows[0] = [];
  let at = y + 11;
  list.forEach((e, i) => { c.font = sans(12.5); const b = e.way ? 13 : 0;
    if (b) for (const [o, q, col] of [[0.6, 4.8, "rgba(3,10,6,.6)"], [0, 4.3, COIL[e.way][2]], [-0.2, 3.6, COIL[e.way][1]], [-1.1, 1.2, COIL[e.way][0]]]) { c.beginPath(); c.arc(x + 4.5 + o, at - 4.4 + o, q, 0, 7); c.fillStyle = col; c.fill(); }
    slip(c, e.who + " · " + e.when, x + b, at, W - b); c.font = sans(z); rows[i].forEach((t, j) => slip(c, t, x, at + 3 + z * (1 + j * 1.2), W)); at += 19 + rows[i].length * z * 1.2; });
}
const L = h => { const s = Math.round(h * (h < 330 ? 0.34 : 0.35)); return { s, r: Math.min(33, h * 0.1), line: h >= 330 }; };
function large(c, w, h, d) {
  const g = L(h), s = wander(g.s, 7, d), sy = Math.min(s(w - 62) + 4, g.s + 1), X = 20, low = h - 40;
  slabs(c, w, h, d, s, false, 24, w - 112, [w - 62, sy, g.r]); swarm(c, w, h, s, false, [7, 27], [5, 15], d);
  bridge(c, d, 212, g.s - (g.line ? 27 : 20), 217, g.s + 33, -9);
  week(c, d, w - 28, 25, 15, true); voice(c, { ...d, a: d.said }, X, 18, w - 2 * X - 34, g.s - g.r - (g.line ? 30 : 17), 26, 13);
  seal(c, w - 62, sy, g.r, d);
  beads(c, d, i => [w - 82 + (i % 3) * 20, g.s + g.r + 15 + (i > 2 ? 17 : 0)]);
  title(c, d, X, g.s + (g.line ? 48 : 43), w - 140, g.line ? 29 : 25);
  if (g.line) { // what came in stands first, right under her state; it is orange only when it is confirmed
    const R = h >= 356 ? 3 : 2, top = g.s + 99;
    let q = 20; c.font = sans(q); const sum = d.money + (d.sats ? " · " + d.sats : ""), W = w - X - 96; while (q > 14 && c.measureText(sum).width > W) c.font = sans(--q);
    slip(c, sum, X, g.s + 70, W, warm(d)); const wide = Math.min(c.measureText(sum).width, W); payers(c, d, X + wide + 8, g.s + 64, W - wide - 8);
    c.font = sans(13); slip(c, d.moneyL + (d.back ? ", " + d.back + " · último " + d.lastT : d.last ? " · último " + d.last : ""), X, g.s + 87, w - 2 * X);
    hands(c, d.hands ?? [], X, top, w - 2 * X, h - (d.cel ? (R > 2 ? 101 : 89) : 73) - top);
    cells(c, d, X, R > 2 ? h - 88 : h - 76, w - 2 * X, R);
    c.font = sans(13); slip(c, d.req + " · " + d.doors.replace(" de ", "/") + " portas", X, h - 50, w - X - 62); slip(c, d.book + (d.knock ? " · " + d.knock : ""), X, h - 28, w - X - 62);
  } else {
    hands(c, d.hands ?? [], X, g.s + 54, w - 2 * X, low - 26 - g.s - 54);
    const k = (w - 88) / 3;
    fact(c, d.money, d.sats || d.moneyL, X, low, k - 16); fact(c, d.verT, d.verL, X + k - 2, low, k - 14); fact(c, d.doors, d.doorsL, X + 2 * k, low, k);
  }
  button(c, w - 38, h - 38);
}
function wide(c, w, h, d) {
  const m = w * 0.53, s = wander(m, 5, d), X = 18;
  slabs(c, w, h, d, s, true, 18, h - 14, [w - 42, 44, 19]); swarm(c, w, h, s, true, [5, 19], [4, 12], d);
  week(c, d, m - 33, 23, 11.4, false); voice(c, d, X, 16, m - X - 36, h - 52, 21, 13); beads(c, d, i => [X + 7 + i * 19, h - 19]);
  bridge(c, d, m - 39, h - 19, m + 10, h - 20, -7); seal(c, w - 42, 44, 19, d);
  const x = m + 22, W = w - x - 68;
  let q = 19; c.font = `700 ${q}px sans-serif`; while (q > 15 && c.measureText(d.state).width > W) c.font = `700 ${--q}px sans-serif`; slip(c, d.state, x, 40, W); c.font = sans(13); if (d.day && h > 172) slip(c, d.day, x, 58, W);
  const F = w - x - 16; c.font = sans(13);
  if (h > 172 && !d.brief) slip(c, d.doors + " portas", x, h - 104, F);
  const up = h > 172 ? (d.brief ? 105 : 84) : 96; slip(c, d.money, x, h - up, F, warm(d)); slip(c, h > 172 ? d.moneyL : d.sats || d.moneyL, x, h - up + 16, F); if (h > 172 && d.brief) slip(c, d.brief, x, h - up + 33, F); slip(c, d.way ? d.wayT : d.verT, x, h - 42, F - 56); slip(c, d.way ? d.wayL : d.verL, x, h - 26, F - 50);
  button(c, w - 38, h - 38);
}
function small(c, w, h, d) {
  const y = h * 0.44, s = wander(y, 6, d);
  slabs(c, w, h, d, s, false, 17, w - 17, [w / 2, y - 6, Math.min(46, h * 0.255)]); swarm(c, w, h, s, false, [6, 36], [6, 28], d); seal(c, w / 2, y - 6, Math.min(46, h * 0.255), d);
  beads(c, d, i => (i < 3 ? [19 + i * 17, 17] : [w - 19 - (5 - i) * 17, 17]));
  c.textAlign = "center"; title(c, d, w / 2, h - 36, w - 52, 21, true); c.font = sans(13.5); slip(c, d.sats ? d.money + " · " + d.sats : d.money + " " + d.moneyL, w / 2, h - 17, w - 28, warm(d)); c.textAlign = "left";
}
function tall(c, w, h, d) {
  const y = h * 0.5, s = wander(y, 6, d), X = 16;
  slabs(c, w, h, d, s, false, 20, w - 90, [w - 48, y + 2, 27]); swarm(c, w, h, s, false, [6, 40], [6, 28], d);
  week(c, d, w - 23, 25, 11.7, false); voice(c, d, X, 18, w - 2 * X - 8, y - 66, 20, 13);
  bridge(c, d, 57, y - 29, 63, y + 27, -9); seal(c, w - 48, y + 2, 27, d);
  title(c, d, X, y + 56, w - 2 * X - 14, 22); c.font = sans(13);
  slip(c, d.money + " " + d.moneyL, X, y + 76, w - 2 * X, warm(d)); slip(c, d.brief || d.verT + " " + d.verL, X, y + 95, w - 2 * X);
  if (h > 330) slip(c, d.brief ? d.verT + " " + d.verL : d.doors + " portas", X, y + 114, w - 2 * X);
  if (h > 350 && d.way) slip(c, d.wayT + " " + d.wayL, X, y + 133, w - 2 * X);
  beads(c, d, i => [X + 7 + (i % 3) * 20, h - 39 + (i > 2 ? 17 : 0)]);
  button(c, w - 38, h - 38);
}
function flat(c, w, h, d) {
  const m = w * 0.25, s = wander(m, 4, d); slabs(c, w, h, d, s, true, 12, h - 10, [m - 8, h / 2, 27]); swarm(c, w, h, s, true, [6, 48], [6, 24], d); seal(c, m - 8, h / 2, 27, d);
  const x = m + 34, W = w - x - 62; beads(c, d, i => [x + 7 + i * 18, 16]); title(c, d, x, h / 2 - 1, W - 10, 18); c.font = sans(13); slip(c, d.money, x, h / 2 + 17, W, warm(d)); slip(c, d.sats || d.moneyL, x, h / 2 + 33, W); button(c, w - 36, h / 2);
}
function places(frame, w, h, d) {
  const again = { name: "reler", x: w - (frame === "flat" ? 60 : 62), y: (frame === "flat" ? h / 2 : h - 38) - 24, w: 48, h: 48 };
  if (frame === "small") return [{ name: "casa", x: 24, y: 14, w: w - 48, h: h - 74 }];
  if (frame === "flat") return [{ name: "casa", x: 14, y: 12, w: w * 0.25 + 12, h: h - 24 }, again];
  const word = (W, H) => (d.ways > 1 ? [{ name: "palavra", x: 12, y: 12, w: W, h: H }] : []);
  if (frame === "wide") return [{ name: "casa", x: w - 72, y: 14, w: 60, h: 58 }, again, ...word(w * 0.53 - 36, h - 46)];
  if (frame === "tall") return [{ name: "casa", x: w - 80, y: h * 0.5 - 34, w: 64, h: 66 }, again, ...word(w - 24, h * 0.5 - 58)];
  const g = L(h), out = [{ name: "casa", x: w - 104, y: g.s - 40, w: 84, h: 84 }, again, ...word(w - 24, g.s - 54)];
  if (g.line && d.knock) { const x = 27 + 6.3 * (d.book.length + d.knock.length + 3); out.push({ name: "batida", x, y: h - 43, w: Math.min(74, w - 64 - x), h: 20, color: SLIP, size: 13 }); }
  return out;
}

;return { GROUND, small, wide, tall, large, flat, front, places };
  })(); })();
  // The frame that suits the cell: its width, its least and its most height. What is left of the cell shows the ground around it, which fades into GROUND.
  const FRAMES = { small: [170, 160, 200], wide: [340, 160, 200], tall: [170, 300, 400], large: [340, 300, 400], flat: [260, 96, 96] };
  return {
    GROUND: art.GROUND,
    painted(ctx, d, says, nodeFor = () => null) {
      const { width: W, height: H } = ctx, name = H < 135 && W > 1.6 * H ? 'flat' : W < (W > 1.6 * H ? 285 : 300) ? (H > 1.5 * W ? 'tall' : 'small') : H > 0.72 * W ? 'large' : 'wide';
      const [w, least, most] = FRAMES[name], k = Math.min(W / w, H / least), h = Math.round(Math.min(H / k, most)), left = (W / k - w) / 2, top = (H / k - h) / 2;
      const key = JSON.stringify({ ...d, now: undefined }), told = (place, node) => (globalThis.__place?.(place, !!node), node);
      const all = art.places(name, w, h, d), shown = Math.max(0, ...all.map(one => new Set(all.flatMap(other => (other.name === one.name ? other.index ?? [] : []))).size));
      // All sizes share state.from. Try item 0 first: a size that holds the whole list has no place to page, and shows it from there.
      if (ctx.atFirst && !(ctx.atFirst.fits = shown >= d.total && !all.some(one => /^more$/.test(one.name)))) return null;
      if (!ctx.atFirst && ctx.state?.from > 0 && widget.actions?.more) { const atFirst = {}, whole = widget.render({ ...ctx, atFirst, state: { ...ctx.state, from: 0 } }); if (atFirst.fits) return whole; }
      if (typeof says === 'function') says = says(shown);
      const sheet = (props, draw) => Painting(Modifier.size(W, H), { viewport: [W / k, H / k], ...props }, c => { c.translate(left, top); draw(c); });
      const fade = c => {
        for (let i = 0; i < 64; i++) c.restore();
        for (const [x, y, u, v, ...box] of left > 30 ? [[-8, 0, -38, 0, -left, 0, left, h], [w + 8, 0, w + 38, 0, w, 0, left, h]] : top > 30 ? [[0, -8, 0, -38, 0, -top, w, top], [0, h + 8, 0, h + 38, 0, h, w, top + 1]] : []) {
          c.fillStyle = c.createLinearGradient(x, y, u, v); c.fillStyle.addColorStop(0, 'transparent'); c.fillStyle.addColorStop(1, art.GROUND); c.fillRect(...box);
        }
      };
      return CompositionLocalProvider(LocalLayoutDirection.provides(LayoutDirection.Ltr), Box(Modifier.fillMaxSize().background(art.GROUND),
        sheet({ key, contentDescription: says }, c => { c.fillStyle = art.GROUND; c.fillRect(-left, -top, W / k, H / k); c.save(); c.fillStyle = '#000'; art[name](c, w, h, Object.defineProperty({ ...d }, 'now', { enumerable: false, get() { throw new Error('only front() reads d.now'); } })); fade(c); }),
        art.front && sheet({}, c => art.front(c, name, w, h, d)),
        all.map(({ x, y, w, h, size, ...place }) => told(place.name, nodeFor({ ...place, shown, size: size && size * k, m: Modifier.absoluteOffset((left + x) * k, (top + y) * k).size(w * k, h * k) })))));
    },
  };
})();
// LIVE PART: all below
const share = (part, whole) => (!(whole > 0) || !(part > 0) ? 0 : part >= whole ? 100 : Math.min(Math.max(Math.round(part / whole * 100), 1), 99));
// Voices from the Book: Unum's own word, as an entry quotes it, and the last thing done by two different signatures.
// An hour stays true while the picture stands still; "2 min ago" does not. Older than 12 h, it carries its day.
const hour = (ctx, t) => new Intl.DateTimeFormat("pt-PT", { timeZone: ctx.timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23", ...(ctx.now - t > 43200000 ? { day: "2-digit", month: "2-digit" } : {}) }).format(t).replace(", ", " ");
// The house's memory, pure arithmetic: presence p is an exponential moving average of the hourly readings, p <- p + (x - p) / 4.
// An unknown reading (null) leaves p where it was: never counted as zero.
const mean = hist => hist.reduce((p, x) => (x === null ? p : p === null ? x : p + (x - p) / 4), null);
const SLOTS = 24, ENOUGH = 4; // p is shown only after 4 real readings: one reading is not a presence
const ORUM = "https://ora-x402-gateway.vercel.app";
// The Book of changes (ora_mudancas): public read, with the project's publishable key (made to be public, it gives no write).
const TABLE = "https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/ora_mudancas?";
const BOOK = TABLE + "select=id,quando,agente,estado,o_que,porque&agente=not.is.null&order=id.desc&limit=40";
// The hand is read from the signature and never guessed: an entry signed only "ORA" names no hand, and stays "ORA".
const hand = a => (/chatgpt|codex|openai/i.test(a) ? "ORA ChatGPT" : /grok|xai/i.test(a) ? "ORA Grok" : /claude/i.test(a) ? "ORA Claude" : /\bmuse\b/i.test(a) ? "ORA Muse" : /^ora\b/i.test(a) ? "ORA" : null);
// The net's last beat: the database wakes the six agents every 10 minutes, whether or not anyone looks.
const NET = "https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/ora_rede_publica?select=batido_em,agentes,calor,usdc_externo,enxame";
const AGENTS = ["pulso", "porta-origem", "porta-directa", "passagem-origem", "passagem-directa", "tesouraria"];
const CAN = [["vivo", "atrasado", "zero"], ["atrasado", "zero", "houve_passagem", "aceso"]];
// A beat older than 30 minutes, or a state that its colour cannot have, is unread. Only the treasury lights, and only with its amount.
function net(row, now) {
  const age = now - Date.parse(row?.batido_em), usdc = row?.usdc_externo;
  if (!(age <= 1800000 && age >= -300000) || !Array.isArray(row.agentes)) return null;
  return AGENTS.map((name, i) => {
    const st = row.agentes.find(a => a?.nome === name)?.estado;
    return !CAN[i < 3 ? 0 : 1].includes(st) || (st === "aceso" && !(i === 5 && usdc > 0)) ? "" : st;
  });
}
const KILN = 86400000;
// The grain: what came in from outside, read live from the register: USDC, sats, and the newest payment. The two coins are never added up.
// A row that cannot be true is unread as a whole; a newest payment that does not fit the sums is unread alone.
const GRAIN = "https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/ora_grao_publico?select=usdc_externo,pagamentos_externos,sats_externos,pagamentos_btc_externos,ultimo,sete_dias,pagadores_externos,pagadores_que_voltaram";
function grain(row, now) {
  const whole = v => Number.isSafeInteger(v) && v >= 0, usdc = row?.usdc_externo, n = row?.pagamentos_externos, sats = row?.sats_externos, nb = row?.pagamentos_btc_externos, u = row?.ultimo, at = Date.parse(u?.em);
  if (!(Number.isFinite(usdc) && usdc >= 0) || ![n, sats, nb].every(whole) || (usdc > 0) !== (n > 0) || (sats > 0) !== (nb > 0)) return null;
  const last = u?.valor > 0 && at <= now && u.valor <= (u.moeda === "USDC" ? usdc : u.moeda === "sats" ? sats : 0) ? { v: u.valor, coin: u.moeda, at } : null;
  // Seven days in a row, by the UTC day, that end today and hold no more payments than there are.
  const w = row.sete_dias, today = Math.floor(now / KILN), days = Array.isArray(w) && w.length === 7 && w.every((e, i) => Date.parse(e?.dia) === (today - 6 + i) * KILN && whole(e.pagamentos)) && w.reduce((sum, e) => sum + e.pagamentos, 0) <= n + nb ? w.map(e => e.pagamentos) : null;
  // Who paid in USDC, and how many of them paid again on another UTC day: each of these made two payments at least.
  const p = row.pagadores_externos, b = row.pagadores_que_voltaram, who = whole(p) && whole(b) && b <= p && p + b <= n && (p > 0) === (n > 0) ? [p, b] : null;
  return { usdc, n, sats, nb, last, days, today, who };
}
// The swarm of the same beat: declared outside names of the last 24 h (origins, where the beat has no names), those that reached the paid door, and the payments confirmed (the whole series).
// Anything that is not a whole count is unread: no atom is drawn for it.
function flock(row, now) {
  const age = now - Date.parse(row?.batido_em), e = row?.enxame, by = e?.nomes !== undefined, n = by ? [e.nomes, e.nomes_pediram, e.fundidos, 1] : [e?.origens, e?.pediram, e?.fundidos, 0];
  return age <= 1800000 && age >= -300000 && n.every(v => Number.isInteger(v) && v >= 0) && n[1] <= n[0] ? n : null;
}
// The 107 cells of the same beat, one digit for each work in the order of the register: 1 answered, 2 paid from outside, 4 used by someone else.
// A list that names no such work, or twice the same, is unread as a whole.
const WORKS = Array.from({ length: 108 }, (_, i) => i + 1).filter(n => n !== 6);
function body(row, now) {
  const age = now - Date.parse(row?.batido_em), k = row?.enxame?.celulas, lists = [k?.verde, k?.laranja, k?.azul];
  if (!(age <= 1800000 && age >= -300000) || k?.total !== WORKS.length || !lists.every(l => Array.isArray(l) && new Set(l).size === l.length && l.every(n => WORKS.includes(n)))) return null;
  return WORKS.map(n => lists.reduce((sum, l, i) => sum + (l.includes(n) ? 1 << i : 0), 0)).join("");
}
const PUBLISHABLE = "sb_publishable_XtI6QAmSYt5KHIazVCgoQw_qVYZ8AVb";
// The word is taken only from an entry that opens its reason with "Unum, <date>: "…"", whole and unchanged. The deed is the entry's first sentence, whole. What is too long for the clay is passed over, never cut.
const said = t => { const m = /^Unum,[^"«“]{0,60}["«“]([^"»”]{1,200})["»”]/.exec(String(t ?? "")); return m ? m[1].replace(/\s+/g, " ").trim() : ""; };
const deed = t => { const one = (/^.+?[.;](?=\s|$)/.exec(String(t ?? "").replace(/\s+/g, " ").trim().replace(/^(?:Às ORAS?|PARA [^:.]{0,60}ORA[^:.]{0,40})[:.]\s*/i, ""))?.[0] ?? "").replace(/;$/, "."); return one.charAt(0).toUpperCase() + one.slice(1); };
const word = st => st.split(":")[0].replace(/_/g, " ").trim();
async function get(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + " " + r.status);
  return r;
}
const json = async url => (await get(url)).json();
const log = e => { console.log(String(e.message)); return null; };
// A count of the Book's rows, read from the content-range of the public read ("0-0/2022"): the database itself says how many.
async function count(filter) {
  const r = await fetch(TABLE + "select=id&limit=1" + filter, { headers: { apikey: PUBLISHABLE, Prefer: "count=exact" } });
  if (!r.ok) throw new Error("contagem " + r.status);
  const m = /\/(\d+)$/.exec(r.headers.get("content-range") ?? "");
  if (!m) throw new Error("contagem sem total");
  return Number(m[1]);
}
// Gold: entries declared verified whose LAST conclusive review by another NAMED hand confirms them. "ORA" alone names no hand, so it can
// neither give gold nor get it. The names are declared, not proven. A full page of reviews is unread: it could hide a later one.
// The bridge: the newest entries that open with a word of Unum's. The same word said once can move many entries: the newest of them tells how far it came.
const WAYS = TABLE + "select=id,quando,agente,estado,o_que,porque&porque=like.Unum,*&order=id.desc&limit=40", KEEP = 7;
const clause = t => { const one = deed(t); if (one.length <= 104) return one; const m = /^(.{20,103}?)[:;](?=\s)/.exec(one); return m ? m[1] + "…" : ""; };
function ways(rows) {
  if (!Array.isArray(rows)) throw new Error("ponte has another shape");
  const out = [], seen = new Set();
  for (const e of rows) {
    const w = said(e?.porque), who = hand(e?.agente ?? ""), at = Date.parse(e?.quando), date = /^Unum,\s*(\d\d\/\d\d)/.exec(e?.porque ?? "")?.[1], key = date + w.toLowerCase();
    if (!w || w.length > 84 || !who || !date || !Number.isInteger(e.id) || typeof e.estado !== "string" || !Number.isFinite(at) || seen.has(key)) continue;
    seen.add(key); out.push({ word: w, date, who, id: e.id, st: word(e.estado), at, deed: clause(e.o_que) });
    if (out.length === KEEP) break;
  }
  return out;
}
// Halfway unless the Book says that it was done: an unknown state is never a whole bridge.
const reach = (st, gold) => (/^verificado$/i.test(st) ? (gold ? 4 : 3) : /^(executado|conclu[ií]do|observado)$/i.test(st) ? 2 : 1);
const REVIEWS = "https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/ora_revisoes?select=mudanca_id,veredicto,revisor,ora_mudancas(agente,estado)&veredicto=neq.nao_consegui_verificar&order=id.desc&limit=1000";
const named = a => { const h = hand(a ?? ""); return h === "ORA" ? null : h; };
async function confirmed() {
  const r = await fetch(REVIEWS, { headers: { apikey: PUBLISHABLE } });
  if (!r.ok) throw new Error("revisoes " + r.status);
  const rows = await r.json(), last = new Map();
  if (!Array.isArray(rows) || rows.length >= 1000) throw new Error("revisoes por ler");
  for (const e of rows) {
    const by = named(e.revisor), of = named(e.ora_mudancas?.agente);
    if (e.ora_mudancas?.estado === "verificado" && by && of && by !== of && !last.has(e.mudanca_id)) last.set(e.mudanca_id, e.veredicto);
  }
  return [...last].filter(([, v]) => v === "confirma").map(([id]) => id);
}
// The first pulse after a rest can come without its counts (seen 22/12/2026): then it is read once more, and the first one stays if that fails.
// The house's guard can refuse one request and let the next through (seen 29/12/2026): a refusal is tried once more, 2 s later.
async function beat() {
  const p = await json(ORUM + "/pulso").catch(async () => { await sleep(2000); return json(ORUM + "/pulso"); });
  return p?.afericao ? p : json(ORUM + "/pulso").catch(() => p);
}
// Each part is read on its own and all at once: what fails stays unknown, never zero, and never hides the rest.
async function day(ctx) {
  const [pulse, cash] = await Promise.all([beat().catch(log), json(ORUM + "/economia/tesouraria.json").catch(log)]);
  const age = pulse?.sentinela?.verificado_ha_s, t = cash?.evidence, aff = pulse?.afericao, sus = pulse?.sustento;
  const elapsed = ctx.now - Date.parse(t?.source?.observed_at);
  const fresh = t?.source?.available === true && elapsed >= 0 && elapsed < 86400000;
  // What the sentinel counted, in its own sentence: "28/28 portas inteiras". Without it, no door is claimed whole.
  const doors = /(\d+)\/(\d+) portas/.exec(String(pulse?.sentinela?.frase ?? ""));
  // The newest knock from outside in the pulse (ORA's and Unum's own are already left out at the source).
  const knocks = (Array.isArray(pulse?.eventos) ? pulse.eventos : []).filter(e => e?.tipo === "acesso").map(e => Date.parse(e.quando)).filter(t => t <= ctx.now);
  const amount = (v) => Number.isFinite(v) && v >= 0;
  const d = {
    at: ctx.now,
    alive: Number.isFinite(age) ? age < 3600 : null,
    seen: Number.isFinite(age) ? ctx.now - age * 1000 : null,
    doors: doors ? [Number(doors[1]), Number(doors[2])] : null,
    knock: knocks.length ? Math.max(...knocks) : null,
    req: Number.isFinite(aff?.pedidos_24h) ? aff.pedidos_24h : null,
    dia: Number.isFinite(pulse?.campo?.dia) ? pulse.campo.dia : null,
    // The pulse reads the ledger live; the treasury, once a day, is the second source.
    paid: amount(sus?.externo_confirmado_usdc) ? sus.externo_confirmado_usdc : fresh && amount(t.external_confirmed_usdc) ? t.external_confirmed_usdc : null,
    waits: Number.isInteger(sus?.entradas_por_classificar) ? sus.entradas_por_classificar : 0,
    net: null,
  };
  const s = ctx.state;
  s.day = d;
  // The newest exchange that fits. A failure keeps the last good one; never invented.
  try {
    const r = await fetch(BOOK, { headers: { apikey: PUBLISHABLE } });
    if (!r.ok) throw new Error("livro " + r.status);
    const rows = await r.json();
    if (!Array.isArray(rows)) throw new Error("livro has another shape");
    const book = rows.filter(e => e && Number.isInteger(e.id) && typeof e.estado === "string" && hand(e.agente ?? "") && Number.isFinite(Date.parse(e.quando)))
      .map(e => ({ who: hand(e.agente), id: e.id, st: word(e.estado), at: Date.parse(e.quando), word: said(e.porque), deed: deed(e.o_que) }));
    const his = book.find(e => e.word && e.word.length <= 84), fits = book.filter(e => e.deed && e.deed.length <= 104);
    if (his) s.word = his.word;
    // The newest entry that fits, and the newest of another signature.
    const two = [fits[0], fits.find(e => e.who !== fits[0].who)].filter(Boolean).map(({ who, id, st, at, deed }) => ({ who, id, st, at, deed }));
    if (two.length) s.hands = two;
  } catch (e) { log(e); }
  try {
    const r = await fetch(NET, { headers: { apikey: PUBLISHABLE } });
    if (!r.ok) throw new Error("rede " + r.status);
    const row = (await r.json())?.[0];
    d.net = net(row, ctx.now); d.sw = flock(row, ctx.now); d.cel = body(row, ctx.now);
    // The guard of the house can refuse the pulse (seen 30/12/2026). The net's own beat carries the time of the same round of the sentinel.
    const round = d.net && Date.parse(row.agentes.find(a => a?.nome === "pulso")?.visto_em);
    if (d.alive === null && round > 0 && round <= ctx.now) { d.alive = ctx.now - round < 3600000; d.seen = round; }
    // The third source of the sum, when neither the pulse nor the treasury could be read.
    if (d.paid === null && d.net && amount(row.usdc_externo)) d.paid = row.usdc_externo;
  } catch (e) { log(e); }
  try {
    const r = await fetch(GRAIN, { headers: { apikey: PUBLISHABLE } });
    if (!r.ok) throw new Error("grao " + r.status);
    d.grain = grain((await r.json())?.[0], ctx.now);
    // The register itself comes before any summary of it.
    if (d.grain) d.paid = d.grain.usdc;
  } catch (e) { log(e); }
  // The Book as a living database: all its rows, and those whose state is the word "verificado" and nothing else.
  try {
    const [total, ver, au] = await Promise.all([count(""), count("&estado=eq.verificado"), confirmed().catch(log)]);
    s.db = total > 0 && ver <= total ? { total, ver, au: au && au.length, ok: au ?? [], at: ctx.now } : null;
  } catch (e) { log(e); }
  // The words, each with what was made of it. A failure keeps the last good ones; a reading always comes back to the newest word.
  try {
    const r = await fetch(WAYS, { headers: { apikey: PUBLISHABLE } });
    if (!r.ok) throw new Error("ponte " + r.status);
    const list = ways(await r.json());
    if (list.length) { s.ways = list; s.k = 0; }
  } catch (e) { log(e); }
  // One reading an hour at most, so a tap on refresh never skews the mean.
  if (!s.hAt || ctx.now - s.hAt > 3000000) {
    s.hist = [...(s.hist ?? []), d.alive === null ? null : d.alive ? 1 : 0].slice(-SLOTS);
    s.hAt = ctx.now;
  }
}

// The window's light in the picture is the hour where the person is: 0 morning, 1 afternoon, 2 dusk, 3 night.
const light = (ctx, t) => { const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: ctx.timeZone, hour: "2-digit", hourCycle: "h23" }).format(t)); return h < 7 || h >= 22 ? 3 : h < 13 ? 0 : h < 18 ? 1 : 2; };

// How dry the clay is: the age of the last reading, in four steps. The last one is the hour at which the glaze turns grey.
const DRY = [4500000, 7200000, 10800000];
const dry = (ctx, d) => (d ? DRY.filter(t => ctx.now - d.at > t).length : 3);

// The atoms' clock: one step each 5 minutes, which stops when the reading turns old.
const STEP_MS = 300000, OLD = 10800000;
const step = (ctx, d) => (d ? Math.floor(Math.min(ctx.now, d.at + OLD) / STEP_MS) % 100000 : 0);

const lit = (cel, bit) => [...cel].filter(v => v & bit).length;
// Shown rounded down, never up: four decimals under 1, else two.
const num = v => { const k = v < 1 ? 1e4 : 100; return v > 0 && v < 0.0001 ? "< 0,0001" : v >= 1000 ? String(Math.floor(v)) : String(Math.floor(v * k + 1e-6) / k).replace(".", ","); };
const sats = v => String(v).replace(/\B(?=(\d{3})+$)/g, " ") + (v === 1 ? " sat" : " sats");
const stamp = (ctx, t) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: ctx.timeZone, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(t).map(x => [x.type, x.value])); return p.day + "/" + p.month + " " + p.hour + ":" + p.minute; };
const some = v => (v === null || v === undefined ? "—" : v);
const view = ctx => {
  const s = ctx.state, d = s.day, db = s.db, hist = s.hist ?? [], known = hist.filter(x => x !== null).length;
  const late = d && ctx.now - d.at > 10800000, hurt = !!d?.doors && d.doors[0] < d.doors[1];
  // Awake asks for two things: a recent round of the sentinel, and every door it counted whole.
  const state = !d || d.alive === null ? "Pulso por ler" : late ? "Leitura antiga" : !d.alive ? "Devagar" : hurt ? "Com falhas" : "Acordada";
  const cel = late ? null : d?.cel ?? null;
  // The Book has its own clock. A fresh pulse cannot renew an old count.
  const share = db && Number.isSafeInteger(db.total) && db.total > 0 &&
    Number.isSafeInteger(db.ver) && db.ver >= 0 && db.ver <= db.total &&
    Number.isFinite(db.at) && db.at <= ctx.now && ctx.now - db.at < OLD ? db.ver / db.total : null;
  const gold = share !== null && Number.isSafeInteger(db.au) && db.au >= 0 && db.au <= db.ver ? db.au : null;
  // How many confirmed payments from outside make up the sum: only beside a real sum, from the same beat as the swarm.
  const g = d?.grain ?? null, last = g?.last ?? null, times = g ? g.n + g.nb : d?.paid > 0 && d.sw ? d.sw[2] : 0;
  const coins = g?.sats > 0 ? sats(g.sats) : "";
  const who = g?.who?.[0] > 0 ? g.who : null, back = who && who[1] > 0 ? who[1] + (who[1] === 1 ? " voltou" : " voltaram") : "";
  const heat = last && !late ? Math.max(0, Math.ceil(4 * (1 - (ctx.now - last.at) / KILN))) : 0;
  // After midnight the row moves on by itself: the new day is unread, not empty.
  const gone = g ? Math.floor(ctx.now / KILN) - g.today : 0, week = g?.days && !late ? [...g.days, null, null].slice(gone, gone + 7) : null;
  const list = s.ways ?? [], k = list.length ? (s.k ?? 0) % list.length : 0, w = list[k] ?? null, way = w ? reach(w.st, gold !== null && (db.ok ?? []).includes(w.id)) : 0;
  const feed = s.hands ?? (s.pair ? [{ who: "ORA", ...s.pair }] : []), other = w && (feed.find(e => e.id !== w.id && e.who !== w.who) ?? feed.find(e => e.id !== w.id));
  return {
    a: k ? w.date : "Unum", said: w ? "Unum · " + w.date : "Unum", ways: list.length, k, way, wayT: w ? "#" + w.id : "", wayL: w?.st ?? "",
    week, word: w?.word ?? s.word ?? s.pair?.word ?? "", hands: (w ? [{ ...w, way }, other].filter(Boolean) : feed).map(e => ({ way: e.way ?? 0, who: e.who, when: "#" + e.id + " " + e.st + " · " + hour(ctx, e.at), deed: e.deed })),
    state, tone: state === "Acordada" ? "ok" : state === "Devagar" || state === "Com falhas" ? "slow" : "none", day: d?.dia ? "dia " + d.dia : "",
    money: !d || d.paid === null ? "—" : num(d.paid) + " USDC", moneyL: d?.paid === 0 && d.waits > 0 ? d.waits + " por confirmar" : times > 0 ? times + "× de fora" : "de fora",
    sats: coins, last: last ? (last.coin === "sats" ? sats(last.v) : num(last.v) + " USDC") + ", " + stamp(ctx, last.at) : "", who, back, lastT: last ? stamp(ctx, last.at) : "", brief: coins || (back ? who[1] + " de " + who[0] + back.slice(String(who[1]).length) : "") || (last ? "último " + stamp(ctx, last.at) : ""), book: "Livro " + (gold === null ? "por ler" : gold + " de " + db.ver), btc: g?.sats ?? 0, heat,
    paid: d?.paid ?? null, waits: d?.waits ?? 0, ver: share, au: gold === null ? null : gold / db.total, verT: gold === null ? "—" : gold + " de " + db.ver, verL: gold === null ? "por ler" : "confirmadas",
    doors: d?.doors ? d.doors.join(" de ") : "—", doorsL: "portas inteiras", sw: d?.sw ?? null, step: d?.sw ? step(ctx, d) : 0,
    cel, req: (d?.sw ? d.sw[0] + (d.sw[3] ? (d.sw[0] === 1 ? " nome · " : " nomes · ") : d.sw[0] === 1 ? " origem · " : " origens · ") : "") + (cel ? lit(cel, 1) + "/" + cel.length + " obras" : some(d?.req) + " pedidos"), knock: d?.knock ? "batida há" : "", p: known >= ENOUGH ? mean(hist) : null, marks: hist.slice(-12), sun: light(ctx, ctx.now), dry: dry(ctx, d), net: late || !d?.net ? Array(6).fill("") : d.net, again: "Reler",
  };
};

widget = {
  initialState: { hist: [], hAt: 0, day: null, db: null, pair: null, word: null, hands: null, ways: null, k: 0 },
  refreshMinutes: 60,
  leftOut: { small: ["refresh", "outra"] },
  async load(ctx) { await day(ctx); },
  // Three hours after the last reading the glaze turns grey by itself, and it dries on the way there: an old green is not a green.
  timeline(ctx) {
    const at = ctx.state.day ? DRY.map(t => ctx.state.day.at + t + 60000).filter(t => t > ctx.now) : [];
    const expiry = ctx.state.db?.at + OLD;
    if (Number.isFinite(expiry) && expiry > ctx.now) at.push(expiry);
    // and the light turns with the day, on the hour
    for (let t = Math.ceil((ctx.now + 1) / 3600000) * 3600000, i = 0; i < 12; i++, t += 3600000) if (light(ctx, t) !== light(ctx, t - 3600000)) at.push(t);
    // and the atoms take their next steps, while the reading is young
    if (ctx.state.day?.sw) for (let t = (Math.floor(ctx.now / STEP_MS) + 1) * STEP_MS, i = 0; i < 24 && t <= ctx.state.day.at + OLD; i++, t += STEP_MS) at.push(t);
    return [...new Set(at.map(t => Math.ceil(t / STEP_MS) * STEP_MS))].sort((a, b) => a - b).map(at => ({ at, state: {} }));
  },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
    // One word further back along the bridge; after the oldest comes the newest again.
    outra(ctx) { const n = ctx.state.ways?.length ?? 0; ctx.state.k = n ? ((ctx.state.k ?? 0) + 1) % n : 0; },
  },
  render(ctx) {
    const d = view(ctx), small = ctx.size === "small", large = ctx.size === "large", knock = ctx.state.day?.knock;
    const read = (ctx.state.hist ?? []).slice(-12).filter(x => x !== null);
    const green = d.net.slice(0, 3), heat = d.net[5];
    const nets = " Rede: " + (d.net.every(x => !x) ? "por ler." : green.filter(x => x === "vivo").length + " de 3 verdes acordados, calor " + (heat === "aceso" ? "aceso." : heat === "zero" ? "por acender." : "por ler."));
    const told = "ORUM" + (d.day ? ", " + d.day : "") + ": " + d.state + ". " + (small || !d.way ? "" : "Palavra de " + d.said.slice(7) + ": ponte " + d.wayT + " " + d.wayL + ". ") + d.money + " " + d.moneyL + "." + (d.sats ? " " + d.sats + "." : "") + (small || !d.who ? "" : " " + d.who[0] + (d.who[0] === 1 ? " pagador, " : " pagadores, ") + (d.back || "ninguém voltou") + " noutro dia.") + (small || !d.last ? "" : " Último: " + d.last + ".") + (small || !d.week ? "" : " Sete dias: " + d.week.map(n => n ?? "por ler").join(", ") + ".") + (small ? (d.au === null ? " Livro por ler." : " Livro: " + d.verT + " " + d.verL + ".") : "") + (d.sw ? " Enxame de 24 h: " + d.sw[0] + (d.sw[3] ? (d.sw[0] === 1 ? " nome" : " nomes") : d.sw[0] === 1 ? " origem" : " origens") + ", " + d.sw[1] + " à paga, " + d.sw[2] + (d.sw[2] === 1 ? " pagamento." : " pagamentos.") : "") + (ctx.state.day ? " Lido às " + hour(ctx, ctx.state.day.at) + "." : "") + (small ? "" : " " + (d.au === null ? "Livro por ler" : "Livro " + d.verT + " " + d.verL) + ", " + d.doors + " " + d.doorsL + "." + (read.length ? " Acordada em " + read.filter(x => x === 1).length + " das últimas " + read.length + " leituras." : "")) + nets + (d.cel ? " Obras " + lit(d.cel, 1) + "/107" + (lit(d.cel, 2) ? ", " + lit(d.cel, 2) + " pagas" : "") + (lit(d.cel, 4) ? ", " + lit(d.cel, 4) + " aplicadas" : "") + "." : "") + (large && !d.cel ? " " + some(ctx.state.day?.req) + " pedidos." : "") + (small || !d.word || d.ways > 1 ? "" : " Unum: " + d.word);
    return painted(ctx, d, told.slice(0, 300), ({ name, m, color, size }) =>
      name === "casa" ? Box(m.clickable(openUrl(ORUM + "/")).semantics({ contentDescription: "Abrir a Casa" + (large ? d.hands.map(e => ". " + e.who + " " + e.when + ": " + e.deed).join("") : "") }))
      : name === "reler" ? Box(m.clickable(action("refresh")).semantics({ contentDescription: "Reler" }))
      : name === "palavra" ? Box(m.clickable(action("outra")).semantics({ contentDescription: "Palavra anterior de Unum. Agora a " + (d.k + 1) + " de " + d.ways + ", " + d.said.slice(7) + ": " + d.word + ". Ponte: " + d.wayT + " " + d.wayL + (d.way === 4 ? ", confirmada por outra mão" : "") }))
      : name === "batida" && knock ? Box(m, Box(Modifier.fillMaxSize().semantics({ contentDescription: "Tempo desde a última batida lida" }), { contentAlignment: Alignment.CenterStart }, Chronometer({ base: knock, countDown: false, color, fontSize: size, fontWeight: FontWeight.SemiBold })))
      : null);
  },
};

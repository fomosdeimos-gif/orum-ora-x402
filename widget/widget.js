const M = Modifier, { Normal, SemiBold, Bold } = FontWeight, middle = Alignment.CenterVertically;
const K = { ground: ColorProvider("#F3F0E8", "#1E211D"), ink: ColorProvider("#16181A", "#F1F2EE"), soft: ColorProvider("#585B56", "#B9BCB4"), accent: ColorProvider("#1F4FD1", "#9DBBFF"), onAccent: ColorProvider("#F3F0E8", "#1E211D"), track: ColorProvider("#D3CEC0", "#44483F"), box: ColorProvider("#FFFFFF", "#363A33") };
// The Book's own marks: full green = verified, half green = verified in part, full blue = only executed, half yellow = slow or forming, dot = another state (its word says which), ring = unknown (never counted as zero).
const OK = { k: "full", c: "#2F9E68" }, PART = { k: "half", c: "#2F9E68" }, EXE = { k: "full", c: "#4C7DF0" }, SLOW = { k: "half", c: "#E0A800" }, OTHER = { k: "dot", c: "#8A8D93" }, NONE = { k: "ring", c: "#8A8D93" };
const glyph = g => Canvas(M.size(16), c => {
  if (g.k === "full" || g.k === "dot") c.drawCircle({ color: g.c, radius: g.k === "dot" ? 4 : 7, center: Offset(8, 8) });
  else { if (g.k === "half") c.drawArc({ color: g.c, startAngle: 90, sweepAngle: 180, useCenter: true, topLeft: Offset(2, 2), size: Size(12, 12) }); c.drawCircle({ color: g.c, radius: 6, center: Offset(8, 8), style: Stroke({ width: 2 }) }); }
});
// Orange is the seed of the seal (sustenance) and ORA's one hand, the refresh button.
const ORANGE = "#F7931A", DARK = "#16181A", GREY = "#8A8D93";
// The living seal. Each part moves for one cause only, never for show:
//   colour of the ring = state; opening = presence p (closes as p nears 1, rests at 90 degrees while p is forming);
//   thickness = Book entries in 24 h; seed = USDC from outside (hollow at 0, full grey when something came and waits for Unum's word, orange once confirmed, a point when unread).
//   Orange climbs the ring only with that money: 1 USDC = 1 % of the ring.
const living = (m, { color, p, d24, paid, waits, label }) => Canvas(m.semantics({ contentDescription: label }), c => {
  const gap = p === null ? 90 : 56 + (1 - p) * 120, width = 4 + 8 * (1 - Math.exp(-(d24 ?? 0) / 40)), start = -45 + gap / 2, sweep = 360 - gap;
  const arc = (col, deg) => c.drawArc({ color: col, startAngle: start, sweepAngle: deg, useCenter: false, topLeft: Offset(12, 12), size: Size(76, 76), style: Stroke({ width, cap: StrokeCap.Round }) });
  arc(color, sweep);
  if (paid > 0) arc(ORANGE, sweep * Math.min(1, paid / 100));
  const seed = Offset(76.9, 23.1);
  if (paid > 0) c.drawCircle({ color: ORANGE, radius: 8, center: seed });
  else if (waits > 0) c.drawCircle({ color: GREY, radius: 8, center: seed });
  else if (paid === 0) c.drawCircle({ color: GREY, radius: 6.5, center: seed, style: Stroke({ width: 2.5 }) });
  else c.drawCircle({ color: GREY, radius: 2.5, center: seed });
}, { viewport: [100, 100] });
const PIECE = "https://opensea.io/item/ethereum/0xC100Fd6E3B557E8A2b97A68C53689C4925F4dD22/";
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...more });
const num = v => (Number.isFinite(v) ? v : 0);
const pc1 = v => (v * 100).toFixed(1).replace(".", ",") + " %";
// An hour stays true while the picture stands still; "2 min ago" does not. Older than 12 h, it carries its day.
const hour = (ctx, t) => new Intl.DateTimeFormat("pt-PT", { timeZone: ctx.timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23", ...(ctx.now - t > 43200000 ? { day: "2-digit", month: "2-digit" } : {}) }).format(t).replace(", ", " ");
// The house's memory, pure arithmetic: presence p is an exponential moving average of the hourly readings, p <- p + (x - p) / 4.
// An unknown reading (null) leaves p where it was: never counted as zero.
const mean = hist => hist.reduce((p, x) => (x === null ? p : p === null ? x : p + (x - p) / 4), null);
const SLOTS = 24, ENOUGH = 4; // p is shown only after 4 real readings: one reading is not a presence
// The ORUM seal (identity/orum-seal.svg): the open ring is presence, the seed is sustenance.
const seal = () => Canvas(M.size(32), d => {
  d.drawRoundRect({ color: "#08060A", size: Size(512, 512), cornerRadius: CornerRadius(96) });
  d.drawPath({ path: Path("M 363.6 138.4 A 152 152 0 1 0 373.2 363.2"), color: "#58C48D", style: Stroke({ width: 3, cap: StrokeCap.Round }) });
  d.drawCircle({ color: "#F7931A", radius: 35, center: Offset(389, 119) });
}, { viewport: [512, 512] });

const CAT = "https://ywabnlhkmhbyewqhbsjm.supabase.co/functions/v1/ora-nft-catalogo";
const ORUM = "https://ora-x402-gateway.vercel.app";
// The Book of changes (ora_mudancas): public read, with the project's publishable key (made to be public, it gives no write).
const TABLE = "https://ywabnlhkmhbyewqhbsjm.supabase.co/rest/v1/ora_mudancas?";
const BOOK = TABLE + "select=id,quando,agente,estado,o_que,autoria:evidencia-%3E%3Eautoria&order=id.desc&limit=3";
const PUBLISHABLE = "sb_publishable_XtI6QAmSYt5KHIazVCgoQw_qVYZ8AVb";
const who = e => { const m = /^ORA(?:\s+(?:·\s*)?[A-Za-zÀ-ÿ]+)?/.exec(String(e.agente ?? e.autoria ?? "")); return m ? m[0] : "ORA"; };
// What was done, as the Book tells it: its first sentence that tells something, whole, never cut or reworded. A short title before it ("Treino.") is skipped. One too long for its row gives none, and the next entry tells.
const deed = t => {
  const all = String(t ?? "").replace(/\s+/g, " ").trim().match(/.+?(?:[.;](?=\s|$)|$)/g) ?? [], said = all.map(x => x.trim()).filter(Boolean);
  const d = (said.find(x => x.length >= 45) ?? said[0] ?? "").replace(/;$/, ".");
  return d.length <= 150 ? d : "";
};
// The state's own word, with spaces for its underscores and without what follows a colon.
const word = st => st.split(":")[0].replace(/_/g, " ").trim();
const mark4 = st => (st === "verificado" ? OK : st === "executado" ? EXE : /^(parcialmente )?verificado/.test(st) ? PART : /^parcial/.test(st) ? SLOW : OTHER);
const CHAINS = ["https://mempool.space/api", "https://blockstream.info/api"];
const WORDS = ["fio", "precipitar", "sedimentar", "mãos tecelãs", "custódia"];

// SHA-256 of a short ASCII text: the block hash in hex.
function sha256(text) {
  const primes = []; for (let n = 2; primes.length < 64; n++) if (!primes.some(q => n % q === 0)) primes.push(n);
  const frac = x => ((x - Math.floor(x)) * 4294967296) >>> 0;
  const K2 = primes.map(q => frac(Math.cbrt(q))), h = primes.slice(0, 8).map(q => frac(Math.sqrt(q)));
  const bytes = Array.from(text, c => c.charCodeAt(0)), bits = bytes.length * 8;
  bytes.push(128); while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(Math.floor(bits / Math.pow(256, i)) % 256);
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < bytes.length; o += 64) {
    const w = [];
    for (let i = 0; i < 64; i++) w[i] = i < 16 ? (bytes[o + 4 * i] << 24) | (bytes[o + 4 * i + 1] << 16) | (bytes[o + 4 * i + 2] << 8) | bytes[o + 4 * i + 3]
      : (w[i - 16] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10))) | 0;
    let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K2[i] + w[i]) | 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, k].forEach((v, i) => { h[i] = (h[i] + v) >>> 0; });
  }
  return h.map(v => v.toString(16).padStart(8, "0")).join("");
}
// Three of five words, drawn by the block hash: a seal of 60 states, not an oracle.
function line(hash) {
  const d = sha256(hash), free = WORDS.slice();
  return [0, 1, 2].map(i => free.splice(parseInt(d.slice(2 * i, 2 * i + 2), 16) % free.length, 1)[0]).join(" · ");
}
async function get(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + " " + r.status);
  return r;
}
const json = async url => (await get(url)).json();
const text = async url => (await (await get(url)).text()).trim();
const log = e => { console.log(String(e.message)); return null; };
async function pieces(ctx) {
  const d = await json(CAT);
  if (!d || !Array.isArray(d.itens)) throw new Error("catalog has another shape");
  const s = ctx.state;
  s.pieces = d.itens.filter(p => p && Number.isInteger(p.token_id)).slice(0, 90)
    .map(p => ({ id: p.token_id, name: typeof p.nome === "string" && p.nome ? p.nome : "Sem nome", n: num(p.total_dedicatorias) }))
    .sort((a, b) => b.n - a.n || a.id - b.id);
  s.total = num(d.total_items); s.physical = num(d.obra_fisica?.total); s.dedications = num(d.total_dedicatorias);
  s.at = ctx.now;
}
// The block six deep, from two independent explorers. Two agreeing hashes confirm the words; one gives them as "1 de 2 fontes"; two that differ give none.
const ok = r => (r.status === "fulfilled" ? r.value : null);
async function block() {
  const tips = (await Promise.allSettled(CHAINS.map(async c => Number(await text(c + "/blocks/tip/height"))))).map(ok).filter(t => Number.isInteger(t));
  if (!tips.length) return null;
  const height = Math.min(...tips) - 6;
  const hashes = (await Promise.allSettled(CHAINS.map(c => text(c + "/block-height/" + height)))).map(ok).filter(h => /^[0-9a-f]{64}$/.test(h));
  if (!hashes.length) return null;
  if (hashes.length === 2 && hashes[0] !== hashes[1]) return { height, sources: 2, words: null, diverge: true };
  return { height, sources: hashes.length, words: line(hashes[0]), diverge: false };
}
// A count of the Book's rows, read from the content-range of the public read ("0-0/2022"): the database itself says how many.
async function count(filter) {
  const r = await fetch(TABLE + "select=id&limit=1" + filter, { headers: { apikey: PUBLISHABLE, Prefer: "count=exact" } });
  if (!r.ok) throw new Error("contagem " + r.status);
  const m = /\/(\d+)$/.exec(r.headers.get("content-range") ?? "");
  if (!m) throw new Error("contagem sem total");
  return Number(m[1]);
}
// The first pulse after a rest can come without its counts (seen 22/12/2026): then it is read once more, and the first one stays if that fails.
async function beat() {
  const p = await json(ORUM + "/pulso");
  return p?.afericao ? p : json(ORUM + "/pulso").catch(() => p);
}
// Each part is read on its own and all at once: what fails stays unknown, never zero, and never hides the rest.
async function day(ctx) {
  const [pulse, cash, blk, book] = await Promise.all([beat().catch(log), json(ORUM + "/economia/tesouraria.json").catch(log), block().catch(log), json(ORUM + "/api/previsoes").catch(log)]);
  const age = pulse?.sentinela?.verificado_ha_s, t = cash?.evidence, aff = pulse?.afericao, sus = pulse?.sustento, lt = book?.latest, closes = Date.parse(lt?.closes_at);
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
    // The forecast the organism made before its outcome: a payment sent from outside, accepted or refused. closes = when its 8 h window ends.
    pred: Number.isFinite(lt?.predicted_probability)
      ? { p: lt.predicted_probability, closes: lt.lifecycle_status === "open" && Number.isFinite(closes) ? closes : null } : null,
    // The pulse reads the ledger live; the treasury, once a day, is the second source.
    paid: amount(sus?.externo_confirmado_usdc) ? sus.externo_confirmado_usdc : fresh && amount(t.external_confirmed_usdc) ? t.external_confirmed_usdc : null,
    waits: Number.isInteger(sus?.entradas_por_classificar) ? sus.entradas_por_classificar : 0,
    words: blk?.words ?? null,
    height: blk?.height ?? null,
    sources: blk?.sources ?? 0,
    diverge: blk?.diverge === true,
  };
  const s = ctx.state;
  s.day = d;
  // The last entries of the Book, as written: id, state, who, when, what. A failure keeps the last good ones; never invented.
  try {
    const r = await fetch(BOOK, { headers: { apikey: PUBLISHABLE } });
    if (!r.ok) throw new Error("livro " + r.status);
    const rows = await r.json();
    if (!Array.isArray(rows)) throw new Error("livro has another shape");
    s.book = rows.filter(e => e && Number.isInteger(e.id) && typeof e.estado === "string" && Number.isFinite(Date.parse(e.quando)))
      .slice(0, 3).map(e => ({ id: e.id, st: word(e.estado), who: who(e), at: Date.parse(e.quando), what: deed(e.o_que) }));
    s.bookAt = ctx.now;
  } catch (e) { log(e); }
  // The Book as a living database: its rows by the state written in them (the word as written, never a grouping of ours), and the rows of the last 24 h.
  try {
    const since = "&quando=gte." + encodeURIComponent(new Date(ctx.now - 86400000).toISOString());
    const [total, ver, exe, d24] = await Promise.all(["", "&estado=eq.verificado", "&estado=eq.executado", since].map(f => count(f)));
    if (total > 0) s.db = { total, ver, exe, d24, at: ctx.now };
  } catch (e) { log(e); }
  // One reading an hour at most, so a tap on refresh never skews the mean.
  if (!s.hAt || ctx.now - s.hAt > 3000000) {
    s.hist = [...(s.hist ?? []), d.alive === null ? null : d.alive ? 1 : 0].slice(-SLOTS);
    s.hAt = ctx.now;
  }
}

widget = {
  initialState: { pieces: [], total: 0, physical: 0, dedications: 0, at: 0, day: null, hist: [], hAt: 0, book: null, bookAt: 0, db: null },
  refreshMinutes: 60,
  leftOut: { small: ["refresh"] },
  // The day is read in parallel with the archive. A failed archive keeps the last list; only with no list at all does load fail.
  async load(ctx) {
    await Promise.all([day(ctx), pieces(ctx).catch(e => { if (!ctx.state.pieces.length) throw e; log(e); })]);
  },
  // When the forecast window ends the countdown stops there. Three hours after the last reading the seal turns grey by itself: an old green is not a green.
  timeline(ctx) {
    const d = ctx.state.day, c = d?.pred?.closes, old = d ? d.at + 10860000 : 0;
    return [c, old].filter(at => at > ctx.now).sort((a, b) => a - b).map(at => ({ at, state: {} }));
  },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
  },
  render(ctx) {
    const W = ctx.width, H = ctx.height, s = ctx.state, list = s.pieces, flat = H < 160;
    const small = ctx.size === "small", wide = ctx.size === "wide", E = W < 150 || H < 130 ? 16 : 20;
    const again = small ? null : FilledIconButton(M.size(32), { onClick: action("refresh"), colors: IconButtonDefaults.filledIconButtonColors({ containerColor: ORANGE, contentColor: DARK }) }, Icon("arrowClockwise", M.size(20), { bold: true, contentDescription: "Atualizar" }));
    const d = s.day, dia = d?.dia ? "dia " + d.dia : null;
    const late = d && ctx.now - d.at > 10800000;
    // The state, in the house's own words: awake, slow, or unknown (never zero).
    // Awake asks for two things: a recent round of the sentinel, and every door it counted whole.
    const awake = "Acordada", hurt = !!d?.doors && d.doors[0] < d.doors[1];
    const state = !d || d.alive === null ? "Pulso por ler" : late ? (W < 300 ? "Antiga" : "Leitura antiga") : !d.alive ? "Devagar" : hurt ? "Com falhas" : awake;
    const narrow = W < 300 || wide; // in wide the list stands beside the seal, in a narrow column
    // Only what the treasury confirms: zero confirmed is not "nobody came", someone may have come without paying.
    const money = !d || d.paid === null ? "sustento por ler" : d.paid === 0 && d.waits > 0 ? d.waits + (narrow ? " por confirmar" : d.waits === 1 ? " entrada por confirmar" : " entradas por confirmar") : String(d.paid).replace(".", ",") + (narrow ? " USDC de fora" : " USDC de fora, confirmados");
    // The living algorithm: the last 24 hourly readings as dots (newest at the right) and their moving average.
    // The average forgets quickly (weight 1/4), so on a narrow cell the last 12 dots show all that counts.
    const hist = s.hist ?? [], mem = mean(hist), known = hist.filter(x => x !== null).length, slots = narrow ? 12 : SLOTS, recent = hist.slice(-slots);
    // One mark per reading, left to right, growing with the hours: green awake, yellow slow, a small grey point unknown.
    const thread = Canvas(M.size(slots * 8, 10), c => recent.forEach((x, i) => c.drawCircle({ color: x === 1 ? "#2F9E68" : x === 0 ? "#E0A800" : "#8A8D93", radius: x === null ? 1.5 : 3, center: Offset(i * 8 + 4, 5) })));
    // The block's words carry its height, so anyone can check them against the chain.
    const words = d?.diverge ? "fontes do bloco divergem" : !d?.words ? "bloco por ler" : d.sources === 1 ? d.words + " · 1 de 2 fontes" : d.words + (narrow || !d.height ? "" : " · bloco " + d.height);
    // The Book's balance: how much of what the organism wrote is verified, with its bar.
    const db = s.db, pct = db ? Math.round(100 * db.ver / db.total) : null;
    const fit = (lo, hi) => ({ autoSize: TextAutoSize.StepBased({ minFontSize: lo, maxFontSize: hi }) });
    // One flat bar of the Book: green verified, blue only executed, the rest in the track's grey. Widths are the real shares of the total.
    const bar = b => Box(M.fillMaxWidth().height(12).clip(RoundedCornerShape(6)).background(K.track),
      Canvas(M.matchParentSize(), c => {
        let at = 0;
        [[b.ver, "#2F9E68"], [b.exe, "#4C7DF0"]].forEach(([n, col]) => { const w = 100 * n / b.total; c.drawRect({ color: col, topLeft: Offset(at, 0), size: Size(w, 12) }); at += w; });
      }, { viewport: [100, 12], contentScale: ContentScale.FillBounds }));
    const lead = say(state + (dia && W >= 340 && !flat ? " · " + dia : ""), narrow || flat ? 15 : 17, Bold, K.ink, M.weight(1), fit(11, narrow || flat ? 15 : 17));
    const formed = known >= ENOUGH ? mem : null;
    const label = "Selo: " + state + ", presença " + (formed === null ? "a formar" : Math.round(mem * 100) + " %") + ", " + money;
    const alive = m => living(m, { color: state === awake ? "#2F9E68" : state === "Devagar" || state === "Com falhas" ? "#E0A800" : GREY, p: formed, d24: db?.d24, paid: d?.paid ?? null, waits: d?.waits ?? 0, label });
    const soft = (t, more) => say(t, 13, Normal, K.soft, M, { ...fit(11, 13), ...more });
    const balance = !db ? "Livro por ler" : pct + " % verificado" + (W < 340 || flat ? "" : " de " + db.total);
    const facts = [soft(money), soft(balance), db ? bar(db) : null];
    const top = Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(8) }, lead, again);
    const col = (...parts) => Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(6) }, top, ...parts);
    // The seal leads. S is its side; the list takes the room that is left.
    const large = ctx.size === "large", tall = ctx.size === "tall";
    const S = flat ? H - 24 : tall ? Math.min(W - 2 * E, H * 0.32) : W < 300 ? 84 : large ? 124 : Math.min(132, H - 2 * E);
    const room = small || flat ? 0 : H - 2 * E - (tall ? S + 124 : large ? Math.max(S, 104) + 12 : 108);
    const atEnd = W >= 340 && large;
    const pitch = atEnd || wide ? 52 : 56, k = Math.max(1, Math.floor(room / (pitch * Math.min(ctx.fontScale, 1.2))));
    const pred = d?.pred;
    // The stations, in the order of the work; sustenance, the sixth, lives in the seal.
    const lines = [
      { key: "toca", st: 1, g: d?.req != null ? OK : NONE, ch: d?.knock ?? null, up: true, name: d?.req == null ? "pedidos por ler" : d.req + " pedidos" + (narrow ? "" : " de fora") + " em 24\u00A0h" },
      { key: "le", st: 2, g: d?.alive == null ? NONE : d.alive && !hurt ? OK : SLOW, name: d?.seen == null ? "portas por ler" : (d.doors ? d.doors.join(narrow ? "/" : " de ") + (narrow ? " portas sãs" : " portas inteiras") : "portas por contar") + " · " + hour(ctx, d.seen) },
      { key: "pesa", st: 3, g: known >= ENOUGH ? OK : SLOW, trace: true, name: mem === null || known < ENOUGH ? (flat ? "presença " : narrow ? "presença a formar " : "presença a formar · ") + known + "/" + ENOUGH : "presença " + Math.round(mem * 100) + " %" },
      { key: "preve", st: 4, g: pred ? OK : NONE, ch: pred?.closes > ctx.now ? pred.closes : null, name: !pred ? "previsão por ler" : pc1(pred.p) + (narrow ? " de tentarem pagar" : " de alguém de fora tentar pagar") },
      { key: "sela", st: 5, g: d?.diverge ? SLOW : d?.words ? OK : NONE, name: words },
    ];
    // The work of the ORAs, each with its state in the Book's own word. Where there is room, the newest one with a whole sentence tells what was done, in two rows' height. "executado" is not "verificado".
    const bk = s.book ?? [], tells = bk.findIndex(e => e.what);
    const book = bk.length ? bk.map((e, i) => {
      const told = atEnd && k > 2 && e.what && i === tells, meta = "#" + e.id + " " + word(e.st) + (told ? " · " + e.who : "") + " · " + hour(ctx, e.at);
      return { key: "livro" + e.id, st: "L", g: mark4(e.st), name: told ? e.what : meta, sub: told ? meta : null };
    })
      : [{ key: "livro", st: "L", g: NONE, name: "livro por ler" }];
    const stations = [...lines, ...book];
    // Under the seal who knocks and the doors, then the Book's last entries, then presence, forecast and block.
    const order = [0, 1, 5, 6, 7, 2, 3, 4];
    const rows = [
      ...order.map(i => stations[i]).filter(Boolean),
      { key: "casa", name: "A Casa" + (list.length ? " · " + s.total + " peças" + (narrow ? "" : " · " + s.physical + " obras físicas") : ""), url: ORUM + "/", house: true },
      ...list.map((p, i) => ({ key: "p" + p.id, name: p.name, note: p.n + (p.n === 1 ? " dedicatória" : " dedicatórias"), url: PIECE + p.id, id: p.id, first: i === 0 })),
    ];
    const mark = large;
    const station = p => Box(M.size(32), { contentAlignment: Alignment.Center }, glyph(p.g));
    const row = p => Row(M.fillMaxWidth().fillParentMaxHeight((p.sub ? 2 : 1) / k).clickable(openUrl(p.url ?? ORUM + "/")), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(small ? 8 : 12) },
      mark ? p.st ? station(p) : p.house ? seal() : Box(M.size(32).background(p.first ? K.accent : K.track, RoundedCornerShape(8)), { contentAlignment: Alignment.Center }, say(p.id, 13, Bold, p.first ? K.onAccent : K.ink)) : null,
      Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(4) },
        say(p.name, 13, SemiBold, K.ink, M, { maxLines: p.sub ? 5 : p.trace ? (flat ? 1 : 2) : p.st ? (p.ch ? 2 : 3) : p.house ? 2 : 1, ...(narrow && p.st && !p.trace && !p.sub ? { autoSize: TextAutoSize.StepBased({ minFontSize: 11, maxFontSize: 13 }) } : {}) }),
        p.sub ? say(p.sub, 13, Normal, K.soft, M, { maxLines: 2 }) : null,
        p.trace && recent.length ? thread : null,
        p.ch ? Row({ verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(4) }, say(p.up ? (narrow ? "batida há" : "última batida lida há") : W < 220 ? "fecha" : narrow ? "fecha em" : "janela fecha em", 13, Normal, K.soft), Chronometer({ base: p.ch, countDown: !p.up, color: K.ink, fontSize: 13, fontWeight: SemiBold })) : null,
        !p.note || p.st || flat || small || atEnd ? null : say(p.note, 13, Normal, K.soft, M, { maxLines: 2 })),
      atEnd && p.note ? say(p.note, 13, Normal, K.soft) : null);
    const body = room < 50 ? null : LazyColumn(M.fillMaxWidth().weight(1), items(rows, { key: p => p.key }, row));
    const pad = M.fillMaxSize().padding(flat ? { horizontal: E, vertical: 12 } : E), gap = n => Arrangement.spacedBy(n);
    return Surface({ color: K.ground, contentColor: K.ink },
      small ? Column(pad, { verticalArrangement: gap(4), horizontalAlignment: Alignment.CenterHorizontally }, alive(M.weight(1).fillMaxWidth().clickable(openUrl(ORUM + "/"))), say(state, 17, Bold, K.ink, M, fit(11, 17)), soft(money))
        : tall ? Column(pad, { verticalArrangement: gap(8), horizontalAlignment: Alignment.CenterHorizontally }, top, alive(M.size(S)), Column(M.fillMaxWidth(), { verticalArrangement: gap(6) }, ...facts), body)
          : large ? Column(pad, { verticalArrangement: gap(12) }, Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: gap(16) }, alive(M.size(S)), col(...facts, db && !narrow ? soft("+" + db.d24 + " entradas em 24\u00A0h") : null)), body)
            : Row(pad, { verticalAlignment: middle, horizontalArrangement: gap(narrow ? 12 : 20) }, alive(M.size(S)), flat ? col(soft(money), soft(balance)) : Column(M.weight(1).fillMaxHeight(), { verticalArrangement: gap(6) }, top, ...facts, body)));
  },
};

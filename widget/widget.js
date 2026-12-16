const M = Modifier, { Normal, SemiBold, Bold } = FontWeight, middle = Alignment.CenterVertically;
const K = { ground: ColorProvider("#EDF0F5", "#22262E"), ink: ColorProvider("#14171C", "#F2F4F7"), soft: ColorProvider("#55585D", "#BABCC0"), accent: ColorProvider("#1F4FD1", "#9DBBFF"), onAccent: ColorProvider("#EDF0F5", "#22262E"), track: ColorProvider("#C8CBD0", "#454950"), box: ColorProvider("#FFFFFF", "#363A41") };
const PIECE = "https://opensea.io/item/ethereum/0xC100Fd6E3B557E8A2b97A68C53689C4925F4dD22/";
const HOUSES = [
  { id: "casa", name: "A Casa", note: "4 lugares", url: "https://ora-x402-gateway.vercel.app/" },
];
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...more });
const num = v => (Number.isFinite(v) ? v : 0);
// The ORUM seal (identity/orum-seal.svg): the open ring is presence, the seed is sustenance.
const seal = () => Canvas(M.size(32), d => {
  d.drawRoundRect({ color: "#08060A", size: Size(512, 512), cornerRadius: CornerRadius(96) });
  d.drawPath({ path: Path("M 363.6 138.4 A 152 152 0 1 0 373.2 363.2"), color: "#58C48D", style: Stroke({ width: 3, cap: StrokeCap.Round }) });
  d.drawCircle({ color: "#F7931A", radius: 35, center: Offset(389, 119) });
}, { viewport: [512, 512] });

const CAT = "https://ywabnlhkmhbyewqhbsjm.supabase.co/functions/v1/ora-nft-catalogo";
const ORUM = "https://ora-x402-gateway.vercel.app";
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
function line(hash) {
  const d = sha256(hash), free = WORDS.slice();
  return [0, 1, 2].map(i => free.splice(parseInt(d.slice(2 * i, 2 * i + 2), 16) % free.length, 1)[0]).join(" · ");
}
async function get(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url + " " + r.status);
  return r;
}
async function pieces(ctx) {
  const d = await (await get(CAT)).json();
  if (!d || !Array.isArray(d.itens)) throw new Error("catalog has another shape");
  const s = ctx.state;
  s.pieces = d.itens.filter(p => p && Number.isInteger(p.token_id)).slice(0, 90)
    .map(p => ({ id: p.token_id, name: typeof p.nome === "string" && p.nome ? p.nome : "Sem nome", n: num(p.total_dedicatorias) }))
    .sort((a, b) => b.n - a.n || a.id - b.id);
  s.total = num(d.total_items); s.physical = num(d.obra_fisica?.total); s.dedications = num(d.total_dedicatorias);
  s.at = ctx.now;
}
// Each part is read on its own: what fails stays unknown, never zero.
async function day(ctx) {
  const d = { at: ctx.now, alive: null, paid: null, words: null };
  try {
    const age = (await (await get(ORUM + "/pulso")).json())?.sentinela?.verificado_ha_s;
    if (Number.isFinite(age)) d.alive = age < 3600;
  } catch (e) { console.log(String(e.message)); }
  try {
    const t = (await (await get(ORUM + "/economia/tesouraria.json")).json())?.evidence;
    const fresh = t?.source?.available === true && ctx.now - Date.parse(t.source.observed_at) < 86400000;
    if (fresh && Number.isFinite(t.external_confirmed_usdc)) d.paid = t.external_confirmed_usdc;
  } catch (e) { console.log(String(e.message)); }
  try {
    const tips = [];
    for (const c of CHAINS) tips.push(Number((await (await get(c + "/blocks/tip/height")).text()).trim()));
    const height = Math.min(...tips) - 6, hashes = [];
    for (const c of CHAINS) hashes.push((await (await get(c + "/block-height/" + height)).text()).trim());
    if (/^[0-9a-f]{64}$/.test(hashes[0]) && hashes[0] === hashes[1]) d.words = line(hashes[0]);
  } catch (e) { console.log(String(e.message)); }
  ctx.state.day = d;
}

widget = {
  initialState: { pieces: [], total: 0, physical: 0, dedications: 0, at: 0, day: null },
  refreshMinutes: 60,
  leftOut: { small: ["refresh"] },
  async load(ctx) {
    await day(ctx);
    await pieces(ctx);
  },
  actions: {
    async refresh(ctx) { await widget.load(ctx); },
  },
  render(ctx) {
    const W = ctx.width, H = ctx.height, s = ctx.state, list = s.pieces, flat = H < 160;
    const small = ctx.size === "small", wide = ctx.size === "wide", E = W < 150 || H < 130 ? 16 : 20;
    const failed = !!ctx.loadError && !list.length;
    const again = small ? null : FilledIconButton(M.size(32), { onClick: action("refresh"), colors: IconButtonDefaults.filledIconButtonColors({ containerColor: K.track, contentColor: K.ink }) }, Icon("arrowClockwise", M.size(20), { bold: true, contentDescription: "Atualizar" }));
    const status = failed ? "Sem leitura" : s.at ? "Sem peças" : "A ler";
    const main = list.length ? s.total + " peças" : status;
    // The gallery plate: the physical works, apart from the digital pieces.
    const plaque = (m, text) => list.length ? Box(m.height(32).background(K.accent, RoundedCornerShape(8)).padding({ horizontal: 8 }), { contentAlignment: Alignment.Center }, say(text, 15, Bold, K.onAccent)) : null;
    let head;
    if (flat) head = Column(M.width(108).fillMaxHeight(), { verticalArrangement: Arrangement.spacedBy(4) },
      Row(M.fillMaxWidth(), { verticalAlignment: middle }, say(main, 13, SemiBold, K.ink, M.weight(1), { maxLines: 2 }), again),
      plaque(M.fillMaxWidth(), s.physical + " físicas"));
    else if (small) head = !list.length ? say(main, 17, Bold, K.ink)
      : Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(8) }, say(main, 17, Bold, K.ink), plaque(M.fillMaxWidth(), s.physical + " físicas"));
    else if (wide) head = Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(8) },
      say(main, W < 300 ? 13 : 17, Bold, K.ink, M.weight(1), { maxLines: 2 }), plaque(M.width(96), s.physical + " físicas"), again);
    else head = Column(M.fillMaxWidth(), { verticalArrangement: Arrangement.spacedBy(4) },
      Row(M.fillMaxWidth(), { verticalAlignment: middle }, say("ORUM", 13, Normal, K.soft, M.weight(1), { maxLines: 2 }), again),
      say(main, W < 250 ? 20 : 34, Bold, K.ink, M, { maxLines: list.length ? 1 : 2 }),
      plaque(M.fillMaxWidth(), s.physical + (W >= 250 ? " obras físicas" : " físicas")),
      list.length && W >= 250 && H >= 330 ? say(s.dedications + " dedicatórias", 13, Normal, K.soft) : null);

    // One list: the house first, then the pieces of the archive.
    const d = s.day, late = d && ctx.now - d.at > 10800000;
    const state = !d || d.alive === null ? "Sem pulso" : !d.alive ? "Atrasado" : late ? "Leitura antiga" : "Vivo";
    const narrow = W < 300;
    const money = !d || d.paid === null ? (narrow ? "pago por ler" : "pagamentos por ler") : d.paid > 0 ? d.paid + " USDC" : narrow ? "nada de fora" : "ninguém de fora pagou";
    // Green is presence; the orange seed lights only with money from outside.
    const dot = () => Canvas(M.size(32), c => {
      c.drawCircle({ color: state === "Vivo" ? "#2F9E68" : "#8A8D93", radius: 9, center: Offset(16, 16) });
      if (d && d.paid > 0) c.drawCircle({ color: "#F7931A", radius: 4, center: Offset(16, 16) });
    });
    const rows = [
      { key: "day", name: state + " · " + money, url: ORUM + "/", day: true },
      { key: "words", name: d?.words ?? "bloco por ler", url: ORUM + "/", day: true },
      ...HOUSES.map(h => ({ key: h.id, name: h.name, note: h.note, url: h.url, house: true })),
      ...list.map((p, i) => ({ key: "p" + p.id, name: p.name, note: p.n + (p.n === 1 ? " dedicatória" : " dedicatórias"), url: PIECE + p.id, id: p.id, first: i === 0 })),
    ];
    const room = flat ? H - 24 : H - 2 * E - (small ? 68 : wide ? 44 : W < 250 ? 116 : H < 330 ? 125 : 146);
    const atEnd = W >= 340 && !flat && !small;
    const pitch = small || (flat && narrow) ? 52 : flat ? 40 : atEnd ? 44 : 56, k = Math.max(1, Math.floor(room / (pitch * Math.min(ctx.fontScale, 1.2))));
    const mark = W >= (flat ? 340 : 220);
    const row = p => Row(M.fillMaxWidth().fillParentMaxHeight(1 / k).clickable(openUrl(p.url)), { verticalAlignment: middle, horizontalArrangement: Arrangement.spacedBy(small ? 8 : 12) },
      mark ? p.key === "day" ? dot() : p.day ? Spacer(M.size(32)) : p.house ? seal() : Box(M.size(32).background(p.first ? K.accent : K.track, RoundedCornerShape(8)), { contentAlignment: Alignment.Center }, say(p.id, 13, Bold, p.first ? K.onAccent : K.ink)) : null,
      Column(M.weight(1), { verticalArrangement: Arrangement.spacedBy(4) },
        say(p.name, 13, SemiBold, K.ink, M, { maxLines: p.day ? 3 : p.house ? 2 : 1 }),
        p.day || flat || small || atEnd ? null : say(p.note, 13, Normal, K.soft, M, { maxLines: 2 })),
      atEnd && !p.day ? say(p.note, 13, Normal, K.soft) : null);
    const body = LazyColumn(flat ? M.weight(1).fillMaxHeight() : M.fillMaxWidth().weight(1), items(rows, { key: p => p.key }, row));
    return Surface({ color: K.ground, contentColor: K.ink }, flat
      ? Row(M.fillMaxSize().padding({ horizontal: E, vertical: 12 }), { horizontalArrangement: Arrangement.spacedBy(12) }, head, body)
      : Column(M.fillMaxSize().padding(E), { verticalArrangement: Arrangement.spacedBy(small ? 8 : 12) }, head, body));
  },
};

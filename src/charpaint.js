// 계열별 "괴물 한 마리" 몸통·팔다리(참고 그림 화풍): 감자 같은 굵은 몸통에 얼굴(아가리·눈)이 달리고,
// 팔다리는 가늘고 길며 손발과 발톱이 크다. 음영은 3단. 원본 그림과 무관하게 새로 그렸다.
import { mpMk, mpSet, mpGet, mpLine, mpRows } from './musclepaint.js';
import { gpArm, gpLeg, gpTorso } from './gauntpaint.js';

const chHs = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
// 몸통 덩어리(감자형): 위쪽이 넓고 아래가 좁거나(pear), 배가 나온 모양
function chBody(c, cx, cy, rx, ry, o = {}) {
  const pw = o.pw ?? 2.5, lean = o.lean ?? 0, pear = o.pear ?? 0;
  for (let y = 0; y < c.H; y++) for (let x = 0; x < c.W; x++) {
    const ny = (y - cy) / ry, w = rx * (1 + pear * ny + 0.08 * Math.sin(y / 4)), nx = (x - cx - lean * ny) / w;
    if (Math.abs(nx) ** pw + Math.abs(ny) ** pw > 1) continue;
    const u = nx * 0.75 + ny * 0.6;
    mpSet(c, x, y, u < -0.55 ? '4' : u > 0.4 ? '2' : '3');
  }
}
function chFur(c, every = 3, len = 2) { // 가장자리에 삐죽삐죽 털/가시
  const add = [];
  for (let y = 0; y < c.H; y++) for (let x = 0; x < c.W; x++) {
    if (mpGet(c, x, y) !== '.') continue;
    const l = mpGet(c, x - 1, y), r = mpGet(c, x + 1, y), u = mpGet(c, x, y - 1), d = mpGet(c, x, y + 1);
    const ch = [l, r, u, d].find((v) => v !== '.');
    if (ch && chHs(x, y) * every < 1) add.push([x, y, ch === '4' ? '3' : ch, Math.sign((r !== '.') - (l !== '.')), Math.sign((d !== '.') - (u !== '.'))]);
  }
  for (const [x, y, ch, dx, dy] of add) for (let i = 0; i < len; i++) mpSet(c, x - dx * i, y - dy * i, i ? '2' : ch);
}
const chEye = (c, x, y, r, iris = 'y', slit = false) => { // 눈: 흰자 r칸 + 홍채 + 점 동공
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 0.5) mpSet(c, x + i, y + j, 'w');
  for (let j = -r + 1; j <= r - 1; j++) for (let i = -r + 1; i <= r - 1; i++) if (i * i + j * j <= (r - 1) ** 2 + 0.5) mpSet(c, x + i, y + j, iris);
  if (slit) for (let j = -r + 1; j <= r - 1; j++) mpSet(c, x, y + j, 'k'); else mpSet(c, x, y, 'k');
  mpSet(c, x - 1, y - 1, 'Z');
};
function chMaw(c, cx, cy, rx, ry, o = {}) { // 큰 아가리: 어두운 속 + 위아래 이빨 + 혀
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    const nx = (x - cx) / rx, ny = (y - cy) / ry; if (nx * nx + ny * ny * (ny > 0 ? 0.8 : 1.3) <= 1) mpSet(c, x, y, '1');
  }
  if (o.tongue !== false) for (let x = cx - rx * 0.5; x <= cx + rx * 0.5; x++) mpSet(c, x, cy + ry * 0.6, 'R');
  const n = o.teeth ?? 5;
  for (let i = 0; i < n; i++) {
    const x = Math.round(cx - rx * 0.75 + (rx * 1.5 * i) / Math.max(1, n - 1));
    const top = Math.round(cy - ry * Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2) / 1.3) );
    mpSet(c, x, top + 1, 'w'); mpSet(c, x, top + 2, 'w');
    if (i % 2 === 0) { const bot = Math.round(cy + ry * 0.7 * Math.sqrt(Math.max(0, 1 - ((x - cx) / rx) ** 2))); mpSet(c, x, bot, 'w'); mpSet(c, x, bot - 1, 'w'); }
  }
  for (const sg of [-1, 1]) if (o.tusk) { for (let k = 0; k < o.tusk; k++) mpSet(c, cx + sg * (rx - 1 + (k > 1 ? 1 : 0)), cy - ry * 0.2 - k, 'w'); }
}
const chHorn = (c, x, y, dir, len) => { for (let i = 0; i < len; i++) { mpSet(c, x + dir * Math.floor(i * 0.5), y - i, i < len - 1 ? 'w' : 'Z'); mpSet(c, x + dir * Math.floor(i * 0.5) + dir, y - i, i < len * 0.6 ? 'n' : '.'); } };
function chStripes(c, y0, y1, step, ch = '2') { for (let y = y0; y <= y1; y += step) for (let x = 0; x < c.W; x++) { const v = mpGet(c, x, y); if (v === '3' || v === '4') mpSet(c, x, y, ch); } }
function chFringe(c, y0, kind = 'wave') { // 아래쪽 술(촉수·너덜한 천)
  for (let x = 2; x < c.W - 2; x++) { const len = 3 + Math.round(2.5 * Math.sin(x * 0.9)) + (chHs(x, 1) > 0.6 ? 2 : 0); for (let k = 0; k < len; k++) if (mpGet(c, x, y0) !== '.' || k) mpSet(c, x, y0 + k, k === len - 1 ? '2' : x % 3 ? '3' : '4'); }
}

const chSpikes = (c, x0, y0, n, dx, dy, ch = 'R') => { for (let i = 0; i < n; i++) { mpSet(c, x0 + i * dx, y0 + i * dy, ch); mpSet(c, x0 + i * dx, y0 + i * dy - 1, ch); mpSet(c, x0 + i * dx + 1, y0 + i * dy, '2'); } };
// 몸통: 팔다리와 같은 마른 괴물 몸(gpTorso)에 계열 표시 하나만 얹는다(얼굴은 머리 파츠에 맡김)
const CH_TORSO = {
  brute(W, H) { const c = gpTorso(W, H, { belly: 0.75, ribs: 0.2, hunch: 2 }); mpLine(c, 3, 8, W - 5, H * 0.55, 'k'); mpLine(c, 3, 9, W - 5, H * 0.55 + 1, 'k'); return c; },
  beast(W, H) { const c = gpTorso(W, H, { belly: 0.1, ribs: 0.9, hunch: 2.2 }); chFur(c, 2, 3); return c; },
  reptile(W, H) { const c = gpTorso(W, H, { belly: 0.05, ribs: 0.4, hunch: 1.2 }); for (let y = 8; y < H - 6; y += 4) { mpSet(c, 2, y, 'R'); mpSet(c, 1, y - 1, 'R'); mpSet(c, 2, y - 1, 'R'); } chStripes(c, Math.round(H * 0.5), H - 7, 3, '2'); return c; },
  demon(W, H) { const c = gpTorso(W, H, { belly: 0.3, ribs: 0.6, hunch: 1.6 }); chHorn(c, 4, 9, -1, 4); chHorn(c, W - 5, 9, 1, 4); return c; },
  insect(W, H) { const c = gpTorso(W, H, { belly: 0.4, ribs: 0, hunch: 1 }); chStripes(c, 6, H - 5, 4, '1'); for (let x = 3; x < W - 3; x += 5) mpSet(c, x, H - 4, 'w'); return c; },
  eldritch(W, H) { const c = gpTorso(W, H, { belly: 0.5, ribs: 0.1, hunch: 1.2 }); chFringe(c, H - 9); chEye(c, W * 0.5, H * 0.42, 3, 'v'); return c; },
  undead(W, H) { return gpTorso(W, H, { belly: 0.05, ribs: 1, hunch: 1.8 }); },
  fire(W, H) { const c = gpTorso(W, H, { belly: 0.3, ribs: 0.3, hunch: 1.2 }); for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (i * i + j * j <= 14) mpSet(c, W / 2 + i, H * 0.4 + j, Math.abs(i) + Math.abs(j) < 3 ? 'Z' : 'y'); return c; },
};
// 머리: 파츠 모양(칸 마스크)을 둥글게 깎아 한 덩어리로 채우고 얼굴을 얹는다
function chHeadBase(shape, size) {
  const rows = shape ? shape : Array.from({ length: size[1] }, () => 'X'.repeat(size[0]));
  const cw = rows[0].length, ch = rows.length, W = cw * 15, H = ch * 15, c = mpMk(W, H);
  const inM = (x, y) => x >= 0 && y >= 0 && x < W && y < H && rows[(y / 15) | 0][(x / 15) | 0] === 'X';
  const keep = new Set(); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (inM(x, y)) keep.add(y * W + x);
  for (let pass = 0; pass < 5; pass++) { const snap = new Set(keep), del = []; for (const k of snap) { const x = k % W, y = (k / W) | 0; let n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (snap.has((y + j) * W + x + i)) n++; if (n < 6) del.push(k); } for (const k of del) keep.delete(k); }
  let sx = 0, sy = 0, mx = 99, Mx = 0, my = 99, My = 0; for (const k of keep) { const x = k % W, y = (k / W) | 0; sx += x; sy += y; mx = Math.min(mx, x); Mx = Math.max(Mx, x); my = Math.min(my, y); My = Math.max(My, y); }
  // 얼굴 자리 = 가장자리에서 가장 먼 점(칸 마스크가 ㄱ자여도 몸통 가운데에 얼굴이 놓인다)
  const edge = []; for (const k of keep) { const x = k % W, y = (k / W) | 0; if (!keep.has(k - 1) || !keep.has(k + 1) || !keep.has(k - W) || !keep.has(k + W)) edge.push([x, y]); }
  let cx = 0, cy = 0, best = -1; for (const k of keep) { const x = k % W, y = (k / W) | 0; let d = 99; for (const [ex, ey] of edge) { const dd = Math.hypot(ex - x, ey - y); if (dd < d) d = dd; } if (d > best) { best = d; cx = x; cy = y; } }
  for (const k of keep) { const x = k % W, y = (k / W) | 0, u = ((x - cx) / (Mx - mx + 1)) * 1.6 + ((y - cy) / (My - my + 1)) * 1.1; mpSet(c, x, y, u < -0.5 ? '4' : u > 0.38 ? '2' : '3'); }
  return { c, W, H, cx, cy, bw: Math.min(Mx - mx + 1, Math.round(best * 2.4)), bh: My - my + 1, mx, Mx, my, My: My };
}
const CH_HEAD = {
  orc(h) { const { c, cx, cy, bw } = h; const s = bw * 0.2; mpLine(c, cx - s * 1.8, cy - 3, cx - 1, cy - 1, 'k'); mpLine(c, cx + s * 1.8, cy - 3, cx + 1, cy - 1, 'k'); chEye(c, cx - s, cy - 3, 2, 'y'); chEye(c, cx + s, cy - 3, 2, 'y'); chMaw(c, cx, cy + 6, bw * 0.3, 5, { teeth: 4, tusk: 3 }); },
  beast(h) { const { c, cx, cy, bw, my } = h; const s = bw * 0.22; chEye(c, cx - s, cy - 1, 2, 'r', true); chEye(c, cx + s, cy - 1, 2, 'r', true); chMaw(c, cx, cy + 5, bw * 0.28, 4.5, { teeth: 5 }); chHorn(c, cx - bw * 0.36, my + 4, -1, 5); chHorn(c, cx + bw * 0.36, my + 4, 1, 5); chFur(c, 3, 2); },
  reptile(h) { const { c, cx, cy, bw } = h; const s = bw * 0.2; chEye(c, cx - s, cy - 1, 2, 'y', true); chEye(c, cx + s, cy - 1, 2, 'y', true); mpLine(c, cx - bw * 0.25, cy + 4, cx + bw * 0.25, cy + 4, 'k'); for (let i = -2; i <= 2; i++) mpSet(c, cx + i * 3, cy + 5, 'w'); mpSet(c, cx - 1, cy + 1, 'k'); mpSet(c, cx + 1, cy + 1, 'k'); },
  demon(h) { const { c, cx, cy, bw, my } = h; chHorn(c, cx - bw * 0.3, my + 4, -1, 7); chHorn(c, cx + bw * 0.3, my + 4, 1, 7); chEye(c, cx, cy - 1, 3, 'r'); chMaw(c, cx, cy + 6, bw * 0.28, 4, { teeth: 5, tongue: false }); },
  insect(h) { const { c, cx, cy, bw } = h; for (const [dx, dy, r] of [[-5, -2, 2], [5, -2, 2], [0, -4, 1], [-2, 1, 1], [2, 1, 1]]) chEye(c, cx + dx, cy + dy, r, 'r'); for (const sg of [-1, 1]) { mpLine(c, cx + sg * 3, cy + 5, cx + sg * 5, cy + 9, 'w'); mpLine(c, cx + sg * 4, cy + 5, cx + sg * 6, cy + 8, 'n'); } },
  eldritch(h) { const { c, cx, cy, bw, My } = h; chEye(c, cx - bw * 0.2, cy - 1, 2, 'v'); chEye(c, cx + bw * 0.2, cy - 1, 2, 'v'); for (let i = -3; i <= 3; i++) for (let k = 0; k < 5 + (Math.abs(i) % 2) * 2; k++) mpSet(c, cx + i * 2, cy + 4 + k, k % 3 === 2 ? '2' : '3'); },
  undead(h) { const { c, cx, cy, bw } = h; for (const sg of [-1, 1]) { for (let j = -2; j <= 2; j++) for (let i = -1; i <= 1; i++) mpSet(c, cx + sg * bw * 0.2 + i, cy - 2 + j, '1'); mpSet(c, cx + sg * bw * 0.2, cy - 2, 'y'); } chMaw(c, cx, cy + 6, bw * 0.24, 5, { teeth: 4, tongue: false }); },
  fire(h) { const { c, cx, cy, bw, my } = h; for (const [dx, hh] of [[-6, 7], [-2, 11], [3, 9], [7, 6]]) for (let k = 0; k < hh; k++) { const w = Math.max(0, Math.round((hh - k) / 4)); for (let i = -w; i <= w; i++) mpSet(c, cx + dx + i, my + 2 - k, k < hh * 0.4 ? 'y' : k < hh * 0.75 ? 'o' : 'O'); } chEye(c, cx - bw * 0.2, cy, 2, 'y'); chEye(c, cx + bw * 0.2, cy, 2, 'y'); chMaw(c, cx, cy + 5, bw * 0.26, 4, { teeth: 4, tongue: false }); },
};
const CH_LIMB = { // 가늘고 긴 팔다리, 계열마다 굵기·발톱만 다르게
  brute: { thick: 1.1, finger: 4, clawLen: 2 }, beast: { thick: 0.95, finger: 5, clawLen: 3 }, reptile: { thick: 0.8, finger: 5.5, clawLen: 3 },
  demon: { thick: 0.7, finger: 4.5, clawLen: 2, claw: 'w' }, insect: { thick: 0.65, finger: 4, clawLen: 3, claw: 'k' }, undead: { thick: 0.75, finger: 5.5, clawLen: 3 }, fire: { thick: 0.85, finger: 4, clawLen: 2, claw: 'y' },
};
function chTentacle(H) { // 촉수: 휘어진 굵은 관 + 빨판
  const c = mpMk(15, H);
  for (let y = 2; y < H - 3; y++) { const cx = 7.5 + 3.2 * Math.sin(y / 6), r = 3.6 * (1 - (y / H) * 0.75) + 0.6;
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) { const u = (x - cx) / r; if (Math.abs(u) <= 1) mpSet(c, x, y, u < -0.45 ? '4' : u > 0.35 ? '2' : '3'); }
    if (y % 5 === 2 && r > 1.4) { mpSet(c, cx + 0.5, y, 'R'); mpSet(c, cx - 0.5, y, 'R'); } }
  return c;
}
function chPincer(H) { // 전갈 집게팔: 마디 둘 + 두 갈래 집게
  const c = mpMk(15, H); const L = (x0, y0, x1, y1, w) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n; for (let k = 0; k < w; k++) mpSet(c, x + k - (w - 1) / 2, y, k === 0 ? '4' : k === w - 1 ? '2' : '3'); } };
  L(8, 2, 5, 14, 4); L(5, 14, 9, 26, 3);
  L(9, 26, 4, 38, 3); L(9, 26, 12, 40, 3); mpSet(c, 4, 40, 'w'); mpSet(c, 12, 42, 'w'); mpSet(c, 5, 39, 'w'); mpSet(c, 11, 41, 'w');
  return c;
}

const CH_HEADS = [['orc_head', null, [2, 2], 'orc'], ['manticore_head', ['.XX', 'XX.'], 0, 'beast'], ['lizard_head', ['.X', '.X', 'XX'], 0, 'reptile'], ['imp_head', ['.X', '.X', 'XX'], 0, 'demon'],
  ['scorpion_head', ['XXX', '.X.'], 0, 'insect'], ['kraken_head', ['.X', '.X', 'XX'], 0, 'eldritch'], ['ghoul_head', ['XXX', '.X.'], 0, 'undead'], ['ifrit_head', null, [2, 2], 'fire']];
function chHead(shape, size, fam) { const h = chHeadBase(shape, size); CH_HEAD[fam](h); return h.c; }
export const CHARS = (() => {
  const G = {}, P = (id, c) => { G[id] = mpRows(c); };
  P('orc_torso', CH_TORSO.brute(30, 30)); P('orc_arm', gpArm(45, CH_LIMB.brute)); P('orc_leg', gpLeg(45, CH_LIMB.brute));
  P('manticore_torso', CH_TORSO.beast(45, 30)); P('manticore_arm', gpArm(45, CH_LIMB.beast)); P('manticore_leg', gpLeg(45, CH_LIMB.beast));
  P('lizard_torso', CH_TORSO.reptile(30, 45)); P('lizard_arm', gpArm(30, CH_LIMB.reptile)); P('lizard_leg', gpLeg(45, CH_LIMB.reptile));
  P('imp_torso', CH_TORSO.demon(30, 30)); P('imp_arm', gpArm(30, CH_LIMB.demon)); P('imp_leg', gpLeg(30, CH_LIMB.demon));
  P('scorpion_torso', CH_TORSO.insect(45, 30)); P('scorpion_arm', chPincer(45)); P('scorpion_leg', gpLeg(45, CH_LIMB.insect));
  P('kraken_torso', CH_TORSO.eldritch(45, 45)); P('kraken_arm', chTentacle(60)); P('kraken_leg', chTentacle(45));
  P('ghoul_torso', CH_TORSO.undead(30, 45)); P('ghoul_arm', gpArm(45, CH_LIMB.undead)); P('ghoul_leg', gpLeg(45, CH_LIMB.undead));
  P('ifrit_torso', CH_TORSO.fire(30, 45)); P('ifrit_arm', gpArm(60, CH_LIMB.fire)); P('ifrit_leg', gpLeg(45, CH_LIMB.fire));
  for (const [id, shape, size, fam] of CH_HEADS) P(id, chHead(shape, size, fam));
  return G;
})();

// 계열별 "괴물 한 마리" 몸통·팔다리(참고 그림 화풍): 감자 같은 굵은 몸통에 얼굴(아가리·눈)이 달리고,
// 팔다리는 가늘고 길며 손발과 발톱이 크다. 음영은 3단. 원본 그림과 무관하게 새로 그렸다.
import { mpMk, mpSet, mpGet, mpLine, mpRows } from './musclepaint.js';
import { gpArm, gpLeg } from './gauntpaint.js';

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

const CH_TORSO = {
  brute(W, H) { const c = mpMk(W, H); chBody(c, W / 2, H * 0.52, W * 0.46, H * 0.44, { pear: -0.12, lean: 1.5 });
    chMaw(c, W / 2, H * 0.58, W * 0.3, H * 0.17, { teeth: 6, tusk: 3 }); chEye(c, W * 0.36, H * 0.3, 2, 'y'); chEye(c, W * 0.64, H * 0.33, 2, 'y');
    mpLine(c, 3, 8, W - 4, H * 0.42, 'k'); mpLine(c, 3, 9, W - 4, H * 0.42 + 1, 'k'); return c; },       // 가죽끈
  beast(W, H) { const c = mpMk(W, H); chBody(c, W / 2, H * 0.55, W * 0.4, H * 0.4, { pear: 0.08, lean: -1 }); chFur(c, 2, 3);
    chMaw(c, W / 2, H * 0.5, W * 0.26, H * 0.2, { teeth: 7 }); chEye(c, W * 0.34, H * 0.28, 2, 'r', true); chEye(c, W * 0.66, H * 0.28, 2, 'r', true); return c; },
  reptile(W, H) { const c = mpMk(W, H); chBody(c, W / 2, H * 0.52, W * 0.36, H * 0.43, { pear: 0.2, pw: 2.2 });
    for (let y = 6; y < H - 6; y += 4) { mpSet(c, W * 0.5 - 1, y, 'R'); mpSet(c, W * 0.5 - 1, y - 1, 'R'); mpSet(c, W * 0.5, y - 2, 'R'); }  // 등가시 줄
    chStripes(c, Math.round(H * 0.5), H - 6, 3, '2'); chEye(c, W * 0.36, H * 0.2, 2, 'y', true); chEye(c, W * 0.64, H * 0.2, 2, 'y', true); mpLine(c, W * 0.38, H * 0.32, W * 0.62, H * 0.32, 'k'); return c; },
  demon(W, H) { const c = mpMk(W, H); chBody(c, W / 2, H * 0.58, W * 0.4, H * 0.36, { pw: 2.8 }); chHorn(c, W * 0.24, H * 0.3, -1, 7); chHorn(c, W * 0.76, H * 0.3, 1, 7);
    chEye(c, W / 2, H * 0.45, 4, 'r'); chMaw(c, W / 2, H * 0.72, W * 0.24, H * 0.1, { teeth: 6, tongue: false }); return c; },
  insect(W, H) { const c = mpMk(W, H); chBody(c, W / 2, H * 0.5, W * 0.42, H * 0.42, { pw: 3 }); chStripes(c, 6, H - 6, 5, '1');
    for (const [fx, fy] of [[0.3, 0.2], [0.5, 0.15], [0.7, 0.2], [0.4, 0.3], [0.6, 0.3]]) chEye(c, W * fx, H * fy, 1, 'r'); for (let i = 0; i < 4; i++) mpSet(c, W * 0.5 + (i - 1.5) * 4, H - 4, 'w'); return c; },
  eldritch(W, H) { const c = mpMk(W, H); chBody(c, W / 2, H * 0.4, W * 0.42, H * 0.34, { pw: 2.2 }); chFringe(c, Math.round(H * 0.72));
    chEye(c, W * 0.5, H * 0.3, 4, 'v'); for (const [fx, fy] of [[0.25, 0.4], [0.75, 0.38], [0.35, 0.55], [0.65, 0.55]]) chEye(c, W * fx, H * fy, 1, 'v'); return c; },
  undead(W, H) { const c = mpMk(W, H); chBody(c, W / 2, H * 0.5, W * 0.34, H * 0.44, { pear: 0.18, lean: 1.2 }); chStripes(c, Math.round(H * 0.55), H - 8, 3, '2');
    chMaw(c, W / 2, H * 0.3, W * 0.17, H * 0.14, { teeth: 4, tongue: false }); chEye(c, W * 0.38, H * 0.18, 1, 'y'); chEye(c, W * 0.62, H * 0.18, 1, 'y'); return c; },
  fire(W, H) { const c = mpMk(W, H); chBody(c, W / 2, H * 0.58, W * 0.38, H * 0.36, {});
    for (const [fx, h] of [[0.3, 10], [0.45, 14], [0.58, 12], [0.72, 9]]) for (let k = 0; k < h; k++) { const w = Math.max(0, Math.round((h - k) / 5)); for (let i = -w; i <= w; i++) mpSet(c, W * fx + i, H * 0.24 - k, k < h * 0.4 ? 'y' : k < h * 0.75 ? 'o' : 'O'); }
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (i * i + j * j <= 14) mpSet(c, W / 2 + i, H * 0.58 + j, Math.abs(i) + Math.abs(j) < 3 ? 'Z' : 'y'); return c; },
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
  return G;
})();

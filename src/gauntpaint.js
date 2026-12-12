// 마르고 휘어진 괴물 느낌의 도트 파츠(참고: 앙상한 악마·감자 몸통·긴 팔다리 그림들).
// - 팔다리는 곧게 서지 않고 S자로 휘며, 팔꿈치·무릎·손목이 울퉁불퉁 튀어나오고 손발은 크고 발톱이 길다.
// - 몸통은 비대칭(어깨 한쪽이 높고 배가 한쪽으로 쏠림), 갈비뼈·힘줄·가죽 주름이 보인다.
// - 관 모양 음영: 중심선에서 얼마나 떨어졌는지로 왼쪽 위 빛 4단. 글자 규칙은 musclepaint.js와 같다.
import { mpBlob, mpLine, mpSet, mpGet, mpMk, mpRows, mpPutRows, MP_STEEL } from './musclepaint.js';

const gpClamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 중심선을 따라 굵기가 변하는 관. pts [[x,y]…], rads [r…]. o.tone 보정, o.pal 고정색
function gpTube(c, pts, rads, o = {}) {
  const best = new Map();
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay) || 1, n = Math.ceil(L / 0.35);
    for (let k = 0; k <= n; k++) {
      const t = k / n, cx = ax + (bx - ax) * t, cy = ay + (by - ay) * t, r = rads[i] + (rads[i + 1] - rads[i]) * t;
      for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
        if (x < 0 || y < 0 || x >= c.W || y >= c.H) continue;
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
        if (d > 1) continue;
        const key = y * c.W + x, b = best.get(key);
        if (!b || d < b.d) best.set(key, { d, cx, cy, r });
      }
    }
  }
  for (const [key, b] of best) {
    const x = key % c.W, y = (key / c.W) | 0;
    const u = (x + 0.5 - b.cx) / b.r, v = (y + 0.5 - b.cy) / b.r, sh = u * 0.9 + v * 0.3;
    let t = sh < -0.5 ? 4 : sh < 0.0 ? 3 : sh < 0.55 ? 2 : 1;
    t = gpClamp(t + (o.tone || 0), 1, 4);
    c.g[y][x] = o.pal ? o.pal[t - 1] : String(t);
  }
}
const gpPath = (pts, k) => { // 꺾은선 위 k번째 마디(0~1) 좌표
  const segs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), tot = segs.reduce((a, b) => a + b, 0);
  let d = k * tot; for (let i = 0; i < segs.length; i++) { if (d <= segs[i]) { const t = d / (segs[i] || 1); return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]; } d -= segs[i]; }
  return pts.at(-1);
};
// 관절 혹: 밝은 위쪽, 어두운 아래 그림자
function gpKnob(c, x, y, r, claw = false) { mpBlob(c, x, y, r, r * 0.9, { tone: 0 }); mpSet(c, x - r * 0.35, y - r * 0.4, claw ? 'w' : '4'); mpSet(c, x + r * 0.45, y + r * 0.5, '1'); }
// 힘줄: 관을 따라 어두운 선(군데군데 끊김)
function gpTendon(c, pts, k0, k1, off, ch = '1', gap = 3) {
  let i = 0;
  for (let k = k0; k <= k1; k += 0.02, i++) { if (i % gap === 2) continue; const [x, y] = gpPath(pts, k), [x2, y2] = gpPath(pts, Math.min(1, k + 0.02)); const dx = x2 - x, dy = y2 - y, L = Math.hypot(dx, dy) || 1; mpSet(c, x + (-dy / L) * off, y + (dx / L) * off, ch); }
}
// 가늘고 긴 손가락/발가락 + 끝 발톱
function gpDigit(c, x0, y0, x1, y1, r0, r1, clawCh = 'w', clawLen = 2) {
  gpTube(c, [[x0, y0], [(x0 + x1) / 2 + (x1 > x0 ? -0.4 : 0.4), (y0 + y1) / 2], [x1, y1]], [r0, (r0 + r1) / 2, r1]);
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
  for (let i = 1; i <= clawLen; i++) mpSet(c, x1 + (dx / L) * i, y1 + (dy / L) * i, i === clawLen ? 'k' : clawCh);
}

// ── 팔 (15 × H) ──
function gpArm(H, o = {}) {
  const c = mpMk(15, H), sy = H / 45, sw = o.sway ?? 0, t = o.thick ?? 1, Y = (v) => v * sy;
  const pts = [[8, Y(4)], [6.6 + sw * 0.5, Y(13)], [5.4 + sw, Y(21.5)], [7.2, Y(28.5)], [8.8, Y(34)]];
  const rads = [4.2 * t, 2.7 * t, 2.9 * t, 2.3 * t, 1.6 * t];
  // 어깨 단면
  for (let x = 5; x < 11; x++) { mpSet(c, x, 2, 'R'); mpSet(c, x, 3, x > 6 && x < 9 ? 'b' : 'R'); }
  gpTube(c, pts, rads, o.pal ? {} : {});
  mpBlob(c, 8, Y(6), 4.4 * t, 3.3, o.pauldron ? { pal: MP_STEEL } : {});          // 어깨
  gpKnob(c, 5.2 + sw, Y(21.5), 2.5 * t);                                          // 팔꿈치
  mpSet(c, 3.3 + sw, Y(21.5), 'b'); mpSet(c, 3.6 + sw, Y(20.8), 'b');             // 팔꿈치 뼈 가시
  gpTendon(c, pts, 0.52, 0.95, 0.9); gpTendon(c, pts, 0.15, 0.42, -0.8, '2');     // 힘줄
  // 손: 큰 손바닥 + 긴 손가락 넷 + 엄지, 발톱
  const [hx, hy] = [8.8, Y(36)];
  mpBlob(c, hx, hy, 3.4 * t, 2.6, {});
  const fl = o.finger ?? 5.5;
  gpDigit(c, hx - 2.6, hy + 1, hx - 4.2, hy + fl + 0.5, 0.95, 0.6, o.claw || 'w', o.clawLen ?? 2);
  gpDigit(c, hx - 0.9, hy + 1.6, hx - 1.6, hy + fl + 1.8, 0.95, 0.6, o.claw || 'w', o.clawLen ?? 2);
  gpDigit(c, hx + 0.9, hy + 1.6, hx + 1.4, hy + fl + 1.6, 0.95, 0.6, o.claw || 'w', o.clawLen ?? 2);
  gpDigit(c, hx + 2.6, hy + 1, hx + 4.2, hy + fl, 0.9, 0.55, o.claw || 'w', o.clawLen ?? 2);
  gpDigit(c, hx - 3.1, hy - 0.2, hx - 5.2, hy + 1.8, 0.9, 0.55, o.claw || 'w', 1);
  return c;
}
// ── 다리 (15 × H) ──
function gpLeg(H, o = {}) {
  const c = mpMk(15, H), sy = H / 45, sw = o.sway ?? 0, t = o.thick ?? 1, Y = (v) => v * sy;
  const pts = [[8, Y(4)], [6.2 + sw * 0.5, Y(12)], [5.4 + sw, Y(19.5)], [7.4, Y(28)], [8.6, Y(34.5)]];
  const rads = [4.4 * t, 3.2 * t, 2.9 * t, 2.2 * t, 1.6 * t];
  for (let x = 5; x < 11; x++) { mpSet(c, x, 2, 'R'); mpSet(c, x, 3, x > 6 && x < 9 ? 'b' : 'R'); }
  gpTube(c, pts, rads);
  gpKnob(c, 5.3 + sw, Y(19.5), 2.7 * t);                                          // 무릎
  mpSet(c, 3.2 + sw, Y(19.5), 'b'); mpSet(c, 3.5 + sw, Y(18.8), 'b');
  mpBlob(c, 7.2, Y(25.5), 2.6 * t, 3.6 * sy, {});                                 // 종아리 불룩
  gpTendon(c, pts, 0.3, 0.7, 0.9); gpTendon(c, pts, 0.08, 0.3, -0.9, '2');
  // 발: 뒤꿈치 + 넓게 벌어진 긴 발가락 셋 + 발톱
  const [fx, fy] = [8.6, Y(36.5)];
  mpBlob(c, fx, fy, 3.2 * t, 2.3, {});
  const tl = o.toe ?? 4.5;
  gpDigit(c, fx - 2, fy + 1, fx - 5, fy + tl + 1, 1.1, 0.7, o.claw || 'w', o.clawLen ?? 2);
  gpDigit(c, fx, fy + 1.4, fx - 0.3, fy + tl + 2, 1.1, 0.7, o.claw || 'w', o.clawLen ?? 2);
  gpDigit(c, fx + 2, fy + 1, fx + 4.4, fy + tl + 1, 1, 0.65, o.claw || 'w', o.clawLen ?? 2);
  return c;
}

// ── 몸통: 비대칭 윤곽 + 갈비뼈 + 배 주름 ──
// o.belly 0~1 배가 나온 정도, o.ribs 갈비 드러남(0~1), o.hunch 어깨 높이 차, o.fur 털
function gpTorso(W, H, o = {}) {
  const c = mpMk(W, H), sx = W / 30, sy = H / 45, cx0 = W / 2;
  const belly = o.belly ?? 0.3, ribs = o.ribs ?? 0.8, hunch = o.hunch ?? 1.5, sw = o.sway ?? 1.2;
  // 반폭 곡선: 어깨 넓음 → 갈비통 → 잘록한 허리 → 배 → 엉덩이
  const hwPts = [[4, 4.2], [6, 9], [8, 13.6], [12, 12.8], [17, 11.6], [22, 8.8], [28, 8.2 + belly * 4.6], [34, 8.6 + belly * 2.4], [40, 9.2], [43, 8]];
  const hwAt = (y) => { for (let i = 1; i < hwPts.length; i++) if (y <= hwPts[i][0] * sy) { const [y0, h0] = hwPts[i - 1], [y1, h1] = hwPts[i]; const f = (y - y0 * sy) / ((y1 - y0) * sy || 1); return (h0 + (h1 - h0) * f) * sx; } return hwPts.at(-1)[1] * sx; };
  for (let y = Math.round(4 * sy); y < H - 1; y++) {
    const cx = cx0 + Math.sin(y / (H / 3.2)) * sw, hw = hwAt(y);
    const hl = hw + (y < 14 * sy ? hunch * 0.5 : 0) - (y > 24 * sy ? belly * 1.2 : 0), hr = hw - (y < 14 * sy ? hunch * 0.5 : 0) + (y > 24 * sy ? belly * 1.6 : 0);
    for (let x = Math.ceil(cx - hl); x < cx + hr; x++) {
      const w = cx + hr - (cx - hl), u = (x + 0.5 - (cx - hl)) / w * 2 - 1; // -1 왼쪽 ~ 1 오른쪽
      const t = u < -0.62 ? 4 : u < -0.05 ? 3 : u < 0.55 ? 2 : 1;
      mpSet(c, x, y, String(t));
    }
  }
  // 목 단면
  for (let x = cx0 - 3; x < cx0 + 3; x++) { mpSet(c, x, 2, 'R'); mpSet(c, x, 3, Math.abs(x - cx0 + 0.5) < 1.3 ? 'b' : 'R'); }
  // 어깨 근육 덩어리(승모근 + 삼각근) — 비대칭
  mpBlob(c, cx0 - 8.6 * sx, 9 * sy, 5.2 * sx, 4.6 * sy, {});
  mpBlob(c, cx0 + 8.4 * sx, 10.5 * sy, 4.6 * sx, 4.2 * sy, { tone: -1 });
  mpBlob(c, cx0 - 4 * sx, 6.5 * sy, 4 * sx, 2.6 * sy, { tone: 0 });
  mpBlob(c, cx0 + 4.2 * sx, 7.4 * sy, 3.6 * sx, 2.4 * sy, { tone: -1 });
  // 갈비뼈: 중심에서 바깥으로 휘어 내려가는 어두운 선 + 바로 위 밝은 선(왼쪽만) — 점이 아니라 이어진 호로 그린다
  const nR = Math.max(3, Math.round(5 * sy));
  for (let k = 0; k < nR; k++) {
    const y0 = (12 + k * 3.1) * sy, len = (9.4 - Math.abs(k - 1) * 0.8) * sx * (0.7 + ribs * 0.3);
    for (const sg of [-1, 1]) {
      const cxr = cx0 + Math.sin(y0 / (H / 3.2)) * sw;
      for (let i = 2; i <= len; i++) {
        const x = Math.round(cxr + sg * i), y = Math.round(y0 + (i * i) / (len * 1.5));
        if (mpGet(c, x, y) === '.') continue;
        mpSet(c, x, y, '1');
        if (sg < 0 && mpGet(c, x, y - 1) !== '.' && mpGet(c, x, y - 1) !== '1') mpSet(c, x, y - 1, '4');
      }
    }
  }
  // 흉골·배 가운데 홈 + 배꼽 + 가죽 주름
  const cxs = (y) => cx0 + Math.sin(y / (H / 3.2)) * sw;
  for (let y = Math.round(11 * sy); y < 36 * sy; y++) if (y % 4 !== 0) mpSet(c, cxs(y) - 0.5, y, '1');
  if (belly > 0.2) { mpBlob(c, cxs(30 * sy) + 1.2, 30 * sy, 6 * sx * (0.6 + belly * 0.5), 4.8 * sy, { tone: 0 }); mpSet(c, cxs(31 * sy) + 1, 31 * sy, '1'); mpSet(c, cxs(31 * sy) + 1, 32 * sy, '1'); for (const dy of [27, 36]) mpLine(c, cxs(dy * sy) - 6 * sx, dy * sy, cxs(dy * sy) + 7 * sx, dy * sy + 1, '1'); }
  // 골반뼈가 살갗 밑으로 튀어나옴
  mpSet(c, cx0 - 7.6 * sx, 33 * sy, '4'); mpSet(c, cx0 - 7 * sx, 33.6 * sy, '4'); mpSet(c, cx0 + 8 * sx, 34 * sy, '3');
  // 아래 단면
  for (let y = H - 2; y < H; y++) for (let x = cx0 - 7 * sx; x < cx0 + 7 * sx; x++) mpSet(c, x, y, 'R');
  return c;
}

export const GAUNT = (() => {
  const G = {}, out = (c) => mpRows(c);
  // 인간(꿰맨 시체): 마르고 갈비가 드러남, 붕대 허리천
  { const t = gpTorso(30, 45, { belly: 0.15, ribs: 1, hunch: 1.8 });
    mpLine(t, 8, 12, 13, 15, 'k'); mpLine(t, 21, 11, 16, 15, 'k');
    for (const [x, y] of [[9, 13], [11, 14], [19, 12], [17, 14], [14, 26], [15, 30]]) mpSet(t, x, y, 'w');
    for (let x = 7; x < 24; x++) { mpSet(t, x, 38 + (x % 3 === 0 ? 1 : 0), 'O'); mpSet(t, x, 39, 'o'); mpSet(t, x, 40 + (x % 4 === 0 ? 1 : 0), 'O'); }
    G.human_torso = out(t); G.human_arm = out(gpArm(45, { thick: 0.95 })); G.human_leg = out(gpLeg(45, { thick: 0.95 })); }
  // 오크: 거대하지만 힘줄이 드러난 덩치. 몸통은 근육 방식 유지(musclepaint), 팔다리만 투박하게
  { G.orc_arm = out(gpArm(45, { thick: 1.4, pauldron: true, finger: 4.6, clawLen: 1, sway: 0.8 }));
    G.orc_leg = out(gpLeg(45, { thick: 1.4, toe: 3.6, clawLen: 1, sway: 0.8 })); }
  // 맨티코어: 늘씬한 짐승, 털 가장자리
  { // 몸통은 근육 방식(musclepaint) 갈기 달린 것을 그대로 쓴다
    G.manticore_arm = out(gpArm(45, { thick: 1.05, claw: 'w', clawLen: 3 })); G.manticore_leg = out(gpLeg(45, { thick: 1.1, clawLen: 3 })); }
  // 리자드맨: 가늘고 긴 사지, 긴 발톱
  { const t = gpTorso(30, 45, { belly: 0.05, ribs: 0.7, hunch: 1.2 });
    G.lizard_torso = out(t); G.lizard_arm = out(gpArm(30, { thick: 0.85, finger: 5, clawLen: 3 })); G.lizard_leg = out(gpLeg(45, { thick: 0.85, toe: 5, clawLen: 3 })); }
  // 가고일: 돌 같은 굵은 사지
  { G.gargoyle_arm = out(gpArm(45, { thick: 1.2, clawLen: 2 })); G.gargoyle_leg = out(gpLeg(30, { thick: 1.15, clawLen: 2 })); }
  return G;
})();

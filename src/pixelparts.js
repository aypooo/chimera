// 팔·다리·몸통·날개·꼬리를 도트 해상도(칸당 12px)에서 바로 찍는다.
// 벡터를 줄여 굽는 자동 도트(art.js bakePixelArt)와 달리 처음부터 픽셀 격자 위에 그려서 선이 뭉개지지 않는다.
// - 종족마다 '계열'(사람·거한·짐승·파충류·뼈·곤충·촉수·식물·돌·물고기·불꽃·유령)을 정하고, 계열마다 실루엣이 다르다.
// - 색은 종족 램프 4단(art.js RAMPS) + 고정 강조색(sprites.js PAL). 외곽선은 자동.
// - 머리는 아직 자동 도트(가장 구분이 잘 되는 부위라 뒤로 미룸).
import { partShape } from './body.js';
import { PAL, SPRITE_OUTLINE } from './sprites.js';

const PX_CELL = 12, PX_PAD = 0.12;
// 도트 해상도로 바로 찍는 부위. 날개는 아직 예전 자동 도트가 더 나아서 뺐다(pxWing은 남겨 둠)
export const PX_SLOTS = ['arm', 'leg', 'torso', 'tail'];
const BONE_RAMP = ['#3a2530', '#7e5f56', '#cdb595', '#f4e9cf'];
const DARK_RAMP = ['#120b17', '#2a1f2e', '#4a3a4e', '#6a5a70'];
const WOUND_C = '#4a1414';

// ── 종족 → 계열 ──
const LIMB_FAM = {
  human: 'human', goblin: 'human', succubus: 'human', vampire: 'human', illithid: 'human', pixie: 'human', imp: 'human', arachne: 'human',
  orc: 'brute', ogre: 'brute', troll: 'brute', cyclops: 'brute', abomination: 'brute', minotaur: 'brute', asura: 'brute',
  wolf: 'beast', gnoll: 'beast', ratman: 'beast', fenrir: 'beast', behemoth: 'beast', manticore: 'beast', griffin: 'beast',
  lizard: 'reptile', kobold: 'reptile', naga: 'reptile', wyvern: 'reptile', basilisk: 'reptile', hydra: 'reptile', dragon: 'reptile', sahagin: 'reptile', cockatrice: 'bird', harpy: 'bird', phoenix: 'bird',
  skeleton: 'bone', specter: 'bone', lich: 'bone', ghoul: 'ghoul',
  insect: 'insect', scorpion: 'insect',
  shoggoth: 'tentacle', kraken: 'tentacle', beholder: 'tentacle',
  treant: 'plant', worldtree: 'plant', dryad: 'plant', mycoid: 'fungus',
  golem: 'stone', gargoyle: 'stone', titan: 'stone',
  merfolk: 'fish', leviathan: 'fish', ifrit: 'fire', slime: 'tentacle',
};
const TORSO_FAM = {
  human: 'human', goblin: 'human', succubus: 'demon', vampire: 'demon', illithid: 'robe', pixie: 'slim', imp: 'demon', arachne: 'spider',
  orc: 'brute', ogre: 'brute', troll: 'brute', cyclops: 'brute', abomination: 'brute', minotaur: 'brute', asura: 'demon', titan: 'stone',
  wolf: 'beast', gnoll: 'beast', ratman: 'beast', fenrir: 'beast', behemoth: 'beast', manticore: 'beast', griffin: 'bird', harpy: 'bird', cockatrice: 'bird', phoenix: 'bird',
  lizard: 'reptile', kobold: 'reptile', naga: 'reptile', wyvern: 'reptile', basilisk: 'reptile', hydra: 'reptile', dragon: 'reptile', sahagin: 'fish', merfolk: 'fish', leviathan: 'fish',
  skeleton: 'ribs', ghoul: 'ribs', specter: 'ghost', lich: 'robe',
  insect: 'insect', scorpion: 'segment',
  shoggoth: 'blob', slime: 'blob', beholder: 'blob', kraken: 'mantle',
  treant: 'tree', worldtree: 'tree', dryad: 'tree', mycoid: 'fungus',
  golem: 'stone', gargoyle: 'stone', ifrit: 'flame',
};
const WING_FAM = { harpy: 'feather', griffin: 'feather', cockatrice: 'feather', phoenix: 'fire', pixie: 'insect', imp: 'bat', manticore: 'bat', gargoyle: 'bat', wyvern: 'bat', succubus: 'bat', vampire: 'bat', dragon: 'bat' };
const FEATHER_C = { harpy: ['#bc2a58', '#f2668e'], griffin: ['#aa5a38', '#e2a266'], cockatrice: ['#bc2a58', '#cdb595'] };

// ── 픽셀 캔버스 ──
// reg: 0 빈칸, 'B' 몸(종족 램프), 'N' 뼈, 'D' 어두운 것(발톱·껍질 틈), 'W' 상처 단면, 그 밖 글자는 PAL 고정색
function pxCanvas(w, h, mask) {
  return { w, h, reg: new Array(w * h).fill(0), fix: new Array(w * h).fill(null), mask };
}
function pxIn(c, x, y) { return x >= 0 && y >= 0 && x < c.w && y < c.h && (!c.mask || c.mask[y * c.w + x]); }
function pxPut(c, x, y, r) { x = Math.round(x); y = Math.round(y); if (pxIn(c, x, y)) { c.reg[y * c.w + x] = r; c.fix[y * c.w + x] = null; } }
function pxDot(c, x, y, col) { x = Math.round(x); y = Math.round(y); if (pxIn(c, x, y) && c.reg[y * c.w + x]) c.fix[y * c.w + x] = col; }
function pxErase(c, x, y) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < c.w && y < c.h) { c.reg[y * c.w + x] = 0; c.fix[y * c.w + x] = null; } }
// 선분 둘레(두께가 a→b로 변하는 캡슐)
function pxCapsule(c, ax, ay, bx, by, ra, rb, r = 'B') {
  const x0 = Math.floor(Math.min(ax - ra, bx - rb)), x1 = Math.ceil(Math.max(ax + ra, bx + rb));
  const y0 = Math.floor(Math.min(ay - ra, by - rb)), y1 = Math.ceil(Math.max(ay + ra, by + rb));
  const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + 0.5, py = y + 0.5;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L2));
    const qx = ax + dx * t, qy = ay + dy * t, rr = ra + (rb - ra) * t;
    if ((px - qx) ** 2 + (py - qy) ** 2 <= rr * rr) pxPut(c, x, y, r);
  }
}
function pxEllipse(c, cx, cy, rx, ry, r = 'B') {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const px = x + 0.5, py = y + 0.5;
    if (((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1) pxPut(c, x, y, r);
  }
}
function pxRect(c, x0, y0, w, h, r = 'B') { for (let y = Math.round(y0); y < Math.round(y0 + h); y++) for (let x = Math.round(x0); x < Math.round(x0 + w); x++) pxPut(c, x, y, r); }
// 줄마다 반폭이 다른 세로 몸(몸통 실루엣)
function pxProfile(c, cx, y0, y1, half, r = 'B') {
  for (let y = Math.round(y0); y < Math.round(y1); y++) {
    const t = (y + 0.5 - y0) / (y1 - y0), hw = half(t);
    for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) if (Math.abs(x + 0.5 - cx) <= hw) pxPut(c, x, y, r);
  }
}
function pxLine(c, ax, ay, bx, by, col) { // 1px 선(세부 표시용, 이미 칠한 곳 위에만)
  const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
  for (let i = 0; i <= n; i++) pxDot(c, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, col);
}
function pxLineSolid(c, ax, ay, bx, by, r) {
  const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
  for (let i = 0; i <= n; i++) pxPut(c, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, r);
}

// 칠하기: 왼쪽 위 빛, 오른쪽 아래 그늘, 덩어리 오른쪽 1/3은 한 단 어둡게(원통 음영)
function pxRender(c, ramp) {
  const { w, h, reg, fix } = c;
  const R = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? reg[y * w + x] : 0);
  const out = new Array(w * h).fill(null);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w;) {
      const r = reg[y * w + x]; if (!r) { x++; continue; }
      let e = x; while (e + 1 < w && reg[y * w + e + 1] === r) e++;
      const len = e - x + 1;
      for (let k = x; k <= e; k++) {
        const i = y * w + k;
        if (fix[i]) { out[i] = fix[i]; continue; }
        const rp = r === 'B' ? ramp : r === 'N' ? BONE_RAMP : r === 'D' ? DARK_RAMP : null;
        if (!rp) { out[i] = r === 'W' ? WOUND_C : PAL[r] || '#f0f'; continue; }
        let t = 2;
        const lit = R(k, y - 1) !== r || R(k - 1, y) !== r, shade = R(k, y + 1) !== r || R(k + 1, y) !== r;
        if (lit && !shade) t = 3; else if (shade && !lit) t = 1;
        else if (len >= 5 && (k - x) / (len - 1) > 0.68) t = 1;
        out[i] = rp[t];
      }
      x = e + 1;
    }
  }
  // 바깥 외곽선(마스크 밖으로도 1px 허용)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (reg[y * w + x]) continue;
    if (R(x - 1, y) || R(x + 1, y) || R(x, y - 1) || R(x, y + 1)) out[y * w + x] = SPRITE_OUTLINE;
  }
  let s = '';
  for (let y = 0; y < h; y++) for (let x = 0; x < w;) {
    const col = out[y * w + x]; if (!col) { x++; continue; }
    let e = x; while (e + 1 < w && out[y * w + e + 1] === col) e++;
    s += `<rect x="${x}" y="${y}" width="${e - x + 1}" height="1" fill="${col}"/>`; x = e + 1;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${s}</svg>`;
}

// ── 팔·다리 ──
// 굵기 곡선: [위치 0(붙는 쪽)~1(끝), 굵기 배율]
const ARM_PROF = {
  human: [[0, 0.95], [0.2, 1.05], [0.45, 0.78], [0.6, 0.88], [0.85, 0.7], [1, 0.6]],
  brute: [[0, 1.0], [0.3, 0.95], [0.48, 0.78], [0.7, 1.15], [0.9, 0.82], [1, 0.72]],
  beast: [[0, 1.15], [0.3, 1.0], [0.55, 0.72], [0.75, 0.78], [1, 0.62]],
  reptile: [[0, 1.05], [0.35, 0.95], [0.5, 0.72], [1, 0.55]],
  bird: [[0, 1.1], [0.35, 0.85], [0.45, 0.5], [1, 0.42]],
  ghoul: [[0, 0.85], [0.4, 0.62], [0.5, 0.75], [1, 0.5]],
  insect: [[0, 0.95], [0.3, 0.72], [0.33, 0.45], [0.37, 0.78], [0.64, 0.55], [0.67, 0.38], [0.71, 0.6], [1, 0.3]],
  tentacle: [[0, 1.15], [1, 0.25]],
  plant: [[0, 1.0], [0.3, 0.8], [0.35, 0.95], [0.7, 0.75], [1, 0.6]],
  fungus: [[0, 0.85], [1, 0.75]],
  fish: [[0, 1.0], [0.6, 0.82], [1, 0.4]],
  fire: [[0, 1.0], [0.5, 0.85], [1, 0.6]],
};
const LEG_PROF = {
  human: [[0, 1.12], [0.25, 1.05], [0.48, 0.72], [0.62, 0.86], [0.9, 0.6], [1, 0.58]],
  brute: [[0, 1.15], [0.35, 1.05], [0.5, 0.82], [0.65, 0.98], [1, 0.75]],
  beast: [[0, 1.2], [0.3, 1.0], [0.55, 0.62], [0.65, 0.7], [1, 0.55]],
  reptile: [[0, 1.15], [0.4, 0.95], [0.55, 0.68], [1, 0.55]],
  bird: [[0, 1.2], [0.35, 1.0], [0.42, 0.45], [1, 0.38]],
  ghoul: [[0, 0.9], [0.45, 0.62], [0.55, 0.72], [1, 0.5]],
  insect: ARM_PROF.insect, tentacle: [[0, 1.2], [1, 0.3]],
  plant: [[0, 1.0], [0.5, 0.9], [1, 0.95]], fungus: [[0, 0.9], [1, 0.85]],
  fish: [[0, 1.0], [0.6, 0.75], [1, 0.3]], fire: [[0, 1.0], [1, 0.65]],
};
function profAt(prof, t) {
  for (let i = 1; i < prof.length; i++) if (t <= prof[i][0]) { const [t0, v0] = prof[i - 1], [t1, v1] = prof[i]; return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0 || 1); }
  return prof.at(-1)[1];
}
// 굵기(칸 폭 12px 기준 반폭 픽셀): 계열 기본값 × 칸 폭
const LIMB_W = { human: 3.2, brute: 4.0, beast: 4, reptile: 3.8, bird: 3, bone: 1.6, ghoul: 2.8, insect: 3, tentacle: 4, plant: 3.8, fungus: 3.4, stone: 4.2, fish: 3.8, fire: 3.6 };

// 경로를 따라 몸을 그리고, 끝에 계열별 손·발을 단다. pts: 픽셀 좌표 중심선(붙는 쪽 → 끝)
function pxLimb(c, pts, fam, isLeg, o) {
  const n = pts.length - 1, base = (LIMB_W[fam] || 3) * o.thick;
  const half = (k) => { // 관절 k의 반폭
    const t = k / n;
    if (fam !== 'bone' && fam !== 'stone') return base * profAt((isLeg ? LEG_PROF[fam] : ARM_PROF[fam]) || ARM_PROF.human, t);
    if (fam === 'bone') return base;
    return base * (1.0 - 0.1 * t + (isLeg ? 0 : 0.15 * t)); // 돌
  };
  // 마디
  for (let k = 0; k < n; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1];
    if (fam === 'bone') { // 뼈 두 가닥 + 관절 혹
      const L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L, ny = (bx - ax) / L;
      pxCapsule(c, ax + nx * 0.8, ay + ny * 0.8, bx + nx * 0.8, by + ny * 0.8, 0.9, 0.9, 'N');
      if (o.thick > 0.9) pxCapsule(c, ax - nx * 1.4, ay - ny * 1.4, bx - nx * 1.2, by - ny * 1.2, 0.7, 0.7, 'N');
      pxEllipse(c, bx, by, 1.9, 1.9, 'N');
      continue;
    }
    if (fam === 'stone') { // 각진 돌 덩어리를 마디마다
      const L = Math.hypot(bx - ax, by - ay) || 1, steps = Math.max(1, Math.round(L / 6));
      for (let s = 0; s < steps; s++) {
        const t0 = s / steps, t1 = (s + 1) / steps, hw = half(k + t0) + 0.5;
        const x0 = ax + (bx - ax) * t0, y0 = ay + (by - ay) * t0, x1 = ax + (bx - ax) * t1, y1 = ay + (by - ay) * t1;
        pxRect(c, Math.min(x0, x1) - hw, Math.min(y0, y1) - hw * 0.2, Math.abs(x1 - x0) + hw * 2, Math.abs(y1 - y0) + hw * 0.4 + 1);
      }
      continue;
    }
  }
  // 몸: 전체 길이에 걸친 굵기 곡선(계열마다 근육 모양이 다름)을 따라 원을 촘촘히 찍는다
  if (fam !== 'bone' && fam !== 'stone') {
    const prof = (isLeg ? LEG_PROF[fam] : ARM_PROF[fam]) || ARM_PROF.human;
    const segL = []; let tot = 0;
    for (let k = 0; k < n; k++) { const l = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]); segL.push(l); tot += l; }
    let acc = 0;
    for (let k = 0; k < n; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[k + 1], l = segL[k];
      for (let d = 0; d <= l; d += 0.5) {
        const t = (acc + d) / (tot || 1), r = base * profAt(prof, t);
        pxEllipse(c, ax + ((bx - ax) * d) / (l || 1), ay + ((by - ay) * d) / (l || 1), r, r);
      }
      acc += l;
    }
  }
  if (['human', 'brute', 'beast', 'ghoul', 'reptile'].includes(fam)) for (let k = 1; k < n; k++) { // 팔꿈치·무릎 뼈
    const [x, y] = pts[k], [px0, py0] = pts[k - 1], [px1, py1] = pts[k + 1];
    let vx = (x - px0) - (px1 - x), vy = (y - py0) - (py1 - y); const l = Math.hypot(vx, vy);
    if (l < 0.1) { vx = isLeg ? 0 : 1; vy = 0; } else { vx /= l; vy /= l; }
    const sgn = isLeg ? -1 : 1, r = half(k);
    pxDot(c, x + (l < 0.1 ? sgn * r * 0.6 : vx * r * 0.6), y + (l < 0.1 ? 0 : vy * r * 0.6), PAL.b);
  }
  const [ex, ey] = pts[n], [qx, qy] = pts[Math.max(0, n - 1)] ?? [ex, ey - 1];
  let dx = ex - qx, dy = ey - qy; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
  const nx = -dy, ny = dx, hw = half(n);
  const at = (f, s) => [ex + dx * f + nx * s, ey + dy * f + ny * s];
  // 끝: 손·발
  const cap = o.cap || (isLeg ? LEG_CAP[fam] : ARM_CAP[fam]) || 'hand';
  if (cap === 'hand') { // 손목 줄 + 넓은 손바닥 + 갈라진 손가락 넷
    const ph2 = Math.max(2.2, hw * 1.25);
    pxEllipse(c, ...at(ph2 * 0.9, 0), ph2, ph2 * 0.9);
    pxLine(c, ...at(0, -hw), ...at(0, hw), o.ramp[0]);
    for (const s of [-1.5, -0.5, 0.5, 1.5]) pxCapsule(c, ...at(ph2 * 1.4, s * ph2 * 0.5), ...at(ph2 * 1.4 + 3, s * ph2 * 0.6), 0.55, 0.5);
    pxCapsule(c, ...at(ph2 * 0.5, -ph2), ...at(ph2 * 1.2, -ph2 - 1.5), 0.6, 0.5); // 엄지
    for (const s of [-1, 0, 1]) pxDot(c, ...at(ph2 * 1.6, s * ph2 * 0.5), o.ramp[0]);
    if (o.claw) for (const s of [-1.5, -0.5, 0.5, 1.5]) pxPut(c, ...at(ph2 * 1.4 + 4, s * ph2 * 0.62), 'D');
  } else if (cap === 'fist') { // 손목은 잘록, 주먹은 크게 + 손가락 마디 홈
    pxLine(c, ...at(0, -hw), ...at(0, hw), o.ramp[0]);
    const fr = hw * 1.3;
    pxEllipse(c, ...at(fr * 0.9, 0), fr, fr * 0.9);
    for (const s of [-0.5, 0.15, 0.75]) pxLine(c, ...at(fr * 1.2, s * fr), ...at(fr * 1.8, s * fr), o.ramp[0]);
    pxDot(c, ...at(fr * 0.4, -fr * 0.5), o.ramp[3]);
  } else if (cap === 'claw') { // 짐승 앞발 + 검은 발톱
    pxEllipse(c, ...at(1, 0), hw * 1.2, hw * 1.0);
    for (const s of [-1, 0, 1]) { const [x, y] = at(hw + 1.5, s * hw * 0.7); pxPut(c, x, y, 'D'); pxPut(c, x + dx, y + dy, 'D'); }
  } else if (cap === 'talon') { // 갈퀴 발가락 셋, 벌어짐
    for (const s of [-1.2, 0, 1.2]) pxCapsule(c, ...at(0, s * hw * 0.3), ...at(hw * 1.8, s * hw), 0.8, 0.6);
    for (const s of [-1.2, 0, 1.2]) pxPut(c, ...at(hw * 1.8 + 1.2, s * hw * 1.1), 'N');
  } else if (cap === 'foot') { // 발: 진행 방향 옆(+x쪽)으로 뻗음
    const fl = o.footLen ?? hw * 2.2;
    pxCapsule(c, ex, ey, ex + fl, ey + hw * 0.3, hw * 0.95, hw * 0.65);
  } else if (cap === 'hoof') {
    pxRect(c, ex - hw * 1.1, ey - 1, hw * 2.2, hw * 1.2 + 1, 'D');
    pxLine(c, ex, ey, ex, ey + hw, PAL.k);
  } else if (cap === 'bonehand') {
    for (const s of [-1, 0, 1]) pxCapsule(c, ...at(1, s * 1.2), ...at(4, s * 1.8), 0.5, 0.5, 'N');
  } else if (cap === 'bonefoot') {
    pxCapsule(c, ex, ey, ex + 4, ey + 0.6, 0.9, 0.7, 'N');
  } else if (cap === 'pincer') { // 집게
    pxEllipse(c, ...at(1.5, 0), hw * 1.3, hw * 1.2);
    pxCapsule(c, ...at(2, -hw * 0.6), ...at(hw * 2.6, -hw * 1.0), 1.2, 0.6);
    pxCapsule(c, ...at(2, hw * 0.6), ...at(hw * 2.4, hw * 0.9), 1.0, 0.5);
    pxLineSolid(c, ...at(hw * 1.2, 0), ...at(hw * 2.4, 0), 0); // 집게 사이 틈
  } else if (cap === 'point') { // 곤충·촉수 끝: 가늘게 뾰족
    pxCapsule(c, ex, ey, ...at(hw * 1.5 + 1, 0), hw * 0.8, 0.4, fam === 'insect' ? 'D' : 'B');
  } else if (cap === 'twig') { // 나뭇가지 손
    pxCapsule(c, ex, ey, ...at(hw * 2.2, -hw * 1.2), hw * 0.6, 0.5);
    pxCapsule(c, ex, ey, ...at(hw * 2.6, hw * 0.3), hw * 0.6, 0.5);
    pxPut(c, ...at(hw * 2.2 + 1, -hw * 1.4), 'm'); pxPut(c, ...at(hw * 2.2, -hw * 1.8), 'l');
  } else if (cap === 'root') {
    for (const s of [-1, 0, 1]) pxCapsule(c, ex, ey, ...at(hw * 1.6, s * hw * 1.3), hw * 0.55, 0.5);
  } else if (cap === 'fin') { // 물고기 꼬리지느러미
    pxCapsule(c, ex, ey, ...at(hw * 2.5 + 2, -hw * 2.2 - 1), 1.2, 0.8, 't');
    pxCapsule(c, ex, ey, ...at(hw * 2.5 + 2, hw * 2.2 + 1), 1.2, 0.8, 't');
  } else if (cap === 'flame') {
    pxEllipse(c, ...at(1, 0), hw * 1.2, hw * 1.2);
    for (const s of [-1, 0, 1]) pxCapsule(c, ...at(1, s * hw * 0.6), ...at(hw * 1.6 + 1, s * hw * 0.9), 0.8, 0.4, 'y');
  } else if (cap === 'cap') { // 버섯 갓
    pxEllipse(c, ...at(1.5, 0), hw * 1.8, hw * 1.1, 'r');
    pxDot(c, ...at(1, -hw * 0.6), PAL.w); pxDot(c, ...at(2, hw * 0.6), PAL.w);
  }
  // 붙는 쪽 단면(상처 + 뼈)
  const [sx, sy] = pts[0];
  if (fam !== 'bone' && fam !== 'tentacle') {
    const r0 = Math.min(2.6, Math.max(1, half(0) * 0.55));
    pxEllipse(c, sx, sy, r0, Math.min(1.3, Math.max(0.8, r0 * 0.5)), 'W');
    pxDot(c, sx, sy, PAL.b);
  }
  // 표면 무늬
  pxSurface(c, pts, fam, half, o);
}
const ARM_CAP = { human: 'hand', brute: 'fist', beast: 'claw', reptile: 'claw', bird: 'talon', bone: 'bonehand', ghoul: 'hand', insect: 'point', tentacle: 'point', plant: 'twig', fungus: 'cap', stone: 'fist', fish: 'hand', fire: 'flame' };
const LEG_CAP = { human: 'foot', brute: 'foot', beast: 'claw', reptile: 'talon', bird: 'talon', bone: 'bonefoot', ghoul: 'foot', insect: 'point', tentacle: 'point', plant: 'root', fungus: 'root', stone: 'foot', fish: 'fin', fire: 'foot' };

function pxSurface(c, pts, fam, half, o) {
  const n = pts.length - 1;
  for (let k = 0; k < n; k++) {
    const [ax, ay] = pts[k], [bx, by] = pts[k + 1], L = Math.hypot(bx - ax, by - ay) || 1;
    const ux = (bx - ax) / L, uy = (by - ay) / L, nx = -uy, ny = ux;
    const P = (t, s) => [ax + ux * t + nx * s, ay + uy * t + ny * s];
    const hw = half(k + 0.5);
    if (fam === 'beast') { // 털: 바깥 가장자리를 톱니로 깎고 결 무늬
      for (let t = 2; t < L - 1; t += 3) { pxErase(c, ...P(t, hw + 0.6)); pxErase(c, ...P(t + 1, -hw - 0.6)); }
      for (let t = 2; t < L; t += 4) pxDot(c, ...P(t, hw * 0.1), DARK_RAMP[2]);
    } else if (fam === 'reptile' || fam === 'fish') { // 비늘 점
      for (let t = 2; t < L; t += 3) pxDot(c, ...P(t, -hw * 0.35), o.ramp[1]), pxDot(c, ...P(t + 1.5, hw * 0.25), o.ramp[1]);
    } else if (fam === 'insect') { // 껍질 마디
      for (let t = L * 0.35; t < L; t += L * 0.33) pxLine(c, ...P(t, -hw), ...P(t + 1, hw), DARK_RAMP[0]);
    } else if (fam === 'tentacle') { // 빨판
      for (let t = 2; t < L; t += 3) pxDot(c, ...P(t, -hw * 0.45), PAL.f);
    } else if (fam === 'plant') { // 나무껍질 세로결
      for (let s = -hw * 0.5; s <= hw * 0.5; s += 2) pxLine(c, ...P(1, s), ...P(L - 1, s + 0.5), o.ramp[1]);
    } else if (fam === 'stone') { // 금
      pxLine(c, ...P(L * 0.3, -hw * 0.5), ...P(L * 0.55, hw * 0.2), PAL.k);
    } else if (fam === 'brute' || fam === 'ghoul') { // 봉합 자국
      if (k === 0 && L > 8) { pxLine(c, ...P(L * 0.45, -hw * 0.8), ...P(L * 0.45, hw * 0.8), PAL.k); for (let s = -hw * 0.6; s <= hw * 0.6; s += 2) pxDot(c, ...P(L * 0.45 - 1, s), PAL.w); }
      if (fam === 'ghoul') pxLine(c, ...P(L * 0.55, hw * 0.1), ...P(L * 0.85, hw * 0.1), PAL.w);
    } else if (fam === 'human') { // 근육 골 + 빛 받는 면
      pxLine(c, ...P(L * 0.2, hw * 0.35), ...P(L * 0.6, hw * 0.4), o.ramp[1]);
      pxLine(c, ...P(L * 0.25, -hw * 0.45), ...P(L * 0.55, -hw * 0.5), o.ramp[3]);
    } else if (fam === 'fire') { // 불꽃 가장자리
      for (let t = 2; t < L; t += 3) { pxPut(c, ...P(t, -hw), 'y'); pxPut(c, ...P(t + 1, -hw - 0.6), 'Z'); }
    } else if (fam === 'bird') { // 비늘 마디(새 다리)
      for (let t = 2; t < L; t += 2) pxLine(c, ...P(t, -hw * 0.6), ...P(t, hw * 0.6), o.ramp[1]);
    }
  }
}

// ── 몸통 ──
function pxTorso(c, W, H, ox, oy, fam, o) {
  const cx = ox + W / 2, top = oy + 1, bot = oy + H - 0.5, ramp = o.ramp;
  const sh = W / 2; // 어깨 반폭
  const prof = {
    human: (t) => sh * (t < 0.12 ? 0.75 + t * 2 : 0.98 - 0.25 * Math.max(0, t - 0.2)),
    slim: (t) => sh * (t < 0.15 ? 0.6 + t * 2 : 0.85 - 0.3 * Math.max(0, t - 0.3)),
    demon: (t) => sh * (t < 0.12 ? 0.8 + t * 1.6 : 0.98 - 0.35 * Math.max(0, t - 0.2)),
    brute: (t) => sh * (t < 0.12 ? 0.72 + t * 2.2 : t < 0.55 ? 0.98 : 0.98 - 0.3 * (t - 0.55)),
    beast: (t) => sh * (t < 0.5 ? 0.95 : 0.95 - 0.5 * (t - 0.5)),
    reptile: (t) => sh * (t < 0.1 ? 0.75 + t * 2 : 0.95 - 0.2 * t),
    bird: (t) => sh * Math.sqrt(Math.max(0, 1 - ((t - 0.5) * 2) ** 2)) * 0.98,
    fish: (t) => sh * (0.6 + 0.38 * Math.sin(Math.PI * t)),
    robe: (t) => sh * (0.55 + 0.45 * t),
    ghost: (t) => sh * (t < 0.6 ? 0.9 : 0.9 - 1.2 * (t - 0.6)),
    stone: () => sh * 0.98,
    tree: (t) => sh * (0.8 + 0.18 * t),
    flame: (t) => sh * (0.95 - 0.35 * t),
    segment: () => sh * 0.95,
    fungus: (t) => sh * (0.85 - 0.1 * t),
  };
  if (fam === 'blob') { // 덩어리 + 흘러내림 + 눈
    pxEllipse(c, cx, oy + H * 0.52, W * 0.47, H * 0.45);
    for (const f of [-0.5, 0.15, 0.6]) pxCapsule(c, cx + f * W * 0.4, oy + H * 0.8, cx + f * W * 0.4, oy + H * 0.97, 1.4, 1);
    const ne = Math.max(2, Math.round(W / 10));
    for (let i = 0; i < ne; i++) { const ex = cx + (i - (ne - 1) / 2) * W * 0.22, ey = oy + H * (0.38 + 0.12 * (i % 2)); pxEllipse(c, ex, ey, 1.8, 1.8, 'w'); pxDot(c, ex, ey, PAL.k); }
    pxEllipse(c, cx, oy + H * 0.55, W * 0.12, H * 0.1, 'D');
    return;
  }
  if (fam === 'insect' || fam === 'spider') { // 가슴 + 배 두 덩어리
    pxEllipse(c, cx, oy + H * 0.25, W * 0.33, H * 0.2);
    pxEllipse(c, cx, oy + H * 0.66, W * 0.46, H * 0.32);
    for (let t = 0.5; t < 0.95; t += 0.12) pxLine(c, cx - W * 0.4, oy + H * t, cx + W * 0.4, oy + H * t + 1, DARK_RAMP[0]);
    if (fam === 'spider') { pxDot(c, cx, oy + H * 0.6, PAL.r); pxDot(c, cx, oy + H * 0.6 + 1, PAL.r); pxDot(c, cx - 1, oy + H * 0.6 + 1, PAL.r); pxDot(c, cx + 1, oy + H * 0.6 + 1, PAL.r); pxDot(c, cx, oy + H * 0.6 + 2, PAL.r); }
    return;
  }
  if (fam === 'mantle') { // 문어 외투막 + 아래 촉수 토막
    pxEllipse(c, cx, oy + H * 0.42, W * 0.44, H * 0.4);
    for (let i = 0; i < 4; i++) { const x = cx + (i - 1.5) * W * 0.2; pxCapsule(c, x, oy + H * 0.7, x + (i % 2 ? 1 : -1), oy + H * 0.97, 1.8, 0.8); }
    for (let i = 0; i < 3; i++) pxDot(c, cx + (i - 1) * 3, oy + H * 0.3, ramp[3]);
    return;
  }
  pxProfile(c, cx, top, bot, prof[fam] || prof.human);
  // 목 자리 단면
  if (!['blob', 'mantle', 'stone', 'tree', 'robe', 'ghost'].includes(fam)) { pxEllipse(c, cx, top + 1, Math.max(1.5, W * 0.12), 1.2, 'W'); pxDot(c, cx, top + 1, PAL.b); }
  const Y = (t) => oy + H * t;
  if (fam === 'human' || fam === 'slim' || fam === 'demon') { // Y자 봉합 + 가슴선
    pxLine(c, cx - W * 0.3, Y(0.12), cx, Y(0.3), PAL.k); pxLine(c, cx + W * 0.3, Y(0.12), cx, Y(0.3), PAL.k); pxLine(c, cx, Y(0.3), cx, Y(0.85), PAL.k);
    for (let y = Y(0.34); y < Y(0.82); y += 2) { pxDot(c, cx - 1, y, PAL.w); pxDot(c, cx + 1, y + 1, PAL.w); }
    pxLine(c, cx - W * 0.32, Y(0.38), cx - W * 0.08, Y(0.42), ramp[1]); pxLine(c, cx + W * 0.08, Y(0.42), cx + W * 0.32, Y(0.38), ramp[1]);
    if (fam === 'demon') { for (const s of [-1, 1]) { pxPut(c, cx + s * W * 0.45, top, 'b'); pxPut(c, cx + s * W * 0.48, top - 1, 'b'); } for (let y = Y(0.45); y < Y(0.7); y += 2) { pxDot(c, cx - W * 0.25, y, PAL.p); pxDot(c, cx + W * 0.25, y, PAL.p); } }
  } else if (fam === 'brute') { // 거한: 가슴 근육 + 배 + 큰 흉터 + 가로 봉합
    for (const sg of [-1, 1]) { pxLine(c, cx + sg * W * 0.05, Y(0.32), cx + sg * W * 0.38, Y(0.28), ramp[1]); pxLine(c, cx + sg * W * 0.05, Y(0.12), cx + sg * W * 0.05, Y(0.32), ramp[1]); pxLine(c, cx + sg * W * 0.3, Y(0.12), cx + sg * W * 0.4, Y(0.2), ramp[3]); }
    for (let t = 0.42; t < 0.85; t += 0.13) pxLine(c, cx - W * 0.12, Y(t), cx + W * 0.12, Y(t), ramp[1]);
    pxLine(c, cx, Y(0.38), cx, Y(0.85), ramp[1]);
    for (const t of [0.55]) { pxLine(c, cx - W * 0.35, Y(t), cx + W * 0.3, Y(t + 0.06), PAL.k); for (let x = cx - W * 0.3; x < cx + W * 0.28; x += 2) pxDot(c, x, Y(t) - 1 + ((x - cx + W) / (W * 0.65)) * H * 0.06, PAL.w); }
    pxLine(c, cx - W * 0.1, Y(0.15), cx + W * 0.15, Y(0.3), PAL.R);
    pxEllipse(c, cx + W * 0.28, Y(0.78), W * 0.08, H * 0.05, 'W');
  } else if (fam === 'beast') { // 털 톱니 가장자리 + 등줄기
    for (let y = Math.round(top + 2); y < bot; y += 3) { pxErase(c, cx - (prof.beast((y - top) / (bot - top)) + 0.3), y); pxErase(c, cx + (prof.beast((y - top) / (bot - top)) + 0.3), y + 1); }
    for (let y = Y(0.2); y < Y(0.9); y += 3) { pxLine(c, cx - W * 0.25, y, cx - W * 0.15, y + 1.5, ramp[1]); pxLine(c, cx + W * 0.1, y + 1, cx + W * 0.2, y + 2.5, ramp[1]); }
  } else if (fam === 'reptile') { // 배 비늘판 + 등가시
    for (let y = Y(0.18); y < Y(0.92); y += 2) pxLine(c, cx - W * 0.16, y, cx + W * 0.16, y, y % 4 < 2 ? PAL.b : PAL.n);
    for (let y = Y(0.15); y < Y(0.9); y += 3) { pxPut(c, cx - prof.reptile((y - top) / (bot - top)) - 1, y, 'D'); pxPut(c, cx + prof.reptile((y - top) / (bot - top)) + 1, y + 1, 'D'); }
  } else if (fam === 'bird') { // 깃털 비늘 줄
    for (let y = Y(0.2); y < Y(0.9); y += 3) for (let x = cx - W * 0.4 + (Math.round(y) % 2) * 2; x < cx + W * 0.4; x += 4) { pxDot(c, x, y, ramp[1]); pxDot(c, x + 1, y + 1, ramp[1]); }
  } else if (fam === 'fish') { // 비늘 + 아가미
    for (let y = Y(0.15); y < Y(0.9); y += 2) for (let x = cx - W * 0.35 + (Math.round(y / 2) % 2) * 1.5; x < cx + W * 0.35; x += 3) pxDot(c, x, y, ramp[3]);
    for (let i = 0; i < 3; i++) pxLine(c, cx - W * 0.36 + i * 2, Y(0.2), cx - W * 0.38 + i * 2, Y(0.32), PAL.R);
  } else if (fam === 'ribs') { // 갈비뼈 + 척추, 사이는 어둡게
    pxProfile(c, cx, Y(0.12), Y(0.8), (t) => W * 0.4 * (1 - 0.3 * t), 'D');
    pxLineSolid(c, cx, Y(0.05), cx, Y(0.98), 'N'); pxLineSolid(c, cx - 0.5, Y(0.05), cx - 0.5, Y(0.98), 'N');
    for (let t = 0.15; t < 0.8; t += 0.11) { const hw = W * 0.42 * (1 - 0.3 * t); pxCapsule(c, cx, Y(t), cx - hw, Y(t + 0.05), 0.7, 0.6, 'N'); pxCapsule(c, cx, Y(t), cx + hw, Y(t + 0.05), 0.7, 0.6, 'N'); }
    pxEllipse(c, cx, Y(0.9), W * 0.3, H * 0.07, 'N');
  } else if (fam === 'robe') { // 두건 깃 + 찢어진 밑단 + 가운데 여밈
    pxEllipse(c, cx, top + 1.5, W * 0.3, 2, 'D');
    pxLine(c, cx, Y(0.15), cx, Y(0.95), DARK_RAMP[0]);
    for (let x = Math.round(cx - W / 2); x < cx + W / 2; x += 3) { pxErase(c, x, bot - 0.5); pxErase(c, x + 1, bot - 0.5); pxErase(c, x, bot - 1.5); }
    if (o.race === 'lich') for (let i = 0; i < 3; i++) pxDot(c, cx + (i - 1) * 3, Y(0.3), PAL.v);
  } else if (fam === 'ghost') { // 꼬리처럼 흐려지는 아래 + 빛나는 핵
    for (let y = Math.round(Y(0.7)); y < bot; y++) for (let x = Math.round(cx - W / 2); x < cx + W / 2; x++) if ((x + y) % 3 === 0) pxErase(c, x, y);
    pxEllipse(c, cx, Y(0.38), 2, 2, 'g'); pxDot(c, cx, Y(0.38), PAL.Z);
  } else if (fam === 'stone') { // 벽돌 이음새 + 빛나는 룬
    for (let t = 0.3; t < 0.95; t += 0.3) pxLine(c, cx - W / 2, Y(t), cx + W / 2, Y(t), PAL.k);
    for (let t = 0; t < 0.9; t += 0.3) { const off = (t * 10) % 2 ? W * 0.25 : -W * 0.1; pxLine(c, cx + off, Y(t), cx + off, Y(t + 0.3), PAL.k); }
    pxEllipse(c, cx, Y(0.45), 1.8, 1.8, 'g'); pxDot(c, cx, Y(0.45), PAL.Z);
  } else if (fam === 'tree') { // 세로 나무결 + 옹이 + 이끼
    for (let x = cx - W * 0.4; x < cx + W * 0.4; x += 2.5) pxLine(c, x, top + 1, x + 0.5, bot - 1, ramp[1]);
    pxEllipse(c, cx + W * 0.12, Y(0.45), 1.6, 2.2, 'D');
    for (let x = Math.round(cx - W / 2); x < cx + W / 2; x += 2) pxPut(c, x, top + (x % 3 === 0 ? 0 : 1), x % 4 ? 'l' : 'm');
  } else if (fam === 'flame') { // 위로 타오르는 볏
    for (let x = Math.round(cx - W * 0.4); x < cx + W * 0.4; x += 3) { pxCapsule(c, x, top + 2, x + 0.5, top - 3, 1.2, 0.3, 'y'); pxPut(c, x, top, 'Z'); }
    pxEllipse(c, cx, Y(0.5), W * 0.15, H * 0.15, 'y');
  } else if (fam === 'segment') { // 가로 껍질 판
    for (let t = 0.2; t < 0.95; t += 0.2) pxLine(c, cx - W / 2, Y(t), cx + W / 2, Y(t), DARK_RAMP[0]);
    for (const s of [-1, 1]) for (let t = 0.2; t < 0.9; t += 0.2) pxPut(c, cx + s * (W / 2 + 0.5), Y(t), 'b');
  } else if (fam === 'fungus') { // 점박이
    for (let i = 0; i < 6; i++) pxEllipse(c, cx + Math.sin(i * 2.3) * W * 0.3, Y(0.2 + i * 0.12), 1, 1, i % 2 ? 'f' : 'h');
  }
  if (o.race === 'asura') for (const s of [-1, 1]) pxEllipse(c, cx + s * W * 0.45, Y(0.45), 1.6, 1.6, 'W');
}

// ── 날개 ──
function pxWing(c, pw, ph, ox, oy, fam, o) {
  const W = pw - ox * 2, H = ph - oy * 2, rx = ox + 1, ry = oy + 1; // 붙는 쪽 = 왼쪽 위
  if (fam === 'feather') { // 깃털 줄 세 단
    const [c1, c2] = FEATHER_C[o.race] || [o.ramp[2], o.ramp[3]];
    // 첫째 깃(길게, 바깥으로 갈수록 길어짐) 위에 덮깃 두 줄
    const nF = Math.max(5, Math.round(W / 5));
    for (let i = 0; i < nF; i++) { const f = i / (nF - 1), x = rx + 1 + f * W * 0.88; pxCapsule(c, x, ry + H * 0.25, x - W * 0.04, ry + H * (0.45 + 0.45 * (1 - f * 0.5)), 2.6, 1.4); }
    pxProfile(c, rx + W * 0.47, ry, ry + H * 0.38, (t) => W * 0.47 * (1 - 0.15 * t));
    for (let i = 0; i < nF; i++) { const f = i / (nF - 1), x = rx + 1 + f * W * 0.88; pxLine(c, x, ry + H * 0.42, x - W * 0.03, ry + H * (0.4 + 0.42 * (1 - f * 0.5)), c1); }
    for (let x = rx + 2; x < rx + W * 0.9; x += 3) { pxDot(c, x, ry + H * 0.22, c2); pxDot(c, x + 1.5, ry + H * 0.32, c1); }
    return;
  }
  if (fam === 'insect') { // 반투명 느낌의 잎맥 날개 둘
    pxEllipse(c, rx + W * 0.45, ry + H * 0.25, W * 0.45, H * 0.22, 'g');
    pxEllipse(c, rx + W * 0.32, ry + H * 0.65, W * 0.3, H * 0.22, 'g');
    pxLine(c, rx, ry, rx + W * 0.85, ry + H * 0.25, PAL.t); pxLine(c, rx, ry, rx + W * 0.55, ry + H * 0.7, PAL.t);
    pxLine(c, rx + W * 0.4, ry + H * 0.12, rx + W * 0.5, ry + H * 0.38, PAL.t);
    return;
  }
  if (fam === 'fire') {
    for (let i = 0; i < 6; i++) { const x = rx + 1 + i * W / 6.5; pxCapsule(c, x, ry + 1, x + W * 0.1, ry + H * (0.5 + 0.12 * (i % 3)), 2, 0.5, i % 2 ? 'y' : 'o'); }
    pxCapsule(c, rx, ry, rx + W * 0.9, ry + H * 0.1, 2, 1, 'B');
    for (let i = 0; i < 6; i++) pxDot(c, rx + 2 + i * W / 6.5, ry + H * 0.25, PAL.Z);
    return;
  }
  // 박쥐 막날개: 팔뼈 + 손가락뼈 셋 + 사이 막(아래 가장자리 물결)
  const tips = [[rx + W * 0.97, ry + H * 0.12], [rx + W * 0.62, ry + H * 0.62], [rx + W * 0.22, ry + H * 0.95]];
  const elbow = [rx + 2, ry + 1.5];
  for (let y = Math.round(ry); y < ry + H; y++) for (let x = Math.round(rx); x < rx + W; x++) { // 막: 손가락 사이 부채꼴 안
    const a = Math.atan2(y - elbow[1], x - elbow[0]), d = Math.hypot(x - elbow[0], y - elbow[1]);
    const a0 = Math.atan2(tips[0][1] - elbow[1], tips[0][0] - elbow[0]), a2 = Math.atan2(tips[2][1] - elbow[1], tips[2][0] - elbow[0]);
    const maxD = Math.hypot(W, H) * 0.78 * (0.82 + 0.18 * Math.cos((a - a0) * 7));
    if (a >= a0 - 0.05 && a <= a2 + 0.05 && d < maxD) pxPut(c, x, y, 'B');
  }
  pxCapsule(c, rx, ry, rx + W * 0.6, ry + 1, 1.6, 1.0, 'D');
  for (const [tx, ty] of tips) pxCapsule(c, ...elbow, tx, ty, 1, 0.5, 'D');
  pxPut(c, elbow[0] + 1, elbow[1] - 1, 'N'); pxPut(c, elbow[0] + 2, elbow[1] - 1, 'N');
}

// 칸 사이 중심선(chain과 같은 규칙): 붙는 칸에서 시작해 이웃을 따라감
function pxPath(sh) {
  const key = (c) => c.join(','), set = new Set(sh.cells.map(key));
  const nb = (c) => [[0, 1], [1, 0], [-1, 0], [0, -1]].map(([dx, dy]) => [c[0] + dx, c[1] + dy]).filter((n) => set.has(key(n)));
  let cur = (sh.attach && sh.attach[0]) || sh.cells.find((c) => nb(c).length === 1) || sh.cells[0];
  const path = [cur], seen = new Set([key(cur)]);
  for (;;) { const n = nb(cur).find((c) => !seen.has(key(c))); if (!n) break; path.push(n); seen.add(key(n)); cur = n; }
  return { path, rest: sh.cells.filter((c) => !seen.has(key(c))) };
}

const PART_TWEAK = { // 개별 파츠 조정
  goblin_hand: { cap: 'claw', thick: 0.8 }, warlord_arm: { axe: true }, minotaur_axe_arm: { axe: true }, ghoul_claw: { claw: true },
  insect_foreleg: { cap: 'pincer' }, scorpion_arm: { cap: 'pincer' }, hydra_arm: { fam: 'tentacle', cap: 'point' },
  pixie_arm: { thick: 0.6 }, pixie_leg: { thick: 0.6 }, goblin_leg: { thick: 0.85 }, imp_arm: { claw: true }, succubus_arm: { claw: true }, vampire_arm: { claw: true },
  minotaur_leg: { cap: 'hoof' }, behemoth_leg: { cap: 'hoof' }, merfolk_arm: { fam: 'fish', cap: 'hand' }, leviathan_arm: { fam: 'fish', cap: 'hand' },
  arachne_leg: { fam: 'insect', cap: 'point' }, sahagin_leg: { cap: 'talon' }, specter_leg: { fam: 'bone', cap: 'bonefoot' },
};

// 파츠 하나의 도트 SVG. 해당 없는 부위(머리·장기)는 null → 자동 도트로
export function partPixelSvg(D, id, ramp) {
  const d = D.parts[id]; if (!d) return null;
  const slot = d.slot; if (!PX_SLOTS.includes(slot)) return null;
  const sh = partShape(D, id, 0);
  const pw = Math.round(sh.w * PX_CELL * (1 + 2 * PX_PAD)), ph = Math.round(sh.h * PX_CELL * (1 + 2 * PX_PAD));
  const ox = (pw - sh.w * PX_CELL) / 2, oy = (ph - sh.h * PX_CELL) / 2;
  let mask = null;
  if (sh.bent) { // 모양 파츠는 차지한 칸(+여백) 안에만 그린다
    mask = new Uint8Array(pw * ph);
    const m = Math.ceil(ox);
    for (const [cxl, cyl] of sh.cells) for (let y = Math.floor(oy + cyl * PX_CELL - m); y < oy + (cyl + 1) * PX_CELL + m; y++) for (let x = Math.floor(ox + cxl * PX_CELL - m); x < ox + (cxl + 1) * PX_CELL + m; x++) if (x >= 0 && y >= 0 && x < pw && y < ph) mask[y * pw + x] = 1;
  }
  const c = pxCanvas(pw, ph, mask);
  const tw = PART_TWEAK[id] || {};
  const o = { ramp, race: d.race, thick: (tw.thick ?? 1) * (sh.bent ? 1 : sh.w >= 2 ? 1.35 : 1), ...tw };
  if (slot === 'torso') { pxTorso(c, sh.w * PX_CELL, sh.h * PX_CELL, ox, oy, TORSO_FAM[d.race] || 'human', o); return pxRender(c, ramp); }
  if (slot === 'wing') { pxWing(c, pw, ph, ox, oy, WING_FAM[d.race] || 'bat', o); return pxRender(c, ramp); }
  const fam = tw.fam || (slot === 'tail' ? 'tail' : LIMB_FAM[d.race] || 'human');
  const C = (cell) => [ox + cell[0] * PX_CELL + PX_CELL / 2, oy + cell[1] * PX_CELL + PX_CELL / 2];
  let pts;
  if (sh.bent) {
    const { path, rest } = pxPath(sh);
    pts = path.map(C);
    if (pts.length > 1) { const [a, b] = pts; pts[0] = [a[0] - (b[0] - a[0]) * 0.42, a[1] - (b[1] - a[1]) * 0.42]; }
    for (const r of rest) { // 길에서 벗어난 칸은 이웃한 길 칸과 이어진 덩어리 근육
      const nbp = path.find((p) => Math.abs(p[0] - r[0]) + Math.abs(p[1] - r[1]) === 1) || path[0];
      pxCapsule(c, ...C(nbp), ...C(r), PX_CELL * 0.36, PX_CELL * 0.3);
    }
  } else { // 곧은 팔·다리: 위(붙는 쪽)에서 아래로
    const fam0 = tw.fam || LIMB_FAM[d.race] || 'human', cap0 = tw.cap || (slot === 'leg' ? LEG_CAP[fam0] : ARM_CAP[fam0]);
    const capLen = { hand: 9, fist: 8 * o.thick, claw: 5, talon: 6, foot: 3, hoof: 4, bonehand: 5, bonefoot: 2, pincer: 9, point: 4, twig: 7, root: 6, fin: 7, flame: 7, cap: 6 }[cap0] ?? 5;
    const x = ox + sh.w * PX_CELL / 2, y0 = oy + 1.5, y1 = oy + sh.h * PX_CELL + 2 - capLen;
    pts = sh.h >= 3 ? [[x, y0], [x, (y0 + y1) / 2], [x, y1]] : [[x, y0], [x, y1]];
    if (sh.h === 1) pts = [[x, oy + 1.5], [x, oy + PX_CELL * 0.45]];
    if (fam0 === 'tentacle' && sh.h >= 2) { // 촉수는 물결치게
      const N = sh.h * 4; pts = [];
      for (let i = 0; i <= N; i++) { const t = i / N; pts.push([x + Math.sin(t * Math.PI * (sh.h * 0.9) + (slot === 'leg' ? 1.5 : 0)) * 3 * (0.3 + t), y0 + (y1 - y0) * t]); }
    }
  }
  if (slot === 'tail') {
    const n = pts.length - 1;
    for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n; pxCapsule(c, ...pts[k], ...pts[k + 1], 4.2 - 3 * t0, 4.2 - 3 * t1); }
    const tf = LIMB_FAM[d.race];
    for (let k = 0; k < n; k++) for (let t = 0.3; t < 1; t += 0.35) { const [ax, ay] = pts[k], [bx, by] = pts[k + 1]; const x = ax + (bx - ax) * t, y = ay + (by - ay) * t; pxDot(c, x, y, ramp[tf === 'beast' ? 1 : 3]); }
    const [ex, ey] = pts[n], [qx, qy] = pts[n - 1] || [ex, ey - 1], L = Math.hypot(ex - qx, ey - qy) || 1, dx = (ex - qx) / L, dy = (ey - qy) / L;
    if (d.race === 'scorpion') { pxCapsule(c, ex, ey, ex + dx * 5 - dy * 3, ey + dy * 5 + dx * 3, 2.2, 1); pxCapsule(c, ex + dx * 5 - dy * 3, ey + dy * 5 + dx * 3, ex + dx * 7 - dy * 1, ey + dy * 7 + dx * 1, 0.8, 0.4, 'w'); }
    else if (d.race === 'leviathan' || d.race === 'sahagin' || d.race === 'merfolk') { pxCapsule(c, ex, ey, ex + dx * 5 - dy * 4, ey + dy * 5 + dx * 4, 1.2, 0.6, 't'); pxCapsule(c, ex, ey, ex + dx * 5 + dy * 4, ey + dy * 5 - dx * 4, 1.2, 0.6, 't'); }
    else if (d.race === 'wyvern' || d.race === 'dragon') { pxCapsule(c, ex, ey, ex + dx * 6, ey + dy * 6, 2, 0.4, 'N'); }
    else if (d.race === 'ratman') pxCapsule(c, ex, ey, ex + dx * 4, ey + dy * 4, 0.8, 0.4, 'f');
    else pxCapsule(c, ex, ey, ex + dx * 4, ey + dy * 4, 1.2, 0.3);
    if (d.race === 'manticore') { pxPut(c, ex + dx * 5, ey + dy * 5, 'D'); pxPut(c, ex + dx * 4 + dy, ey + dy * 4 - dx, 'D'); }
    pxEllipse(c, ...pts[0], 2.6, 1.6, 'W'); pxDot(c, ...pts[0], PAL.b);
    return pxRender(c, ramp);
  }
  pxLimb(c, pts, fam, slot === 'leg', o);
  if (o.axe) { // 도끼: 손 끝에 자루 + 날
    const [ex, ey] = pts.at(-1);
    pxLineSolid(c, ex - 4, ey + 3, ex + 6, ey - 5, 'O');
    pxEllipse(c, ex + 6, ey - 4, 3.2, 4, 's'); pxLine(c, ex + 8, ey - 7, ex + 9, ey - 1, PAL.w);
  }
  return pxRender(c, ramp);
}
export const PX_FAMILIES = { LIMB_FAM, TORSO_FAM, WING_FAM };

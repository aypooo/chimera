// 살과 근육이 보이는 도트 파츠: 근육 덩어리를 하나씩 배치하고, 덩어리마다 왼쪽 위 빛으로 4단 음영을 넣는다.
// (좌우 거울 통짜가 기계처럼 보인다는 피드백으로 만듦. 덩어리 위치·크기는 해부학 순서로 직접 정하고, 마무리 점은 손으로 찍는다.)
// 글자: 1~4 = 종족 램프(어두움→밝음), 나머지는 sprites.js PAL. '.' 빈칸.

const mpMk = (W, H) => ({ W, H, g: Array.from({ length: H }, () => new Array(W).fill('.')) });
const mpSet = (c, x, y, ch) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < c.W && y < c.H) c.g[y][x] = ch; };
const mpGet = (c, x, y) => (x >= 0 && y >= 0 && x < c.W && y < c.H ? c.g[y][x] : '.');
const mpClamp = (v, a, b) => Math.max(a, Math.min(b, v));
const MP_L = [-0.5, -0.72, 0.55], MP_LN = Math.hypot(...MP_L);

// 덩어리 하나: 타원 + 구면 음영. o.tone 밝기 보정, o.pal 금속 같은 고정색 4단, o.keep=true면 이미 칠한 곳만 덮어쓰지 않음
function mpBlob(c, cx, cy, rx, ry, o = {}) {
  for (let y = Math.floor(cy - ry - 1); y <= Math.ceil(cy + ry + 1); y++) for (let x = Math.floor(cx - rx - 1); x <= Math.ceil(cx + rx + 1); x++) {
    const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - cy) / ry, r2 = u * u + v * v;
    if (r2 > 1) continue;
    const z = Math.sqrt(1 - r2), d = (u * MP_L[0] + v * MP_L[1] + z * MP_L[2]) / MP_LN;
    let t = d > 0.72 ? 4 : d > 0.3 ? 3 : d > -0.2 ? 2 : 1;
    t = mpClamp(t + (o.tone || 0), 1, 4);
    if (o.keep && mpGet(c, x, y) !== '.') continue;
    mpSet(c, x, y, o.pal ? o.pal[t - 1] : String(t));
  }
}
// 세로 윤곽(점마다 반폭) 안을 한 톤으로 채움 = 덩어리 사이 빈틈 메우기
function mpProfile(c, cx, pts, tone = '2') {
  for (let y = pts[0][0]; y <= pts.at(-1)[0]; y++) {
    let hw = pts.at(-1)[1];
    for (let i = 1; i < pts.length; i++) if (y <= pts[i][0]) { const [y0, h0] = pts[i - 1], [y1, h1] = pts[i]; hw = h0 + ((h1 - h0) * (y - y0)) / (y1 - y0 || 1); break; }
    for (let x = Math.ceil(cx - hw); x < cx + hw; x++) mpSet(c, x, y, tone);
  }
}
const mpLine = (c, x0, y0, x1, y1, ch) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) mpSet(c, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, ch); };
// 바깥 가장자리를 톱니로 깎아 털·비늘 느낌
function mpFray(c, every = 3, depth = 1, from = 0, to = 999) {
  for (let y = from; y < Math.min(c.H, to); y += every) for (let k = 0; k < depth; k++) {
    let x = 0; while (x < c.W && c.g[y][x] === '.') x++;
    if (x < c.W) c.g[y][x + k] = '.';
    let x2 = c.W - 1; while (x2 >= 0 && c.g[y + 1]?.[x2] === '.') x2--;
    if (x2 >= 0 && c.g[y + 1]) c.g[y + 1][x2 - k] = '.';
  }
}
const mpRows = (c) => c.g.map((r) => r.join(''));
const MP_STEEL = ['A', 'a', 's', 's'], MP_BONE = ['n', 'b', 'w', 'Z'], MP_WOUND = ['R', 'R', 'r', 'p'];

// ── 몸통 ──
// o: bulk 근육 크기(1=사람), steel 어깨 쇠, fur 털 가장자리, belly 배 비늘판, stone 돌(근육 대신 각진 면)
function mpTorso(W, H, o = {}) {
  const c = mpMk(W, H), cx = W / 2, b = o.bulk || 1, s = W / 30;
  const top = 4, bot = H - 3;
  const hwT = (t) => (t < 0.18 ? 5 + t * 60 : t < 0.3 ? 15 + (t - 0.18) * 0 : 14.2 - (t - 0.3) * 9 * (o.vtaper ?? 1)) * s;
  const pts = []; for (let y = top; y <= bot; y += 1) pts.push([y, mpClamp(hwT((y - top) / (bot - top)) * 0.98, 4, W / 2 - 1)]);
  mpProfile(c, cx, pts, '2');
  // 목 단면
  for (let x = cx - 3 * s; x < cx + 3 * s; x++) { mpSet(c, x, 2, 'R'); mpSet(c, x, 3, x < cx - 1 || x > cx + 1 ? 'R' : 'b'); }
  const Y = (t) => top + (bot - top) * t;
  const bw = (v) => v * s * b;
  // 승모근·어깨
  for (const sg of [-1, 1]) mpBlob(c, cx + sg * 5 * s, Y(0.07), 5.5 * s, 3.4, { tone: -(sg > 0 ? 0 : 0) });
  for (const sg of [-1, 1]) mpBlob(c, cx + sg * 9.3 * s, Y(0.16), bw(5.4), bw(6.2) * (H / 45));
  // 광배·옆구리
  for (const sg of [-1, 1]) mpBlob(c, cx + sg * 10.2 * s, Y(0.55), bw(3.8), (H / 45) * 9, { tone: -1 });
  // 가슴근
  for (const sg of [-1, 1]) mpBlob(c, cx + sg * 5.2 * s, Y(0.27), bw(6.4), (H / 45) * 5.3 * Math.min(1.15, b));
  // 전거근 톱니
  for (const [dy, dx] of [[0.42, 9.4], [0.5, 9.0], [0.58, 8.6]]) for (const sg of [-1, 1]) mpBlob(c, cx + sg * dx * s, Y(dy), 2.4 * s, 1.7, { tone: -1, keep: false });
  // 복직근 6칸(오른쪽 칸은 살짝 어긋나게)
  const rows = Math.max(2, Math.round((H / 45) * 3.2));
  for (let i = 0; i < rows; i++) for (const sg of [-1, 1]) mpBlob(c, cx + sg * 2.9 * s, Y(0.44) + i * ((H / 45) * 5.1) + (sg > 0 ? 0.6 : 0), 2.6 * s, (H / 45) * 2.35, { tone: -1 });
  // 복사근 V
  for (const sg of [-1, 1]) mpBlob(c, cx + sg * 7.6 * s, Y(0.78), 3.4 * s, (H / 45) * 5, { tone: -1 });
  // 장골(골반뼈) 능선
  for (const sg of [-1, 1]) mpBlob(c, cx + sg * 9 * s, Y(0.9), 3 * s, (H / 45) * 2.4, { tone: 0 });
  // 가슴 가운데 골(흉골)과 배 가운데 선
  for (let y = Math.round(Y(0.2)); y < Y(0.9); y++) if (y % 4 !== 0) mpSet(c, cx - 1, y, '1');
  // 아래 단면(다리 붙는 쪽)
  for (let y = H - 2; y < H; y++) for (let x = cx - 8 * s; x < cx + 8 * s; x++) mpSet(c, x, y, 'R');
  if (o.fur) mpFray(c, 3, 1, 6);
  return c;
}
// 팔·다리 공통: 1칸 폭 15, 높이 H. kind 'arm'|'leg'
function mpLimb(H, kind, o = {}) {
  const c = mpMk(15, H), cx = 7.5, b = Math.min(1.3, o.bulk || 1), sh = H / 45;
  const Y = (v) => v * sh;
  if (kind === 'arm') {
    mpProfile(c, cx, [[3, 3.4], [5, 5.2], [9, 5.8 * b], [Y(16), 4.6 * b], [Y(22), 3.4], [Y(27), 3.9], [Y(33), 2.6], [Y(36), 2.6]], '2');
    for (let x = cx - 3; x < cx + 3; x++) { mpSet(c, x, 2, 'R'); mpSet(c, x, 3, Math.abs(x - cx + 0.5) < 1.3 ? 'b' : 'R'); }
    mpBlob(c, cx, Y(8.5), 5.7 * b, 5.2, o.pauldron ? { pal: MP_STEEL } : {});          // 삼각근
    mpBlob(c, cx - 0.9, Y(16.5), 3.9 * b, 6.3 * sh);                                    // 이두
    mpBlob(c, cx + 2.9, Y(16.8), 2.1 * b, 5.6 * sh, { tone: -1 });                      // 삼두
    mpBlob(c, cx, Y(23), 3.1, 2.3 * sh, { tone: -1 });                                  // 팔꿈치
    mpBlob(c, cx - 1.6, Y(29), 3.2 * b, 5.4 * sh);                                      // 상완요골근
    mpBlob(c, cx + 1.8, Y(29.5), 2.3 * b, 4.8 * sh, { tone: -1 });                      // 굴곡근
    mpBlob(c, cx, Y(35), 2.2, 1.9 * sh, { tone: -1 });                                  // 손목
    // 손(주먹): 손바닥 + 마디가 보이는 손가락
    mpBlob(c, cx, Y(38.5), 3.7, 3.1 * sh);
    mpBlob(c, cx - 3.5, Y(37.5), 1.5, 2.1 * sh, { tone: 0 });                          // 엄지
    for (const [dx, dy, r] of [[-2.7, 41.6, 1.35], [-0.9, 42.4, 1.4], [0.9, 42.2, 1.4], [2.7, 41.3, 1.3]]) mpBlob(c, cx + dx, Y(dy), r, 1.9 * sh, { tone: -(dx > 0 ? 1 : 0) });
    for (const dx of [-1.8, 0, 1.8]) mpSet(c, cx + dx - 0.5, Y(40.2), '1');
  } else {
    mpProfile(c, cx, [[3, 3.4], [5, 5.4], [9, 6 * b], [Y(18), 5 * b], [Y(24), 3.6], [Y(29), 4.3], [Y(35), 2.9], [Y(37), 2.9]], '2');
    for (let x = cx - 3; x < cx + 3; x++) { mpSet(c, x, 2, 'R'); mpSet(c, x, 3, Math.abs(x - cx + 0.5) < 1.3 ? 'b' : 'R'); }
    mpBlob(c, cx - 1.7, Y(11.5), 4 * b, 8 * sh);                                        // 대퇴사두(바깥)
    mpBlob(c, cx + 2.2, Y(12.5), 3 * b, 7.2 * sh, { tone: -1 });                        // 안쪽
    mpBlob(c, cx - 0.2, Y(20.5), 3.2, 3.6 * sh, { tone: 0 });                          // 무릎
    mpSet(c, cx - 0.5, Y(20.5), 'b'); mpSet(c, cx - 0.5, Y(21.5), 'b');
    mpBlob(c, cx - 1.9, Y(28), 3.5 * b, 5.6 * sh);                                      // 종아리(비복근 바깥)
    mpBlob(c, cx + 2, Y(28.5), 2.8 * b, 5 * sh, { tone: -1 });
    mpBlob(c, cx, Y(34.5), 2.3, 2.6 * sh, { tone: -1 });                                // 발목
    // 발: 뒤꿈치 + 발등 + 발가락
    mpBlob(c, cx, Y(38.4), 4.6, 2.5 * sh);
    mpBlob(c, cx - 3.1, Y(40.4), 2.1, 1.9 * sh);
    mpBlob(c, cx + 0.2, Y(40.6), 2.5, 1.9 * sh);
    mpBlob(c, cx + 3.4, Y(40.2), 1.9, 1.8 * sh, { tone: -1 });
  }
  return c;
}
// 끝 마무리 도우미(공개): 발톱·가시·갈기·쇠붙이를 얹는다
const mpPutRows = (c, rows, x0, y0) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.') mpSet(c, x0 + i, y0 + j, ch); }));

export { mpBlob, mpLine, mpSet, mpGet, mpMk, mpRows, mpPutRows, mpProfile, mpFray, MP_STEEL };
export const MUSCLE = (() => {
  const M = {};
  const out = (c) => mpRows(c);
  // ───── 인간 ─────
  { const t = mpTorso(30, 45);
    mpLine(t, 8, 10, 13, 13, 'k'); mpLine(t, 21, 10, 16, 13, 'k'); // Y자 봉합
    for (const [x, y] of [[9, 11], [11, 12], [12, 10], [18, 12], [20, 11], [17, 10]]) mpSet(t, x, y, 'w'); // Y자 봉합 실밥
    M.human_torso = out(t);
    M.human_arm = out(mpLimb(45, 'arm'));
    M.human_leg = out(mpLimb(45, 'leg')); }
  // ───── 오크 (덩치 큼, 쇠 어깨 가시, 터진 근육) ─────
  { const t = mpTorso(30, 30, { bulk: 1.12 });
    for (const sg of [-1, 1]) { mpBlob(t, 15 + sg * 11.2, 6, 4.2, 3.4, { pal: MP_STEEL }); mpPutRows(t, sg < 0 ? ['s', 's', 's'] : ['s', 's', 's'], sg < 0 ? 5 : 24, 1); }
    mpLine(t, 6, 6, 3, 1, 's'); mpLine(t, 23, 6, 26, 1, 's');
    for (let x = 6; x < 24; x++) mpSet(t, x, 24 + (x % 2), 'O'); // 허리띠
    mpSet(t, 14, 24, 'Y'); mpSet(t, 15, 24, 'Y'); mpSet(t, 14, 25, 'y'); mpSet(t, 15, 25, 'y');
    mpLine(t, 17, 9, 21, 17, 'R'); mpLine(t, 16, 10, 20, 17, 'p'); // 큰 흉터
    M.orc_torso = out(t);
    const a = mpLimb(45, 'arm', { bulk: 1.3, pauldron: true });
    mpLine(a, 3, 2, 1, 0, 's'); mpLine(a, 4, 4, 2, 0, 's'); mpPutRows(a, ['sss', 'saa'], 1, 1);
    mpBlob(a, 7.5, 26.5, 4.6, 2.6, { pal: MP_STEEL }); // 팔 보호대
    mpPutRows(a, ['b', 'b'], 11, 23); // 팔꿈치 뼈 가시
    M.orc_arm = out(a);
    const l = mpLimb(45, 'leg', { bulk: 1.3 });
    mpBlob(l, 7.5, 21, 4.6, 3, { pal: MP_STEEL }); mpPutRows(l, ['s', 's'], 7, 17); // 무릎 보호대 + 가시
    M.orc_leg = out(l); }
  // ───── 맨티코어 (짐승: 털 가장자리, 발톱, 갈기) ─────
  { const t = mpTorso(45, 30, { bulk: 1.05, fur: true });
    // 3x2 몸통: 가슴이 넓은 사자 몸 — 갈기 관을 위에 얹는다
    const mane = [
      '...4.....4.....4.....4.....4.....4.....4.....4...',
      '..444...444...444...444...444...444...444...444..',
    ];
    for (let x = 5; x < 41; x += 7) { mpLine(t, x, 7, x + (x < 22 ? -2 : 2), 1, x < 22 ? '4' : '3'); mpLine(t, x + 1, 7, x + (x < 22 ? -1 : 3), 2, x < 22 ? '3' : '2'); }
    for (let x = 3; x < 42; x += 3) mpBlob(t, x + 1, 5, 2.2, 3, { tone: x < 22 ? 0 : -1 });
    mpFray(t, 4, 1, 8);
    M.manticore_torso = out(t);
    const a = mpLimb(45, 'arm', { bulk: 1.15 }); mpFray(a, 3, 1, 6, 36);
    for (const dx of [4, 7, 10]) { mpSet(a, dx, 44 - 4, 'k'); mpSet(a, dx, 44 - 3, 'k'); mpSet(a, dx, 44 - 2, 'k'); }
    M.manticore_arm = out(a);
    const l = mpLimb(45, 'leg', { bulk: 1.2 }); mpFray(l, 3, 1, 6, 36);
    for (const dx of [3, 6, 9, 12]) { mpSet(l, dx, 43, 'k'); mpSet(l, dx, 44, 'k'); }
    M.manticore_leg = out(l); }
  // ───── 리자드맨 (파충류: 마른 근육 + 비늘 + 뼈가시) ─────
  { const t = mpTorso(30, 45, { bulk: 0.92, vtaper: 1.3 });
    for (let y = 14; y <= 40; y++) { mpSet(t, 13, y, y % 3 ? '4' : '2'); mpSet(t, 14, y, y % 3 ? '4' : '2'); mpSet(t, 15, y, y % 3 ? '3' : '1'); mpSet(t, 16, y, y % 3 ? '3' : '1'); }
    for (const y of [8, 13, 18, 23, 28, 33, 38]) { mpPutRows(t, ['bb', '.b'], 1 + (y > 20 ? 2 : 0), y); mpPutRows(t, ['bb', 'b.'], 27 - (y > 20 ? 2 : 0), y); }
    M.lizard_torso = out(t);
    const a = mpLimb(30, 'arm', { bulk: 0.95 }); mpPutRows(a, ['bb'], 1, 8); mpPutRows(a, ['bb'], 12, 8);
    for (const dx of [4, 7, 10]) { mpSet(a, dx, 26, 'b'); mpSet(a, dx, 27, 'b'); }
    M.lizard_arm = out(a);
    const l = mpLimb(45, 'leg', { bulk: 0.95 }); mpPutRows(l, ['bb'], 1, 20); mpPutRows(l, ['bb'], 12, 20);
    for (const dx of [3, 7, 11]) { mpSet(l, dx, 42, 'b'); mpSet(l, dx, 43, 'b'); }
    M.lizard_leg = out(l); }
  // ───── 가고일 (돌로 깎은 근육: 같은 해부 구조를 각지고 갈라지게) ─────
  { const t = mpTorso(30, 45, { bulk: 1.08 });
    for (const [x, y, x2, y2] of [[9, 12, 12, 19], [20, 22, 17, 30], [6, 28, 9, 34]]) mpLine(t, x, y, x2, y2, '1');
    for (const [x, y] of [[14, 15], [15, 15], [14, 16], [15, 16], [14, 17], [15, 18]]) mpSet(t, x, y, 'g');
    mpSet(t, 14, 16, 'Z'); mpSet(t, 15, 16, 'Z');
    mpPutRows(t, ['4', '4', '3'], 2, 3); mpPutRows(t, ['4', '4', '3'], 27, 3);
    M.gargoyle_torso = out(t);
    const a = mpLimb(45, 'arm', { bulk: 1.15 });
    for (const [x, y, x2, y2] of [[5, 15, 6, 20], [9, 26, 8, 31]]) mpLine(a, x, y, x2, y2, '1');
    for (const dx of [4, 7, 10]) { mpSet(a, dx, 41, 'w'); mpSet(a, dx, 42, 'w'); mpSet(a, dx, 43, 'w'); }
    M.gargoyle_arm = out(a);
    const l = mpLimb(30, 'leg', { bulk: 1.15 });
    for (const dx of [3, 7, 11]) { mpSet(l, dx, 26, 'w'); mpSet(l, dx, 27, 'w'); }
    M.gargoyle_leg = out(l); }
  return M;
})();

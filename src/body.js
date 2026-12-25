// 신체 그리드 모델과 플레이어 스탯 계산.
// 그리드에는 머리·팔·몸통·다리 파츠를 놓고, 장기(organ)는 몸통·머리 파츠의 소켓에 넣는다.
let uidSeq = 1;

export function makePart(id, level = 1, q = 0) {
  return { uid: uidSeq++, id, level, q, rot: 0, x: null, y: null, extraTraits: [], organs: [] };
}

// 품질: 파츠가 나올 때마다 -2~+2 보정이 붙는다(폐품 -2·저열 -1·정예 +1·영웅 +2, 0은 태그 없음). 확률은 config.quality.chance.
export function rollQuality(D, enemyGrade, luck = 0) {
  const Q = D.config.quality;
  if (!Q) return 0;
  if (luck && Math.random() < luck * (D.traits.lucky?.qpct || 0) / 100) return 1; // 행운: 중첩당 확률로 고품질(+1)
  // 정예 이상 적을 잡았을 때만 확률(chance)로 +품질(정예 +1·영웅 +2·초월 +3)이 붙고, 비율(mix)은 적 등급별 표를 따른다.
  const T = Q.byEnemyGrade?.[enemyGrade];
  if (T && Math.random() < T.chance) {
    const tot = Object.values(T.mix).reduce((a, b) => a + b, 0);
    let r = Math.random() * tot;
    for (const [k, v] of Object.entries(T.mix)) { if ((r -= v) < 0) return Number(k); }
  }
  // 그 밖에는 폐품·저열만 확률로(chance의 음수 칸). 양수 품질은 위 표로만 나온다.
  let r = Math.random();
  for (const k of ['-2', '-1']) { if ((r -= Q.chance?.[k] || 0) < 0) return Number(k); }
  return 0;
}
export const qualityName = (D, q) => (q ? D.config.quality?.names?.[String(q)] || '' : '');

export const isOrgan = (D, p) => D.parts[p.id].slot === 'organ';

// 회전: rot은 0~3(시계 방향 90°씩). 예전 데이터의 true/false도 1/0으로 읽는다.
export const rotOf = (p) => (Number(p.rot) || 0) & 7; // 0~3 회전, 4~7은 좌우 반전 후 회전
// 파츠 모양: def.shape(문자열 배열, X=칸, .=빈칸)가 있으면 그 모양, 없으면 size 직사각형
const shapeCache = new Map();
export function partShape(D, id, rot) {
  const key = `${id}:${rot}`;
  if (shapeCache.has(key)) return shapeCache.get(key);
  const def = D.parts[id];
  let w, h, cells = [];
  if (def.shape) {
    h = def.shape.length; w = Math.max(...def.shape.map((r) => r.length));
    def.shape.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.' && ch !== ' ') cells.push([x, y]); }));
  } else {
    [w, h] = def.size;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push([x, y]);
  }
  // 연결점 칸: 이 칸들 중 하나가 어느 방향으로든 몸통에 닿으면 작동한다
  let at = attachOf(def, w, h);
  let ports = def.ports ? def.ports.map(([x, y]) => [x, y]) : null; // 중계 관절의 포트 칸(파츠를 받는 끝 칸)
  if (def.shape && !def.attach && at) { const ok = new Set(cells.map((c) => c.join(','))); const f = at.filter(([x, y]) => ok.has(x + ',' + y)); at = f.length ? f : [cells.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]]; } // 모양 파츠의 연결점은 실제 칸 위에
  if (rot & 4) { // 좌우 반전
    cells = cells.map(([x, y]) => [w - 1 - x, y]);
    if (at) at = at.map(([x, y]) => [w - 1 - x, y]);
    if (ports) ports = ports.map(([x, y]) => [w - 1 - x, y]);
  }
  for (let i = 0; i < (rot & 3); i++) { // 시계 방향 90°: (x,y) → (h-1-y, x)
    cells = cells.map(([x, y]) => [h - 1 - y, x]);
    if (at) at = at.map(([x, y]) => [h - 1 - y, x]);
    if (ports) ports = ports.map(([x, y]) => [h - 1 - y, x]);
    [w, h] = [h, w];
  }
  const out = { w, h, cells, bent: !!def.shape, attach: at, ports };
  shapeCache.set(key, out);
  return out;
}
// 기본 연결점 칸: 팔·다리는 위쪽 끝 칸(어깨·엉덩이), 머리는 아래 줄(목). parts.json의 attach: [x, y]로 바꿀 수 있다.
function attachOf(def, w, h) {
  if (def.slot === 'torso' || def.slot === 'organ') return null;
  if (def.attach) return [[def.attach[0], def.attach[1]]];
  if (def.slot === 'head') return Array.from({ length: w }, (_, x) => [x, h - 1]);
  return [[Math.floor((w - 1) / 2), 0]];
}

export const partCells = (D, p) => partShape(D, p.id, rotOf(p)).cells;
export function partSize(D, p) {
  const s = partShape(D, p.id, rotOf(p));
  return [s.w, s.h];
}
// 서로 다른 모양이 되는 방향만 (회전 4 × 좌우 반전 2 중 중복 제거. 직사각형은 0·1, 정사각형은 0)
export function rotations(D, p) {
  const seen = new Set(), out = [];
  for (let r = 0; r < 8; r++) {
    const s = partShape(D, p.id, r);
    const k = s.cells.map((c) => c.join(',')).sort().join(';') + `|${s.w}x${s.h}|${(s.attach || []).map((c) => c.join(',')).sort().join(';')}`;
    if (!seen.has(k)) { seen.add(k); out.push(r); }
  }
  return out;
}

// 몸통 칸(몸통 파츠 전용)을 판 가운데에 두고, 둘레 openRadius칸까지 자유 칸으로 연다.
export function createBody(D) {
  const [W, H] = D.body.size;
  const st = D.body.startingParts.find((s) => D.parts[s.id].slot === 'torso');
  const tShape = partShape(D, st.id, 0);
  const [tw, th] = [tShape.w, tShape.h];
  const r = D.body.openRadius;
  const tx = Math.floor((W - tw) / 2), ty = Math.floor((H - th) / 2);
  const cells = Array.from({ length: H }, () => Array(W).fill(null));
  for (let y = ty - r; y < ty + th + r; y++)
    for (let x = tx - r; x < tx + tw + r; x++) cells[y][x] = { zone: 'open', extra: false };
  for (const [dx, dy] of tShape.cells) cells[ty + dy][tx + dx] = { zone: 'torso', extra: false };
  // openRadius가 0이면 시작 파츠가 차지한 칸(시작 몸 모양)만 열어 둔다
  if (r === 0)
    for (const s of D.body.startingParts) {
      for (const [dx, dy] of partShape(D, s.id, Number(s.rot) || 0).cells) {
        const x = tx + s.x + dx, y = ty + s.y + dy;
        if (!cells[y][x]) cells[y][x] = { zone: 'open', extra: false };
      }
    }
  const body = { w: W, h: H, cells, parts: [], torsoAt: [tx, ty], axis: tx + tw / 2 }; // axis: 몸 중심선(머리·몸통이 이 선에 맞춰 선다)
  for (const s of D.body.startingParts) {
    const p = makePart(s.id);
    p.rot = Number(s.rot) || 0;
    for (const o of s.organs || []) p.organs.push(makePart(o));
    placePart(D, body, p, tx + s.x, ty + s.y);
  }
  return body;
}

// 몸통 교체: 몸통 칸은 살점과 상관없이 새 몸통 크기에 맞춰 늘고 준다(윗변 고정, 가로 가운데).
// 몸통에 붙어 있던 파츠는 붙어 있던 변이 움직인 만큼 같이 움직여 계속 붙어 있고,
// 옮긴 자리가 열리지 않은 칸이면 그 칸을 공짜로 연다(살점·비대화와 무관). 붙일 수 없는 파츠는 dropped로 돌려준다.
export function resizeTorso(D, body, newT, oldT) {
  const ns = partShape(D, newT.id, 0);
  let ox, oy, ow, oh;
  if (oldT) { [ow, oh] = partSize(D, oldT); ox = oldT.x; oy = oldT.y; }
  else { [ox, oy] = body.torsoAt; ow = ns.w; oh = ns.h; }
  // 몸통은 항상 몸 중심선(axis)에 맞춘다. 몸통을 여러 번 바꿔도 머리 축이 틀어지지 않게
  const axis = body.axis ?? (ox + ow / 2);
  const ax = Math.max(0, Math.min(body.w - ns.w, Math.floor(axis - ns.w / 2 + 1e-9)));
  const ay = Math.max(0, Math.min(body.h - ns.h, oy));
  const shift = { L: [ax - ox, 0], R: [ax + ns.w - (ox + ow), 0], T: [0, ay - oy], B: [0, ay + ns.h - (oy + oh)] };
  // 1) 몸통에 직접 닿은 파츠: 어느 변에 붙었는지
  const occ = occupancy(D, body);
  const direct = [], side = new Map();
  if (oldT) for (const p of body.parts) {
    if (p === oldT || isOrgan(D, p) || !onBody(body, D, p)) continue;
    const at = partShape(D, p.id, rotOf(p)).attach || [];
    let sd = null;
    for (const [cx, cy] of at) {
      for (const [k, [dx, dy]] of [['R', [-1, 0]], ['L', [1, 0]], ['B', [0, -1]], ['T', [0, 1]]])
        if (occ[p.y + cy + dy]?.[p.x + cx + dx] === oldT) { sd = k; break; }
      if (sd) break;
    }
    if (sd) { direct.push(p); side.set(p, sd); }
  }
  // 2) 그 파츠 끝에 이어진 파츠(사슬)는 부모와 같이 움직인다
  const parent = new Map(), chain = [];
  const queue = [...direct], seen = new Set([oldT, ...direct]);
  while (queue.length) {
    const p = queue.shift();
    for (const [dx, dy] of partCells(D, p))
      for (const [ox2, oy2] of DIRS) {
        const q = occ[p.y + dy + oy2]?.[p.x + dx + ox2];
        if (q && !seen.has(q) && !isOrgan(D, q) && onBody(body, D, q) && D.parts[q.id].slot !== 'torso') { seen.add(q); parent.set(q, p); chain.push(q); queue.push(q); }
      }
  }
  const movers = [...direct, ...chain];
  const from = new Map(movers.map((p) => [p, [p.x, p.y]]));
  for (const p of movers) removePart(body, p);
  // 3) 옛 몸통 칸은 자유 칸으로, 새 몸통 자리를 만든다. 그 자리에 남아 있던 파츠는 밀려난다.
  const oldCells = oldT ? partCells(D, oldT).map(([dx, dy]) => [oldT.x + dx, oldT.y + dy]) : [];
  const fp0 = new Set(ns.cells.map(([dx, dy]) => `${ax + dx},${ay + dy}`));
  if (oldT) {
    for (const [dx, dy] of partCells(D, oldT)) {
      const cx = oldT.x + dx, cy = oldT.y + dy, c = body.cells[cy][cx];
      if (!c) continue;
      if (c.debt && !fp0.has(`${cx},${cy}`)) body.cells[cy][cx] = null; // 아직 값을 치르지 않은 칸은 새 몸통이 안 쓰면 사라진다
      else c.zone = 'open';
    }
    removePart(body, oldT);
  }
  const opened0 = [];
  const foot = new Set(ns.cells.map(([dx, dy]) => `${ax + dx},${ay + dy}`));
  const dropped = body.parts.filter((p) => partCells(D, p).some(([dx, dy]) => foot.has(`${p.x + dx},${p.y + dy}`)));
  for (const p of dropped) removePart(body, p);
  for (const [dx, dy] of ns.cells) {
    if (!body.cells[ay + dy][ax + dx]) opened0.push([ax + dx, ay + dy]); // 몸통이 새로 차지한 칸도 늘어난 칸
    body.cells[ay + dy][ax + dx] = { zone: 'torso', extra: false };
  }
  newT.rot = 0;
  placePart(D, body, newT, ax, ay);
  body.torsoAt = [ax, ay];
  // 4) 파츠를 다시 붙인다: 변이 움직인 만큼 → 안 되면 변을 따라 1~3칸 밀어 본다
  const opened = opened0;
  const put = (p, x, y, needTouch) => {
    if (!placePart(D, body, p, x, y)) return false;
    if (partCells(D, p).some(([dx, dy]) => body.cells[y + dy][x + dx]?.zone === 'torso')) { removePart(body, p); return false; }
    if (needTouch && !attachTouches(D, p, occupancy(D, body))) { removePart(body, p); return false; }
    for (const [dx, dy] of partCells(D, p)) if (!body.cells[y + dy][x + dx]) { body.cells[y + dy][x + dx] = { zone: 'open', extra: true }; opened.push([x + dx, y + dy]); }
    return true;
  };
  const moved = new Map();
  for (const p of direct) {
    const [sx, sy] = shift[side.get(p)];
    const [fx, fy] = from.get(p);
    const along = side.get(p) === 'L' || side.get(p) === 'R' ? [0, 1] : [1, 0];
    let ok = false;
    for (const k of [0, -1, 1, -2, 2, -3, 3]) {
      const mx = sx + along[0] * k, my = sy + along[1] * k;
      if (put(p, fx + mx, fy + my, true)) { moved.set(p, [mx, my]); ok = true; break; }
    }
    if (!ok) dropped.push(p);
  }
  for (const p of chain) {
    const m = moved.get(parent.get(p));
    const [fx, fy] = from.get(p);
    if (m && put(p, fx + m[0], fy + m[1], false)) moved.set(p, m);
    else dropped.push(p);
  }
  // 옛 몸통 자리·파츠가 비운 칸은 닫지 않고 열린 칸으로 남긴다
  if (oldT) {
    const occ2 = occupancy(D, body);
    const vacated = movers.filter((p) => p.x !== null && from.has(p)).flatMap((p) => partCells(D, p).map(([dx, dy]) => [from.get(p)[0] + dx, from.get(p)[1] + dy]));
    for (const [x, y] of [...oldCells, ...vacated]) {
      const c = body.cells[y]?.[x];
      if (c?.zone === 'open' && !c.extra && !occ2[y][x]) c.extra = true; // 비운 칸도 닫지 않고 몸으로 남긴다(작은 몸통으로 바꿔도 아래 칸이 남아, 다시 큰 몸통으로 바꿀 때 살점이 덜 든다)
    }
  }
  for (const p of dropped) { p.x = null; p.y = null; }
  return { x: ax, y: ay, cells: ns.cells, dropped, opened, moved };
}
// 미리보기: 판을 복사해서 결과만 계산한다(드롭될 파츠 uid, 새로 열릴 칸, 옮겨질 파츠 자리)
export function torsoPlan(D, body, newT, oldT) {
  const c = structuredClone({ body, newT });
  const old = oldT ? c.body.parts.find((p) => p.uid === oldT.uid) : null;
  const r = resizeTorso(D, c.body, c.newT, old);
  return {
    x: r.x, y: r.y, cells: r.cells, opened: r.opened,
    dropped: new Set(r.dropped.map((p) => p.uid)),
    moves: c.body.parts.filter((p) => r.moved.has(p)).map((p) => ({ uid: p.uid, id: p.id, rot: p.rot, x: p.x, y: p.y })),
  };
}
export function replaceTorso(D, body, newT, oldT) {
  return resizeTorso(D, body, newT, oldT).dropped;
}

// 파츠가 몸 위(열린 칸·몸통 칸)에만 있는지. 열리지 않은 칸에 걸친 파츠는 임시로 둔 것(작동 안 함, 확정 때 사라짐)
export function onBody(body, D, p) {
  if (p.x === null) return false;
  return partCells(D, p).every(([dx, dy]) => body.cells[p.y + dy]?.[p.x + dx]);
}
// 몸의 중심 몸통: 몸통 칸 위에 있는 몸통 파츠
export function mainTorso(D, body) {
  return body.parts.find((p) => D.parts[p.id].slot === 'torso' && body.cells[p.y]?.[p.x]?.zone === 'torso') || null;
}

// 파츠가 놓일 칸 종류: 몸통 파츠는 몸통 칸, 나머지는 자유 칸
export const zoneFor = (D, p) => (D.parts[p.id].slot === 'torso' ? 'torso' : 'open');

// 화면에 그릴 범위: 칸이 있는 곳의 경계 상자 (+확장 후보를 보일 때 한 칸 여유)
export function bounds(body, pad = 0, parts = null) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  body.cells.forEach((row, y) => row.forEach((c, x) => {
    if (c) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }));
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(body.w - 1, x1 + pad); y1 = Math.min(body.h - 1, y1 + pad);
  // 판 밖(열리지 않은 칸)에 임시로 둔 파츠도 보이게
  if (parts) for (const p of body.parts) {
    if (p.x === null) continue;
    const [w, h] = parts(p);
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + w - 1); y1 = Math.max(y1, p.y + h - 1);
  }
  return { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

const DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]]; // 위, 아래, 왼쪽, 오른쪽 (확장 시 부위 결정 우선순위)

// 살점으로 이어 붙일 수 있는 빈 칸(열린 칸에 붙어 있는 칸)이면 'open', 아니면 null
export function expansionZone(body, x, y) {
  if (x < 0 || y < 0 || x >= body.w || y >= body.h || body.cells[y][x]) return null;
  for (const [dx, dy] of DIRS) if (body.cells[y + dy]?.[x + dx]) return 'open';
  return null;
}

export function expand(body, x, y) {
  const zone = expansionZone(body, x, y);
  if (!zone) return null;
  body.cells[y][x] = { zone, extra: true };
  return zone;
}

export function occupancy(D, body, ignoreUid = null) {
  const occ = Array.from({ length: body.h }, () => Array(body.w).fill(null));
  for (const p of body.parts) {
    if (p.uid === ignoreUid) continue;
    for (const [dx, dy] of partCells(D, p)) occ[p.y + dy][p.x + dx] = p;
  }
  return occ;
}


export function canPlace(D, body, p, x, y, occ0 = null) {
  // 열리지 않은 칸(빈 바닥)에는 무엇이든 임시로 둘 수 있다. 몸통 칸은 몸통 파츠만, 열린 칸은 몸통 파츠 말고 다.
  const torso = D.parts[p.id].slot === 'torso';
  const occ = occ0 || occupancy(D, body, p.uid);
  for (const [dx, dy] of partCells(D, p)) {
    const cx = x + dx, cy = y + dy;
    if (cy < 0 || cy >= body.h || cx < 0 || cx >= body.w) return false;
    if (occ[cy][cx]) return false;
    const c = body.cells[cy][cx];
    if (!c) continue;
    if (c.zone === 'torso' ? !torso : (torso && c.zone !== 'open')) return false; // 몸통 파츠도 머리처럼 열린 칸으로 옮길 수 있다(몸통 칸 위로 돌아와야 작동·진행)
  }
  return true;
}

export function placePart(D, body, p, x, y) {
  if (!canPlace(D, body, p, x, y)) return false;
  p.x = x; p.y = y;
  if (!body.parts.includes(p)) body.parts.push(p);
  return true;
}

export function removePart(body, p) {
  body.parts = body.parts.filter((q) => q !== p);
  p.x = null; p.y = null;
}

export function extraCells(body) {
  let n = 0;
  for (const row of body.cells) for (const c of row) if (c && c.extra) n++;
  return n;
}

// 비대화: 몸에 장착해 작동 중인 파츠(몸통·장기 제외)가 차지한 칸 수가 기준(baseCells)을 넘은 만큼.
// 넘은 칸 cellsPerStack개마다 1단계. 살점으로 늘린 칸 수와는 상관없다.
// 강화로 줄어드는 계산 칸: 파츠 레벨이 levelCellCut(3·5·7)에 닿을 때마다 1칸씩, 파츠당 최대 levelCellCutMax칸, 최소 1칸 (12/16)
export function countedCells(D, p) {
  const o = D.config.overgrowth || {}, n = partCells(D, p).length;
  const cut = Math.min(o.levelCellCutMax ?? 3, (o.levelCellCut || []).filter((lv) => (p.level || 1) >= lv).length);
  return Math.max(1, n - cut);
}
export function equippedCells(D, body) {
  let n = 0;
  for (const p of connectedSet(D, body)) {
    const slot = D.parts[p.id].slot;
    if (slot !== 'organ' && slot !== 'joint') n += countedCells(D, p); // 비대화·소형화 기준: 장기를 뺀 모든 파츠(몸통 포함)
  }
  return n;
}
// 비대화 n단계의 누적 효과 {agi, spi, taken}: stepTable은 단계별 증분이고 총 효과는 합. 표 밖 단계는 마지막 증분에 stepExtra를 단계마다 더해 간다.
export function overgrowthIncrement(D, k) { // k단계(1부터)에서 새로 더해지는 값
  const o = D.config.overgrowth, T = o.stepTable || [], X = o.stepExtra || { agi: 0, spi: 0, taken: 0 };
  if (k <= T.length) return T[k - 1];
  const l = T[T.length - 1], m = k - T.length;
  return { agi: l.agi + X.agi * m, spi: l.spi + X.spi * m, taken: l.taken + X.taken * m };
}
export function overgrowthEffect(D, n) {
  const t = { agi: 0, spi: 0, taken: 0 };
  for (let k = 1; k <= n; k++) { const d = overgrowthIncrement(D, k); t.agi += d.agi; t.spi += d.spi; t.taken += d.taken; }
  return t;
}
// 구조적 결함: 작동 중인 그리드 파츠(장기 제외) 개수가 structFlaw.max를 넘은 만큼 단계가 쌓여 내구·정신이 깎인다.
export function gridPartCount(D, body) {
  let n = 0;
  for (const p of connectedSet(D, body)) if (D.parts[p.id].slot !== 'organ' && D.parts[p.id].slot !== 'joint') n++;
  return n;
}
export function structFlawEffect(D, n) {
  const F = D.config.structFlaw, t = { dur: 0, spi: 0 };
  if (!F) return t;
  const T = F.stepTable || [], X = F.stepExtra || { dur: 0, spi: 0 };
  for (let k = 1; k <= n; k++) {
    const d = k <= T.length ? T[k - 1] : { dur: T[T.length - 1].dur + X.dur * (k - T.length), spi: T[T.length - 1].spi + X.spi * (k - T.length) };
    t.dur += d.dur; t.spi += d.spi;
  }
  return t;
}
// 비대화 기준 칸(종족별). 12/16: 강화 보너스는 기준이 아니라 파츠가 차지하는 칸 수를 줄이는 쪽(cellsOf)으로 옮김
export function overgrowthBase(D, body) {
  const o = D.config.overgrowth, tr = mainTorso(D, body);
  let base = (tr && o.raceBaseCells?.[D.parts[tr.id].race]) || (o.baseCells ?? 30); // 거인 종족(드래곤·타이탄·세계수)은 기준 칸이 따로 있다
  for (const p of connectedSet(D, body)) {
    const slot = D.parts[p.id].slot;
    if (slot === 'organ' || slot === 'joint') continue;
  }
  return base;
}
export function overgrowthStacks(D, body) {
  const o = D.config.overgrowth, base = overgrowthBase(D, body);
  return Math.ceil(Math.max(0, equippedCells(D, body) - base) / o.cellsPerStack); // 기준 초과 1~3칸 → 1단계, 4~6칸 → 2단계
}
// 소형화: 장기를 뺀 칸 합이 smallBonus.below 미만이면 모자란 칸마다 민첩·회피 보너스
// 소형화 n단계의 누적 효과 {agi, eva}
export function smallEffect(D, n) {
  const o = D.config.smallBonus || {}, T = o.stepTable || [], X = o.stepExtra || { agi: 0, eva: 0 };
  if (n <= 0 || !T.length) return { agi: 0, eva: 0 };
  if (n <= T.length) return { ...T[n - 1] };
  const l = T[T.length - 1], m = n - T.length;
  return { agi: l.agi + X.agi * m, eva: l.eva + X.eva * m };
}
export const smallStacks = (D, def) => Math.min(D.config.smallBonus?.maxStacks ?? 99, Math.ceil(def / (D.config.smallBonus?.stepCells || 3))); // 기준 미달 1~3칸 → 1단계, 4~6칸 → 2단계
export function smallDeficit(D, body) {
  const s = D.config.smallBonus;
  return s ? Math.max(0, s.below - equippedCells(D, body)) : 0;
}

export function socketCount(D, body, p) {
  return D.parts[p.id].sockets?.count || 0;
}
// 장기가 차지하는 소켓 칸 수(기본 1, 큰 장기는 parts.json의 slots)
export const organSlots = (D, o) => D.parts[o.id]?.slots || 1;
export const socketUsed = (D, host) => host.organs.reduce((n, o) => n + organSlots(D, o), 0);
export const socketFree = (D, body, host) => socketCount(D, body, host) - socketUsed(D, host);

// 작동하는 파츠: 몸통 파츠와, 연결점(어깨·엉덩이·목 등)이 몸통 파츠에 닿은 파츠.
export function connectedSet(D, body) {
  const occ = occupancy(D, body);
  const seen = new Set();
  const t = mainTorso(D, body);
  if (!t) return seen;
  seen.add(t);
  for (const p of body.parts) {
    if (p === t || isOrgan(D, p) || !onBody(body, D, p)) continue;
    if (attachTouches(D, p, occ, t)) seen.add(p);
  }
  // 중계 관절: 몸통에 닿은 관절의 포트 칸에 연결점이 닿은 파츠도 작동한다(한 단계만, 관절끼리는 이어지지 않는다)
  const joints = [...seen].filter((p) => isJoint(D, p));
  if (joints.length) for (const p of body.parts) {
    if (seen.has(p) || isOrgan(D, p) || isJoint(D, p) || !onBody(body, D, p)) continue;
    if (touchesPort(D, p, occ, joints)) seen.add(p);
  }
  return seen;
}
export const isJoint = (D, p) => D.parts[p.id].slot === 'joint';
// 연결점 칸이 관절의 포트 칸에 변으로 닿으면 true
export function touchesPort(D, p, occ, joints) {
  const at = partShape(D, p.id, rotOf(p)).attach;
  if (!at || p.x === null) return false;
  for (const j of joints) {
    const ports = partShape(D, j.id, rotOf(j)).ports || [];
    for (const [ax, ay] of at)
      for (const [ox, oy] of DIRS) {
        const nx = p.x + ax + ox, ny = p.y + ay + oy;
        if (ports.some(([qx, qy]) => j.x + qx === nx && j.y + qy === ny)) return true;
      }
  }
  return false;
}
// 연결점 칸 중 하나라도 상하좌우로 몸통 파츠에 닿으면 true (방향 무관)
export function attachTouches(D, p, occ, torso = null) {
  const at = partShape(D, p.id, rotOf(p)).attach;
  if (!at || p.x === null) return false;
  for (const [ax, ay] of at)
    for (const [ox, oy] of DIRS) {
      const q = occ[p.y + ay + oy]?.[p.x + ax + ox];
      if (q && (torso ? q === torso : D.parts[q.id].slot === 'torso')) return true;
    }
  return false;
}

// 몸에 붙어 있는 파츠: 몸통에서 변으로 이어진 사슬 전부(작동 여부와 별개). 확정 때 이 밖의 파츠만 사라진다.
export function attachedSet(D, body) {
  const occ = occupancy(D, body);
  const seen = new Set();
  const t = mainTorso(D, body);
  const queue = t ? [t] : [];
  queue.forEach((p) => seen.add(p));
  while (queue.length) {
    const p = queue.shift();
    for (const [dx, dy] of partCells(D, p))
      for (const [ox, oy] of DIRS) {
        const q = occ[p.y + dy + oy]?.[p.x + dx + ox];
        if (q && !seen.has(q) && !isOrgan(D, q) && D.parts[q.id].slot !== 'torso' && onBody(body, D, q)) { seen.add(q); queue.push(q); }
      }
  }
  return seen;
}

export function socketType(D, p) { return D.parts[p.id].sockets?.type || null; }

// 자동 특성: config.autoTraits 규칙(부위·칸 수)에 맞는 특성 목록
const autoCache = new WeakMap();
export function autoTraitsOf(D, id) {
  let m = autoCache.get(D);
  if (!m) autoCache.set(D, (m = {}));
  if (m[id]) return m[id];
  const def = D.parts[id], n = partShape(D, id, 0).cells.length, out = [];
  for (const r of D.config.autoTraits || []) {
    if (!r.slots.includes(def.slot)) continue;
    if (r.minCells != null && n < r.minCells) continue;
    if (r.maxCells != null && n > r.maxCells) continue;
    out.push(r.trait);
  }
  return (m[id] = out);
}
export const defTraits = (D, id) => [...D.parts[id].traits, ...autoTraitsOf(D, id)];
// 스킬에 귀속되는 특성(그 파츠와 소켓 장기의 스킬에만 적용)
export const SKILL_TRAITS = ['lifesteal', 'venom', 'bleed', 'stun', 'sure', 'pierce', 'spellpierce', 'ignite', 'drench', 'fear'];
export function partTraits(D, p) {
  return [...defTraits(D, p.id), ...p.extraTraits];
}

export function deriveCombat(D, stats, enemy = false) {
  const d = D.config.derive;
  return {
    // 플레이어: 기본 체력(hpBase) + 건강 × hpPerVit. 적은 예전 방식(건강 × enemyHpPerVit)을 유지해 적 난이도를 그대로 둔다.
    maxHp: Math.max(1, Math.round(enemy ? stats.vit * (d.enemyHpPerVit ?? 10) : (d.hpBase ?? 0) + stats.vit * d.hpPerVit)),
    atk: Math.max(1, stats.str * d.atkPerStr),
    dex: Math.max(1, stats.agi * (d.dexPerAgi ?? 2)),
    matk: Math.max(1, stats.int * d.matkPerInt),
    def: Math.max(0, stats.dur * d.defPerDur),
    mdef: Math.max(0, stats.spi * d.mdefPerSpi),
    eva: Math.min(d.evaCap, Math.max(0, stats.agi * d.evaPerAgi)),
    speed: Math.max(0.2, 1 + stats.agi * d.speedPerAgi),
    acc: (stats.agi - (d.accRefAgi ?? 4)) * (d.accPerAgi ?? 2), // 명중 보정: 민첩 기준 위/아래
  };
}

// 그리드 파츠 + 그 소켓에 든 장기 전부
// 파츠 손상: 내구 칸(dmg 0~maxDur). 칸마다 능력치·스킬이 일정 비율 줄고, maxDur칸이면 파손 = 기능 정지. (옛 저장의 hurt=true는 1칸으로 본다)
export const dmgOf = (p) => (p?.dmg ?? (p?.hurt ? 1 : 0));
export const isBroken = (D, p) => dmgOf(p) >= (D.config.partDamage?.maxDur ?? 3);
export function activeParts(D, body) { return equippedAll(D, body).filter((p) => !isBroken(D, p)); }
export function equippedAll(D, body) {
  const live = connectedSet(D, body);
  return body.parts.filter((p) => live.has(p)).flatMap((p) => [p, ...p.organs]);
}

// 파츠 등급 배수: 떨어뜨리는 적의 랭크·등급(parts.json의 rank·grade)
export function gradeMult(D, def) {
  const G = D.config.grades;
  if (!G) return 1;
  return (G.partRankMult?.[def.rank || 'D'] ?? 1) * (G.partMult?.[def.grade || 'normal'] ?? 1);
}
// 단련 단계별 스킬 쿨타임 감소(누적): config.levelSkillCd = [[레벨, 감소율], ...]
export function skillCdMult(D, level) {
  let m = 1;
  for (const [lv, r] of D.config.levelSkillCd || []) if ((level || 1) >= lv) m *= 1 - r;
  return m;
}
// 레벨을 반영한 파츠 하나의 스탯: 양수 스탯마다 레벨당 +levelFlatBonus, 거기에 비율 보너스(levelStatBonus)
export function partStats(D, p) {
  const cfg = D.config, def = D.parts[p.id], up = (p.level || 1) - 1;
  const out = {};
  const gm = gradeMult(D, def);
  // 강화: 레벨이 오를 때마다 그 파츠의 양수 스탯 중 하나(파츠마다 정해진 무작위)에 +levelFlatBonus(0.5)
  const pos = Object.keys(def.stats).filter((k) => def.stats[k] > 0).sort(), add = {};
  const seed = String(p.uid ?? p.id);
  for (let i = 1; i <= up && pos.length; i++) { let h = 2166136261; for (const ch of `${seed}:${i}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; const k = pos[h % pos.length]; add[k] = (add[k] || 0) + (cfg.levelFlatBonus ?? 0.5); }
  const hurt = Math.max(0, 1 - (cfg.partDamage?.statLossPerStep ?? 0) * dmgOf(p)); // 손상 칸마다 양수 스탯이 줄어든다
  for (const [k, v] of Object.entries(def.stats)) {
    out[k] = v > 0 ? (Math.round(v * gm * (1 + (cfg.levelStatBonus || 0) * up)) + (add[k] || 0)) * hurt : v;
  }
  const sb = sizeBonus(D, p.id);
  if (sb.stat) out[sb.stat] += sb.amount;
  if (p.q) { // 품질 보정은 그 파츠의 주 스탯(가장 높은 양수 스탯, 없으면 가장 높은 스탯)에 더한다
    const keys = Object.keys(def.stats);
    if (keys.length) { const main = keys.reduce((a, k) => (def.stats[k] > def.stats[a] ? k : a)); out[main] += p.q; }
  }
  return out;
}

// 크기: 칸을 많이 차지하는 파츠일수록 주 스탯(가장 높은 양수 스탯)이 오르고,
// heavyFrom칸 이상이면 넘친 칸마다 주 스탯 +heavyStatPerCell, 받는 피해는 heavyBands 구간 표(heavyTaken). 장기는 제외.
// 큰 파츠 받는 피해: 칸 수가 구간(heavyBands: [시작 칸, 피해])에 들면 그 값, 마지막 구간(12칸)을 넘으면 칸당 heavyBeyond씩 추가.
// 머리(headHeavyFrom)·몸통(torsoHeavyFrom)은 그 칸 수를 표의 첫 구간(4칸)으로 보고 같은 표를 쓴다.
function heavyTaken(S, cells) {
  const B = S.heavyBands || [];
  let t = 0;
  for (const [from, v] of B) if (cells >= from) t = v;
  if (B.length && cells > 12) t += (S.heavyBeyond || 0) * (cells - 12);
  return t;
}
export function sizeBonus(D, id) {
  const def = D.parts[id], S = D.config.sizeBonus;
  const none = { cells: 1, stat: null, amount: 0, heavy: 0, speedMult: 1, evaSub: 0, dmg: 0, taken: 0 };
  if (!S || def.slot === 'organ' || def.slot === 'joint') return none; // 중계 관절은 크기 보너스·무게 없음
  const bodySlot = def.slot === 'torso' || def.slot === 'head'; // 몸통·머리는 크기 보너스 없이 크기 페널티만
  const from = def.slot === 'torso' ? (S.torsoHeavyFrom ?? 6) : def.slot === 'head' ? (S.headHeavyFrom ?? 4) : S.heavyFrom;
  const cells = partShape(D, id, 0).cells.length;
  const pos = Object.entries(def.stats).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const heavy = Math.max(0, cells - from + 1);
  const amount = pos.length && !bodySlot ? Math.floor((cells - 1) * S.statPerCell + heavy * (S.heavyStatPerCell || 0) + 1e-9) : 0;
  return {
    cells, stat: amount ? pos[0][0] : null, amount,
    heavy, speedMult: (1 - (S.heavySpeedPerCell || 0)) ** heavy, evaSub: (S.heavyEvaPerCell || 0) * heavy, dmg: (S.heavyDmgPerCell || 0) * heavy, taken: heavyTaken(S, cells - from + S.heavyFrom),
  };
}

// 체형: 팔·다리 개수가 기준과 다르면 한 개당 효과를 쌓는다.
// 팔이 많으면 스킬(공격 횟수)이 늘지만 굼뜨고 방어가 얇아지고, 다리가 많으면 빠르고 잘 피하지만 한 방이 약해진다.
// 페널티는 그대로 쌓이고, 이득(1보다 큰 배수, 회피 가산)은 같은 부위를 더 붙일수록 diminish만큼씩 줄어든다.
// mobile = 다리+날개+꼬리 수. 하나라도 있으면 '다리 부족' 페널티는 없다(다리가 기준보다 많을 때의 이득만 다리 수로 센다).
// 체형 기준: 몸통 종족의 시작 몸이 가진 팔·다리 수(몸통에 balanceBase가 있으면 그쪽이 우선)
const baseMemo = new WeakMap();
export function raceBase(D, race) {
  if (!race) return null;
  let m = baseMemo.get(D);
  if (!m) baseMemo.set(D, (m = {}));
  if (!m[race]) {
    const b = createRaceBody(D, race);
    const n = (slot) => b.parts.filter((p) => D.parts[p.id].slot === slot).length;
    m[race] = { arms: n('arm'), legs: n('leg') };
  }
  return m[race];
}
// (팔·다리 개수 체형 규칙은 없앴다. 다리·날개·꼬리가 하나도 없으면 '이동불가' 특성이 자동으로 붙는다.)
export function bodyBalance(D, arms, legs, base = null, relief = 0, mobile = legs) {
  return { evaMult: 1, evaAdd: 0, speedMult: 1, powerMult: 1, defMult: 1, baseArms: arms, baseLegs: legs, relief: 0 };
}

export function raceCounts(D, body) {
  const n = {};
  for (const p of equippedAll(D, body)) { const r = D.parts[p.id].race; n[r] = (n[r] || 0) + 1; }
  return n;
}
// 종족별 단계 목록과 켜짐 여부
export function raceBonuses(D, counts) {
  const out = [];
  for (const [race, tiers] of Object.entries(D.config.raceBonus || {})) {
    if (!Array.isArray(tiers)) continue;
    const n = counts[race] || 0;
    for (const t of tiers) {
      const over = !!t.inst && tiers.some((x) => x.inst && x.at > t.at && n >= x.at); // 본능은 높은 단계가 낮은 단계를 대신한다(더하지 않음)
      out.push({ race, ...t, count: n, on: n >= t.at && !over, over });
    }
  }
  return out;
}

// 층별 배치 벌(config.layoutRule): 이 배치에서 kind 벌에 걸리는 파츠 집합. 작동 중인 파츠만 보고, 몸통·확장 마디는 걸리지 않는다(다른 파츠를 가려 주기는 한다).
export function layoutHits(D, body, kind) {
  const hit = new Set();
  if (!kind || !D.config.layoutRule?.kinds?.[kind]) return hit;
  const live = connectedSet(D, body), grid = Array.from({ length: body.h }, () => Array(body.w).fill(null));
  for (const p of live) for (const [dx, dy] of partCells(D, p)) grid[p.y + dy][p.x + dx] = p;
  const slot = (p) => D.parts[p.id].slot, free = (p) => slot(p) !== 'torso' && slot(p) !== 'joint';
  if (kind === 'same' || kind === 'diff') {
    for (let y = 0; y < body.h; y++) for (let x = 0; x < body.w; x++) {
      const p = grid[y][x];
      if (!p || !free(p)) continue;
      for (const [dx, dy] of DIRS) {
        const q = grid[y + dy]?.[x + dx];
        if (q && q !== p && free(q) && (slot(p) === slot(q)) === (kind === 'same')) { hit.add(p); break; }
      }
    }
    return hit;
  }
  const vertical = kind === 'up' || kind === 'down', back = kind === 'down' || kind === 'right';
  const lines = vertical ? body.w : body.h, len = vertical ? body.h : body.w;
  for (let i = 0; i < lines; i++) for (let k = 0; k < len; k++) {
    const j = back ? len - 1 - k : k, p = vertical ? grid[j][i] : grid[i][j];
    if (!p) continue;
    if (free(p)) hit.add(p);
    break;
  }
  return hit;
}

// 배치 벌에 걸리면 실제로 손해를 보는 파츠인가(스킬이나 꼬리 추가타가 있는 파츠)
export const layoutHurts = (D, p) => !!D.parts[p.id].skill || partTraits(D, p).includes('tailstrike');

// 플레이어 전투 프로필: 1차 스탯, 파생 수치, 특성 중첩, 스킬 목록
export function computePlayer(D, body, opts = {}) {
  const cfg = D.config;
  const stats = { ...cfg.statBase };
  const traits = {};
  const skills = [];
  const tails = [], cutters = [];
  let hasLegs = false, arms = 0, legs = 0, mobile = 0;
  const layHit = layoutHits(D, body, opts.layout), layMult = (p) => (layHit.has(p) ? 1 - cfg.layoutRule.powerLoss : 1); // 층별 배치 벌에 걸린 파츠는 스킬 위력이 준다
  for (const p of activeParts(D, body)) {
    const def = D.parts[p.id];
    for (const [k, v] of Object.entries(partStats(D, p))) stats[k] += v;
    for (const t of partTraits(D, p)) if (!SKILL_TRAITS.includes(t) && t !== 'tailstrike' && t !== 'tailcut' && !(t === 'tenacity' && dmgOf(p) > 0)) traits[t] = (traits[t] || 0) + 1; // 손상된 파츠의 불굴은 수리 전까지 못 쓴다 // 흡혈·독은 파츠 귀속(스킬별)
    if (def.slot === 'leg') { hasLegs = true; legs++; }
    if (def.slot === 'leg' || def.slot === 'wing' || def.slot === 'tail') { hasLegs = true; mobile++; } // 다리·날개·꼬리 중 하나라도 있으면 이동 부위가 있는 것
    if (def.slot === 'arm') arms++;
    if (cfg.tail && !isBroken(D, p)) { // 꼬리 트레잇(꼬리치기·꼬리자르기)은 그 파츠 단위로 동작 — 전역 중첩에 넣지 않는다
      const pt = partTraits(D, p), st = partStats(D, p);
      if (pt.includes('tailstrike')) tails.push({ uid: p.uid, name: def.name, power: Object.values(st).reduce((a, v) => a + v, 0) * cfg.tail.statRatio * layMult(p) }); // 추가타 위력 = 그 꼬리 능력치 합 × 비율
      if (pt.includes('tailcut')) cutters.push({ uid: p.uid, name: def.name });
    }
    if (def.skill) {
      const power = def.skill.power * (1 + cfg.levelSkillBonus * (p.level - 1)) * (cfg.gradeSkillPow?.[def.grade || 'normal'] ?? 1) * Math.max(0, 1 - (cfg.partDamage?.skillLossPerStep ?? 0) * dmgOf(p)) * layMult(p);
      skills.push({ ...def.skill, power, cd: def.skill.cd * skillCdMult(D, p.level), partUid: p.uid, level: p.level, fromArm: def.slot === 'arm', fromTail: def.slot === 'tail' });
    }
  }
  // 흡혈·독: 그 파츠(와 소켓 장기)의 스킬에만 적용
  for (const host of body.parts.filter((h) => connectedSet(D, body).has(h))) {
    const sk = skills.find((x) => x.partUid === host.uid); if (!sk) continue;
    const bound = {};
    for (const q of [host, ...host.organs].filter((x) => !isBroken(D, x))) for (const t of partTraits(D, q)) if (SKILL_TRAITS.includes(t)) bound[t] = (bound[t] || 0) + 1;
    sk.bound = bound;
  }
  { // 몸통 장기(스킬이 없는 몸통 안쪽)의 관통·마력 관통은 모든 스킬에 적용
    const gl = {};
    for (const host of body.parts.filter((h) => connectedSet(D, body).has(h))) for (const q of host.organs.filter((x) => !isBroken(D, x) && D.parts[x.id].socket === 'torso')) for (const t of partTraits(D, q)) if (t === 'pierce' || t === 'spellpierce') gl[t] = (gl[t] || 0) + 1;
    if (Object.keys(gl).length) for (const sk of skills) { sk.bound = { ...(sk.bound || {}) }; for (const [t, n] of Object.entries(gl)) sk.bound[t] = (sk.bound[t] || 0) + n; }
  }
  const NP = !!(opts.noPenalties || opts.noOvergrowth); // 적: 플레이어 전용 패널티(비대화·손꼬임·구조 결함·큰 파츠·이동불가)를 받지 않는다
  const FREE = !!cfg.noSizePenalty; // 12/26 재설계: 비대화·구조적 결함·손꼬임·큰 파츠 벌을 모두 쓰지 않는다
  const og = NP || FREE ? 0 : overgrowthStacks(D, body);
  const IN = cfg.instability && !NP ? cfg.instability : null; // 12/25 불안정(칸+팔)이 켜져 있으면 비대화·구조적 결함·손꼬임·큰 파츠 페널티는 불안정 하나로 합쳐진다
  const ogE = IN ? { agi: 0, spi: 0, taken: 0 } : overgrowthEffect(D, og);
  const smallDef = smallDeficit(D, body), SB = cfg.smallBonus || {}, OG = cfg.overgrowth;
  const smE = smallEffect(D, smallStacks(D, smallDef));
  stats.agi += smE.agi - ogE.agi; // 소형화 +민첩, 비대화 -민첩
  const flawN = NP || IN || FREE ? 0 : Math.max(0, gridPartCount(D, body) - (cfg.structFlaw?.max ?? 99)), flawE = structFlawEffect(D, flawN);
  stats.dur -= flawE.dur;
  stats.spi -= ogE.spi + flawE.spi; // 비대화 단계마다 정신 감소
  if (traits.might && D.traits.might) stats.str = Math.round(stats.str * (1 + (traits.might * D.traits.might.pct) / 100)); // 괴력: 힘을 배율로 올린다
  const BLC = opts.bloodline && cfg.bloodlines?.[opts.bloodline]; // 혈통(플레이어 전용): 시작 종족의 특수 규칙
  if (BLC) {
    if (BLC.frenzy) traits.frenzy = (traits.frenzy || 0) + BLC.frenzy;
    if (BLC.tenacity) traits.tenacity = (traits.tenacity || 0) + BLC.tenacity;
    for (const [t, n] of Object.entries(BLC.traits || {})) traits[t] = (traits[t] || 0) + n; // 혈통이 기본으로 주는 특성
    if (BLC.durMult) stats.dur *= BLC.durMult;
  }
  const c = deriveCombat(D, stats);
  if (BLC?.hpMult) c.maxHp = Math.max(1, Math.round(c.maxHp * BLC.hpMult)); // 혈통: 최대 체력 배수
  c.eva = Math.min(cfg.derive.evaCap, c.eva + smE.eva);
  const torsoDef = activeParts(D, body).map((p) => D.parts[p.id]).find((d) => d.slot === 'torso');
  // 특수 파츠 효과(날개·꼬리 등의 mods). 꼬리의 균형(penaltyRelief)은 가장 큰 것 하나만
  const mods = activeParts(D, body).flatMap((p) => [D.parts[p.id].mods, ...partTraits(D, p).map((t) => D.traits[t]?.mods)]).filter(Boolean); // 특수 효과는 특성의 mods(옛 파츠 mods도 호환)
  const relief = Math.max(0, ...mods.map((m) => m.penaltyRelief || 0));
  const balance = bodyBalance(D, arms, legs, torsoDef?.balanceBase || raceBase(D, torsoDef?.race), relief, mobile);
  const before = { def: c.def, eva: c.eva, speed: c.speed };
  c.eva = Math.min(D.config.derive.evaCap, Math.max(0, c.eva * balance.evaMult + balance.evaAdd));
  c.speed *= balance.speedMult;
  if (traits.frenzy && D.traits.frenzy) c.eva = Math.max(0, c.eva - traits.frenzy * (D.traits.frenzy.evaLoss || 0)); // 광란: 회피 감소(화면에 표시되는 회피에 반영)
  c.def = Math.round(c.def * balance.defMult);
  // 큰 파츠의 무게 페널티
  let heavySpeed = 1, heavyEva = 0, heavyDmg = 0, heavyTaken = 0;
  for (const p of activeParts(D, body)) { const sb = sizeBonus(D, p.id); heavySpeed *= sb.speedMult; heavyEva += sb.evaSub; heavyDmg += sb.dmg; heavyTaken += sb.taken; }
  if (NP) { heavySpeed = 1; heavyEva = 0; heavyTaken = 0; }
  if (IN || FREE) { heavySpeed = 1; heavyEva = 0; heavyTaken = 0; heavyDmg = 0; }
  c.speed *= heavySpeed;
  c.eva = Math.max(0, c.eva - heavyEva);
  c.dmgStacks = equippedAll(D, body).reduce((a, q) => a + dmgOf(q), 0); // 12/24 몸 전체 손상 단계 합(스택)
  c.dmgBonus = heavyDmg + (cfg.damageStack?.increments || []).slice(0, c.dmgStacks).reduce((a, v) => a + v, 0) / 100; // 큰 파츠 보너스 + 손상 스택 보너스(같은 합산 자리)
  const armOver = IN ? Math.max(0, arms - (IN.armFree ?? 3)) : 0, instabArms = IN?.armCumulative ? (armOver * (armOver + 1)) / 2 : armOver, instab = IN ? og + instabArms : 0; // 불안정 = 칸 점수(기준 칸을 넘은 3칸마다 1) + 팔 점수(팔 3개를 넘은 1개마다 1)
  c.dmgBonus += instab * (IN?.damagePerPoint || 0); // 주는 피해: 광란·손상 스택과 같은 합산 자리
  c.takenBonus = heavyTaken + ogE.taken + instab * (IN?.takenPerPoint || 0) + mods.reduce((a, m) => a + (m.takenAdd || 0), 0); // 큰 파츠·날개·불안정: 받는 피해 +%
  balance.heavy = { speedMult: heavySpeed, evaSub: heavyEva, dmg: heavyDmg, taken: heavyTaken };
  for (const m of mods) {
    if (m.evaAdd) c.eva = Math.min(D.config.derive.evaCap, Math.max(0, c.eva + m.evaAdd));
    if (m.speedMult) c.speed *= m.speedMult;
    if (m.defMult) c.def = Math.round(c.def * m.defMult);
  }
  // 종족 보너스: 작동 중인 같은 종족 파츠(장기 포함) 수
  const races = raceCounts(D, body);
  const rb = raceBonuses(D, races);
  const inst = {}; for (const b of rb) if (b.on && b.inst) inst[b.race] = b.inst; // 켜진 종족 본능(전투에서 combat.js가 쓴다)
  let dotRes = 0, bleedRes = 0, multiHit = 0; const fx = {}; // fx: 종족 보너스의 특수 효과(플레이어 전용)
  for (const b of rb.filter((x) => x.on)) {
    for (const k of ['atk', 'matk', 'def', 'mdef', 'maxHp']) if (b[k]) c[k] = Math.round(c[k] * b[k]);
    if (b.atk) c.dex = Math.round(c.dex * b.atk); // 공격 보너스는 연타(민첩 공격)에도
    if (b.speed) c.speed *= b.speed;
    if (b.eva) c.eva = Math.min(D.config.derive.evaCap, c.eva + b.eva);
    if (b.dotResist) dotRes = Math.max(dotRes, b.dotResist); // 독·출혈 피해 감소(플레이어 전용)
    if (b.dotImmune) dotRes = 1;
    if (b.bleedResist) bleedRes = Math.max(bleedRes, b.bleedResist); // 출혈만 감소(플레이어 전용)
    if (b.bleedImmune) bleedRes = 1;
    if (b.preempt) traits.preempt = (traits.preempt || 0) + b.preempt; // 선제: 전투 시작 때 스킬 즉발(장기 특성과 중첩)
    if (b.bleedBurst) fx.bleedBurst = Math.max(fx.bleedBurst || 0, b.bleedBurst);
    if (b.igniteDouble) fx.igniteDouble = Math.max(fx.igniteDouble || 0, b.igniteDouble);
    if (b.venomMult) fx.venomMult = (fx.venomMult || 0) + b.venomMult;
    if (b.fleshMult) fx.fleshMult = Math.max(fx.fleshMult || 1, b.fleshMult);
    if (b.multiHit) multiHit += b.multiHit;
  }
  // 연타(종족 보너스): 쿨타임이 가장 짧은 공격 스킬이 N타 더 치되, 총 위력은 +20%(타당 위력은 그만큼 나눠 줄인다)
  if (multiHit && skills.some((s) => !s.barrier)) { const s = skills.filter((x) => !x.barrier).sort((x, y) => x.cd - y.cd)[0], h = s.hits || 1; s.power *= (h * 1.2) / (h + multiHit); s.hits = h + multiHit; }
  const healBonus = rb.filter((x) => x.on).reduce((a, b) => a + (b.heal || 0), 0) + stats.vit * (cfg.healPerVit || 0);
  for (const s of skills) s.power *= balance.powerMult;
  // 손꼬임: 팔이 기준(armFree)을 넘은 개수만큼 단계표로 팔 스킬 위력·명중이 누적 감소
  const tn = NP || IN || FREE ? 0 : Math.max(0, arms - (cfg.accuracy?.armFree ?? 3)), tang = armTangle(cfg, tn);
  if (tang.pow) for (const s of skills) if (s.fromArm) s.power *= 1 - tang.pow;
  // 기준보다 많은 팔: 약한 팔 스킬부터 extraArmSkillDiminish씩 약해진다(3번째 팔 ×0.75, 4번째 ×0.56…)
  if (IN?.evaPerPoint) c.eva = Math.max(0, c.eva - instab * IN.evaPerPoint); // 12/25 불안정 1점마다 회피 감소(0 아래로는 내려가지 않는다). 회피를 모은 몸이 불안정의 벌을 피하는 길을 막는다
  balance.delta = { def: c.def - before.def, eva: c.eva - before.eva, speed: c.speed - before.speed };
  if (!NP && !IN && !FREE && arms > (cfg.accuracy?.armFree ?? 3)) traits.tangled = 1; // 손꼬임 자동 부여
  if (!hasLegs && !NP) { const im = D.traits.immobile; traits.immobile = 1; c.eva *= im?.mods?.evaMult ?? 0; c.speed *= im?.mods?.speedMult ?? 0.7; } // 이동불가 특성 자동 부여
  if (og >= cfg.overgrowth.evaZeroAt) c.eva = 0;
  if (og >= cfg.overgrowth.slowAt) c.speed *= cfg.overgrowth.slowMult;
  const detached = body.parts.filter((p) => onBody(body, D, p) && !isOrgan(D, p)).length - connectedSet(D, body).size;
  const bl = BLC ? bloodlineState(D, opts.bloodline, races) : null;
  return { stats, ...c, ogBase: overgrowthBase(D, body), bleedRes, fx, inst, raceKinds: Object.keys(races).filter((r) => r !== 'neutral').length, layout: opts.layout || null, layoutHit: [...layHit].filter((p) => layoutHurts(D, p)).map((p) => p.uid), traits, skills, bl, tail: tails.length || cutters.length ? { tails, cutters, cutPct: cfg.tail.cutHpPct } : null, hasLegs, scout: traits.scout || 0, luck: traits.lucky || 0, armAcc: tang.acc, armPow: tang.pow, overgrowth: og, instab, instabCells: IN ? og : 0, instabArms, structFlaw: flawN, partCount: gridPartCount(D, body), smallDeficit: smallDef, equippedCells: equippedCells(D, body), detached, arms, legs, mobile, balance, races, raceBonus: rb, healBonus, healTaken: bl?.healMult ?? 1, dotRes };
}

// 테스트용 시작 몸: 그 종족의 몸통·머리·팔 2·다리 2(없으면 꼬리 1 또는 날개 2)를 몸통 둘레에 붙이고 장기를 채운다.
// 종족에 없는 부위는 인간 파츠로 대신한다. 필요한 칸은 공짜로 연다(살점 소모 없음).
// 손꼬임 단계표: n = 기준을 넘은 팔 수 → {acc: 명중 -%p, pow: 위력 -비율}
export function armTangle(cfg, n) {
  const A = cfg.accuracy || {}, as = A.armPenaltySteps || [], ps = A.armPowerSteps || [];
  if (n <= 0) return { acc: 0, pow: 0 };
  const at = (arr, bey) => (n <= arr.length ? arr[n - 1] : (arr[arr.length - 1] || 0) + (n - arr.length) * bey);
  return { acc: as.length ? at(as, A.armPenaltyBeyond ?? 30) : n * (A.armPenalty ?? 0), pow: Math.min(0.8, ps.length ? at(ps, A.armPowerBeyond ?? 0.15) : 0) };
}
// 혈통 상태: 종족 개수·켜진 단계. 전투(combat.js)와 상태창이 이 값을 쓴다.
export function bloodlineState(D, id, races) {
  const B = D.config.bloodlines?.[id];
  if (!B) return null;
  const kinds = Object.values(races || {}).filter((n) => n > 0).length; // 작동 중인 파츠(장기 포함)의 서로 다른 종족 수
  let adapt = 0;
  for (const [at, v] of B.adapt || []) if (kinds >= at) adapt = v;
  return { id, name: B.name, kinds, dmgMult: 1 + adapt, adapt, magicMult: 1 + (B.magicDmg || 0), healMult: B.healMult ?? 1, burst: B.burst || null, lowHp: B.lowHp || null, rage: B.rage || null, levelCap: B.levelCap || 0, levelPicks: B.levelPicks || 1 };
}
// 혈통 설명 줄(숫자는 설정값에서 만든다 — 숨은 보정 없음)
export function bloodlineLines(D, id) {
  const B = D.config.bloodlines?.[id];
  if (!B) return [];
  const pc = (v) => `${Math.round(Math.abs(v) * 100)}%`;
  const L = [];
  if (B.adapt) L.push(`작동 중인 파츠의 종족이 ${B.adapt.map(([at, v]) => `${at}종 이상이면 주는 피해 +${pc(v)}`).join(', ')} (같은 종족은 한 종으로 셈, 합산 아님)`);
  if (B.burst) L.push(`전투 시작 후 ${B.burst.sec}초 동안 스킬 충전 속도 +${pc(B.burst.speed)}, 회피 +${B.burst.eva}%p, 힘 ${B.burst.str < 0 ? '-' : '+'}${pc(B.burst.str)}(물리 스킬 피해)`);
  if (B.lowHp) L.push(`체력 ${Math.round(B.lowHp.at * 100)}% 이하일 때 주는 직접 피해 +${Math.round(B.lowHp.dmg * 100)}% (광란 트레잇과는 별개, 회복 효과는 그대로)`);
  if (B.rewardExtra) L.push(`전투 보상 선택지 +${B.rewardExtra}개`);
  if (B.traits) for (const [t, n] of Object.entries(B.traits)) L.push(`${D.traits[t]?.name || t} ${n}중첩 기본 보유`);
  if (B.floorHeal != null) L.push(`층을 돌파할 때 체력 회복 ${Math.round(B.floorHeal * 100)}% (기본 100%)`);
  if (B.rage) L.push(`이번 전투에서 최대 체력의 ${pc(B.rage.step)}만큼 피해를 받을 때마다 스킬 충전 속도 +${pc(B.rage.speed)} (최대 +${pc(B.rage.cap)})`);
  if (B.levelCap) L.push(`단련 최대 레벨 +${B.levelCap}, 단련 한 번에 서로 다른 파츠 ${B.levelPicks}개를 올림`);
  if (B.durMult) L.push(`내구 -${Math.round((1 - B.durMult) * 100)}%`);
  if (B.tenacity) L.push(`불굴 ${B.tenacity}중첩 기본 보유 (전투마다 1회 치명상을 체력 1로 버팀)`);
  if (B.magicDmg) L.push(`주는 마법 피해 +${pc(B.magicDmg)}`);
  if (B.healMult != null && B.healMult !== 1) L.push(`받는 회복 효과 -${Math.round((1 - B.healMult) * 100)}% (흡혈·재생·전투 후 회복·물약. 층 클리어 완전 회복은 그대로)`);
  if (B.hpMult) L.push(`최대 체력 -${Math.round((1 - B.hpMult) * 100)}%`);
  return L;
}
export function createRaceBody(D, race, opts = {}) {
  if (race === 'human') return createBody(D);
  const body = createBody(D);
  const GR = { normal: 0, elite: 1, chief: 2, transcend: 3 };
  const idsOf = (rc, slot) => Object.keys(D.parts).filter((k) => !k.startsWith('_') && !D.parts[k].special && D.parts[k].race === rc && D.parts[k].slot === slot)
    .sort((a, c) => (GR[D.parts[a].grade || 'normal'] - GR[D.parts[c].grade || 'normal']) || a.localeCompare(c));
  const pickId = (slot) => idsOf(race, slot)[0] || idsOf('human', slot)[0];
  const oldT = mainTorso(D, body);
  const tId = pickId('torso');
  let torso = oldT;
  if (tId && tId !== oldT.id) { torso = makePart(tId); replaceTorso(D, body, torso, oldT); }
  body.parts = body.parts.filter((q) => q === torso);
  torso.organs = [];
  const T = body.parts.find((q) => q === torso) || torso;
  const [tw, th] = partSize(D, T);
  const open = () => {
    for (let pass = 0; pass < 8; pass++) for (let y = T.y - 6; y <= T.y + th + 6; y++) for (let x = T.x - 6; x <= T.x + tw + 6; x++)
      if (x >= 0 && y >= 0 && x < body.w && y < body.h && expansionZone(body, x, y)) expand(body, x, y);
  };
  open();
  const tcx = T.x + tw / 2;
  const legDx = tw >= 4 ? tw / 4 : 0.6;
  const layoutIdsEarly = new Set((D.config.startLayout?.[race] || []).map((e) => e[0]));
  const place = (id, anchor, side) => {
    if (layoutIdsEarly.has(id)) return null; // startLayout이 이미 놓은 파츠
    const p = makePart(id);
    const base = D.parts[id];
    const sz0 = partSize(D, p);
    const thin = (base.slot === 'arm' || base.slot === 'wing' || base.startPair) && !base.shape && Math.min(sz0[0], sz0[1]) === 1;
    const pen = (rot) => {
      const r = rot & 3, fl = rot & 4 ? 0.6 : 0;
      if (thin && side) return (r === (side === 'L' ? 1 : 3) ? 0 : 4) + fl;
      if (base.slot === 'arm' && side && !base.shape && Math.max(sz0[0], sz0[1]) >= 4) return (r === (side === 'L' ? 1 : 3) ? 0 : 4) + fl; // 2×4 같은 큰 팔은 아래로 늘어뜨리지 않고 옆으로 벌린다
      if (base.slot === 'tail' && side === 'R') return rot === 7 ? 0 : 3; // 옆으로 뻗는 모양(몸통 옆에서 가로로 나가 한 칸 내려가기)
      if (base.slot === 'wing' && !base.shape) return (r ? 8 : 0) + fl;
      if (base.shape && side) return [0, 1, 3, 1][r] + ((rot & 4) === (side === 'L' ? 4 : 0) ? 0 : 0.8);
      return [0, 1, 3, 1][r] + fl;
    };
    let best = null;
    for (const rot of rotations(D, p)) {
      p.rot = rot;
      const [w, h] = partSize(D, p);
      for (let y = 0; y < body.h; y++) for (let x = 0; x < body.w; x++) {
        if (!canPlace(D, body, p, x, y)) continue;
        placePart(D, body, p, x, y);
        const ok = connectedSet(D, body).has(p);
        removePart(body, p);
        if (!ok) continue;
        const sc = Math.hypot(x + w / 2 - anchor[0], y + h / 2 - anchor[1]) + pen(rot);
        if (!best || sc < best.sc) best = { sc, rot, x, y };
      }
    }
    if (!best) return null;
    p.rot = best.rot; placePart(D, body, p, best.x, best.y);
    return p;
  };
  // 시작 배치를 데이터로 정한 종족(config.startLayout): [파츠 id, 몸통 기준 dx, dy, rot] — 안 맞으면 자동 배치로 되돌린다
  const layout = D.config.startLayout?.[race] || null;
  const placeAt = (id, dx, dy, rot) => {
    const p = makePart(id); p.rot = rot;
    const x = T.x + dx, y = T.y + dy;
    if (!canPlace(D, body, p, x, y)) return null;
    placePart(D, body, p, x, y);
    if (!connectedSet(D, body).has(p)) { removePart(body, p); return null; }
    return p;
  };
  const layoutIds = new Set((layout || []).map((e) => e[0]));
  if (layout) for (const [id, dx, dy, rot] of layout) if (!placeAt(id, dx, dy, rot)) layout.failed = true;
  const head = (D.config.noStartHeads || []).includes(race) ? null : pickId('head');
  const [hw, hh] = head ? partSize(D, makePart(head)) : [2, 2];
  const placed = {};
  if (head) placed.head = place(head, [tcx, T.y - hh / 2]);
  // 날개는 몸통 첫 줄 옆면에 가로로 붙는 종족(wingTop)은 팔보다 먼저 놓는다
  const wingFirst = (D.config.wingTop || []).includes(race), wing0 = idsOf(race, 'wing')[0];
  if (wingFirst && wing0) { place(wing0, [T.x - 1.5, T.y], 'L'); place(wing0, [T.x + tw + 1.5, T.y], 'R'); }
  // 팔이 두 쌍인 종족: 꺾인 윗팔(arm2)을 어깨 줄에 먼저 붙이고, 곧은 아랫팔이 그 밑으로 간다
  const arm2 = idsOf(race, 'arm').find((k) => k.endsWith('_arm2'));
  if (arm2) { place(arm2, [T.x - 1.5, T.y - 0.5], 'L'); place(arm2, [T.x + tw + 1.5, T.y - 0.5], 'R'); }
  const arm = (D.config.noStartArms || []).includes(race) ? null : idsOf(race, 'arm').find((k) => !k.endsWith('_arm2')) || pickId('arm');
  if (arm) { const ay = arm2 ? T.y + th * 0.6 : T.y + th * 0.3; place(arm, [T.x - 1, ay], 'L'); place(arm, [T.x + tw + 1, ay], 'R'); }
  const noLegs = (D.config.noStartLegs || []).includes(race), legIds = noLegs ? [] : idsOf(race, 'leg'), leg = legIds.find((k) => !D.parts[k].startPair), extraLeg = legIds.find((k) => D.parts[k].startPair), tail = idsOf(race, 'tail')[0], wing = idsOf(race, 'wing')[0];
  const legSide = (D.config.legSide || []).includes(race); // 다리를 몸통 아래쪽 양옆에 붙이는 종족
  if (leg && legSide) { place(leg, [T.x - 1, T.y + th + 0.5], 'L'); place(leg, [T.x + tw + 1, T.y + th + 0.5], 'R'); if (tail) place(tail, [tcx, T.y + th + 2], null); } // 다리는 몸통 마지막 줄에, 꼬리는 몸통 아래 가운데에
  else if (leg) { place(leg, [tcx - legDx, T.y + th + 1.5], 'L'); place(leg, [tcx + legDx, T.y + th + 1.5], 'R'); if (tail) place(tail, [T.x + tw + 1.5, T.y + th], 'R'); }
  else if (tail) place(tail, [tcx, T.y + th + 1.5]);
  if (extraLeg) { place(extraLeg, [T.x - 1, T.y + th - 0.5], 'L'); place(extraLeg, [T.x + tw + 1, T.y + th - 0.5], 'R'); }
  if (wing && !tail && !wingFirst) { place(wing, [T.x - 1, T.y + th * 0.5], 'L'); place(wing, [T.x + tw + 1, T.y + th * 0.5], 'R'); }
  if (!leg && !tail && !wing && !extraLeg && !noLegs) { const hl = idsOf('human', 'leg')[0]; if (hl) { place(hl, [tcx - legDx, T.y + th + 1.5], 'L'); place(hl, [tcx + legDx, T.y + th + 1.5], 'R'); } }
  // 장기: 종족 장기 → 없으면 인간 장기
  const fill = (host, type) => {
    const def = D.parts[host.id], n = def.sockets?.count || 0;
    const organs = Object.keys(D.parts).filter((k) => !k.startsWith('_') && !D.parts[k].special && D.parts[k].slot === 'organ' && D.parts[k].socket === type);
    const mine = organs.filter((k) => D.parts[k].race === race), pool = D.config.startOrgans?.[race]?.[type] || (mine.length ? mine : organs.filter((k) => D.parts[k].race === 'human'));
    const cnt = opts.organs == null || D.config.startOrgans?.[race]?.[type] ? n : Math.min(n, opts.organs); // 시작 장기가 따로 정해진 종족(슬라임)은 제한 없이 모두 채움
    for (let i = 0; i < cnt && pool.length; i++) { const o = makePart(pool[i % pool.length]); if (socketFree(D, body, host) >= organSlots(D, o)) host.organs.push(o); }
  };
  fill(T, 'torso');
  if (placed.head) fill(placed.head, 'head');
  // 쓰지 않은 채로 열어 둔 칸은 닫는다(시작 몸은 파츠가 차지한 칸만 열려 있다)
  const occ = occupancy(D, body);
  for (let y = 0; y < body.h; y++) for (let x = 0; x < body.w; x++) { const c = body.cells[y][x]; if (c && !occ[y][x]) body.cells[y][x] = null; } // 시작 몸 모양(인간 틀)에서 남은 빈 칸도 닫는다: 열린 칸 = 이 종족 파츠가 차지한 칸만
  return body;
}

// 회피 소프트캡: 표시된 회피 e%의 실제 효율 = e×100/(100+e×evaSoft). 낮은 회피는 거의 그대로, 높은 회피일수록 덜 쌓인다(config.evaSoft, 0이면 끔).
export function evaEffective(cfg, e) { const s = cfg.evaSoft || 0; return s ? (e * 100) / (100 + e * s) : e; }

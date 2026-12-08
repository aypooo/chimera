// 신체 그리드 모델과 플레이어 스탯 계산.
// 그리드에는 머리·팔·몸통·다리 파츠를 놓고, 장기(organ)는 몸통·머리 파츠의 소켓에 넣는다.
let uidSeq = 1;

export function makePart(id, level = 1) {
  return { uid: uidSeq++, id, level, rot: false, x: null, y: null, extraTraits: [], organs: [] };
}

export const isOrgan = (D, p) => D.parts[p.id].slot === 'organ';

export function partSize(D, p) {
  const [w, h] = D.parts[p.id].size;
  return p.rot ? [h, w] : [w, h];
}

// 몸통 칸(몸통 파츠 전용)을 판 가운데에 두고, 둘레 openRadius칸까지 자유 칸으로 연다.
export function createBody(D) {
  const [W, H] = D.body.size;
  const [tw, th] = D.body.torsoSize;
  const r = D.body.openRadius;
  const tx = Math.floor((W - tw) / 2), ty = Math.floor((H - th) / 2);
  const cells = Array.from({ length: H }, () => Array(W).fill(null));
  for (let y = ty - r; y < ty + th + r; y++)
    for (let x = tx - r; x < tx + tw + r; x++) {
      const torso = x >= tx && x < tx + tw && y >= ty && y < ty + th;
      cells[y][x] = { zone: torso ? 'torso' : 'open', extra: false };
    }
  // openRadius가 0이면 시작 파츠가 차지한 칸(시작 몸 모양)만 열어 둔다
  if (r === 0)
    for (const s of D.body.startingParts) {
      const [w0, h0] = D.parts[s.id].size;
      const [w, h] = s.rot ? [h0, w0] : [w0, h0];
      for (let dy = 0; dy < h; dy++)
        for (let dx = 0; dx < w; dx++) {
          const x = tx + s.x + dx, y = ty + s.y + dy;
          if (!cells[y][x]) cells[y][x] = { zone: 'open', extra: false };
        }
    }
  const body = { w: W, h: H, cells, parts: [], torsoAt: [tx, ty] };
  for (const s of D.body.startingParts) {
    const p = makePart(s.id);
    p.rot = !!s.rot;
    for (const o of s.organs || []) p.organs.push(makePart(o));
    placePart(D, body, p, tx + s.x, ty + s.y);
  }
  return body;
}

// 파츠가 놓일 칸 종류: 몸통 파츠는 몸통 칸, 나머지는 자유 칸
export const zoneFor = (D, p) => (D.parts[p.id].slot === 'torso' ? 'torso' : 'open');

// 화면에 그릴 범위: 칸이 있는 곳의 경계 상자 (+확장 후보를 보일 때 한 칸 여유)
export function bounds(body, pad = 0) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  body.cells.forEach((row, y) => row.forEach((c, x) => {
    if (c) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  }));
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(body.w - 1, x1 + pad); y1 = Math.min(body.h - 1, y1 + pad);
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
    const [w, h] = partSize(D, p);
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) occ[p.y + dy][p.x + dx] = p;
  }
  return occ;
}

// 임시 칸: 정비 중 파츠를 잠시 내려놓는 판. 어떤 파츠든 놓을 수 있다.
export function createStage(w, h) {
  return { w, h, cells: Array.from({ length: h }, () => Array.from({ length: w }, () => ({ zone: 'stage', extra: false }))), parts: [], stage: true };
}

export function canPlace(D, body, p, x, y) {
  const organ = D.parts[p.id].slot === 'organ';
  const slot = organ ? 'organ' : zoneFor(D, p);
  const [w, h] = partSize(D, p);
  const occ = occupancy(D, body, p.uid);
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++) {
      const cx = x + dx, cy = y + dy;
      if (cy < 0 || cy >= body.h || cx < 0 || cx >= body.w) return false;
      const c = body.cells[cy][cx];
      if (!c || occ[cy][cx]) return false;
      if (c.zone !== 'stage' && c.zone !== slot) return false;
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

export function overgrowthStacks(D, body) {
  return Math.floor(extraCells(body) / D.config.overgrowth.cellsPerStack);
}

export function socketCount(D, body, p) {
  return D.parts[p.id].sockets?.count || 0;
}

// 몸통에서 출발해 변으로 맞닿은 파츠를 따라 이어진 파츠 집합. 떨어진 파츠는 작동하지 않는다.
export function connectedSet(D, body) {
  const occ = occupancy(D, body);
  const seen = new Set();
  const queue = body.parts.filter((p) => D.parts[p.id].slot === 'torso');
  queue.forEach((p) => seen.add(p));
  while (queue.length) {
    const p = queue.shift();
    const [w, h] = partSize(D, p);
    for (let dy = 0; dy < h; dy++)
      for (let dx = 0; dx < w; dx++)
        for (const [ox, oy] of DIRS) {
          const q = occ[p.y + dy + oy]?.[p.x + dx + ox];
          if (q && !seen.has(q)) { seen.add(q); queue.push(q); }
        }
  }
  return seen;
}

export function socketType(D, p) { return D.parts[p.id].sockets?.type || null; }

export function partTraits(D, p) {
  return [...D.parts[p.id].traits, ...p.extraTraits];
}

// 같은 종족 파츠가 상하좌우로 붙어 있는 수
export function adjacencyCount(D, body, p) {
  const occ = occupancy(D, body);
  const [w, h] = partSize(D, p);
  const race = D.parts[p.id].race;
  const seen = new Set();
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++) {
      for (const [ox, oy] of DIRS) {
        const q = occ[p.y + dy + oy]?.[p.x + dx + ox];
        if (q && q !== p && D.parts[q.id].race === race) seen.add(q.uid);
      }
    }
  return seen.size;
}

export function deriveCombat(D, stats) {
  const d = D.config.derive;
  return {
    maxHp: Math.max(1, Math.round(stats.vit * d.hpPerVit)),
    atk: Math.max(1, stats.str * d.atkPerStr),
    matk: Math.max(1, stats.int * d.matkPerInt),
    def: Math.max(0, stats.dur * d.defPerDur),
    mdef: Math.max(0, stats.int * d.mdefPerInt),
    eva: Math.min(d.evaCap, Math.max(0, stats.agi * d.evaPerAgi)),
    speed: Math.max(0.2, 1 + stats.agi * d.speedPerAgi),
  };
}

// 그리드 파츠 + 그 소켓에 든 장기 전부
export function equippedAll(D, body) {
  const live = connectedSet(D, body);
  return body.parts.filter((p) => live.has(p)).flatMap((p) => [p, ...p.organs]);
}

// 레벨을 반영한 파츠 하나의 스탯: 양수 스탯마다 레벨당 +levelFlatBonus, 거기에 비율 보너스(levelStatBonus)
export function partStats(D, p) {
  const cfg = D.config, def = D.parts[p.id], up = (p.level || 1) - 1;
  const out = {};
  for (const [k, v] of Object.entries(def.stats)) {
    out[k] = v > 0 ? Math.round(v * (1 + (cfg.levelStatBonus || 0) * up)) + (cfg.levelFlatBonus ?? 1) * up : v;
  }
  return out;
}

// 플레이어 전투 프로필: 1차 스탯, 파생 수치, 특성 중첩, 스킬 목록
export function computePlayer(D, body) {
  const cfg = D.config;
  const stats = { ...cfg.statBase };
  const traits = {};
  const skills = [];
  let hasLegs = false, scout = false;
  for (const p of equippedAll(D, body)) {
    const def = D.parts[p.id];
    for (const [k, v] of Object.entries(partStats(D, p))) stats[k] += v;
    for (const t of partTraits(D, p)) traits[t] = (traits[t] || 0) + 1;
    if (def.slot === 'leg') hasLegs = true;
    if (def.scout) scout = true;
    if (def.skill) {
      const adj = cfg.adjacencySynergy && p.x !== null ? adjacencyCount(D, body, p) : 0;
      const power = def.skill.power * (1 + cfg.levelSkillBonus * (p.level - 1)) * (1 + cfg.adjacencyBonusPerNeighbor * adj);
      skills.push({ ...def.skill, power, partUid: p.uid, adj, level: p.level });
    }
  }
  const og = overgrowthStacks(D, body);
  const c = deriveCombat(D, stats);
  if (!hasLegs) { c.eva *= cfg.noLegs.evaMult; c.speed *= cfg.noLegs.speedMult; }
  if (og >= cfg.overgrowth.evaZeroAt) c.eva = 0;
  if (og >= cfg.overgrowth.slowAt) c.speed *= cfg.overgrowth.slowMult;
  const detached = body.parts.length - connectedSet(D, body).size;
  return { stats, ...c, traits, skills, hasLegs, scout, overgrowth: og, detached };
}

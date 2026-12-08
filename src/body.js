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

export function createBody(D) {
  const [W, H] = D.body.size;
  const [ox, oy] = D.body.origin;
  const cells = Array.from({ length: H }, () => Array(W).fill(null));
  D.body.baseLayout.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch !== '.') cells[oy + y][ox + x] = { zone: D.body.zoneOf[ch], extra: false };
    })
  );
  const body = { w: W, h: H, cells, parts: [] };
  for (const s of D.body.startingParts) {
    const p = makePart(s.id);
    for (const o of s.organs || []) p.organs.push(makePart(o));
    placePart(D, body, p, ox + s.x, oy + s.y);
  }
  return body;
}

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

// 살점으로 이어 붙일 수 있는 빈 칸이면 그 칸이 될 부위를, 아니면 null
export function expansionZone(body, x, y) {
  if (x < 0 || y < 0 || x >= body.w || y >= body.h || body.cells[y][x]) return null;
  for (const [dx, dy] of DIRS) {
    const n = body.cells[y + dy]?.[x + dx];
    if (n) return n.zone;
  }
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

export function canPlace(D, body, p, x, y) {
  const slot = D.parts[p.id].slot;
  if (slot === 'organ') return false;
  const [w, h] = partSize(D, p);
  const occ = occupancy(D, body, p.uid);
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++) {
      const cx = x + dx, cy = y + dy;
      if (cy < 0 || cy >= body.h || cx < 0 || cx >= body.w) return false;
      const c = body.cells[cy][cx];
      if (!c || c.zone !== slot || occ[cy][cx]) return false;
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

function extraCells(body, zone) {
  let n = 0;
  for (const row of body.cells) for (const c of row) if (c && c.extra && c.zone === zone) n++;
  return n;
}

export function overgrowthStacks(D, body) {
  return Math.floor(extraCells(body, 'torso') / D.config.overgrowth.cellsPerStack);
}

// 이 파츠의 소켓 수. 장착된 몸통은 늘린 몸통 칸 수만큼 소켓이 더 생긴다.
export function socketCount(D, body, p) {
  const s = D.parts[p.id].sockets;
  if (!s) return 0;
  const bonus = s.type === 'torso' && body.parts.includes(p) ? extraCells(body, 'torso') : 0;
  return s.count + bonus;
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
export function equippedAll(body) {
  return body.parts.flatMap((p) => [p, ...p.organs]);
}

// 플레이어 전투 프로필: 1차 스탯, 파생 수치, 특성 중첩, 스킬 목록
export function computePlayer(D, body) {
  const cfg = D.config;
  const stats = { ...cfg.statBase };
  const traits = {};
  const skills = [];
  let hasLegs = false, scout = false;
  for (const p of equippedAll(body)) {
    const def = D.parts[p.id];
    const lvMult = 1 + cfg.levelStatBonus * (p.level - 1);
    for (const [k, v] of Object.entries(def.stats)) stats[k] += v > 0 ? Math.round(v * lvMult) : v;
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
  return { stats, ...c, traits, skills, hasLegs, scout, overgrowth: og };
}

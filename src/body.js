// 신체 그리드 모델과 플레이어 스탯 계산.
let uidSeq = 1;

export function makePart(id, level = 1) {
  return { uid: uidSeq++, id, level, rot: false, x: null, y: null, extraTraits: [] };
}

export function partSize(D, p) {
  const [w, h] = D.parts[p.id].size;
  return p.rot ? [h, w] : [w, h];
}

export function createBody(D) {
  const layout = D.body.layout;
  const cells = layout.map((row) =>
    [...row].map((ch) => {
      if (ch === '.') return null;
      const zone = D.body.zoneOf[ch.toUpperCase()];
      return { zone, locked: ch !== ch.toUpperCase(), torsoExtra: ch === 't' };
    })
  );
  const body = { w: layout[0].length, h: layout.length, cells, parts: [] };
  for (const s of D.body.startingParts) {
    const p = makePart(s.id);
    placePart(D, body, p, s.x, s.y);
  }
  return body;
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
  const [w, h] = partSize(D, p);
  const occ = occupancy(D, body, p.uid);
  for (let dy = 0; dy < h; dy++)
    for (let dx = 0; dx < w; dx++) {
      const cx = x + dx, cy = y + dy;
      if (cy < 0 || cy >= body.h || cx < 0 || cx >= body.w) return false;
      const c = body.cells[cy][cx];
      if (!c || c.locked || c.zone !== slot || occ[cy][cx]) return false;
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

export function overgrowthStacks(D, body) {
  let n = 0;
  for (const row of body.cells) for (const c of row) if (c && c.torsoExtra && !c.locked) n++;
  return Math.floor(n / D.config.overgrowth.cellsPerStack);
}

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
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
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

// 플레이어 전투 프로필: 1차 스탯, 파생 수치, 특성 중첩, 스킬 목록
export function computePlayer(D, body) {
  const cfg = D.config;
  const stats = { ...cfg.statBase };
  const traits = {};
  const skills = [];
  let hasLegs = false, scout = false;
  for (const p of body.parts) {
    const def = D.parts[p.id];
    const lvMult = 1 + cfg.levelStatBonus * (p.level - 1);
    for (const [k, v] of Object.entries(def.stats)) stats[k] += v > 0 ? Math.round(v * lvMult) : v;
    for (const t of partTraits(D, p)) traits[t] = (traits[t] || 0) + 1;
    if (def.slot === 'leg') hasLegs = true;
    if (def.scout) scout = true;
    if (def.skill) {
      const adj = cfg.adjacencySynergy ? adjacencyCount(D, body, p) : 0;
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

// 신체 그리드 모델과 플레이어 스탯 계산.
// 그리드에는 머리·팔·몸통·다리 파츠를 놓고, 장기(organ)는 몸통·머리 파츠의 소켓에 넣는다.
let uidSeq = 1;

export function makePart(id, level = 1) {
  return { uid: uidSeq++, id, level, rot: 0, x: null, y: null, extraTraits: [], organs: [] };
}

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
  if (rot & 4) { // 좌우 반전
    cells = cells.map(([x, y]) => [w - 1 - x, y]);
    if (at) at = at.map(([x, y]) => [w - 1 - x, y]);
  }
  for (let i = 0; i < (rot & 3); i++) { // 시계 방향 90°: (x,y) → (h-1-y, x)
    cells = cells.map(([x, y]) => [h - 1 - y, x]);
    if (at) at = at.map(([x, y]) => [h - 1 - y, x]);
    [w, h] = [h, w];
  }
  const out = { w, h, cells, bent: !!def.shape, attach: at };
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
  const body = { w: W, h: H, cells, parts: [], torsoAt: [tx, ty] };
  for (const s of D.body.startingParts) {
    const p = makePart(s.id);
    p.rot = Number(s.rot) || 0;
    for (const o of s.organs || []) p.organs.push(makePart(o));
    placePart(D, body, p, tx + s.x, ty + s.y);
  }
  return body;
}

// 몸통 교체: 몸통 칸은 살점과 상관없이 새 몸통 크기에 맞춰 늘고 준다.
// 위쪽 끝(머리 쪽)은 그대로 두고 가로는 가운데를 맞춘다. 새 몸통 자리를 차지하던 파츠는 displaced로 돌려준다.
export function torsoPlan(D, body, newT, oldT) {
  const ns = partShape(D, newT.id, 0);
  let ax, ay;
  if (oldT) {
    const [ow] = partSize(D, oldT);
    ax = oldT.x + Math.floor((ow - ns.w) / 2); ay = oldT.y;
  } else [ax, ay] = body.torsoAt;
  ax = Math.max(0, Math.min(body.w - ns.w, ax)); ay = Math.max(0, Math.min(body.h - ns.h, ay));
  const foot = new Set(ns.cells.map(([dx, dy]) => `${ax + dx},${ay + dy}`));
  const displaced = body.parts.filter((p) => p !== oldT && D.parts[p.id].slot !== 'torso' && partCells(D, p).some(([dx, dy]) => foot.has(`${p.x + dx},${p.y + dy}`)));
  return { x: ax, y: ay, cells: ns.cells, displaced };
}
export function replaceTorso(D, body, newT, oldT) {
  const plan = torsoPlan(D, body, newT, oldT);
  if (oldT) {
    for (const [dx, dy] of partCells(D, oldT)) { const c = body.cells[oldT.y + dy][oldT.x + dx]; if (c) c.zone = 'open'; }
    removePart(body, oldT);
  }
  for (const p of plan.displaced) removePart(body, p);
  for (const [dx, dy] of plan.cells) {
    const x = plan.x + dx, y = plan.y + dy;
    body.cells[y][x] = { zone: 'torso', extra: false };
  }
  newT.rot = 0;
  placePart(D, body, newT, plan.x, plan.y);
  body.torsoAt = [plan.x, plan.y];
  return plan.displaced;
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
    for (const [dx, dy] of partCells(D, p)) occ[p.y + dy][p.x + dx] = p;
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
  const occ = occupancy(D, body, p.uid);
  for (const [dx, dy] of partCells(D, p)) {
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

// 작동하는 파츠: 몸통 파츠와, 연결점(어깨·엉덩이·목 등)이 몸통 파츠에 닿은 파츠.
export function connectedSet(D, body) {
  const occ = occupancy(D, body);
  const seen = new Set();
  for (const p of body.parts) {
    if (D.parts[p.id].slot === 'torso') { seen.add(p); continue; }
    if (attachTouches(D, p, occ)) seen.add(p);
  }
  return seen;
}
// 연결점 칸 중 하나라도 상하좌우로 몸통 파츠에 닿으면 true (방향 무관)
export function attachTouches(D, p, occ) {
  const at = partShape(D, p.id, rotOf(p)).attach;
  if (!at || p.x === null) return false;
  for (const [ax, ay] of at)
    for (const [ox, oy] of DIRS) {
      const q = occ[p.y + ay + oy]?.[p.x + ax + ox];
      if (q && D.parts[q.id].slot === 'torso') return true;
    }
  return false;
}

// 몸에 붙어 있는 파츠: 몸통에서 변으로 이어진 사슬 전부(작동 여부와 별개). 확정 때 이 밖의 파츠만 사라진다.
export function attachedSet(D, body) {
  const occ = occupancy(D, body);
  const seen = new Set();
  const queue = body.parts.filter((p) => D.parts[p.id].slot === 'torso');
  queue.forEach((p) => seen.add(p));
  while (queue.length) {
    const p = queue.shift();
    for (const [dx, dy] of partCells(D, p))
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
    out[k] = v > 0 ? Math.round(v * (1 + (cfg.levelStatBonus || 0) * up)) + Math.round((cfg.levelFlatBonus ?? 1) * up + 1e-9) : v;
  }
  const sb = sizeBonus(D, p.id);
  if (sb.stat) out[sb.stat] += sb.amount;
  return out;
}

// 크기: 칸을 많이 차지하는 파츠일수록 주 스탯(가장 높은 양수 스탯)이 오르고,
// heavyFrom칸 이상이면 무거워서 칸마다 충전 속도·회피가 깎인다. 몸통·장기는 제외.
export function sizeBonus(D, id) {
  const def = D.parts[id], S = D.config.sizeBonus;
  const none = { cells: 1, stat: null, amount: 0, heavy: 0, speedMult: 1, evaSub: 0 };
  if (!S || def.slot === 'organ' || def.slot === 'torso' || def.slot === 'head') return none;
  const cells = partShape(D, id, 0).cells.length;
  const pos = Object.entries(def.stats).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const amount = pos.length ? Math.floor((cells - 1) * S.statPerCell + 1e-9) : 0;
  const heavy = Math.max(0, cells - S.heavyFrom + 1);
  return {
    cells, stat: amount ? pos[0][0] : null, amount,
    heavy, speedMult: (1 - S.heavySpeedPerCell) ** heavy, evaSub: S.heavyEvaPerCell * heavy,
  };
}

// 체형: 팔·다리 개수가 기준과 다르면 한 개당 효과를 쌓는다.
// 팔이 많으면 스킬(공격 횟수)이 늘지만 굼뜨고 방어가 얇아지고, 다리가 많으면 빠르고 잘 피하지만 한 방이 약해진다.
// 페널티는 그대로 쌓이고, 이득(1보다 큰 배수, 회피 가산)은 같은 부위를 더 붙일수록 diminish만큼씩 줄어든다.
export function bodyBalance(D, arms, legs, base = null, relief = 0) {
  const B = D.config.bodyBalance;
  const r = { evaMult: 1, evaAdd: 0, speedMult: 1, powerMult: 1, defMult: 1 };
  if (!B) return r;
  const dim = B.diminish ?? 1;
  const apply = (fx, n) => {
    if (!fx) return;
    for (let i = 0; i < n; i++) {
      const k = dim ** i;
      for (const key of ['evaMult', 'speedMult', 'powerMult', 'defMult']) {
        const m = fx[key] ?? 1;
        r[key] *= m > 1 ? 1 + (m - 1) * k : 1 - (1 - m) * (1 - relief);
      }
      r.evaAdd += (fx.evaAdd ?? 0) * k;
    }
  };
  const da = arms - (base?.arms ?? B.baseArms), dl = legs - (base?.legs ?? B.baseLegs);
  r.baseArms = base?.arms ?? B.baseArms; r.baseLegs = base?.legs ?? B.baseLegs; r.relief = relief;
  apply(da < 0 ? B.missingArm : B.extraArm, Math.abs(da));
  apply(dl < 0 ? B.missingLeg : B.extraLeg, Math.abs(dl));
  return r;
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
    for (const t of tiers) out.push({ race, ...t, count: counts[race] || 0, on: (counts[race] || 0) >= t.at });
  }
  return out;
}

// 플레이어 전투 프로필: 1차 스탯, 파생 수치, 특성 중첩, 스킬 목록
export function computePlayer(D, body) {
  const cfg = D.config;
  const stats = { ...cfg.statBase };
  const traits = {};
  const skills = [];
  let hasLegs = false, scout = false, arms = 0, legs = 0;
  for (const p of equippedAll(D, body)) {
    const def = D.parts[p.id];
    for (const [k, v] of Object.entries(partStats(D, p))) stats[k] += v;
    for (const t of partTraits(D, p)) traits[t] = (traits[t] || 0) + 1;
    if (def.slot === 'leg') { hasLegs = true; legs++; }
    if (def.slot === 'arm') arms++;
    if (def.scout) scout = true;
    if (def.skill) {
      const power = def.skill.power * (1 + cfg.levelSkillBonus * (p.level - 1));
      skills.push({ ...def.skill, power, partUid: p.uid, level: p.level, fromArm: def.slot === 'arm' });
    }
  }
  const og = overgrowthStacks(D, body);
  const c = deriveCombat(D, stats);
  const torsoDef = equippedAll(D, body).map((p) => D.parts[p.id]).find((d) => d.slot === 'torso');
  // 특수 파츠 효과(날개·꼬리 등의 mods). 꼬리의 균형(penaltyRelief)은 가장 큰 것 하나만
  const mods = equippedAll(D, body).map((p) => D.parts[p.id].mods).filter(Boolean);
  const relief = Math.max(0, ...mods.map((m) => m.penaltyRelief || 0));
  const balance = bodyBalance(D, arms, legs, torsoDef?.balanceBase, relief);
  const before = { def: c.def, eva: c.eva, speed: c.speed };
  c.eva = Math.min(D.config.derive.evaCap, Math.max(0, c.eva * balance.evaMult + balance.evaAdd));
  c.speed *= balance.speedMult;
  c.def = Math.round(c.def * balance.defMult);
  // 큰 파츠의 무게 페널티
  let heavySpeed = 1, heavyEva = 0;
  for (const p of equippedAll(D, body)) { const sb = sizeBonus(D, p.id); heavySpeed *= sb.speedMult; heavyEva += sb.evaSub; }
  c.speed *= heavySpeed;
  c.eva = Math.max(0, c.eva - heavyEva);
  balance.heavy = { speedMult: heavySpeed, evaSub: heavyEva };
  for (const m of mods) {
    if (m.evaAdd) c.eva = Math.min(D.config.derive.evaCap, Math.max(0, c.eva + m.evaAdd));
    if (m.speedMult) c.speed *= m.speedMult;
    if (m.defMult) c.def = Math.round(c.def * m.defMult);
  }
  // 종족 보너스: 작동 중인 같은 종족 파츠(장기 포함) 수
  const races = raceCounts(D, body);
  const rb = raceBonuses(D, races);
  for (const b of rb.filter((x) => x.on)) {
    for (const k of ['atk', 'matk', 'def', 'mdef', 'maxHp']) if (b[k]) c[k] = Math.round(c[k] * b[k]);
    if (b.speed) c.speed *= b.speed;
    if (b.eva) c.eva = Math.min(D.config.derive.evaCap, c.eva + b.eva);
  }
  const healBonus = rb.filter((x) => x.on).reduce((a, b) => a + (b.heal || 0), 0);
  for (const s of skills) s.power *= balance.powerMult;
  // 기준보다 많은 팔: 약한 팔 스킬부터 extraArmSkillDiminish씩 약해진다(3번째 팔 ×0.75, 4번째 ×0.56…)
  const B = cfg.bodyBalance;
  if (B && arms > balance.baseArms) {
    const armSkills = skills.filter((s) => s.fromArm).sort((a, b) => b.power - a.power);
    armSkills.slice(balance.baseArms).forEach((s, i) => { s.power *= (B.extraArmSkillDiminish ?? 1) ** (i + 1); s.extra = true; });
  }
  balance.delta = { def: c.def - before.def, eva: c.eva - before.eva, speed: c.speed - before.speed };
  if (!hasLegs) { c.eva *= cfg.noLegs.evaMult; c.speed *= cfg.noLegs.speedMult; }
  if (og >= cfg.overgrowth.evaZeroAt) c.eva = 0;
  if (og >= cfg.overgrowth.slowAt) c.speed *= cfg.overgrowth.slowMult;
  const detached = body.parts.length - connectedSet(D, body).size;
  return { stats, ...c, traits, skills, hasLegs, scout, overgrowth: og, detached, arms, legs, balance, races, raceBonus: rb, healBonus };
}

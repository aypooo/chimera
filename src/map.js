import { rollQuality } from './body.js';
// 갈림길 생성. 문마다 환경 태그와 조우(종족·등급)가 정해진다. 환경은 종족 출현 확률을 기울인다.
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => arr.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

// allowed: 해금된 종족 집합(없으면 전부). 해금 안 된 종족은 적으로도 전리품으로도 나오지 않는다.
export function generateDoors(D, kind, fightIndex, floor = 1, allowed = null) {
  const cfg = D.config;
  allowed ??= cfg.meta?.encounterRaces ? new Set(cfg.meta.encounterRaces) : null; // 12/25 숨긴 종족은 호출한 쪽이 따로 안 정해도(봇·시뮬) 나오지 않는다
  const envIds = shuffle(Object.keys(D.environments));
  const ok = (r) => !allowed || allowed.has(r);
  const races = Object.keys(D.enemies.races).filter(ok);
  if (kind === 'boss') {
    // 보스: 그 층에 나올 수 있는 랭크(bossRankByFloor)의 초월 유닛 중 둘
    const ranks = (D.enemies.bossRankByFloor || [])[Math.min((D.enemies.bossRankByFloor || []).length - 1, floor - 1)];
    const rk = (id) => D.enemies.units[id].rank || D.enemies.races[D.enemies.units[id].race].rank || 'D';
    const open = D.enemies.bosses.filter((id) => ok(D.enemies.units[id].race));
    const base = open.length >= 2 ? open : D.enemies.bosses;
    const pool = ranks ? base.filter((id) => ranks.includes(rk(id))) : base;
    return shuffle(pool.length >= 2 ? pool : base).slice(0, 2).map((bossId, i) => {
      const unit = D.enemies.units[bossId], nat = cfg.natures?.races?.[unit.race];
      const envId = envIds.find((id) => id && D.environments[id].nature === nat) ?? envIds.find((id) => id); // 보스의 방은 보스와 같은 체질의 지역
      envIds.splice(envIds.indexOf(envId), 1, null);
      return { envId, tier: 'boss', race: unit.race, enemyIds: [bossId] };
    });
  }
  const doors = [];
  const G = cfg.grades;
  const order = ['normal', 'elite', 'chief', 'transcend'];
  const fl = (arr) => arr[Math.min(arr.length - 1, floor - 1)];
  const rankOf = (id) => D.enemies.units[id].rank || D.enemies.races[D.enemies.units[id].race].rank || 'D';
  // 등급 뽑기: 층별 가중치. 첫 두 전투는 일반만.
  const rollGrade = () => {
    if (!G || fightIndex < 2) return 'normal';
    const w = fl(G.floorWeights);
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < w.length; i++) { r -= w[i]; if (r < 0) return order[i]; }
    return 'normal';
  };
  // 그 종족에서 그 등급(없으면 한 단계씩 낮춰) 유닛 하나. 높은 랭크(B 등)는 층별 확률을 넘어야 나온다.
  const unitOf = (race, grade) => {
    const r = D.enemies.races[race];
    const okRank = (id) => rankOf(id) === r.rank || Math.random() < fl(G?.rankChance?.[rankOf(id)] ?? [0]);
    for (let i = order.indexOf(grade); i >= 0; i--) {
      const ids = (r[order[i]] || []).filter((id) => !D.enemies.units[id].bossOnly);
      const ok = ids.filter(okRank);
      if (ok.length) return { id: pick(ok), grade: order[i] };
    }
    return { id: pick(r.normal.filter((id) => rankOf(id) === r.rank).length ? r.normal.filter((id) => rankOf(id) === r.rank) : r.normal), grade: 'normal' };
  };
  let fIds = envIds.filter((id) => envFeasible(D, D.environments[id], floor, races)); // 이 층에 어울리는 환경만 문으로 나온다
  if (fIds.length < cfg.floor.doorsPerStep) fIds = envIds;
  { // 세 문의 주된 체질이 되도록 서로 다르게 앞으로 모은다
    const seen = new Set(), first = [], rest = [];
    for (const id of fIds) { const n = D.environments[id].nature; (n && seen.has(n) ? rest : first).push(id); seen.add(n); }
    fIds = [...first, ...rest];
  }
  for (let i = 0; i < cfg.floor.doorsPerStep; i++) {
    const envId = fIds[i % fIds.length];
    const env = D.environments[envId];
    // 종족 고르기: 층별 랭크 가중치로 랭크 몫을 정하고, 그 몫을 같은 랭크 종족에 나눈 뒤 환경이 편든 종족(raceWeights)에 배수를 곱한다
    const race = pickRace(D, env, floor, races);
    const main = unitOf(race, rollGrade());
    const enemyIds = [main.id];
    // 일반 조우는 갈수록 둘이 나올 확률이 오르고, 높은 등급은 가끔 일반 부하를 데려온다
    const escort = main.grade === 'normal' ? 0.2 + 0.08 * fightIndex : main.grade === 'transcend' ? 0 : (fightIndex >= 5 ? 0.4 : 0);
    if (fightIndex >= (cfg.escortFreeFights ?? 0) && Math.random() < Math.min(0.8, escort)) enemyIds.push(unitOf(race, 'normal').id);
    doors.push({ envId, tier: main.grade === 'normal' ? 'normal' : 'elite', grade: main.grade, race, enemyIds });
  }
  return doors;
}

// 환경·층별 종족 출현 확률. 종족 무게 = (그 랭크의 층별 가중치 ÷ 그 랭크 종족 수) × 환경 배수(env.raceWeights, 없으면 1). 게임과 문서가 같은 식을 쓴다.
// 지역에 주된 체질(env.nature)이 있으면 그 체질의 종족들이 mainShare(70%)를, 나머지 종족들이 남은 몫을 나눠 갖는다.
export function raceChances(D, env, floor, races = Object.keys(D.enemies.races)) {
  const NT = D.config.natures, main = env?.nature && NT ? env.nature : null;
  // 체질이 없는 옛 환경은 raceWeights 목록의 종족만 후보다. 체질 지역은 어느 환경에도 없는 종족(인간)만 빼고 모두 후보다.
  const wild = main ? new Set(Object.values(D.environments).flatMap((e) => Object.keys(e.raceWeights || {}))) : null;
  const pool = main ? races.filter((rc) => wild.has(rc) && NT.races[rc]) : env?.raceWeights ? races.filter((rc) => env.raceWeights[rc] != null) : races;
  if (!main) return spread(D, env, floor, pool);
  const own = spread(D, env, floor, pool.filter((rc) => NT.races[rc] === main)), oth = spread(D, env, floor, pool.filter((rc) => NT.races[rc] !== main));
  if (!own.length || !oth.length) return own.length ? own : oth;
  return [...own.map(([rc, p]) => [rc, p * NT.mainShare]), ...oth.map(([rc, p]) => [rc, p * (1 - NT.mainShare)])];
}
function spread(D, env, floor, pool) {
  const frw = D.config.grades?.floorRankWeights;
  const rkOf = (rc) => D.enemies.races[rc].rank || 'D';
  const fl = (arr) => arr[Math.min(arr.length - 1, floor - 1)];
  const rw = (rk) => { if (!frw) return 1; const i = frw.ranks.indexOf(rk); return i < 0 ? 0 : fl(frw.rows)[i]; };
  const cnt = {}; for (const rc of pool) cnt[rkOf(rc)] = (cnt[rkOf(rc)] || 0) + 1;
  const w = pool.map((rc) => [rc, (rw(rkOf(rc)) / cnt[rkOf(rc)]) * (env?.raceWeights?.[rc] ?? 1)]);
  const tot = w.reduce((a, [, x]) => a + x, 0);
  return tot > 0 ? w.map(([rc, x]) => [rc, x / tot]) : w.map(([rc]) => [rc, 1 / w.length]);
}
// 그 층에서 이 환경이 나올 수 있는가: 환경의 주된 종족들(체질 지역이면 그 체질의 종족)의 랭크가 그 층의 랭크 가중치에서 충분한 몫(%)을 차지해야 한다.
// 예) 1층은 D랭크가 대부분이라 D랭크가 없는 '단단한 몸' 지역은 1층에 안 나온다. 4층은 21종만 공개된 동안 맞는 지역이 모자라 모든 지역이 나온다.
export function envFeasible(D, env, floor, races) {
  const frw = D.config.grades?.floorRankWeights, NT = D.config.natures;
  if (!frw || !env?.raceWeights) return true;
  const row = frw.rows[Math.min(frw.rows.length - 1, floor - 1)];
  const mine = env.nature && NT ? races.filter((rc) => NT.races[rc] === env.nature) : races.filter((rc) => env.raceWeights[rc] != null);
  const ranks = new Set(mine.map((rc) => D.enemies.races[rc].rank || 'D'));
  const mass = [...ranks].reduce((a, rk) => a + (row[frw.ranks.indexOf(rk)] ?? 0), 0);
  return mass >= (env.nature && NT ? NT.minRankMass : D.config.grades.envMinRankMass ?? 5);
}
// 층별 배치 벌: 층마다 하나(fromFloor층부터). 직전 층과 같은 벌은 연달아 나오지 않는다. 반환: [1층, 2층, …] (벌 없는 층은 null)
export function rollLayoutRules(D) {
  const L = D.config.layoutRule, out = [];
  for (let f = 1; f <= (D.config.floorCount ?? 1); f++) out.push(L && f >= L.fromFloor ? pick(Object.keys(L.kinds).filter((k) => k !== out[f - 2])) : null);
  return out;
}
function pickRace(D, env, floor, races) {
  let r = Math.random();
  let list = raceChances(D, env, floor, races);
  if (!list.length) list = raceChances(D, null, floor, races); // 환경 후보 종족이 전부 잠겨 있으면 기준 분포
  for (const [rc, p] of list) { r -= p; if (r < 0) return rc; }
  return list[list.length - 1][0];
}

// 보상 후보: 처치한 적들의 드랍 + 물약 (살점은 보상과 별개로 지급)
const GI = { normal: 0, elite: 1, chief: 2, transcend: 3 };
// 가중 추첨(비복원): weights[i]가 클수록 먼저 뽑힌다
function weightedOrder(ids, w) {
  const left = [...ids], out = [];
  while (left.length) {
    const tot = left.reduce((a, id) => a + w(id), 0);
    let r = Math.random() * tot, k = 0;
    for (; k < left.length - 1; k++) { r -= w(left[k]); if (r <= 0) break; }
    out.push(left.splice(k, 1)[0]);
  }
  return out;
}

// 전리품: 잡은 적의 최고 등급에 맞춰 보장 1개(그 등급 파츠, 종족에 없으면 가장 높은 등급) + 높은 등급이 더 자주 나오게 가중.
// 등급 파츠가 부족한 종족은 chief·초월을 잡으면 파츠가 더 높은 레벨(rewardLevelBonus)로 나온다.
export function generateRewards(D, enemyIds, extra, allowed = null, luck = 0) {
  const cfg = D.config;
  allowed ??= cfg.meta?.encounterRaces ? new Set(cfg.meta.encounterRaces) : null;
  const all = [...new Set(enemyIds.flatMap((id) => D.enemies.units[id].drops))].filter((id) => D.parts[id]);
  const open = allowed ? all.filter((id) => allowed.has(D.parts[id].race)) : all;
  const pool = open.length ? open : all;
  const n = cfg.rewardChoices + extra;
  const out = [];
  const units = enemyIds.map((id) => D.enemies.units[id]);
  const isBoss = units.some((u) => u.tier === 'boss');
  const topIdx = isBoss ? 3 : Math.max(...units.map((u) => GI[u.grade || 'normal']));
  const topGrade = Object.keys(GI)[topIdx];
  const gi = (id) => GI[D.parts[id].grade || 'normal'];
  const bonus = cfg.rewardLevelBonus?.[topGrade] || 0;
  const mk = (id) => ({ kind: 'part', id, q: rollQuality(D, topGrade, luck), level: Math.min(cfg.maxPartLevel || 5, 1 + (gi(id) >= 1 ? bonus : 0)) });
  const isTorso = (id) => D.parts[id]?.slot === 'torso';
  const torsos = pool.filter(isTorso);
  // 몸통은 시작 종족에 고정(12/12 혈통 규칙): 전리품에 나오지 않는다
  const others = pool.filter((id) => !isTorso(id));
  const base = others.length ? others : pool.filter((id) => !isTorso(id));
  const used = new Set(out.map((r) => r.id));
  // 보장: 적 등급에 걸맞은 파츠 하나
  if (topIdx >= 1 && base.length) {
    const maxG = Math.max(...base.map(gi)), want = Math.min(topIdx, maxG);
    const cand = base.filter((id) => gi(id) === want && !used.has(id));
    if (cand.length) { const id = pick(cand); out.push(mk(id)); used.add(id); }
  }
  const potion = out.length < n && Math.random() < cfg.potionChance;
  const wts = cfg.rewardGradeWeight || { normal: 1, elite: 3, chief: 6, transcend: 10 };
  for (const id of weightedOrder(base.filter((id) => !used.has(id)), (id) => (wts[D.parts[id].grade || 'normal'] ?? 1) * (gi(id) >= 1 ? 1 + luck * (D.traits.lucky?.pct || 0) / 100 : 1))) { // 행운: 정예 이상 등급 파츠가 더 자주 나온다
    if (out.length >= n - (potion ? 1 : 0)) break;
    out.push(mk(id));
  }
  if (potion) out.push({ kind: 'potion' });
  let k = 0;
  while (out.length < n) out.push(mk(base[k++ % base.length])); // 후보가 모자라면 반복
  // 중계 관절: 어느 종족에도 속하지 않고, 전투 보상 선택지 하나를 확률(config.joint.chance)로 바꿔 끼운다
  const J = cfg.joint;
  const jc = J?.chanceByGrade ? (J.chanceByGrade[['normal', 'elite', 'chief', 'transcend'][topIdx]] || 0) : (J?.chance || 0); // 12/25 확장 마디: 정예급 이상 전투에서만 낮은 확률
  if (J?.parts?.length && Math.random() < jc) {
    const at = out.map((r, i) => (r.kind === 'part' && !(topIdx >= 1 && i === 0) ? i : -1)).filter((i) => i >= 0);
    if (at.length) out[at[Math.floor(Math.random() * at.length)]] = { kind: 'part', id: J.parts[Math.floor(Math.random() * J.parts.length)], q: 0, level: 1 };
  }
  // 특수 파츠(12/22): 그 전투 최고 등급 적 종족의 특수 파츠가 확률(config.specialDrop)로 보상 선택지 한 칸을 대체한다. 적 드랍 목록과 별개이고, 보장 칸·중계 관절은 건드리지 않는다.
  const SD = cfg.specialDrop, SPP = cfg.specialParts;
  if (SD && SPP && units.length) {
    const top = units.reduce((a, u) => (GI[u.grade || 'normal'] > GI[a.grade || 'normal'] ? u : a), units[0]);
    const gname = isBoss ? 'transcend' : (top.grade || 'normal');
    const sid = SPP[top.race];
    if (sid && D.parts[sid] && (!allowed || allowed.has(top.race)) && Math.random() < (SD[gname] || 0)) {
      const at = out.map((r, i) => (r.kind === 'part' && D.parts[r.id]?.race !== 'neutral' && !(topIdx >= 1 && i === 0) ? i : -1)).filter((i) => i >= 0);
      if (at.length) out[at[Math.floor(Math.random() * at.length)]] = mk(sid);
    }
  }
  return shuffle(out).slice(0, n);
}

// 한 층의 칸 순서: 전투 사이에 무작위 이벤트를 끼워 넣는다('event:종류'). 다음 칸이 무엇인지는 화면에서 숨긴다.
export function buildPlan(D) {
  const F = D.config.floor, E = F.events;
  const fights = F.steps.filter((k) => k !== 'boss').length;
  if (!E) return [...F.steps];
  const k = E.min + Math.floor(Math.random() * (E.max - E.min + 1));
  const slots = [];
  for (let f = E.minAfterFight ?? 1; f <= fights; f++) slots.push(f);
  const chosen = new Set();
  while (chosen.size < Math.min(k, slots.length)) chosen.add(slots[Math.floor(Math.random() * slots.length)]);
  const kinds = Object.entries(E.kinds), total = kinds.reduce((a, [, w]) => a + w, 0);
  const pickKind = () => { let r = Math.random() * total; for (const [n, w] of kinds) { if ((r -= w) < 0) return n; } return kinds[0][0]; };
  const plan = [];
  for (let f = 1; f <= fights; f++) { plan.push('fight'); if (chosen.has(f)) plan.push(`event:${pickKind()}`); }
  plan.push('boss');
  return plan;
}
export const isEvent = (k) => typeof k === 'string' && k.startsWith('event:');

// 살점을 얻을 확률(건너뛰기 'skip' 또는 이긴 적의 등급): 이번 런에 살점을 얻은 수(got)가 늘수록 fleshDecay^got로 줄어든다
export function fleshChance(D, floor, got, kind, mult = 1) {
  const c = D.config;
  const base = kind === 'skip' ? skipChance(D, floor) : kind === 'normal' ? (c.normalWinFleshByFloor?.[Math.min((c.normalWinFleshByFloor?.length || 1) - 1, Math.max(0, floor - 1))] ?? 0) : (c.winFleshChance?.[kind] ?? 0);
  const fm = c.fleshFloorMult?.[Math.min((c.fleshFloorMult?.length || 1) - 1, Math.max(0, floor - 1))] ?? 1;
  return Math.min(1, base * fm * mult * Math.max(c.fleshDecayMin ?? 0, Math.pow(c.fleshDecay ?? 1, got || 0))); // 얻은 살점 수만큼 확률이 줄되, 바닥(fleshDecayMin)은 지켜서 후반에도 층당 1~2개는 나온다
}
// 보상을 안 고를 때 살점을 얻을 확률: 층별 표(skipFleshChanceByFloor), 없으면 옛 공식
export function skipChance(D, floor) {
  const c = D.config, a = c.skipFleshChanceByFloor;
  if (a && a.length) return a[Math.min(a.length - 1, Math.max(0, floor - 1))];
  return Math.max(c.skipFleshChanceMin ?? 0, (c.skipFleshChance ?? 1) - (c.skipFleshChanceDropPerFloor ?? 0) * (floor - 1));
}

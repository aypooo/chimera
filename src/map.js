// 갈림길 생성. 문마다 환경 태그와 조우(종족·등급)가 정해진다. 환경은 종족 출현 확률을 기울인다.
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => arr.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

export function generateDoors(D, kind, fightIndex, floor = 1) {
  const cfg = D.config;
  const envIds = shuffle(Object.keys(D.environments));
  const races = Object.keys(D.enemies.races);
  if (kind === 'boss') {
    // 보스: 그 층에 나올 수 있는 랭크(bossRankByFloor)의 초월 유닛 중 둘
    const ranks = (D.enemies.bossRankByFloor || [])[Math.min((D.enemies.bossRankByFloor || []).length - 1, floor - 1)];
    const rk = (id) => D.enemies.units[id].rank || D.enemies.races[D.enemies.units[id].race].rank || 'D';
    const pool = ranks ? D.enemies.bosses.filter((id) => ranks.includes(rk(id))) : D.enemies.bosses;
    return shuffle(pool.length >= 2 ? pool : D.enemies.bosses).slice(0, 2).map((bossId, i) => {
      const unit = D.enemies.units[bossId];
      return { envId: envIds[i], tier: 'boss', race: unit.race, enemyIds: [bossId] };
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
  for (let i = 0; i < cfg.floor.doorsPerStep; i++) {
    const envId = envIds[i % envIds.length];
    const env = D.environments[envId];
    // 종족 고르기: 기본 랭크(D)보다 높은 종족은 층별 확률(rankChance)을 넘어야 나온다. 환경 편향도 마찬가지
    const rankOk = (rc) => { const rk = D.enemies.races[rc].rank || 'D'; return rk === 'D' || Math.random() < fl(G?.rankChance?.[rk] ?? [0]); };
    let race = env.raceBias && Math.random() < env.bias && rankOk(env.raceBias) ? env.raceBias : null;
    for (let k = 0; !race && k < 20; k++) { const rc = pick(races); if (rankOk(rc)) race = rc; }
    race ||= pick(races.filter((rc) => (D.enemies.races[rc].rank || 'D') === 'D'));
    const main = unitOf(race, rollGrade());
    const enemyIds = [main.id];
    // 일반 조우는 갈수록 둘이 나올 확률이 오르고, 높은 등급은 가끔 일반 부하를 데려온다
    const escort = main.grade === 'normal' ? 0.2 + 0.08 * fightIndex : main.grade === 'transcend' ? 0 : (fightIndex >= 5 ? 0.4 : 0);
    if (Math.random() < Math.min(0.8, escort)) enemyIds.push(unitOf(race, 'normal').id);
    doors.push({ envId, tier: main.grade === 'normal' ? 'normal' : 'elite', grade: main.grade, race, enemyIds });
  }
  return doors;
}

// 보상 후보: 처치한 적들의 드랍 + 물약 (살점은 보상과 별개로 지급)
export function generateRewards(D, enemyIds, extra) {
  const cfg = D.config;
  const pool = [...new Set(enemyIds.flatMap((id) => D.enemies.units[id].drops))].filter((id) => D.parts[id]);
  const n = cfg.rewardChoices + extra;
  const out = [];
  const isBoss = enemyIds.some((id) => D.enemies.units[id].tier === 'boss');
  // 몸통은 따로 굴린다: torsoRewardChance 확률로 선택지 하나가 몸통(보스는 항상)
  const isTorso = (id) => D.parts[id]?.slot === 'torso';
  const torsos = pool.filter(isTorso);
  if (torsos.length && (isBoss || Math.random() < (cfg.torsoRewardChance ?? 0.3))) out.push({ kind: 'part', id: pick(torsos) });
  const others = pool.filter((id) => !isTorso(id));
  if (isBoss) out.push(...shuffle(others).slice(0, n - out.length).map((id) => ({ kind: 'part', id })));
  if (out.length < n && Math.random() < cfg.potionChance) out.push({ kind: 'potion' });
  const parts = shuffle(others.length ? others : pool);
  let i = 0;
  while (out.length < n) {
    out.push({ kind: 'part', id: parts[i % parts.length] });
    i++;
  }
  return shuffle(out).slice(0, n); // 보스도 선택지 수는 같다
}

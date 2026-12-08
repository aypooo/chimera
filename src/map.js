// 갈림길 생성. 문마다 환경 태그와 조우(종족·등급)가 정해진다. 환경은 종족 출현 확률을 기울인다.
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => arr.map((v) => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);

export function generateDoors(D, kind, fightIndex, floor = 1) {
  const cfg = D.config;
  const envIds = shuffle(Object.keys(D.environments));
  const races = Object.keys(D.enemies.races);
  if (kind === 'boss') {
    return shuffle(D.enemies.bosses).slice(0, 2).map((bossId, i) => {
      const unit = D.enemies.units[bossId];
      return { envId: envIds[i], tier: 'boss', race: unit.race, enemyIds: [bossId] };
    });
  }
  const doors = [];
  for (let i = 0; i < cfg.floor.doorsPerStep; i++) {
    const envId = envIds[i % envIds.length];
    const env = D.environments[envId];
    const race = env.raceBias && Math.random() < env.bias ? env.raceBias : pick(races);
    const elite = fightIndex >= 2 && Math.random() < cfg.eliteChance + (cfg.eliteChancePerFloor ?? 0) * (floor - 1);
    const r = D.enemies.races[race];
    const enemyIds = [];
    if (elite) {
      enemyIds.push(pick(r.elite));
      if (fightIndex >= 5 && Math.random() < 0.5) enemyIds.push(pick(r.normal));
    } else {
      enemyIds.push(pick(r.normal));
      if (Math.random() < 0.2 + 0.08 * fightIndex) enemyIds.push(pick(r.normal));
    }
    doors.push({ envId, tier: elite ? 'elite' : 'normal', race, enemyIds });
  }
  return doors;
}

// 보상 후보: 처치한 적들의 드랍 + 물약 (살점은 보상과 별개로 지급)
export function generateRewards(D, enemyIds, extra) {
  const cfg = D.config;
  const pool = [...new Set(enemyIds.flatMap((id) => D.enemies.units[id].drops))];
  const n = cfg.rewardChoices + extra;
  const out = [];
  const isBoss = enemyIds.some((id) => D.enemies.units[id].tier === 'boss');
  if (isBoss) out.push(...shuffle(pool).slice(0, n).map((id) => ({ kind: 'part', id })));
  if (Math.random() < cfg.potionChance) out.push({ kind: 'potion' });
  const parts = shuffle(pool);
  let i = 0;
  while (out.length < n) {
    out.push({ kind: 'part', id: parts[i % parts.length] });
    i++;
  }
  return shuffle(out).slice(0, n); // 보스도 선택지 수는 같다
}

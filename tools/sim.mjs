// 밸런스 확인용 헤드리스 전투 시뮬레이터.
// 사용: node tools/sim.mjs [반복 횟수]
// 시작 신체로 각 적과 싸운 결과(승률, 평균 전투 시간, 남은 체력)를 출력한다.
import { readFileSync } from 'node:fs';
import { createBody, computePlayer } from '../src/body.js';
import { Battle, playerUnit, enemyUnit } from '../src/combat.js';

const load = (f) => { const j = JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))); delete j._comment; return j; };
const D = Object.fromEntries(['config', 'body', 'parts', 'traits', 'enemies', 'environments'].map((f) => [f, load(f)]));
const N = Number(process.argv[2] || 200);

function run(enemyIds, fightIndex, envId = null, body = createBody(D)) {
  const p = computePlayer(D, body);
  const scale = 1 + D.config.enemyScalePerFight * fightIndex;
  const b = new Battle(D, playerUnit(D, p, p.maxHp, new Set()), enemyIds.map((id) => enemyUnit(D, id, scale)), envId ? D.environments[envId] : null);
  let t = 0;
  while (!b.result && t < 120) { b.update(0.05); t += 0.05; }
  return { win: b.result === 'win', time: b.time, hpLeft: b.player.hp / b.player.maxHp };
}

console.log('적 \t\t\t전투# 승률 평균시간 남은HP');
for (const [ids, fi] of [[['goblin_slave'], 0], [['orc_grunt'], 0], [['skeleton'], 0], [['goblin_slave', 'goblin_slave'], 3], [['goblin_looter'], 3], [['orc_warrior'], 3], [['skeleton_soldier'], 3], [['cave_spider'], 0], [['blade_mantis'], 0], [['cave_spider', 'blade_mantis'], 3], [['spider_matriarch'], 3], [['harpy'], 0], [['lizardman'], 0], [['harpy_matron'], 3], [['lizard_chief'], 3], [['skeleton_soldier'], 3]]) {
  let w = 0, t = 0, hp = 0;
  for (let i = 0; i < N; i++) { const r = run(ids, fi); w += r.win; t += r.time; hp += r.hpLeft; }
  console.log(`${ids.join('+').padEnd(24)}\t${fi + 1}\t${(w / N * 100).toFixed(0)}%\t${(t / N).toFixed(1)}s\t${(hp / N * 100).toFixed(0)}%`);
}

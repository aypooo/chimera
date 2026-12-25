// 재설계 규칙 난이도 측정: 문을 아무렇게나 고르는 봇(blind)과 지역의 체질을 보고 고르는 봇(region)을 같이 잰다.
// 사용: node tools/redesign-sim.mjs [성향] [blind|region] [초] [판 수 상한]   HPM·ATKM·OVR 환경변수로 수치를 잠깐 바꿔 볼 수 있다.
import { readFileSync } from 'node:fs';
import { botRun, botSummary } from '../src/bot.js';
import { Battle, playerUnit, enemyUnit } from '../src/combat.js';
import { raceChances } from '../src/map.js';

const load = (f) => { const j = JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))); delete j._comment; return j; };
const D = Object.fromEntries(['config', 'body', 'parts', 'traits', 'enemies', 'environments'].map((f) => [f, load(f)]));
const [, , style = 'balanced', mode = 'blind', sec = '60', cap = '9999'] = process.argv;
const each = (env, key) => { if (!process.env[env]) return; const a = process.env[env].split(',').map(Number); D.config.difficulty.floors.forEach((f, i) => { f[key] = f[key].map((v) => v * a[Math.min(a.length - 1, i)]); }); };
each('HPM', 'hp'); each('ATKM', 'atk');
if (process.env.OVR) Object.assign(D.config, JSON.parse(process.env.OVR));

const open = D.config.meta.encounterRaces;
// 문에 보이는 것(지역)만 알고 고른다: 그 지역에서 나올 종족을 확률대로 뽑아 몇 번 모의 전투를 해 보고 남는 체력이 가장 많은 문
function chooseDoor({ p, doors, kind, fight, floor, hp }) {
  const N = kind === 'boss' ? 3 : 4;
  const score = (d) => {
    let s = 0;
    for (let i = 0; i < N; i++) {
      let id = d.enemyIds[0];
      if (kind !== 'boss') { let r = Math.random(); const L = raceChances(D, D.environments[d.envId], floor, open); const race = (L.find(([, q]) => (r -= q) < 0) || L[0])[0]; id = D.enemies.races[race].normal[0]; }
      const b = new Battle(D, playerUnit(D, p, hp, new Set()), [enemyUnit(D, id, { fight, floor, boss: kind === 'boss' })], D.environments[d.envId]);
      while (!b.result && b.time < 90) b.update(0.1);
      s += b.result === 'win' ? 1 + Math.max(0, b.player.hp) / p.maxHp : 0;
    }
    return s;
  };
  return doors.map((d) => [score(d), d]).sort((a, b) => b[0] - a[0])[0][1];
}
const F = {}, nat = {};
const onFight = (f) => {
  const k = f.floor, x = (F[k] ??= { hits: [], sec: 0, n: 0, rank: {} });
  x.n++; x.sec += f.sec;
  for (const s of Object.values(f.battle.stats.skills)) if (s.side === 'player' && s.hits > 0) x.hits.push([s.dmg / s.hits, s.hits]);
  const e = f.battle.enemies[0]; x.rank[e.rank] = (x.rank[e.rank] || 0) + 1;
  const m = (nat[e.nature?.key] ??= [0, 0]); m[0]++; if (f.win) m[1]++;
};
const t0 = Date.now(), res = [];
while (Date.now() - t0 < sec * 1000 && res.length < cap) res.push(botRun(D, style, { onFight, ...(mode === 'region' ? { chooseDoor } : {}) }));
const s = botSummary(D, res), q = (a, w) => { a.sort((x, y) => x[0] - y[0]); const tot = a.reduce((n, x) => n + x[1], 0); let c = 0; for (const [v, n] of a) { c += n; if (c >= tot * w) return v.toFixed(0); } return '-'; };
console.log(style, mode, `${s.n}판`, '층 통과', s.floorEnd.map((v) => v.toFixed(0)).join('/'), '완주', s.win.toFixed(0));
if (process.env.DETAIL) {
  for (const [k, x] of Object.entries(F)) console.log(`  ${k}층 전투 ${x.n} 평균 ${(x.sec / x.n).toFixed(1)}초 한 대 피해 25·50·75% ${[0.25, 0.5, 0.75].map((w) => q(x.hits, w)).join('·')} 적 랭크 ${JSON.stringify(x.rank)}`);
  console.log('  체질별 승률', Object.entries(nat).map(([k, [n, w]]) => `${k} ${((w / n) * 100).toFixed(1)}(${n})`).join(' '));
}

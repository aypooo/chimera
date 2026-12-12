// 1런 전체를 자동 플레이하는 봇 시뮬레이터. 로직은 src/bot.js(테스트 탭과 공유).
// 사용: node tools/runsim.mjs [판 수] [성향]   성향: random(기본) | attack | defense | evasion | balanced | core | all(전부 비교표)
//       (config 덮어쓰기: OVR='{"enemyStatMult":0.8}' node tools/runsim.mjs)
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { botRun, botSummary, BOT_STYLES } from '../src/bot.js';

const load = (f) => { const j = JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))); delete j._comment; return j; };
const D = Object.fromEntries(['config', 'body', 'parts', 'traits', 'enemies', 'environments'].map((f) => [f, load(f)]));
if (process.env.OVR) Object.assign(D.config, JSON.parse(process.env.OVR));
if (process.env.HPM) { const a = process.env.HPM.split(',').map(Number); D.config.difficulty.floors.forEach((f, i) => { const m = a[Math.min(a.length - 1, i)]; f.hp = f.hp.map((v) => v * m); }); } // HPM=층별 체력 추가 배수(곱)
if (process.env.ATKM) { const a = process.env.ATKM.split(',').map(Number); D.config.difficulty.floors.forEach((f, i) => { const m = a[Math.min(a.length - 1, i)]; f.atk = f.atk.map((v) => v * m); }); } // ATKM=층별 공격 추가 배수(곱)
if (process.env.ATKSHARE) D.config.difficulty.early.atkShare = Number(process.env.ATKSHARE);
const N = Number(process.argv[2] || 300);
const arg = process.argv[3] || 'random';
const keys = arg === 'all' ? Object.keys(BOT_STYLES) : [arg];
const floors = D.config.floorCount ?? 1;
const RO = process.env.START ? { startFloor: Number(process.env.START), easy: Number(process.env.EASY || 0.3) } : {}; // 후반 검증: START=5 이면 4층까지는 약한 적으로 키우고 5층부터 실제 난이도
const rows = [];
const isJson = process.argv.includes('--json');
if (keys.length > 1) { // 성향 전부: 성향마다 자식 프로세스로 나눠 병렬 실행
  const jobs = keys.map((k) => new Promise((res) => { let out = ''; const c = spawn(process.execPath, [new URL(import.meta.url).pathname, String(N), k, '--json'], { env: process.env }); c.stdout.on('data', (d) => (out += d)); c.on('close', () => res({ k, s: JSON.parse(out) })); }));
  rows.push(...(await Promise.all(jobs)));
}
for (const k of keys.length > 1 ? [] : keys) {
  const res = Array.from({ length: N }, () => botRun(D, k, RO));
  const s = botSummary(D, res);
  rows.push({ k, s });
  if (isJson) console.log(JSON.stringify(s));
  else {
    const deaths = {};
    for (const r of res) if (!r.won) deaths[r.fight + 1] = (deaths[r.fight + 1] || 0) + 1;
    console.log(`${BOT_STYLES[k].name} ${floors}층 완주 ${s.win.toFixed(0)}% (${N}판) · 10전까지 생존 ${s.alive10.toFixed(0)}% · ` + s.floorEnd.map((v, i) => `${i + 1}층 끝 ${v.toFixed(0)}%`).join(' · '));
    console.log(`판당 평균 살점 ${s.flesh.toFixed(1)}개 · 평균 전투 ${s.avgFight.toFixed(1)}회`);
    console.log('사망 위치(전투 번호):', Object.entries(deaths).map(([f, n]) => `${f}전 ${n}`).join(', ') || '없음');
  }
}
if (keys.length > 1) {
  console.log(`성향 | 10전 생존 | ${Array.from({ length: floors }, (_, i) => `${i + 1}층 끝`).join(' | ')} | 완주 | 평균 전투`);
  for (const { k, s } of rows) console.log(`${BOT_STYLES[k].name} | ${s.alive10.toFixed(0)}% | ${s.floorEnd.map((v) => v.toFixed(0) + '%').join(' | ')} | ${s.win.toFixed(0)}% | ${s.avgFight.toFixed(1)}`);
}

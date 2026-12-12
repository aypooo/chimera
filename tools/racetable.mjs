// 종족별 시작 몸 능력치 합계표 (적 일반 배수 적용 전). node tools/racetable.mjs [--md]
import { readFileSync } from 'node:fs';
import { createRaceBody, computePlayer, partSize } from '../src/body.js';
const load = (f) => { const j = JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))); delete j._comment; return j; };
const D = Object.fromEntries(['config', 'body', 'parts', 'traits', 'enemies', 'environments'].map((f) => [f, load(f)]));
const KO = { str: '힘', agi: '민첩', int: '지능', dur: '내구', vit: '건강', spi: '정신' };
const ord = { S: 0, A: 1, B: 2, C: 3, D: 4 };
const rows = [];
for (const [id, r] of Object.entries(D.enemies.races)) {
  const body = createRaceBody(D, id), P = computePlayer(D, body);
  const base = {}, cells = body.parts.reduce((a, p) => a + (partSize(D, p).reduce((x, y) => x * y, 1)), 0);
  for (const p of body.parts) for (const [k, v] of Object.entries(D.parts[p.id].stats)) base[k] = (base[k] || 0) + v;
  rows.push({ id, name: r.name, rank: r.rank, P, base, cells, units: ['normal', 'elite', 'chief', 'transcend'].map((g) => (r[g] || []).length).join('/') });
}
rows.sort((a, b) => ord[a.rank] - ord[b.rank] || a.name.localeCompare(b.name));
console.log('| 종족 | 랭크 | 체력 | 공격 | 방어 | 마공 | 회피 | 속도 | 파츠 스탯 합 | 유닛 수(일반/정예/우두머리/초월) |\n|---|---|---|---|---|---|---|---|---|---|');
for (const x of rows) console.log(`| ${x.name} | ${x.rank} | ${Math.round(x.P.maxHp)} | ${x.P.atk.toFixed(0)} | ${x.P.def.toFixed(0)} | ${x.P.matk.toFixed(0)} | ${x.P.eva.toFixed(0)} | ${x.P.speed.toFixed(2)} | ${Object.entries(x.base).map(([k, v]) => KO[k] + (v >= 0 ? '+' : '') + v).join(' ')} (합 ${Object.values(x.base).reduce((a, b) => a + b, 0)}) | ${x.units} |`);

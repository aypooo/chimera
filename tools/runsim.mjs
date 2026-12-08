// 1층 전체를 "아무거나 고르는" 플레이어로 돌려 보는 시뮬레이터.
// 문·전리품을 무작위로 고르고, 파츠는 흡수 > 빈자리 > 맞바꾸기 순으로 대충 끼운다.
// 사용: node tools/runsim.mjs [판 수]  (config 덮어쓰기: OVR='{"enemyStatMult":0.8}' node tools/runsim.mjs)
import { readFileSync } from 'node:fs';
import {
  createBody, computePlayer, makePart, canPlace, placePart, removePart, partSize,
  connectedSet, expansionZone, expand, socketCount, zoneFor,
} from '../src/body.js';
import { Battle, playerUnit, enemyUnit } from '../src/combat.js';
import { generateDoors, generateRewards } from '../src/map.js';

const load = (f) => { const j = JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))); delete j._comment; return j; };
const D = Object.fromEntries(['config', 'body', 'parts', 'traits', 'enemies', 'environments'].map((f) => [f, load(f)]));
if (process.env.OVR) Object.assign(D.config, JSON.parse(process.env.OVR));
const N = Number(process.argv[2] || 300);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const absorbable = (p, q) => { const a = D.parts[p.id], b = D.parts[q.id]; return a.race === b.race && a.slot === b.slot && a.socket === b.socket && q.level < D.config.maxPartLevel; };

function equipRandomly(body, p) {
  const all = body.parts.flatMap((q) => [q, ...q.organs]);
  const same = all.find((q) => absorbable(p, q));
  if (same) { same.level++; return 'absorb'; }
  if (D.parts[p.id].slot === 'organ') {
    const host = body.parts.find((q) => D.parts[q.id].sockets?.type === D.parts[p.id].socket && q.organs.length < socketCount(D, body, q));
    if (host) { host.organs.push(p); return 'socket'; }
    const full = body.parts.filter((q) => D.parts[q.id].sockets?.type === D.parts[p.id].socket && q.organs.length);
    if (full.length && Math.random() < 0.5) { const h = pick(full); h.organs[Math.floor(Math.random() * h.organs.length)] = p; return 'swap'; }
    return 'discard';
  }
  // 몸에 이어지는 빈자리
  const spots = [];
  for (const rot of [false, true]) {
    p.rot = rot;
    for (let y = 0; y < body.h; y++) for (let x = 0; x < body.w; x++) {
      if (!canPlace(D, body, p, x, y)) continue;
      placePart(D, body, p, x, y);
      if (connectedSet(D, body).has(p)) spots.push([x, y, rot]);
      removePart(body, p);
    }
  }
  if (spots.length) { const [x, y, rot] = pick(spots); p.rot = rot; placePart(D, body, p, x, y); return 'place'; }
  const swaps = body.parts.filter((q) => D.parts[q.id].slot === D.parts[p.id].slot); // 팔은 팔과, 다리는 다리와
  if (swaps.length && Math.random() < 0.6) {
    const q = pick(swaps), at = [q.x, q.y];
    removePart(body, q);
    for (const rot of [false, true]) { p.rot = rot; if (placePart(D, body, p, ...at)) { if (q.organs.length && p.organs) p.organs.push(...q.organs.slice(0, socketCount(D, body, p))); return 'swap'; } }
    placePart(D, body, q, ...at);
  }
  return 'discard';
}

function run() {
  const body = createBody(D);
  let wounds = 0, fight = 0;
  for (const kind of D.config.floor.steps) {
    const p = computePlayer(D, body);
    if (kind === 'altar') {
      // 봉합(회복)과 단련(무작위 파츠 레벨 +1) 중 아무거나
      const live = [...connectedSet(D, body)].flatMap((q) => [q, ...q.organs]).filter((q) => q.level < D.config.maxPartLevel);
      if (Math.random() < 0.5 && live.length) pick(live).level++;
      else wounds = Math.max(0, wounds - Math.round(p.maxHp * D.config.sutureHealPct));
      continue;
    }
    const door = pick(generateDoors(D, kind, fight));
    const scale = 1 + D.config.enemyScalePerFight * fight;
    const b = new Battle(D, playerUnit(D, p, Math.max(1, p.maxHp - wounds), new Set()), door.enemyIds.map((id) => enemyUnit(D, id, scale)), D.environments[door.envId]);
    while (!b.result && b.time < 180) b.update(0.05);
    if (b.result !== 'win') return { won: false, fight };
    wounds = Math.max(0, p.maxHp - Math.round(b.player.hp) - Math.round(p.maxHp * D.config.postBattleHealPct));
    fight++;
    const r = pick(generateRewards(D, door.enemyIds, Math.min(2, p.traits.plunder || 0)));
    if (r.kind === 'part') equipRandomly(body, makePart(r.id));
    else if (r.kind === 'potion') wounds = Math.max(0, wounds - Math.round(computePlayer(D, body).maxHp * D.config.potionHealPct));
    else {
      const c = [];
      for (let y = 0; y < body.h; y++) for (let x = 0; x < body.w; x++) if (expansionZone(body, x, y)) c.push([x, y]);
      if (c.length) expand(body, ...pick(c));
    }
  }
  return { won: true, fight };
}

const deaths = Array(11).fill(0);
let wins = 0;
for (let i = 0; i < N; i++) { const r = run(); if (r.won) wins++; else deaths[r.fight]++; }
console.log(`무작위 플레이 1층 클리어율 ${(wins / N * 100).toFixed(0)}% (${N}판)`);
console.log('사망 위치(전투 번호):', deaths.map((d, i) => d ? `${i + 1}전 ${d}` : '').filter(Boolean).join(', ') || '없음');

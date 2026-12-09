// 1층 전체를 "아무거나 고르는" 플레이어로 돌려 보는 시뮬레이터.
// 문·전리품을 무작위로 고르고, 파츠는 흡수 > 빈자리 > 맞바꾸기 순으로 대충 끼운다.
// 사용: node tools/runsim.mjs [판 수]  (config 덮어쓰기: OVR='{"enemyStatMult":0.8}' node tools/runsim.mjs)
import { readFileSync } from 'node:fs';
import {
  createBody, computePlayer, makePart, canPlace, placePart, removePart, partSize,
  connectedSet, expansionZone, expand, socketCount, socketFree, organSlots, zoneFor, rotations, replaceTorso,
} from '../src/body.js';
import { Battle, playerUnit, enemyUnit } from '../src/combat.js';
import { generateDoors, buildPlan, generateRewards } from '../src/map.js';

const load = (f) => { const j = JSON.parse(readFileSync(new URL(`../data/${f}.json`, import.meta.url))); delete j._comment; return j; };
const D = Object.fromEntries(['config', 'body', 'parts', 'traits', 'enemies', 'environments'].map((f) => [f, load(f)]));
if (process.env.OVR) Object.assign(D.config, JSON.parse(process.env.OVR));
const N = Number(process.argv[2] || 300);
const POLICY = process.argv[3] || 'random'; // random | int | str | dex(민첩) | steal(흡혈 우선)
import { partStats } from '../src/body.js';
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const absorbable = (p, q) => { const a = D.parts[p.id], b = D.parts[q.id]; return a.race === b.race && a.slot === b.slot && a.socket === b.socket && q.level < D.config.maxPartLevel; };

const score = (id) => {
  if (POLICY === 'random') return 1;
  const d = D.parts[id], st = partStats(D, { id, level: 1 });
  const sk = d.skill?.type;
  if (POLICY === 'int') return (st.int || 0) + (sk === 'magic' ? 3 : 0);
  if (POLICY === 'vit') return (st.vit || 0) * 2 + (d.traits || []).filter((t) => t === 'lifesteal').length * 4 + (st.dur || 0) * 0.5;
  if (POLICY === 'steal') return (d.traits || []).filter((t) => t === 'lifesteal').length * 4 + (st.str || 0);
  if (POLICY === 'dex') return (st.agi || 0) * 1.5 + (d.skill?.base === 'agi' ? 3 : 0);
  return (st.str || 0) + (d.skill?.base === 'str' ? 3 : 0);
};
function equipPolicy(body, p) {
  const sc = score(p.id), slot = D.parts[p.id].slot;
  const all = body.parts.flatMap((q) => [q, ...q.organs]);
  const same = all.find((q) => absorbable(p, q));
  if (same) { same.level++; return 'absorb'; }
  if (slot === 'torso') return 'discard';
  if (slot === 'organ') {
    const host = body.parts.find((q) => D.parts[q.id].sockets?.type === D.parts[p.id].socket && socketFree(D, body, q) >= organSlots(D, p));
    if (host) { host.organs.push(p); return 'socket'; }
    const full = body.parts.filter((q) => D.parts[q.id].sockets?.type === D.parts[p.id].socket && q.organs.length);
    for (const h of full) { const i = h.organs.findIndex((o) => score(o.id) < sc); if (i >= 0) { h.organs[i] = p; return 'swap'; } }
    return 'discard';
  }
  const spots = [];
  for (const rot of rotations(D, p)) {
    p.rot = rot;
    for (let y = 0; y < body.h; y++) for (let x = 0; x < body.w; x++) {
      if (!canPlace(D, body, p, x, y)) continue;
      placePart(D, body, p, x, y);
      if (connectedSet(D, body).has(p)) spots.push([x, y, rot]);
      removePart(body, p);
    }
  }
  if (spots.length) { const [x, y, rot] = pick(spots); p.rot = rot; placePart(D, body, p, x, y); return 'place'; }
  const swaps = body.parts.filter((q) => D.parts[q.id].slot === slot && score(q.id) < sc).sort((a, b) => score(a.id) - score(b.id));
  for (const q of swaps) {
    const at = [q.x, q.y];
    removePart(body, q);
    for (const rot of rotations(D, p)) { p.rot = rot; if (placePart(D, body, p, ...at) && (connectedSet(D, body).has(p) || (removePart(body, p), false))) { if (q.organs.length && p.organs) p.organs.push(...q.organs.slice(0, socketCount(D, body, p))); return 'swap'; } }
    placePart(D, body, q, ...at);
  }
  return 'discard';
}
function equipRandomly(body, p) {
  const all = body.parts.flatMap((q) => [q, ...q.organs]);
  const same = all.find((q) => absorbable(p, q));
  if (same) { same.level++; return 'absorb'; }
  if (D.parts[p.id].slot === 'organ') {
    const host = body.parts.find((q) => D.parts[q.id].sockets?.type === D.parts[p.id].socket && socketFree(D, body, q) >= organSlots(D, p));
    if (host) { host.organs.push(p); return 'socket'; }
    const full = body.parts.filter((q) => D.parts[q.id].sockets?.type === D.parts[p.id].socket && q.organs.length);
    if (full.length && Math.random() < 0.5) { const h = pick(full); h.organs[Math.floor(Math.random() * h.organs.length)] = p; return 'swap'; }
    return 'discard';
  }
  if (D.parts[p.id].slot === 'torso') { // 몸통은 반반 확률로 교체(밀려난 파츠는 버림)
    if (Math.random() < 0.5) return 'discard';
    const old = body.parts.find((q) => D.parts[q.id].slot === 'torso');
    if (old && D.parts[old.id].sockets?.type === D.parts[p.id].sockets?.type) p.organs.push(...old.organs.slice(0, D.parts[p.id].sockets?.count || 0));
    replaceTorso(D, body, p, old);
    return 'torso';
  }
  // 몸에 이어지는 빈자리
  const spots = [];
  for (const rot of rotations(D, p)) {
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
    for (const rot of rotations(D, p)) { p.rot = rot; if (placePart(D, body, p, ...at) && (connectedSet(D, body).has(p) || (removePart(body, p), false))) { if (q.organs.length && p.organs) p.organs.push(...q.organs.slice(0, socketCount(D, body, p))); return 'swap'; } }
    placePart(D, body, q, ...at);
  }
  return 'discard';
}

function growFlesh(body, n) {
  for (let k = 0; k < n; k++) {
    const c = [];
    for (let y = 0; y < body.h; y++) for (let x = 0; x < body.w; x++) if (expansionZone(body, x, y)) c.push([x, y]);
    if (c.length) expand(body, ...pick(c));
  }
}

let fleshTotal = 0;
function run() {
  const body = createBody(D);
  let wounds = 0, fight = 0;
  const floors = D.config.floorCount ?? 1;
  for (let floor = 1; floor <= floors; floor++) {
  if (floor > 1) { wounds = Math.max(0, wounds - Math.round(computePlayer(D, body).maxHp * (D.config.floorClearHealPct ?? 1))); growFlesh(body, D.config.floorClearFlesh ?? 0); fleshTotal += D.config.floorClearFlesh ?? 0; }
  for (const kind of buildPlan(D)) {
    const p = computePlayer(D, body);
    if (kind.startsWith('event:')) {
      if (kind === 'event:sacrifice') continue; // 봇은 제물을 바치지 않는다
      // 봉합(회복)과 단련(무작위 파츠 레벨 +1) 중 아무거나
      const live = [...connectedSet(D, body)].flatMap((q) => [q, ...q.organs]).filter((q) => q.level < D.config.maxPartLevel);
      const r = Math.random();
      if (r < 1 / 3 && live.length) pick(live).level++;
      else if (r < 2 / 3) { growFlesh(body, D.config.altarFlesh ?? 2); fleshTotal += D.config.altarFlesh ?? 2; }
      else wounds = Math.max(0, wounds - Math.round(p.maxHp * D.config.sutureHealPct));
      continue;
    }
    const door = pick(generateDoors(D, kind, fight, floor));
    const scale = (1 + D.config.enemyScalePerFight * fight) * (D.config.enemyFloorMult ?? 1) ** (floor - 1);
    const b = new Battle(D, playerUnit(D, p, Math.max(1, p.maxHp - wounds), new Set()), door.enemyIds.map((id) => enemyUnit(D, id, scale)), D.environments[door.envId]);
    while (!b.result && b.time < 180) b.update(0.05);
    if (b.result !== 'win') return { won: false, fight, floor, by: door.enemyIds.join('+'), stats: p };
    wounds = Math.max(0, p.maxHp - Math.round(b.player.hp) - Math.round(p.maxHp * (D.config.postBattleHealPct + (p.healBonus || 0))));
    fight++;
    const rs = generateRewards(D, door.enemyIds, 0);
    let r;
    if (POLICY === 'random') r = pick([...rs, null]);
    else {
      const parts = rs.filter((x) => x.kind === 'part').map((x) => ({ x, s: score(x.id) })).sort((a, b) => b.s - a.s);
      const pot = rs.find((x) => x.kind === 'potion');
      const hurt = wounds > p.maxHp * 0.4;
      if (parts.length && parts[0].s >= 2 && !(hurt && pot)) r = parts[0].x; else r = pot || (parts.length && parts[0].s >= 1 ? parts[0].x : null);
    }
    // 무작위 플레이어: 보상 후보와 "안 고르기(살점)" 중 하나를 고른다. 살점은 받는 즉시 아무 데나 붙인다.
    if (!r) {
      const ch = Math.max(D.config.skipFleshChanceMin ?? 0, (D.config.skipFleshChance ?? 1) - (D.config.skipFleshChanceDropPerFloor ?? 0) * (floor - 1));
      if (Math.random() < ch) { growFlesh(body, D.config.skipRewardFlesh ?? 0); fleshTotal += D.config.skipRewardFlesh ?? 0; }
    }
    else if (r.kind === 'part') (POLICY === 'random' ? equipRandomly : equipPolicy)(body, makePart(r.id, r.level || 1));
    else if (r.kind === 'potion') wounds = Math.max(0, wounds - Math.round(computePlayer(D, body).maxHp * D.config.potionHealPct));
  }
  }
  return { won: true, fight };
}

const PER = D.config.floor.steps.length;
const TOTAL = PER * (D.config.floorCount ?? 1);
const deaths = Array(TOTAL + 1).fill(0);
let wins = 0; const cause = {}; const prof = { maxHp: 0, atk: 0, matk: 0, def: 0, mdef: 0, n: 0 };
for (let i = 0; i < N; i++) { const r = run(); if (r.won) wins++; else { deaths[r.fight]++; for (const id of new Set(r.by.split('+'))) cause[id] = (cause[id] || 0) + 1; for (const k of ['maxHp', 'atk', 'matk', 'def', 'mdef']) prof[k] += r.stats[k]; prof.n++; } }
const alive = (k) => 100 - deaths.slice(0, k).reduce((a, b) => a + b, 0) / N * 100;
console.log(`무작위 플레이 ${D.config.floorCount ?? 1}층(${TOTAL}전) 완주 ${(wins / N * 100).toFixed(0)}% (${N}판) · 10전까지 생존 ${alive(10).toFixed(0)}% · ` + Array.from({ length: D.config.floorCount ?? 1 }, (_, i) => `${i + 1}층 끝 ${alive(PER * (i + 1)).toFixed(0)}%`).join(' · '));
console.log(`판당 평균 살점 ${(fleshTotal / N).toFixed(1)}개`);
console.log('정책:', POLICY, '| 사망 시점 평균 능력치', ['maxHp', 'atk', 'matk', 'def', 'mdef'].map((k) => `${k} ${(prof[k] / Math.max(1, prof.n)).toFixed(0)}`).join(' '));
console.log('사망 원인 상위:', Object.entries(cause).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${v}`).join(', '));
console.log('평균 도달 전투 수:', (deaths.reduce((a, d, i) => a + d * i, 0) / Math.max(1, N - wins) ).toFixed(1), '(사망한 판 기준)');
console.log('사망 위치(전투 번호):', deaths.map((d, i) => d ? `${i + 1}전 ${d}` : '').filter(Boolean).join(', ') || '없음');

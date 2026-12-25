// 봇 플레이어: 무작위 또는 "성향"(공격·방어·회피·균형·핵심 우선)을 가지고 1런을 자동으로 플레이한다.
// tools/runsim.mjs(콘솔)와 테스트 탭(브라우저)이 같이 쓴다.
import {
  createBody, computePlayer, makePart, canPlace, occupancy, placePart, removePart,
  connectedSet, mainTorso, onBody, attachTouches, isJoint, expansionZone, expand, socketCount, socketFree, organSlots, rotations, replaceTorso,
} from './body.js';
import { Battle, playerUnit, enemyUnit } from './combat.js';
import { generateDoors, buildPlan, generateRewards, fleshChance, rollLayoutRules } from './map.js';

const botPick = (a) => a[Math.floor(Math.random() * a.length)];
const botAbsorbable = (D, p, q) => { const a = D.parts[p.id], b = D.parts[q.id]; return a.race === b.race && a.slot === b.slot && a.socket === b.socket && q.level < D.config.maxPartLevel; };

// p를 (x, y)에 놓으면 작동하는가. connectedSet을 자리마다 다시 만들지 않는 빠른 판정(occ는 p를 뺀 점유표). 확장 마디가 있을 때만 원래 계산을 쓴다.
function botWorksAt(D, body, p, x, y, occ, torso) {
  p.x = x; p.y = y;
  let ok = false;
  if (torso && onBody(body, D, p)) {
    ok = attachTouches(D, p, occ, torso);
    if (!ok && body.parts.some((q) => q !== p && isJoint(D, q))) { body.parts.push(p); ok = connectedSet(D, body).has(p); body.parts.pop(); }
  }
  p.x = null; p.y = null;
  return ok;
}
function botEquip(D, body, p) {
  const all = body.parts.flatMap((q) => [q, ...q.organs]);
  const same = all.find((q) => botAbsorbable(D, p, q));
  if (same) { same.level++; return 'absorb'; }
  if (D.parts[p.id].slot === 'organ') {
    const host = body.parts.find((q) => D.parts[q.id].sockets?.type === D.parts[p.id].socket && socketFree(D, body, q) >= organSlots(D, p));
    if (host) { host.organs.push(p); return 'socket'; }
    const full = body.parts.filter((q) => D.parts[q.id].sockets?.type === D.parts[p.id].socket && q.organs.length);
    if (full.length && Math.random() < 0.5) { const h = botPick(full); h.organs[Math.floor(Math.random() * h.organs.length)] = p; return 'swap'; }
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
  const tor = mainTorso(D, body), occ0 = occupancy(D, body, p.uid); // 위치마다 다시 만들지 않는다(놓았다 빼도 같은 상태)
  for (const rot of rotations(D, p)) {
    p.rot = rot;
    for (let y = 0; y < body.h; y++) for (let x = 0; x < body.w; x++) {
      if (canPlace(D, body, p, x, y, occ0) && botWorksAt(D, body, p, x, y, occ0, tor)) spots.push([x, y, rot]);
    }
  }
  if (spots.length) { const [x, y, rot] = botPick(spots); p.rot = rot; placePart(D, body, p, x, y); return 'place'; }
  const swaps = body.parts.filter((q) => D.parts[q.id].slot === D.parts[p.id].slot); // 팔은 팔과, 다리는 다리와
  if (swaps.length && Math.random() < 0.6) {
    const q = botPick(swaps), at = [q.x, q.y];
    removePart(body, q);
    for (const rot of rotations(D, p)) { p.rot = rot; if (placePart(D, body, p, ...at) && (connectedSet(D, body).has(p) || (removePart(body, p), false))) { if (q.organs.length && p.organs) p.organs.push(...q.organs.slice(0, socketCount(D, body, p))); return 'swap'; } }
    placePart(D, body, q, ...at);
  }
  return 'discard';
}

function botGrow(body, n) {
  for (let k = 0; k < n; k++) {
    const c = [];
    for (let y = 0; y < body.h; y++) for (let x = 0; x < body.w; x++) if (expansionZone(body, x, y)) c.push([x, y]);
    if (c.length) expand(body, ...botPick(c));
  }
}

// 성향: dps(스킬 초당 피해)·체력·방어(방어+마방)·회피·속도에 둔 가중치와 특성 보너스. 값은 "그 성향이 현실 플레이어가 할 법한 선택"을 단순화한 것.
export const BOT_STYLES = {
  random: { name: '무작위' },
  none: { name: '무보상(아무것도 안 줍는 봇)', none: true, w: { dps: 1, hp: 1, def: 1, eva: 1, speed: 1 }, traits: {} }, // 난이도 기준선: 보상·제단을 전부 무시한 기본 몸
  attack: { name: '공격형', w: { dps: 3, hp: 0.5, def: 0.5, eva: 0.3, speed: 1 }, traits: { lifesteal: 0.3, execution: 0.2, frenzy: 0.3, venom: 0.15, bleed: 0.15, stun: 0.1, keen: 0.25, hunter: 0.2, pierce: 0.25 } },
  magic: { name: '마법형', build: 'magic', w: { dps: 3, hp: 0.6, def: 0.3, eva: 0.5, speed: 1.2 }, traits: { arcane: 0.35, spellpierce: 0.3, ignite: 0.25, quicken: 0.3, venom: 0.1 } },
  phys: { name: '물리형', build: 'phys', w: { dps: 3, hp: 0.6, def: 0.5, eva: 0.4, speed: 1 }, traits: { keen: 0.3, hunter: 0.25, pierce: 0.3, execution: 0.2, frenzy: 0.2, bleed: 0.1 } },
  defense: { name: '방어형', w: { dps: 1, hp: 2, def: 2, eva: 0.5, speed: 0.3 }, traits: { hardened: 0.3, regen: 0.3, spiked: 0.2, tenacity: 0.2, antidote: 0.15, clot: 0.15, fireproof: 0.15, coldblood: 0.15, steadfast: 0.15 } },
  evasion: { name: '회피형', w: { dps: 1, hp: 0.7, def: 0.3, eva: 3, speed: 1.5 }, traits: { light: 0.2, flight: 0.2, agile: 0.3 } },
  balanced: { name: '균형형', w: { dps: 1.5, hp: 1, def: 1, eva: 1, speed: 1 }, traits: {} },
  core: { name: '핵심 우선형', w: { dps: 1.5, hp: 1, def: 1, eva: 1, speed: 1 }, traits: {}, coreBonus: 0.2 },
};
const BOT_EPS = 0.15; // 성향 없이 무작위로 고를 확률(현실 플레이어의 실수·변덕)

function botMetrics(D, body, st = {}) {
  const p = computePlayer(D, body, { layout: st.layout });
  const sb = D.config.skillBase || {};
  const off = st.offBuild ?? 0.25; // 빌드 성향: 선택한 계열(마법/물리) 스킬만 온전히 쳐주고 다른 계열은 offBuild 비율만 쳐준다
  const dps = p.skills.reduce((a, s) => a + ((s.type === 'magic' ? p.matk : p.atk) * s.power * (s.hits || 1) * (s.type === 'magic' ? (sb.int?.mult ?? 1) : (sb.str?.mult ?? 1)) * (st.build ? (s.type === (st.build === 'magic' ? 'magic' : 'phys') ? 1 : off) : 1)) / s.cd, 0);
  const tc = { ...p.traits };
  for (const s of p.skills) for (const [t, n] of Object.entries(s.bound || {})) tc[t] = (tc[t] || 0) + n;
  return { p, dps, hp: p.maxHp, def: p.def + p.mdef, eva: p.eva + 10, speed: p.speed, tc, core: body.parts.filter((q) => D.parts[q.id].core).length };
}
function botValue(D, body, st, ref) {
  const m = botMetrics(D, body, st), w = st.w;
  let v = w.dps * (m.dps / (ref.dps || 1)) + w.hp * (m.hp / ref.hp) + w.def * (m.def / (ref.def || 1)) + w.eva * (m.eva / ref.eva) + w.speed * (m.speed / ref.speed);
  for (const [t, x] of Object.entries(st.traits || {})) v += x * (m.tc[t] || 0);
  if (st.coreBonus) v += st.coreBonus * m.core;
  for (const b of m.p.raceBonus) if (b.on && b.inst) v += b.at >= 4 ? 0.7 : 0.3; // 종족 본능은 능력치에 안 보이므로 대략의 값어치를 더한다(약식 측정: 2파츠 +6%p, 4파츠 +15%p)
  return v;
}

// 보상 부품을 끼운 결과 중 성향 가치가 가장 높은 몸을 돌려준다(시도 횟수만큼 무작위 배치). 이득이 없으면 null.
function botBestEquip(D, body, r, st, ref, trials = 2) {
  const base = botValue(D, body, st, ref);
  let best = null, bv = base + 1e-6;
  for (let t = 0; t < trials; t++) {
    const b2 = structuredClone(body);
    botEquip(D, b2, makePart(r.id, r.level || 1, r.q));
    const v = botValue(D, b2, st, ref);
    if (v > bv) { bv = v; best = b2; }
  }
  return best ? { body: best, gain: bv - base } : null;
}

// 다시 배치: 층의 배치 벌에 맞춰 같은 파츠를 이미 열린 칸 안에서 다시 놓아 보고, 성향 가치가 가장 높은 배치를 고른다.
function botRelayout(D, body, st, ref, tries = 40) {
  let best = body, bv = botValue(D, body, st, ref);
  for (let t = 0; t < tries; t++) {
    const b = structuredClone(body), T = mainTorso(D, b), live = [...connectedSet(D, b)].filter((p) => p !== T);
    b.parts = b.parts.filter((p) => p === T || !live.includes(p));
    const cells = (p) => (D.parts[p.id].shape ? 1 : 0) + D.parts[p.id].size[0] * D.parts[p.id].size[1];
    live.sort((a, c) => cells(c) - cells(a) + (Math.random() - 0.5) * 4); // 큰 파츠부터(약간 섞어서)
    let ok = true;
    for (const p of live) {
      const spots = [], occ = occupancy(D, b, p.uid);
      for (const rot of rotations(D, p)) {
        p.rot = rot;
        for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
          if (canPlace(D, b, p, x, y, occ) && botWorksAt(D, b, p, x, y, occ, T)) spots.push([x, y, rot]);
        }
      }
      if (!spots.length) { ok = false; break; }
      const [x, y, rot] = botPick(spots); p.rot = rot; placePart(D, b, p, x, y);
    }
    if (!ok) continue;
    const v = botValue(D, b, st, ref);
    if (v > bv + 1e-6) { bv = v; best = b; }
  }
  return best;
}

// 1런을 끝까지 플레이. styleKey가 random이면 예전 runsim과 같은 무작위 플레이.
export function botRun(D, styleKey = 'random', ro = {}) {
  // ro.startFloor: 그 층 전까지는 적을 ro.easy배(기본 0.3)로 약하게 해 몸만 키우고, 그 층부터 실제 난이도로 겨룬다(후반 검증용)
  const st = { ...(BOT_STYLES[styleKey] || BOT_STYLES.random) }, rnd = styleKey === 'random';
  let body = createBody(D);
  const ref0 = botMetrics(D, body, st), ref = { dps: ref0.dps, hp: ref0.hp, def: ref0.def, eva: ref0.eva, speed: ref0.speed };
  let wounds = 0, fight = 0, flesh = 0, fgot = 0;
  const floors = D.config.floorCount ?? 1, rules = rollLayoutRules(D);
  for (let floor = 1; floor <= floors; floor++) {
    st.layout = rules[floor - 1];
    if (st.layout && !rnd && !st.none && !ro.noRelayout) body = botRelayout(D, body, st, ref);
    if (floor > 1) { wounds = Math.max(0, wounds - Math.round(computePlayer(D, body).maxHp * (D.config.floorClearHealPct ?? 1))); botGrow(body, D.config.floorClearFlesh ?? 0); flesh += D.config.floorClearFlesh ?? 0; }
    for (const kind of buildPlan(D)) {
      const p = computePlayer(D, body, { layout: st.layout });
      if (kind.startsWith('event:')) {
        if (st.none) continue;
        if (kind === 'event:sacrifice') continue;
        const live = [...connectedSet(D, body)].flatMap((q) => [q, ...q.organs]).filter((q) => q.level < D.config.maxPartLevel);
        if (rnd || Math.random() < BOT_EPS) {
          const r = Math.random();
          if (r < 1 / 3 && live.length) botPick(live).level++;
          else if (r < 2 / 3) { botGrow(body, D.config.altarFlesh ?? 2); flesh += D.config.altarFlesh ?? 2; fgot += D.config.altarFlesh ?? 2; }
          else wounds = Math.max(0, wounds - Math.round(p.maxHp * D.config.sutureHealPct));
        } else if (wounds > p.maxHp * 0.5) wounds = Math.max(0, wounds - Math.round(p.maxHp * D.config.sutureHealPct));
        else if (live.length) { // 단련: 성향 가치가 가장 크게 오르는 파츠
          let bq = null, bv = botValue(D, body, st, ref);
          for (const q of live) { q.level++; const v = botValue(D, body, st, ref); q.level--; if (v > bv) { bv = v; bq = q; } }
          if (bq) bq.level++; else { botGrow(body, D.config.altarFlesh ?? 2); flesh += D.config.altarFlesh ?? 2; fgot += D.config.altarFlesh ?? 2; }
        } else { botGrow(body, D.config.altarFlesh ?? 2); flesh += D.config.altarFlesh ?? 2; fgot += D.config.altarFlesh ?? 2; }
        continue;
      }
      const doors = generateDoors(D, kind, fight, floor);
      const door = ro.chooseDoor ? ro.chooseDoor({ D, p, doors, kind, fight, floor, hp: Math.max(1, p.maxHp - wounds) }) : botPick(doors); // ro.chooseDoor: 문에 적힌 지역의 체질을 보고 고르는 봇(tools에서 넘긴다)
      const b = new Battle(D, playerUnit(D, p, Math.max(1, p.maxHp - wounds), new Set()), door.enemyIds.map((id) => enemyUnit(D, id, { fight, floor, boss: kind === 'boss', diff: ro.startFloor && floor < ro.startFloor ? (ro.easy ?? 0.3) : 1 })), D.environments[door.envId]);
      while (!b.result && b.time < 180) b.update(0.05);
      ro.onFight?.({ floor, fight, boss: kind === 'boss', win: b.result === 'win', battle: b, door, lost: p.maxHp - Math.round(Math.max(0, b.player.hp)), maxHp: p.maxHp, sec: b.time });
      if (b.result !== 'win') return { won: false, fight, flesh };
      wounds = Math.max(0, p.maxHp - Math.round(b.player.hp) - Math.round(p.maxHp * (D.config.postBattleHealPct + (p.healBonus || 0))));
      fight++;
      if (D.config.skipRewardFlesh && Math.random() < fleshChance(D, floor, fgot, door.grade || 'normal')) { botGrow(body, 1); flesh += 1; fgot += 1; }
      const rs = generateRewards(D, door.enemyIds, 0);
      if (st.none) continue; // 아무것도 안 줍는다
      if (rnd) {
        const r = botPick([...rs, null]);
        if (!r) { const ch = fleshChance(D, floor, fgot, 'skip'); if (Math.random() < ch) { botGrow(body, D.config.skipRewardFlesh ?? 0); flesh += D.config.skipRewardFlesh ?? 0; fgot += D.config.skipRewardFlesh ?? 0; } }
        else if (r.kind === 'part') botEquip(D, body, makePart(r.id, r.level || 1, r.q));
        else if (r.kind === 'potion') wounds = Math.max(0, wounds - Math.round(computePlayer(D, body).maxHp * D.config.potionHealPct));
        continue;
      }
      // 성향 플레이: 후보마다 이득을 재서 가장 큰 것을 고른다(가끔 무작위). 이득이 없으면 물약(다쳤을 때)이나 안 고르기.
      let pick = null; // { type, body?, gain }
      const opts = [];
      for (const r of rs) {
        if (r.kind === 'part') { const e = botBestEquip(D, body, r, st, ref); if (e) opts.push({ type: 'part', body: e.body, gain: e.gain }); }
        else if (r.kind === 'potion') opts.push({ type: 'potion', gain: (wounds / p.maxHp) * 1.0 });
      }
      opts.push({ type: 'skip', gain: 0.02 });
      pick = Math.random() < BOT_EPS ? botPick(opts) : opts.reduce((a, b2) => (b2.gain > a.gain ? b2 : a));
      if (pick.type === 'part') body = pick.body;
      else if (pick.type === 'potion') wounds = Math.max(0, wounds - Math.round(computePlayer(D, body).maxHp * D.config.potionHealPct));
      else { const ch = fleshChance(D, floor, fgot, 'skip'); if (Math.random() < ch) { botGrow(body, D.config.skipRewardFlesh ?? 0); flesh += D.config.skipRewardFlesh ?? 0; fgot += D.config.skipRewardFlesh ?? 0; } }
    }
  }
  return { won: true, fight, flesh };
}

// 결과 모음 → 요약 { n, win, floorEnd[], alive10, avgFight }
export function botSummary(D, results) {
  const n = results.length, per = D.config.floor.steps.length, floors = D.config.floorCount ?? 1;
  const reached = (k) => (results.filter((r) => r.won || r.fight >= k).length / n) * 100; // k번째 전투를 끝냄(=k전 통과)
  return {
    n,
    win: (results.filter((r) => r.won).length / n) * 100,
    floorEnd: Array.from({ length: floors }, (_, i) => reached((i + 1) * per)),
    alive10: reached(10),
    avgFight: results.reduce((a, r) => a + (r.won ? per * floors : r.fight), 0) / n,
    flesh: results.reduce((a, r) => a + r.flesh, 0) / n,
  };
}

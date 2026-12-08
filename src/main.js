import { loadData, CONFIG_KEY } from './data.js';
import {
  makePart, createBody, partSize, occupancy, canPlace, placePart, removePart,
  computePlayer, partTraits, adjacencyCount, bounds, expansionZone, expand,
  socketCount, socketType, isOrgan, zoneFor, connectedSet,
} from './body.js';
import { Battle, playerUnit, enemyUnit } from './combat.js';
import { generateDoors, generateRewards } from './map.js';

const $ = (sel, el = document) => el.querySelector(sel);
let CELL = 46;
let lastPointer = window.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'mouse'; // 'mouse' | 'touch' | 'pen'
const isNarrow = () => window.innerWidth < 900;

// 화면 폭에 맞춰 그리드 칸 크기 조절 (폰에서 7칸이 한 줄에 들어가게)
function fitCell() {
  const cols = D.body.torsoSize[0] + D.body.openRadius * 2 + 2; // 확장할 여유 2칸
  const avail = Math.min(window.innerWidth, document.documentElement.clientWidth) - 52;
  CELL = Math.max(34, Math.min(48, Math.floor(avail / cols)));
}

function store(value) {
  try {
    if (value === null) localStorage.removeItem(CONFIG_KEY);
    else localStorage.setItem(CONFIG_KEY, JSON.stringify(value));
  } catch { /* 저장 불가 환경이면 이번 세션에만 반영 */ }
}
const RACE_NAMES = { human: '인간', goblin: '고블린', orc: '오크', skeleton: '스켈레톤' };
const STAT_NAMES = { str: '힘', agi: '민첩', vit: '건강', int: '지능', dur: '내구' };
const TIER_NAMES = { normal: '일반', elite: '정예', boss: '보스' };

let D; // 데이터
let S; // 런 상태
let hover = null; // 그리드 위 마우스 위치

// ---------- 런 상태 ----------
function newRun() {
  S = {
    phase: 'map',
    body: createBody(D),
    inventory: [],
    held: null,
    wounds: 0,
    step: 0,
    fightIndex: 0,
    doors: null,
    door: null,
    battle: null,
    paused: false,
    manual: new Set(),
    unlockMode: false,
    digest: null,
    rewards: null,
    startedAt: Date.now(),
    fightsWon: 0,
    bodyOpen: true,
  };
  prepareStep();
  render();
}

function stepKind() { return D.config.floor.steps[S.step]; }
function profile() { return computePlayer(D, S.body); }
function curHp(p = profile()) { return Math.max(1, p.maxHp - S.wounds); }
function busy() { return S.held || S.unlockMode; }

function prepareStep() {
  const kind = stepKind();
  S.doors = kind === 'altar' ? null : generateDoors(D, kind, S.fightIndex);
  S.phase = kind === 'altar' ? 'altar' : 'map';
  S.digest = null;
}

function nextStep() {
  S.step++;
  if (S.step >= D.config.floor.steps.length) { S.phase = 'victory'; render(); return; }
  prepareStep();
  render();
}

// ---------- 전투 ----------
function startBattle(door) {
  if (busy()) return;
  const p = profile();
  S.door = door;
  const scale = 1 + D.config.enemyScalePerFight * S.fightIndex;
  const player = playerUnit(D, p, curHp(p), S.manual);
  const enemies = door.enemyIds.map((id) => enemyUnit(D, id, scale));
  S.battle = new Battle(D, player, enemies, D.environments[door.envId], onBattleEvent);
  S.phase = 'battle';
  S.paused = false;
  render();
  if (isNarrow()) window.scrollTo({ top: 0, behavior: 'smooth' });
  lastFrame = performance.now();
  requestAnimationFrame(frame);
}

let lastFrame = 0;
function frame(now) {
  if (S.phase !== 'battle' || !S.battle) return;
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (!S.paused && !S.battle.result) S.battle.update(dt);
  updateBattleDom();
  if (S.battle.result && !S.battle.endHandled) {
    S.battle.endHandled = true;
    setTimeout(endBattle, 900);
  }
  requestAnimationFrame(frame);
}

function endBattle() {
  const b = S.battle;
  const p = profile();
  if (b.result === 'lose') { S.phase = 'gameover'; S.battle = null; render(); return; }
  S.wounds = Math.max(0, p.maxHp - Math.round(b.player.hp) - Math.round(p.maxHp * (D.config.postBattleHealPct || 0)));
  S.fightIndex++;
  S.fightsWon++;
  const plunder = Math.min(2, p.traits.plunder || 0);
  const extra = plunder + (S.door.tier === 'elite' ? 1 : 0);
  S.rewards = generateRewards(D, S.door.enemyIds, extra);
  S.phase = 'reward';
  S.battle = null;
  render();
}

function onBattleEvent(type, data) {
  if (type === 'float') spawnFloat(data.u, data.text, data.cls);
  if (type === 'skill') flashSkill(data.u, data.s);
}

// ---------- 그리드 조작 ----------
let view = { x0: 0, y0: 0, w: 1, h: 1 }; // 화면에 그리는 그리드 범위

function cellClick(x, y) {
  if (S.phase === 'battle') return;
  const occ = occupancy(D, S.body);
  const q = occ[y]?.[x];
  if (S.unlockMode) {
    const zone = expand(S.body, x, y);
    if (zone) { S.unlockMode = false; toast('칸이 하나 늘었어요'); render(); }
    else toast('바깥쪽 점선 칸을 누르세요');
    return;
  }
  if (S.digest !== null && S.phase === 'altar') {
    if (S.digest && q) doDigest(q);
    else toast(S.digest ? '장착된 파츠를 누르세요' : '먼저 가방에서 먹일 파츠를 고르세요');
    return;
  }
  if (S.held && isOrgan(D, S.held)) {
    // 장기를 들고 파츠를 누르면 그 파츠의 빈 소켓에 넣는다
    if (q) socketInsert(q, q.organs.length);
    else toast('장기는 몸통·머리 파츠의 소켓에 넣어요');
    return;
  }
  if (S.held) {
    if (q && canAbsorb(S.held, q)) { absorbInto(S.held, q); return; }
    if (placePart(D, S.body, S.held, x, y)) { S.held = null; render(); return; }
    // 같은 부위 파츠 위면 맞바꾸기: 그 파츠를 들어 올리고 그 자리에 새 파츠를 놓는다
    if (q && zoneFor(D, q) === zoneFor(D, S.held)) {
      const prev = { x: q.x, y: q.y };
      removePart(S.body, q);
      if (placePart(D, S.body, S.held, x, y) || placePart(D, S.body, S.held, prev.x, prev.y)) {
        hover = { x: prev.x, y: prev.y };
        toast(`${D.parts[q.id].name}을(를) 떼어 손에 들었어요`);
        S.held = q; render(); return;
      }
      placePart(D, S.body, q, prev.x, prev.y);
    }
    toast('여기에는 놓을 수 없어요 (부위/공간 확인)');
    return;
  }
  if (q) { hover = { x: q.x, y: q.y }; removePart(S.body, q); S.held = q; render(); }
}

// 그 자리에 놓으면 몸통에 이어져 작동하는지
function wouldConnect(p, x, y) {
  if (D.parts[p.id].slot === 'torso') return true;
  placePart(D, S.body, p, x, y);
  const ok = connectedSet(D, S.body).has(p);
  removePart(S.body, p);
  return ok;
}

// 들고 있는 파츠로 q를 맞바꿀 수 있는지 (q를 뗀다고 가정하고 배치 검사)
function canSwap(q, x, y) {
  if (!q || !S.held || zoneFor(D, q) !== zoneFor(D, S.held)) return false;
  const i = S.body.parts.indexOf(q);
  S.body.parts.splice(i, 1);
  const ok = canPlace(D, S.body, S.held, x, y) || canPlace(D, S.body, S.held, q.x, q.y);
  S.body.parts.splice(i, 0, q);
  return ok;
}

function absorbInto(p, q) {
  q.level++;
  toast(`${D.parts[q.id].name} 흡수 → Lv${q.level}`);
  if (S.held === p) S.held = null;
  spillOrgans(p);
  render();
}

// 사라지는 파츠에 들어 있던 장기는 가방으로
function spillOrgans(p) {
  for (const o of p.organs) {
    if (S.inventory.length < D.config.inventorySize) S.inventory.push(o);
    else toast(`가방이 가득 차서 ${D.parts[o.id].name}을(를) 잃었어요`);
  }
  p.organs = [];
}

// 소켓 조작: 넣기, 같은 종족 장기 위면 흡수, 다른 장기면 맞바꾸기, 빈손이면 꺼내기
function socketInsert(host, i) {
  const type = socketType(D, host);
  const n = socketCount(D, S.body, host);
  if (!type || n === 0) { toast('이 파츠에는 소켓이 없어요'); return; }
  if (D.parts[S.held.id].socket !== type) { toast(`${D.parts[S.held.id].name}은(는) ${D.body.socketNames[D.parts[S.held.id].socket]}에 넣어요`); return; }
  const cur = host.organs[i];
  if (!cur) {
    if (host.organs.length >= n) {
      const same = host.organs.find((o) => canAbsorb(S.held, o));
      if (same) { absorbInto(S.held, same); return; }
      toast('소켓이 가득 찼어요. 장기를 눌러 바꾸세요'); return;
    }
    host.organs.push(S.held); S.held = null; render(); return;
  }
  if (canAbsorb(S.held, cur)) { absorbInto(S.held, cur); return; }
  host.organs[i] = S.held; S.held = cur; render();
}

function socketTap(hostUid, i) {
  if (S.phase === 'battle') return;
  const host = S.body.parts.find((p) => p.uid === hostUid);
  if (!host) return;
  const organ = host.organs[i];
  if (S.digest !== null && S.phase === 'altar') {
    if (S.digest && organ) doDigest(organ); else if (S.digest) cellClick(host.x, host.y); else toast('먼저 가방에서 먹일 파츠를 고르세요');
    return;
  }
  if (S.unlockMode) { toast('바깥쪽 점선 칸을 누르세요'); return; }
  if (S.held && isOrgan(D, S.held)) { socketInsert(host, i); return; }
  if (S.held) { cellClick(host.x, host.y); return; }
  if (organ) { host.organs.splice(i, 1); S.held = organ; render(); return; }
  toast('빈 소켓이에요');
}

// 그리드 위 탭/클릭 좌표 → 칸 좌표. 파츠가 칸을 덮고 있어도 손가락 아래 칸을 찾는다.
function gridPos(e, wrap) {
  const r = wrap.getBoundingClientRect();
  const x = view.x0 + Math.floor((e.clientX - r.left) / CELL), y = view.y0 + Math.floor((e.clientY - r.top) / CELL);
  if (x < 0 || y < 0 || x >= S.body.w || y >= S.body.h) return null;
  return { x, y };
}

function gridTap(e, wrap) {
  const sock = e.target.closest('[data-sock]');
  if (sock) { const [u, i] = sock.dataset.sock.split(':').map(Number); socketTap(u, i); return; }
  const pos = gridPos(e, wrap);
  if (!pos) return;
  // 터치: 첫 탭은 미리보기, 같은 칸을 한 번 더 탭하면 배치 (장기는 바로 소켓에)
  if (S.held && !isOrgan(D, S.held) && lastPointer !== 'mouse' && (!hover || hover.x !== pos.x || hover.y !== pos.y)) {
    hover = pos;
    renderBody();
    return;
  }
  cellClick(pos.x, pos.y);
}

function canAbsorb(p, q) {
  const a = D.parts[p.id], b = D.parts[q.id];
  return a.race === b.race && a.slot === b.slot && a.socket === b.socket && q.level < D.config.maxPartLevel;
}

function rotateHeld() { if (S.held) { S.held.rot = !S.held.rot; render(); } }
function stowHeld() {
  if (!S.held) return;
  if (S.inventory.length >= D.config.inventorySize) { toast('가방이 가득 찼어요. 버리거나 흡수하세요'); return; }
  S.inventory.push(S.held); S.held = null; render();
}
function discardHeld() {
  if (!S.held) return;
  const n = S.held.organs.length;
  toast(`${D.parts[S.held.id].name} 버림${n ? ` (장기 ${n}개는 가방으로)` : ''}`);
  spillOrgans(S.held);
  S.held = null; render();
}
function takeFromInventory(uid) {
  if (S.phase === 'battle') return;
  const i = S.inventory.findIndex((p) => p.uid === uid);
  if (i < 0) return;
  const p = S.inventory[i];
  if (S.digest !== null && S.phase === 'altar') { S.digest = p.uid; render(); return; }
  S.inventory.splice(i, 1);
  if (S.held) S.inventory.push(S.held);
  S.held = p;
  render();
}

// ---------- 제단 ----------
function doSuture() {
  const p = profile();
  S.wounds = Math.max(0, S.wounds - Math.round(p.maxHp * D.config.sutureHealPct));
  toast('봉합: 상처를 꿰맸다');
  nextStep();
}
function doDigest(target) {
  const food = S.inventory.find((p) => p.uid === S.digest);
  if (!food) { toast('먼저 가방에서 먹일 파츠를 고르세요'); return; }
  if (target.level >= D.config.maxPartLevel) { toast('이미 최대 레벨'); return; }
  target.level++;
  let msg = `${D.parts[target.id].name} Lv${target.level}`;
  const have = new Set(partTraits(D, target));
  const candidates = partTraits(D, food).filter((t) => !have.has(t));
  if (candidates.length && Math.random() < D.config.digestTraitChance) {
    const t = candidates[Math.floor(Math.random() * candidates.length)];
    target.extraTraits.push(t);
    msg += `, 특성 [${D.traits[t].name}] 흡수!`;
  }
  S.inventory = S.inventory.filter((p) => p !== food);
  toast(`소화: ${msg}`);
  nextStep();
}

// ---------- 보상 ----------
function pickReward(i) {
  const r = S.rewards[i];
  if (r.kind === 'part') { S.held = makePart(r.id); }
  else if (r.kind === 'flesh') { S.unlockMode = true; toast('바깥쪽 점선 칸을 눌러 이어 붙이세요'); }
  else if (r.kind === 'potion') {
    S.wounds = Math.max(0, S.wounds - Math.round(profile().maxHp * D.config.potionHealPct));
    toast('물약을 그 자리에서 마셨다');
  }
  S.rewards = null;
  nextStep();
  if (isNarrow() && (S.held || S.unlockMode)) document.getElementById('body')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- 렌더링 ----------
function render() {
  renderHeader();
  renderBody();
  renderStage();
}

function renderHeader() {
  const steps = D.config.floor.steps;
  const icons = steps.map((k, i) => {
    const cls = i < S.step ? 'done' : i === S.step ? 'cur' : '';
    const icon = k === 'altar' ? '⛩' : k === 'boss' ? '👑' : '⚔';
    return `<span class="node ${cls}" title="${k === 'altar' ? '육체의 제단' : k === 'boss' ? '보스' : '전투'}">${icon}</span>`;
  }).join('');
  const p = profile();
  const hp = curHp(p);
  $('#header').innerHTML = `
    <div class="title">키메라 <small>프로토타입 · 1층</small></div>
    <div class="track">${icons}</div>
    <div class="hpbox">
      <div class="bar"><div class="fill hp" style="width:${(hp / p.maxHp) * 100}%"></div></div>
      <span>${hp} / ${p.maxHp}</span>
    </div>
    <div class="hbtns">
      <button data-act="toggle-body">${S.bodyOpen ? '장비창 닫기' : '장비창 열기'}</button>
      <button data-act="tuning">수치 조절</button>
      <button data-act="restart">처음부터</button>
    </div>`;
}

function partShort(p) {
  const d = D.parts[p.id];
  return d.name.replace('의 ', ' ').split(' ').slice(-2).join(' ');
}

function renderBody() {
  const panel = $('#body');
  panel.classList.toggle('closed', !S.bodyOpen);
  if (!S.bodyOpen) { panel.innerHTML = ''; return; }
  const p = profile();
  const occ = occupancy(D, S.body);
  const B = S.body;
  view = bounds(B, S.unlockMode ? 1 : 0);
  const V = view;
  // 배치 미리보기
  let ghost = null;
  const holdingOrgan = S.held && isOrgan(D, S.held);
  if (S.held && !holdingOrgan && hover) {
    const [w, h] = partSize(D, S.held);
    const target = occ[hover.y]?.[hover.x];
    const absorb = target && canAbsorb(S.held, target);
    ghost = { x: hover.x, y: hover.y, w, h, ok: absorb || canPlace(D, B, S.held, hover.x, hover.y) || canSwap(target, hover.x, hover.y), absorb, target };
  }
  // 들고 있는 파츠를 놓을 수 있는 칸 전부 (불 켜기)
  const fitCells = new Set();
  if (S.held && !holdingOrgan) {
    const [w, h] = partSize(D, S.held);
    for (let y = V.y0; y < V.y0 + V.h; y++)
      for (let x = V.x0; x < V.x0 + V.w; x++)
        if (canPlace(D, B, S.held, x, y) && wouldConnect(S.held, x, y))
          for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) fitCells.add(`${x + dx},${y + dy}`);
  }
  let cells = '';
  for (let y = V.y0; y < V.y0 + V.h; y++)
    for (let x = V.x0; x < V.x0 + V.w; x++) {
      const c = B.cells[y][x];
      if (!c) {
        const z = S.unlockMode && expansionZone(B, x, y);
        cells += z ? `<div class="cell cand" title="이 칸을 이어 붙이기"></div>` : `<div class="cell void"></div>`;
        continue;
      }
      let cls = `cell z-${c.zone}${c.extra ? ' extra' : ''}${fitCells.has(`${x},${y}`) ? ' can' : ''}`;
      if (ghost && !ghost.absorb && x >= ghost.x && x < ghost.x + ghost.w && y >= ghost.y && y < ghost.y + ghost.h) cls += ghost.ok ? ' ghost-ok' : ' ghost-bad';
      cells += `<div class="${cls}"></div>`;
    }
  const live = connectedSet(D, B);
  const parts = B.parts.map((q) => {
    const d = D.parts[q.id];
    const [w, h] = partSize(D, q);
    const adj = D.config.adjacencySynergy && d.skill ? adjacencyCount(D, B, q) : 0;
    const absorbing = ghost && ghost.absorb && ghost.target === q;
    const digestable = S.digest && S.phase === 'altar';
    const n = socketCount(D, B, q);
    const fits = holdingOrgan && d.sockets?.type === D.parts[S.held.id].socket;
    // 맞바꾸기·흡수 가능한 파츠도 불 켜기
    const canTake = S.held && !holdingOrgan && !absorbing && (canAbsorb(S.held, q) ? 'can-absorb' : canSwap(q, q.x, q.y) ? 'can-swap' : '');
    let socks = '';
    for (let i = 0; i < n; i++) {
      const o = q.organs[i];
      socks += o
        ? `<span class="sock race-${D.parts[o.id].race}" data-sock="${q.uid}:${i}" title="${D.parts[o.id].name}">${D.parts[o.id].name.split(' ').at(-1)[0]}${o.level > 1 ? o.level : ''}</span>`
        : `<span class="sock empty${fits ? ' open' : ''}" data-sock="${q.uid}:${i}" title="빈 ${D.body.socketNames[d.sockets.type]}: 장기를 넣을 수 있어요">+</span>`;
    }
    return `<div class="part race-${d.race}${absorbing ? ' absorb' : ''}${digestable ? ' digestable' : ''}${fits ? ' sock-target' : ''}${canTake ? ` ${canTake}` : ''}${w * h === 1 ? ' tiny' : ''}${live.has(q) ? '' : ' detached'}" data-uid="${q.uid}"
      style="left:${(q.x - V.x0) * CELL + 2}px;top:${(q.y - V.y0) * CELL + 2}px;width:${w * CELL - 4}px;height:${h * CELL - 4}px">
      <span class="pname">${w * h === 1 ? d.name.split(' ')[0] : partShort(q)}</span>
      ${d.skill ? '<span class="sk">⚔</span>' : ''}
      ${q.level > 1 ? `<span class="lv">Lv${q.level}</span>` : ''}
      ${adj ? `<span class="adj">+${adj}</span>` : ''}
      ${n ? `<span class="sockets">${socks}</span>` : ''}
    </div>`;
  }).join('');

  const held = S.held ? `
    <div class="held">
      <div class="label">손에 든 파츠: ${holdingOrgan ? `${D.body.socketNames[D.parts[S.held.id].socket]}(테두리가 빛나는 파츠)을 눌러 넣기. 같은 종족 장기 위면 흡수, 다른 장기 위면 맞바꾸기` : `${lastPointer === 'mouse' ? '빈칸을 눌러 장착' : '칸을 탭해 미리보기, 한 번 더 탭하면 장착'}. 초록 칸에 놓으면 몸통에 이어져 작동해요. 같은 종족·부위 위면 흡수, 다른 파츠 위면 맞바꾸기`}</div>
      ${partCard(S.held)}
      <div class="row">
        <button data-act="rotate">회전 (R)</button>
        <button data-act="stow">가방에 넣기 (Esc)</button>
        <button data-act="discard" class="danger">버리기</button>
      </div>
    </div>` : '';
  const unlock = S.unlockMode ? `<div class="held"><div class="label">살점: 바깥쪽 점선 칸 하나를 눌러 이어 붙이세요. 늘린 칸 ${D.config.overgrowth.cellsPerStack}개마다 비대화 1단계.</div></div>` : '';

  const inv = S.inventory.map((q) => `<div class="invitem race-${D.parts[q.id].race}${S.digest === q.uid ? ' sel' : ''}" data-inv="${q.uid}">${D.parts[q.id].name}${q.level > 1 ? ` Lv${q.level}` : ''}${q.organs.length ? ` (장기 ${q.organs.length})` : ''}</div>`).join('');
  const traits = Object.entries(p.traits).map(([t, n]) => `<span class="trait" title="${traitDesc(t)}">${D.traits[t].name}${n > 1 ? `×${n}` : ''}</span>`).join('') || '<span class="dim">없음</span>';
  const skills = p.skills.map((s) => `<li>${s.name} <span class="dim">${s.type === 'magic' ? '마법' : '물리'} ${Math.round(s.power * 100)}%${s.hits > 1 ? `×${s.hits}` : ''} · ${s.cd}s${s.adj ? ` · 인접 +${s.adj}` : ''}</span></li>`).join('') || '<li class="dim">스킬 없음 (팔이나 머리를 다세요)</li>';

  panel.innerHTML = `
    <div class="gridwrap" style="width:${V.w * CELL}px;height:${V.h * CELL}px">
      <div class="grid" style="grid-template-columns:repeat(${V.w},${CELL}px);grid-auto-rows:${CELL}px">${cells}</div>
      ${parts}
    </div>
    ${!S.held && B.parts.some((q) => q.organs.length < socketCount(D, B, q)) ? '<div class="hint-sock">몸통·머리의 <b>+</b> 동그라미는 빈 소켓이에요. 전리품으로 얻은 심장·뇌·눈 같은 장기를 넣을 수 있어요.</div>' : ''}
    ${held}${unlock}
    <div class="stats">
      <div class="statrow">${Object.entries(p.stats).map(([k, v]) => `<span>${STAT_NAMES[k]} <b>${Math.round(v)}</b></span>`).join('')}</div>
      <div class="statrow">
        <span>공격 <b>${p.atk}</b></span><span>마공 <b>${p.matk}</b></span><span>방어 <b>${p.def}</b></span>
        <span>마방 <b>${p.mdef}</b></span><span>회피 <b>${Math.round(p.eva)}%</b></span><span>충전 <b>×${p.speed.toFixed(2)}</b></span>
      </div>
      ${p.overgrowth ? `<div class="warn">비대화 ${p.overgrowth}단계: ${overgrowthText(p.overgrowth)}</div>` : ''}
      ${!p.hasLegs ? `<div class="warn">다리 없음: 회피 0, 충전 속도 감소</div>` : ''}
      ${p.detached ? `<div class="warn">몸통에 이어지지 않은 파츠 ${p.detached}개는 작동하지 않아요(흐리게 표시)</div>` : ''}
      <div class="traits">특성: ${traits}</div>
      <ul class="skills">${skills}</ul>
    </div>
    <div class="inv">
      <div class="label">가방 ${S.inventory.length}/${D.config.inventorySize}</div>
      <div class="invlist">${inv || '<span class="dim">비어 있음</span>'}</div>
    </div>
    <div id="partInfo" class="partinfo dim">${lastPointer === 'mouse' ? '파츠에 마우스를 올리면 정보가 보여요.' : '파츠를 탭하면 손에 들리고 정보가 보여요.'}</div>`;
}

function overgrowthText(n) {
  const o = D.config.overgrowth, t = [];
  if (n >= o.evaZeroAt) t.push('회피 0');
  if (n >= o.slowAt) t.push(`충전 속도 ×${o.slowMult}`);
  if (n >= o.bigTargetAt) t.push(`받는 피해 +${o.dmgTakenAdd * 100}%`);
  return t.join(', ');
}

function traitDesc(t) {
  const T = D.traits[t];
  return T.desc.replace(/\{(\w+)\}/g, (_, k) => T[k]);
}

function partCard(q, extraCls = '') {
  const d = D.parts[q.id ?? q];
  const lv = q.level || 1;
  const stats = Object.entries(d.stats).map(([k, v]) => `${STAT_NAMES[k]} ${v > 0 ? '+' : ''}${v}`).join(', ');
  const traits = [...d.traits, ...(q.extraTraits || [])].map((t) => `<span class="trait" title="${traitDesc(t)}">${D.traits[t].name}</span>`).join('');
  const sk = d.skill ? `<div>스킬 <b>${d.skill.name}</b> <span class="dim">${d.skill.type === 'magic' ? '마법' : '물리'} ${Math.round(d.skill.power * 100)}%${d.skill.hits > 1 ? `×${d.skill.hits}` : ''} · ${d.skill.cd}s${(d.skill.effects || []).map(effText).join('')}</span></div>` : '';
  return `<div class="pcard race-${d.race} ${extraCls}">
    <div class="pc-title">${d.name}${lv > 1 ? ` Lv${lv}` : ''} <span class="dim">${RACE_NAMES[d.race]} · ${d.slot === 'organ' ? D.body.socketNames[d.socket] : `${D.body.zoneNames[d.slot]} · ${d.size[0]}×${d.size[1]}`}${d.sockets ? ` · ${D.body.socketNames[d.sockets.type]} ${d.sockets.count}` : ''}</span></div>
    <div>${stats || '<span class="dim">스탯 없음</span>'}</div>${sk}
    <div>${traits}${d.scout ? '<span class="trait scout" title="갈림길에서 적 정보를 정찰">정찰</span>' : ''}</div>
    ${q.organs?.length ? `<div class="dim">장기: ${q.organs.map((o) => D.parts[o.id].name + (o.level > 1 ? ` Lv${o.level}` : '')).join(', ')}</div>` : ''}
  </div>`;
}
function effText(e) {
  if (e.type === 'stun') return ` · 기절 ${e.dur}s`;
  return ` · ${e.type === 'poison' ? '독' : '출혈'} ${e.dps}/s ${e.dur}s`;
}

function renderStage() {
  const st = $('#stage');
  if (S.phase === 'map') st.innerHTML = renderDoors();
  else if (S.phase === 'altar') st.innerHTML = renderAltar();
  else if (S.phase === 'reward') st.innerHTML = renderRewards();
  else if (S.phase === 'battle') st.innerHTML = renderBattle();
  else if (S.phase === 'gameover' || S.phase === 'victory') st.innerHTML = renderEnd();
}

function renderDoors() {
  const p = profile();
  const kind = stepKind();
  const doors = S.doors.map((d, i) => {
    const env = D.environments[d.envId];
    const bias = env.raceBias ? `<div class="dim">주로 ${RACE_NAMES[env.raceBias]} 출몰</div>` : '';
    let intel;
    if (d.tier === 'boss') intel = `<div class="enemy boss">👑 ${D.enemies.units[d.enemyIds[0]].name}</div>`;
    else if (p.scout) intel = `<div class="enemy ${d.tier}">👁 ${d.enemyIds.map((id) => D.enemies.units[id].name).join(', ')} <span class="tier">${TIER_NAMES[d.tier]}</span></div>`;
    else intel = `<div class="enemy unknown">??? <span class="dim">(정찰 파츠가 있으면 보임)</span></div>`;
    return `<button class="door" data-door="${i}" ${busy() ? 'disabled' : ''}>
      <div class="env">${env.name}</div>
      <div class="dim">"${env.text}"</div>
      <div class="effect">${env.effectText}</div>
      ${bias}${intel}
    </button>`;
  }).join('');
  return `<h2>${kind === 'boss' ? '보스의 방 앞' : `갈림길 · 전투 ${S.fightIndex + 1}/10`}</h2>
    ${busy() ? '<p class="warn">먼저 손에 든 파츠를 정리(장착/흡수/가방/버리기)하세요.</p>' : '<p class="dim">문을 골라 들어가세요. 들어가면 자동 전투가 시작돼요.</p>'}
    <div class="doors">${doors}</div>`;
}

function renderAltar() {
  const digesting = S.digest !== null;
  const food = S.inventory.find((p) => p.uid === S.digest);
  return `<h2>⛩ 육체의 제단</h2>
    <p class="dim">하나만 고를 수 있어요.</p>
    ${busy() ? '<p class="warn">먼저 손에 든 파츠를 정리하세요.</p>' : ''}
    <div class="doors">
      <button class="door" data-act="suture" ${busy() ? 'disabled' : ''}>
        <div class="env">봉합</div><div class="effect">최대 체력의 ${Math.round(D.config.sutureHealPct * 100)}% 회복</div>
      </button>
      <button class="door ${digesting ? 'sel' : ''}" data-act="digest" ${busy() || !S.inventory.length ? 'disabled' : ''}>
        <div class="env">소화</div><div class="effect">가방의 파츠를 장착한 파츠에 먹여 레벨 +1. ${Math.round(D.config.digestTraitChance * 100)}% 확률로 특성 흡수</div>
        ${!S.inventory.length ? '<div class="dim">가방이 비어 있음</div>' : ''}
      </button>
    </div>
    ${digesting ? `<p class="warn">${food ? `먹일 파츠: <b>${D.parts[food.id].name}</b>. 이제 왼쪽 그리드에서 강화할 장착 파츠를 누르세요.` : '왼쪽 가방에서 먹일 파츠를 누르세요.'} <button data-act="digest-cancel">취소</button></p>` : ''}`;
}

function renderRewards() {
  const cards = S.rewards.map((r, i) => {
    let inner;
    if (r.kind === 'part') inner = partCard(makePart(r.id)) + compareText(r.id);
    else if (r.kind === 'flesh') inner = `<div class="pcard"><div class="pc-title">살점</div><div>열린 칸 바깥으로 1칸을 즉시 이어 붙임. ${D.config.overgrowth.cellsPerStack}칸마다 비대화</div></div>`;
    else inner = `<div class="pcard"><div class="pc-title">회복 물약</div><div>즉시 최대 체력의 ${Math.round(D.config.potionHealPct * 100)}% 회복</div></div>`;
    return `<button class="reward" data-reward="${i}">${inner}</button>`;
  }).join('');
  return `<h2>승리 · 전리품</h2><p class="dim">하나를 고르세요. 파츠는 손에 들려요(바로 장착하거나 흡수).</p><div class="rewards">${cards}</div>`;
}

function compareText(id) {
  const d = D.parts[id];
  if (d.slot === 'organ') {
    const hosts = S.body.parts.filter((q) => D.parts[q.id].sockets?.type === d.socket);
    const organs = hosts.flatMap((q) => q.organs);
    const free = hosts.reduce((n, q) => n + socketCount(D, S.body, q) - q.organs.length, 0);
    const absorb = organs.find((o) => D.parts[o.id].race === d.race);
    return `<div class="cmp dim">${D.body.socketNames[d.socket]}: ${organs.map((o) => D.parts[o.id].name).join(', ') || '비어 있음'} · 빈 소켓 ${free}${absorb ? ' · <b>흡수 가능</b>' : ''}</div>`;
  }
  const same = S.body.parts.filter((q) => D.parts[q.id].slot === d.slot);
  if (!same.length) return `<div class="cmp dim">현재 ${D.body.zoneNames[d.slot]} 비어 있음</div>`;
  const absorb = same.find((q) => D.parts[q.id].race === d.race);
  return `<div class="cmp dim">현재: ${same.map((q) => D.parts[q.id].name + (q.level > 1 ? ` Lv${q.level}` : '')).join(', ')}${absorb ? ' · <b>흡수 가능</b>' : ''}</div>`;
}

function unitHtml(u, i) {
  const sk = u.skills.map((s, j) => `
    <div class="skill ${u.side === 'player' && s.manual ? 'manual' : ''}" data-skill="${u.side === 'player' ? j : ''}" id="sk-${u.side}-${i}-${j}">
      <div class="sname">${s.name}${u.side === 'player' ? `<label class="mt"><input type="checkbox" data-manual="${s.partUid}" ${s.manual ? 'checked' : ''}>수동</label>` : ''}</div>
      <div class="bar small"><div class="fill cd"></div></div>
    </div>`).join('');
  return `<div class="unit ${u.side} ${u.tier || ''}" id="u-${u.side}-${i}" data-target="${u.side === 'enemy' ? i : ''}">
    <div class="uname">${u.name}${u.tier && u.tier !== 'normal' ? ` <span class="tier">${TIER_NAMES[u.tier]}</span>` : ''}</div>
    <div class="bar"><div class="fill hp"></div><span class="hptext"></span></div>
    <div class="status"></div>
    <div class="skills">${sk || '<span class="dim">스킬 없음</span>'}</div>
    <div class="floats"></div>
  </div>`;
}

function renderBattle() {
  const b = S.battle;
  const env = b.env;
  return `<div class="battle">
    <div class="envbar"><b>${env.name}</b> · ${env.effectText}</div>
    <div class="arena">
      <div class="side">${unitHtml(b.player, 0)}</div>
      <div class="side enemies">${b.enemies.map((e, i) => unitHtml(e, i)).join('')}</div>
    </div>
    <div class="controls">
      <button data-act="pause">${S.paused ? '계속' : '일시정지'}</button>
      ${[1, 2, 4].map((v) => `<button data-speed="${v}" class="${D.config.battleSpeed === v ? 'on' : ''}">×${v}</button>`).join('')}
      <span class="dim hint">적을 눌러 대상 지정 · 수동 스킬은 준비되면 눌러서 발동</span>
    </div>
    <div class="log" id="log"></div>
  </div>`;
}

function updateBattleDom() {
  const b = S.battle;
  if (!b) return;
  const units = [[b.player, 'player', 0], ...b.enemies.map((e, i) => [e, 'enemy', i])];
  const tgt = b.currentTarget();
  for (const [u, side, i] of units) {
    const el = document.getElementById(`u-${side}-${i}`);
    if (!el) continue;
    el.querySelector('.fill.hp').style.width = `${(Math.max(0, u.hp) / u.maxHp) * 100}%`;
    el.querySelector('.hptext').textContent = `${Math.ceil(Math.max(0, u.hp))} / ${u.maxHp}`;
    el.classList.toggle('dead', u.dead);
    el.classList.toggle('targeted', u === tgt);
    const st = [];
    if (u.stun > 0) st.push('<span class="st stun">기절</span>');
    const poison = u.dots.filter((d) => d.kind === 'poison').length;
    const bleed = u.dots.filter((d) => d.kind === 'bleed').length;
    if (poison) st.push(`<span class="st poison">독×${poison}</span>`);
    if (bleed) st.push(`<span class="st bleed">출혈×${bleed}</span>`);
    if (u.buffs.length) st.push('<span class="st buff">강화</span>');
    if (u.tenacityUsed && u.traits.tenacity) st.push('<span class="st dim">불굴 소진</span>');
    el.querySelector('.status').innerHTML = st.join('');
    u.skills.forEach((s, j) => {
      const sEl = document.getElementById(`sk-${side}-${i}-${j}`);
      if (!sEl) return;
      sEl.querySelector('.fill.cd').style.width = `${(s.t / s.cd) * 100}%`;
      sEl.classList.toggle('ready', s.ready);
    });
  }
  const log = $('#log');
  if (log && log.dataset.n !== String(b.log.length + b.time.toFixed(0))) {
    log.dataset.n = String(b.log.length + b.time.toFixed(0));
    log.innerHTML = b.log.slice(-14).reverse().map((l) => `<div class="${l.cls}">${l.msg}</div>`).join('');
  }
}

function spawnFloat(u, text, cls) {
  const b = S.battle;
  if (!b) return;
  const side = u.side, i = side === 'player' ? 0 : b.enemies.indexOf(u);
  const host = document.querySelector(`#u-${side}-${i} .floats`);
  if (!host) return;
  const el = document.createElement('div');
  el.className = `float ${cls}`;
  el.textContent = text;
  el.style.left = `${20 + Math.random() * 60}%`;
  host.appendChild(el);
  setTimeout(() => el.remove(), 900);
  if (side === 'player' && typeof text === 'number') {
    const card = document.getElementById('u-player-0');
    card?.classList.remove('hit'); void card?.offsetWidth; card?.classList.add('hit');
  }
}
function flashSkill(u, s) {
  const b = S.battle;
  const side = u.side, i = side === 'player' ? 0 : b.enemies.indexOf(u);
  const el = document.getElementById(`sk-${side}-${i}-${s.idx}`);
  if (el) { el.classList.remove('fired'); void el.offsetWidth; el.classList.add('fired'); }
}

function renderEnd() {
  const won = S.phase === 'victory';
  const mins = ((Date.now() - S.startedAt) / 60000).toFixed(1);
  const body = S.body.parts.flatMap((q) => [q, ...q.organs]).map((q) => `${D.parts[q.id].name}${q.level > 1 ? ` Lv${q.level}` : ''}`).join(', ');
  return `<div class="end">
    <h2>${won ? '1층 돌파!' : '사망'}</h2>
    <p>${won ? '탑의 다음 층으로 향하는 문이 열렸다. (프로토타입은 여기까지)' : `${S.fightsWon}번째 전투 이후 쓰러졌다.`}</p>
    <p class="dim">플레이 시간 ${mins}분 · 승리한 전투 ${S.fightsWon}회</p>
    <p class="dim">최종 신체: ${body}</p>
    <button data-act="restart" class="big">다시 시작</button>
  </div>`;
}

// ---------- 수치 조절 패널 ----------
function renderTuning() {
  const panel = $('#tuning');
  const rows = [];
  const walk = (obj, path) => {
    for (const [k, v] of Object.entries(obj)) {
      const p = [...path, k];
      if (typeof v === 'number') rows.push(`<label><span>${p.join('.')}</span><input type="number" step="any" data-path="${p.join('.')}" value="${v}"></label>`);
      else if (typeof v === 'boolean') rows.push(`<label><span>${p.join('.')}</span><input type="checkbox" data-path="${p.join('.')}" ${v ? 'checked' : ''}></label>`);
      else if (v && typeof v === 'object' && !Array.isArray(v)) walk(v, p);
    }
  };
  walk(D.config, []);
  panel.innerHTML = `<div class="tun-head"><b>수치 조절</b> <span class="dim">바로 반영되고 브라우저에 저장돼요. 적·파츠 수치는 data/*.json에서.</span>
    <button data-act="tuning-reset">기본값으로</button><button data-act="tuning-copy">JSON 복사</button><button data-act="tuning">닫기</button></div>
    <div class="tun-rows">${rows.join('')}</div>`;
}
function setConfigPath(path, value) {
  const keys = path.split('.');
  let o = D.config;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys.at(-1)] = value;
  store(D.config);
  if (S.phase !== 'battle') render();
}

// ---------- 유틸 ----------
function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

function showPartInfo(uid) {
  const q = [...S.body.parts, ...S.body.parts.flatMap((p) => p.organs), ...S.inventory].find((p) => p.uid === uid);
  const info = $('#partInfo');
  if (q && info) { info.classList.remove('dim'); info.innerHTML = partCard(q); }
}

// ---------- 이벤트 ----------
function bindEvents() {
  document.addEventListener('click', (e) => {
    const t = e.target;
    const act = t.closest('[data-act]')?.dataset.act;
    if (act) {
      ({
        restart: () => { if (S.phase === 'gameover' || S.phase === 'victory' || confirmRestart()) newRun(); },
        tuning: () => { const p = $('#tuning'); p.hidden = !p.hidden; if (!p.hidden) renderTuning(); },
        'tuning-reset': () => { store(null); D.config = structuredClone(D.defaultConfig); delete D.config._comment; renderTuning(); render(); },
        'tuning-copy': () => {
          Promise.resolve(navigator.clipboard?.writeText(JSON.stringify(D.config, null, 2)))
            .then(() => toast('config JSON을 복사했어요'), () => toast('복사가 막혀 있어요'));
        },
        'toggle-body': () => { S.bodyOpen = !S.bodyOpen; render(); },
        rotate: rotateHeld, stow: stowHeld, discard: discardHeld,
        suture: doSuture,
        digest: () => { S.digest = S.digest === null ? 0 : S.digest; render(); },
        'digest-cancel': () => { S.digest = null; render(); },
        pause: () => { S.paused = !S.paused; renderStageControls(); },
      })[act]?.();
      return;
    }
    const wrap = t.closest('.gridwrap');
    if (wrap) { gridTap(e, wrap); return; }
    const inv = t.closest('[data-inv]');
    if (inv) { takeFromInventory(Number(inv.dataset.inv)); return; }
    const door = t.closest('[data-door]');
    if (door && !door.disabled) { startBattle(S.doors[Number(door.dataset.door)]); return; }
    const reward = t.closest('[data-reward]');
    if (reward) { pickReward(Number(reward.dataset.reward)); return; }
    const sp = t.closest('[data-speed]');
    if (sp) { D.config.battleSpeed = Number(sp.dataset.speed); store(D.config); renderStageControls(); return; }
    if (S.phase === 'battle') {
      const tgt = t.closest('[data-target]');
      if (tgt && tgt.dataset.target !== '') { S.battle.target = Number(tgt.dataset.target); return; }
      const sk = t.closest('[data-skill]');
      if (sk && sk.dataset.skill !== '' && !t.closest('label')) S.battle.fireManual(Number(sk.dataset.skill));
    }
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.dataset.manual) {
      const uid = Number(t.dataset.manual);
      if (t.checked) S.manual.add(uid); else S.manual.delete(uid);
      const s = S.battle?.player.skills.find((x) => x.partUid === uid);
      if (s) { s.manual = t.checked; if (!t.checked && s.ready) { s.ready = false; S.battle.useSkill(S.battle.player, s); } }
      t.closest('.skill')?.classList.toggle('manual', t.checked);
    }
    if (t.dataset.path) setConfigPath(t.dataset.path, t.type === 'checkbox' ? t.checked : Number(t.value));
  });

  document.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType || 'mouse'; }, true);
  window.addEventListener('resize', () => {
    const before = CELL; fitCell();
    if (CELL !== before && S.phase !== 'battle') renderBody();
  });

  document.addEventListener('mousemove', (e) => {
    if (lastPointer !== 'mouse') return;
    const sock = e.target.closest('[data-sock]');
    const part = e.target.closest('.part[data-uid], [data-inv]');
    const so = sock && S.body.parts.find((p) => p.uid === Number(sock.dataset.sock.split(':')[0]))?.organs[Number(sock.dataset.sock.split(':')[1])];
    if (so) showPartInfo(so.uid);
    else if (part) showPartInfo(Number(part.dataset.uid || part.dataset.inv));
    if (!S.held || isOrgan(D, S.held)) return;
    const wrap = e.target.closest('.gridwrap');
    const pos = wrap ? gridPos(e, wrap) : null;
    if (pos && (!hover || hover.x !== pos.x || hover.y !== pos.y)) { hover = pos; renderBody(); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'r' || e.key === 'R') rotateHeld();
    if (e.key === 'Escape') { if (S.held) stowHeld(); else if (S.digest !== null) { S.digest = null; render(); } }
    if (S.phase === 'battle') {
      if (e.key === ' ') { e.preventDefault(); S.paused = !S.paused; renderStageControls(); }
      const n = Number(e.key);
      if (n >= 1 && n <= 9) {
        const manual = S.battle.player.skills.filter((s) => s.manual);
        const s = manual[n - 1];
        if (s) S.battle.fireManual(S.battle.player.skills.indexOf(s));
      }
    }
  });
}

function renderStageControls() {
  const c = document.querySelector('.battle .controls');
  if (!c) return;
  c.querySelector('[data-act="pause"]').textContent = S.paused ? '계속' : '일시정지';
  c.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('on', Number(b.dataset.speed) === D.config.battleSpeed));
}

function confirmRestart() {
  // 브라우저 confirm 대창 대신 두 번 누르기
  if (confirmRestart.armed) { confirmRestart.armed = false; return true; }
  confirmRestart.armed = true;
  toast('한 번 더 누르면 처음부터 시작해요');
  setTimeout(() => { confirmRestart.armed = false; }, 2500);
  return false;
}

// ---------- 시작 ----------
(async function boot() {
  try {
    D = await loadData();
  } catch (err) {
    $('#stage').innerHTML = `<div class="end"><h2>데이터를 불러오지 못했어요</h2>
      <p>${err.message}</p><p class="dim">index.html을 파일로 바로 열면 브라우저가 JSON 읽기를 막아요. README의 실행 방법(로컬 서버 또는 GitHub Pages)을 참고하세요.</p></div>`;
    return;
  }
  fitCell();
  bindEvents();
  newRun();
})();

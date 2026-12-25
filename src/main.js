import { loadData, CONFIG_KEY, configDiff } from './data.js';
import {
  makePart, createBody, createRaceBody, partSize, occupancy, canPlace, placePart, removePart,
  computePlayer, partTraits, defTraits, bounds, expansionZone, expand,
  socketCount, organSlots, socketFree, socketType, isOrgan, zoneFor, connectedSet, bodyBalance, onBody, mainTorso,
  partCells, partShape, rotations, rotOf, sizeBonus, attachedSet, torsoPlan, replaceTorso,
  partStats, layoutHits, layoutHurts, resizeTorso, qualityName, overgrowthEffect, structFlawEffect, smallEffect, smallStacks, dmgOf, isBroken, equippedAll,
  evaEffective, bloodlineLines, skillCdMult, gradeMult,
} from './body.js';
import { Battle, playerUnit, enemyUnit, stageMult } from './combat.js';
import { botRun, botSummary, BOT_STYLES } from './bot.js';
import { generateDoors, generateRewards, buildPlan, isEvent, skipChance, fleshChance, rollLayoutRules } from './map.js';
import { artSvg, bakePixelArt, envIcon, sideMirror } from './art.js';
import { mountBattleFx, battleFxEvent, updateBattleFx, envBackdrop } from './battlefx.js';
import { unlockAudio, setMood, setBgmMuted, setBgmVolume, bgmState } from './audio.js';

const $ = (sel, el = document) => el.querySelector(sel);
let CELL = 46;
let lastPointer = window.matchMedia?.('(pointer: coarse)').matches ? 'touch' : 'mouse'; // 'mouse' | 'touch' | 'pen'
const isNarrow = () => window.innerWidth < 900;

// 화면 폭에 맞춰 그리드 칸 크기 조절 (폰에서 7칸이 한 줄에 들어가게)
function fitCell(cols = viewCols) {
  // 판 전체(몸 + 둘레의 임시 보관 바닥)가 한 줄에 들어가게
  const ww = Math.min(window.innerWidth, document.documentElement.clientWidth);
  const pw = isNarrow() ? ww - 32 : Math.min(ww * 0.55, 700); // 넓은 화면은 왼쪽 열(장비창) 폭 기준
  CELL = Math.max(28, Math.min(64, Math.floor(pw / Math.max(1, cols))));
}
let viewCols = 12;

function store(value) {
  try {
    if (value === null) localStorage.removeItem(CONFIG_KEY);
    else localStorage.setItem(CONFIG_KEY, JSON.stringify(configDiff(value, D.defaultConfig)));
  } catch { /* 저장 불가 환경이면 이번 세션에만 반영 */ }
}
const RACE_NAMES = { human: '인간', goblin: '고블린', orc: '오크', skeleton: '스켈레톤', insect: '괴물거미', harpy: '하피', lizard: '리자드맨', wolf: '웨어울프', golem: '골렘', manticore: '맨티코어', imp: '임프', dryad: '드라이어드', naga: '나가', ghoul: '구울', troll: '트롤', gargoyle: '가고일', mycoid: '마이코니드', cyclops: '사이클롭스', ogre: '오우거', slime: '슬라임', beholder: '비홀더', minotaur: '미노타우로스', gnoll: '놀', sahagin: '사하긴', kobold: '코볼트', pixie: '픽시', ratman: '래트맨', merfolk: '인어', abomination: '어보미네이션', wyvern: '와이번', griffin: '그리핀', treant: '트렌트', cockatrice: '코카트리스', succubus: '서큐버스', specter: '스펙터', scorpion: '자이언트 스콜피온', ifrit: '이프리트', shoggoth: '쇼고스', arachne: '아라크네', basilisk: '바실리스크', behemoth: '베히모스', leviathan: '레비아탄', phoenix: '피닉스', kraken: '크라켄', hydra: '히드라', asura: '아수라', vampire: '뱀파이어', illithid: '일리시드', dragon: '드래곤', titan: '타이탄', worldtree: '세계수 화신', lich: '리치', fenrir: '펜리르' };
const SK_BASE = { str: '힘', agi: '민첩', hybrid: '힘·민첩', int: '지능' };
const skBase = (s) => SK_BASE[s.base || (s.type === 'magic' ? 'int' : 'str')];
const STAT_NAMES = { str: '힘', agi: '민첩', vit: '건강', int: '지능', spi: '정신', dur: '내구' };
const TIER_NAMES = { normal: '일반', elite: '정예', boss: '보스' };
const gradeName = (g) => D.config.grades?.names?.[g] || '';

let D; // 데이터
let S; // 런 상태
let hover = null; // 그리드 위 마우스 위치
let hoverSock = null; // 장기를 든 채 가리키는 소켓 { uid, i } (비교창용)

// ---------- 플레이 기록(사람 플레이 데이터) ----------
// 한 판마다 전투별 결과와 그때의 빌드 요약을 localStorage에 쌓고, 메뉴의 '플레이 기록 복사'로 JSON을 내보낸다.
const buildLabel = () => { const B = globalThis.CHIMERA_BUILD; return B ? `v${B.n}${B.dirty || ''} · ${B.sha} · ${B.at} KST` : '개발 빌드'; };
const RUNS_KEY = 'chimera.runs.v1', RUN_LOG_VER = '2026-12-12';
let runLog = null;
const RUNLOG_KEY = 'chimera.runlog.cur';
// 진행 중인 판의 기록은 이어하기 때도 이어 붙이도록 따로 저장한다(예전엔 이어할 때마다 기록이 새로 시작돼 앞부분이 사라졌다)
function stashRunLog() { try { if (runLog) localStorage.setItem(RUNLOG_KEY, JSON.stringify(runLog)); else localStorage.removeItem(RUNLOG_KEY); } catch { /* 저장 불가 */ } }
function readRunLog() { try { const r = JSON.parse(localStorage.getItem(RUNLOG_KEY) || 'null'); return r && Array.isArray(r.fights) && !r.result ? r : null; } catch { return null; } }
function loadRuns() { try { return JSON.parse(localStorage.getItem(RUNS_KEY) || '[]'); } catch { return []; } }
function saveRuns(list) { try { localStorage.setItem(RUNS_KEY, JSON.stringify(list.slice(-60))); } catch { /* 저장소가 막혀 있어도 게임은 계속 */ } }
function buildSummary(p) {
  const rc = {}; for (const q of S.body.parts.flatMap((x) => [x, ...x.organs])) { const r = D.parts[q.id].race; rc[r] = (rc[r] || 0) + 1; }
  const top = Object.entries(rc).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([r, n]) => `${r}:${n}`);
  const mag = p.skills.filter((x) => x.type === 'magic' && !x.barrier).length, phy = p.skills.filter((x) => x.type !== 'magic').length;
  return { hp: p.maxHp, atk: Math.round(p.atk), matk: Math.round(p.matk), def: p.def, mdef: p.mdef, speed: +p.speed.toFixed(2), eva: Math.round(p.eva), skills: p.skills.length, magicSk: mag, physSk: phy, parts: S.body.parts.length, races: top, traits: Object.keys(p.traits).slice(0, 12) };
}
// 판 기록에 짧은 이벤트를 덧붙인다. 'f'=살점 증감[n,+/-양,이유], 'r'=보상[n,선택지,고른 것,되돌린 횟수,다시뽑기], 'a'=제단[n,행동,상세...]
function ev(...a) {
  if (S.tutRun) return;
  if (!runLog) runLog = { id: Date.now().toString(36), t0: Date.now(), ver: RUN_LOG_VER, build: globalThis.CHIMERA_BUILD ? globalThis.CHIMERA_BUILD.n : 0, race: S.startRace || S.race || startRace || 'human', fights: [], result: null }; S.runLogId = runLog.id;
  (runLog.ev ||= []).push([a[0], S.fightIndex, ...a.slice(1)]);
}
const fleshEv = (delta, why) => { if (delta) { ev('f', delta, why); if (delta > 0 && S && !S.tutRun) S.fleshGot = (S.fleshGot || 0) + delta; } };
function logFight(win) {
  if (S.tutRun) return;
  if (!runLog) runLog = { id: Date.now().toString(36), t0: Date.now(), ver: RUN_LOG_VER, build: globalThis.CHIMERA_BUILD ? globalThis.CHIMERA_BUILD.n : 0, race: S.startRace || S.race || startRace || 'human', fights: [], result: null }; S.runLogId = runLog.id;
  const b = S.battle, p = profile();
  runLog.fights.push({ n: S.fightIndex + 1, floor: S.floor, tier: S.door?.tier, grade: S.door?.grade, enemies: S.door?.enemyIds, win, hpLeft: Math.round(Math.max(0, b.player.hp)), hpMax: p.maxHp, sec: Math.round(b.time), build: buildSummary(p) });
}
// 층을 깰 때마다 지금까지의 판 기록을 같은 판 id로 다시 보낸다(분석 스크립트가 id가 같으면 마지막 것만 남기므로 덮어쓰는 방식). 판이 끝나면 logEnd가 최종본을 보낸다.
function sendFloorLog() {
  if (S.tutRun || !runLog || runLog.result) return;
  autoSend({ ...runLog, partial: S.floor, floor: S.floor, fightsWon: S.fightsWon, minutes: +((Date.now() - runLog.t0) / 60000).toFixed(1), finalParts: S.body.parts.flatMap((q) => [q, ...q.organs]).map((q) => `${q.id}${q.level > 1 ? ':L' + q.level : ''}`) });
}
function logEnd(result) {
  if (S.tutRun || !runLog || runLog.result) return;
  runLog.result = result; runLog.floor = S.floor; runLog.fightsWon = S.fightsWon; runLog.minutes = +((Date.now() - runLog.t0) / 60000).toFixed(1);
  runLog.finalParts = S.body.parts.flatMap((q) => [q, ...q.organs]).map((q) => `${q.id}${q.level > 1 ? ':L' + q.level : ''}`);
  const all = loadRuns(); all.push(runLog); saveRuns(all); autoSend(runLog); runLog = null; stashRunLog();
}
// 자동 전송은 불가능하다: 아티팩트 화면은 외부 주소로 보내는 요청(fetch·폼·이미지·iframe)을 보안 정책으로 막는다(구글 폼 전송 시험도 실패).
// 그래서 '이번 판 결과 보내기'로 코드를 복사해 메신저에 붙여넣는 방식만 쓴다. 복사가 막힌 환경에서는 코드를 상자에 띄워 직접 복사하게 한다.
// 자동 전송은 이 화면의 보안 정책이 허용하는 곳(예: github.io 같은 일반 웹 호스팅)에서만 켠다. 아티팩트에서는 시도하지 않는다.
const FORM_POST = 'https://docs.google.com/forms/d/e/1FAIpQLSeihtM-Tw1J18eYU0lNb1q0iv0KNDIetURfklhzEhNs6cZtaA/formResponse', FORM_ENTRY = '1974839743';
const IS_PAGES = /(^|\.)github\.io$/.test(location.hostname); // GitHub Pages: 구글 폼으로 전송
let runsCol = null; // 아티팩트: 공유 저장소의 runs 컬렉션(주인만 읽음, 누구나 씀). initStore에서 채운다
const autoOk = () => IS_PAGES || !!runsCol;
const SHARE_KEY = 'chimera.share.v1';
const shareOn = () => { try { return localStorage.getItem(SHARE_KEY) !== 'off'; } catch { return true; } };
function setShareOn(v) { try { localStorage.setItem(SHARE_KEY, v ? 'on' : 'off'); } catch { /* 저장소 없음 */ } render(); }
function autoSend(run) {
  if (!autoOk() || !shareOn() || !run || S.tutRun) return;
  if (!IS_PAGES) { // 아티팩트: 저장소에 기록 한 건을 새 문서로 쓴다(판마다 문서 하나)
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    runsCol.doc(id).set({ code: runCode(run), t: Date.now(), v: RUN_LOG_VER }).then(() => { S.sendState = 'sent'; render(); }, () => { S.sendState = 'fail'; render(); });
    return;
  }
  fetch(FORM_POST, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ['entry.' + FORM_ENTRY]: runCode(run) }) })
    .then(() => { S.sendState = 'sent'; render(); }, () => { S.sendState = 'fail'; render(); }); // no-cors는 성공 여부를 못 읽으므로 '네트워크 오류'만 실패로 안다
}
const FORM_VIEW = 'https://docs.google.com/forms/d/e/1FAIpQLSeihtM-Tw1J18eYU0lNb1q0iv0KNDIetURfklhzEhNs6cZtaA/viewform';
// 로그인 없이 보내기: 이번 판 요약을 'CHIMERA1:'로 시작하는 짧은 코드(JSON을 base64로)로 만들어, 폰에서는 공유 창(메신저 선택), 그 밖에는 복사로 보낸다.
// 받은 코드는 tools/analyze-runs.mjs 로 한꺼번에 분석한다.
function runCode(run) {
  const bytes = new TextEncoder().encode(JSON.stringify(run));
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return 'CHIMERA1:' + btoa(bin);
}
async function sendRun() {
  const all = loadRuns();
  const run = all[all.length - 1];
  if (!run) { toast('아직 보낼 기록이 없어요'); return; }
  const text = `키메라 테스트 결과\n${runCode(run)}`;
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch { /* 복사가 막힌 환경 */ }
  const box = document.getElementById('send-fallback');
  if (ok) { toast('결과를 복사했어요. 메신저에 붙여넣어 보내 주세요'); if (box) box.hidden = true; return; }
  if (box) { box.hidden = false; box.querySelector('textarea').value = text; box.querySelector('textarea').select(); }
  toast('복사가 막혀 있어요. 아래 상자의 글자를 직접 복사해 주세요');
}
function copyRuns() {
  const all = loadRuns();
  if (!all.length) { toast('아직 저장된 기록이 없어요. 한 판을 끝내면 쌓여요'); return; }
  const text = JSON.stringify({ game: 'chimera', ver: RUN_LOG_VER, runs: all });
  Promise.resolve(navigator.clipboard?.writeText(text)).then(() => toast(`플레이 기록 ${all.length}판을 복사했어요`), () => toast('복사가 막혀 있어요'));
}
function clearRuns() { try { localStorage.removeItem(RUNS_KEY); } catch { /* 무시 */ } runLog = null; toast('플레이 기록을 지웠어요'); renderHeader(); }

// ---------- 런 상태 ----------
let curRace = 'human'; // 이번 런의 시작 종족(혈통)
function newRun(raceArg) {
  if (raceArg) curRace = raceArg;
  runLog = null;
  S = {
    phase: 'map',
    race: curRace,
    body: curRace === 'human' ? createBody(D) : createRaceBody(D, curRace, { organs: D.config.meta.unlockedStartOrgans }),
    rewardOut: null,
    held: null,
    wounds: 0,
    step: 0,
    plan: buildPlan(D),
    fightIndex: 0,
    floor: 1,
    layoutRules: rollLayoutRules(D), // 층마다 걸리는 배치 벌(1층은 없음)
    doors: null,
    door: null,
    battle: null,
    paused: false,
    manual: new Set(),
    unlockMode: false,
    flesh: 0, // 아직 붙이지 않은 살점
    fleshGot: 0, // 이번 런에 얻은 살점 수(많이 얻을수록 확률 보상이 줄어든다)
    levelPick: false,
    rewards: null,
    startedAt: Date.now(),
    fightsWon: 0,
    bodyOpen: true,
  };
  globalThis.__chimera = S; // 디버그용
  prepareStep();
  render();
}

// 층 클리어 → 다음 층: 체력 회복과 살점을 받고 1번 칸부터 다시
// 살점은 얻으면 그 자리에서 써야 한다. 해금한 보관 칸 수(meta.fleshCarry)까지만 다음으로 들고 갈 수 있다.
const fleshUnlocked = () => meta?.fleshCarry || 0; // 해금으로 늘린 보관 수(0~)
const fleshCarry = () => (D.config.meta.fleshCarryBase ?? 0) + fleshUnlocked(); // 기본 보관 + 해금 보관
function fleshGate() {
  if (S.tutRun) return true;
  const cap = fleshCarry();
  if (S.flesh <= cap) return true;
  toast(`살점 ${S.flesh - cap}개를 먼저 써야 넘어갈 수 있어요${cap ? ` (보관 가능 ${cap}개)` : ''}. 몸 바깥 점선 칸을 눌러 이어 붙이세요`);
  if (!S.unlockMode && !S.held && !S.levelPick) { S.unlockMode = 'multi'; render(); }
  return false;
}
function nextFloor() {
  if (S.phase !== 'floorclear' || busy() || !headGuard() || !looseGuard() || !fleshGate()) return;
  commitLoose();
  S.floor++;
  S.step = 0;
  S.plan = buildPlan(D);
  S.wounds = Math.max(0, S.wounds - Math.round(profile().maxHp * floorHealPct()));
  S.flesh += D.config.floorClearFlesh ?? 0; fleshEv(D.config.floorClearFlesh ?? 0, 'floor');
  prepareStep();
  render();
}
function floorFight() { return S.plan.slice(0, S.step + 1).filter((k) => k === 'fight').length; }
function stepKind() { return S.plan[S.step]; }
const maxLv = () => D.config.maxPartLevel + (D.config.bloodlines?.[blOf()]?.levelCap || 0); // 혈통(인간)은 단련 최대 레벨이 더 높다
const floorHealPct = () => (D.config.floorClearHealPct ?? 1) * (D.config.bloodlines?.[blOf()]?.floorHeal ?? 1); // 혈통(고블린): 층 돌파 회복 감소
const blOf = () => (S && !S.tutRun && !S.startRace && S.race ? S.race : null); // 혈통은 일반 런의 시작 종족에만(튜토리얼·테스트 제외)
// 층별 배치 벌: 이번 층(또는 n층)의 벌 종류. 옛 저장에는 없으므로 처음 볼 때 정한다
function layoutAt(n = S.floor) { if (S.tutRun || !D.config.layoutRule) return null; S.layoutRules ??= rollLayoutRules(D); return S.layoutRules[n - 1] || null; }
const playOpts = () => ({ bloodline: blOf(), layout: layoutAt() });
function profile() { return computePlayer(D, S.body, playOpts()); }
// 적 체질 설명: 그 층의 실제 수치로 채운다
function natureRule(key, floor = S?.floor || 1) {
  const N = D.config.natures?.types?.[key];
  if (!N) return '';
  const at = (a) => a[Math.min(a.length, floor) - 1], pc = (v) => Math.round(v * 1000) / 10;
  const v = { cut: N.cut && at(N.cut), cap: N.cap && at(N.cap), heal: N.heal && pc(at(N.heal)), floorPct: pc(N.floorPct), over: pc(N.over), dotRes: pc(N.dotRes), eva: N.eva, magic: pc(N.magic), speed: N.speed, atk: pc(N.atk) };
  return N.rule.replace(/\{(\w+)\}/g, (_, k) => v[k]);
}
function natureTip(key) { const N = D.config.natures.types[key]; return `<b>${N.icon} ${N.name}</b><br>${natureRule(key)}<br>잘 통함: ${N.weak}<br>안 통함: ${N.strong}`; }
function layoutLine(n) { const L = D.config.layoutRule, k = layoutAt(n), K = k && L.kinds[k]; return K ? `<b>${K.name}</b> · ${K.text}의 스킬 위력 -${Math.round(L.powerLoss * 100)}%` : ''; }
function layoutBanner(next = false) { // 이번 층의 배치 벌과 다음 층 예고
  const last = D.config.floorCount ?? 1, now = layoutLine(S.floor), soon = S.floor < last ? layoutLine(S.floor + 1) : '';
  const hit = now ? profile().layoutHit.length : 0;
  return `${now && !next ? `<div class="layrule${hit ? ' bad' : ''}">🧱 이번 층 배치 벌: ${now} <span class="dim">(지금 ${hit ? `${hit}개 걸림, 옮기면 풀려요` : '걸린 파츠 없음'})</span></div>` : ''}${soon ? `<div class="layrule soon">다음 층(${S.floor + 1}층) 배치 벌: ${soon}</div>` : ''}`;
}
function curHp(p = profile()) { return Math.max(1, p.maxHp - S.wounds); }
function busy() { return S.unlockMode || !!S.held; }

function prepareStep() {
  const kind = stepKind();
  S.doors = isEvent(kind) ? null : generateDoors(D, kind, S.fightIndex, S.floor, allowedRaces());
  S.phase = isEvent(kind) ? 'altar' : 'map';
  S.eventKind = isEvent(kind) ? kind.split(':')[1] : null;
  S.levelPick = false; S.fleshUp = false;
  S.sacMode = false;
  S.sacPick = null;
  S.sacReq = S.eventKind === 'sacrifice' ? rollSacReq() : null;
}

function nextStep() {
  S.step++;
  if (S.step >= S.plan.length) {
    rotVault();
    S.phase = S.floor < (D.config.floorCount ?? 1) ? 'floorclear' : 'victory';
    if (S.phase === 'floorclear') sendFloorLog();
    render(); return;
  }
  prepareStep();
  render();
}

// ---------- 전투 ----------
function startBattle(door) {
  if (busy() || !looseGuard() || !fleshGate()) return;
  commitLoose();
  const p = profile();
  S.door = door;
  const ectx = { fight: S.fightIndex, floor: S.floor, tut: S.tutRun ? 0.3 : 1, boss: door.tier === 'boss' };
  const player = playerUnit(D, p, curHp(p), S.manual);
  const enemies = door.enemyIds.map((id) => enemyUnit(D, id, ectx));
  for (const id of door.enemyIds) noteSeen('enemy', id);
  S.battle = new Battle(D, player, enemies, D.environments[door.envId], onBattleEvent);
  S.phase = 'battle';
  S.paused = !!S.tutRun; // 튜토리얼은 일시정지 상태로 시작해 설명한다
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
  updateBattleFx(S.battle);
  if (S.battle.result && !S.battle.endHandled) {
    S.battle.endHandled = true;
    setTimeout(endBattle, 900);
  }
  requestAnimationFrame(frame);
}

// 파츠 손상(내구 칸 방식): 전투 중 체력이 60% 이하로 처음 내려가면 파츠 1개, 부활(불굴·라이프 베슬)하면 2개에 내구 1칸씩 닳는다(전투 뒤 적용).
// 파츠당 내구 3칸. 칸마다 능력치·스킬이 줄고 3칸이 다 닳으면 파손(기능 정지). 라이프 베슬을 쓰면 그 파츠는 바로 파손. 살점으로 파츠 하나씩 수리(파츠당 살점 1개).
function applyPartDamage(unit) {
  const C = D.config.partDamage;
  if (!C || S.tutRun) return;
  const max = C.maxDur ?? 3, name = (q) => D.parts[q.id].name, hit = new Map();
  for (const q of equippedAll(D, S.body)) if (q.hurt) { q.dmg = 1; delete q.hurt; } // 옛 저장 호환
  const bump = (q, n) => { q.dmg = Math.min(max, dmgOf(q) + n); hit.set(q, q.dmg); };
  let vessels = unit.vesselUsed || 0;
  if (vessels) for (const q of equippedAll(D, S.body)) if (vessels && dmgOf(q) < max && partTraits(D, q).includes('lifevessel')) { bump(q, max); vessels--; } // 사용한 베슬은 파손
  { let tn = unit.tenacityN || 0; // 불굴을 쓴 만큼, 온전한 불굴 파츠가 1칸씩 손상돼 수리 전까지 다시 못 쓴다
    if (tn) for (const q of equippedAll(D, S.body)) if (tn && dmgOf(q) === 0 && partTraits(D, q).includes('tenacity')) { bump(q, 1); tn--; } }
  for (const n of unit.lowEvents || []) {
    const pool = equippedAll(D, S.body).filter((q) => dmgOf(q) < max && D.parts[q.id].slot !== 'torso');
    for (let i = 0; i < n && pool.length; i++) bump(pool.splice(Math.floor(Math.random() * pool.length), 1)[0], 1);
  }
  ev('d', [...hit].map(([q, v]) => `${q.id}:${v}`));
  const broken = [...hit].filter(([, v]) => v >= max).map(([q]) => name(q)), worn = [...hit].filter(([, v]) => v < max).map(([q, v]) => `${name(q)}(${v}/${max})`);
  S.dmgNote = hit.size ? `⚠ 파츠 손상: ${[...worn, ...broken.map((x) => `${x} 파손`)].join(', ')}. 살점 1개로 파츠 하나씩 수리할 수 있어요` : null;
  if (S.dmgNote) toast(S.dmgNote);
}
function repairPart(uid) { // 살점 repairFlesh개로 파츠 하나의 손상·파손을 되돌린다
  const cost = D.config.partDamage?.repairFlesh ?? 1, q = equippedAll(D, S.body).find((x) => x.uid === uid && dmgOf(x) > 0);
  if (!q) return;
  if (S.flesh < cost) { toast(`살점 ${cost}개가 필요해요`); return; }
  S.flesh -= cost; fleshEv(-cost, 'repair');
  q.dmg = 0; delete q.hurt;
  toast(`${D.parts[q.id].name}을(를) 수리했어요`);
  render();
}
function repairHtml() {
  if (S.phase === 'battle' || S.held) return '';
  const list = equippedAll(D, S.body).filter((q) => dmgOf(q) > 0), cost = D.config.partDamage?.repairFlesh ?? 1, max = D.config.partDamage?.maxDur ?? 3;
  if (!list.length) return '';
  return `<div class="repairs"><b>⚠ 손상된 파츠</b> <span class="dim">(파츠 하나당 살점 ${cost}개로 수리)</span>${S.flesh < cost ? ' <span class="dim">살점이 모자라요</span>' : ''}<div class="repair-list">${list.map((q) => `<button data-act="repair" data-uid="${q.uid}" ${S.flesh < cost ? 'disabled' : ''}>🛠 ${D.parts[q.id].name} ${dmgOf(q) >= max ? '파손' : `${dmgOf(q)}/${max}`} 수리 (살점 ${cost})</button>`).join('')}</div></div>`;
}
// ---------- 전투 결산(전투 기록) ----------
function reportHtml(r) {
  if (!r) return '<p class="dim">아직 끝난 전투가 없어요.</p>';
  const n = (x) => Math.round(x).toLocaleString();
  const dotName = { poison: '독', bleed: '출혈', burn: '화상' };
  const dotTxt = (o) => Object.entries(o).filter(([, v]) => v >= 1).map(([k, v]) => `${dotName[k] || k} ${n(v)}`).join(' · ') || '없음';
  const tbl = (side) => {
    const rows = r.skills.filter((s) => s.side === side).sort((a, b) => (b.dmg + b.dot) - (a.dmg + a.dot) || b.uses - a.uses);
    if (!rows.length) return '<p class="dim">기록 없음</p>';
    const tot = rows.reduce((a, s) => a + s.dmg + s.dot, 0) || 1;
    return `<div class="rpt-wrap"><table class="rpt-t"><thead><tr><th>스킬</th><th>사용</th><th>적중</th><th>피해</th><th>평균</th><th>치명</th><th>지속</th><th>몫</th></tr></thead><tbody>${rows.map((s) => {
      const tried = s.hits + s.miss + s.eva, extra = [s.miss ? `빗나감 ${s.miss}` : '', s.eva ? `회피 ${s.eva}` : '', s.fail ? `시전실패 ${s.fail}` : ''].filter(Boolean).join(' · ');
      const dmgCell = s.shield ? `보호막 ${n(s.shield)}` : s.type === 'buff' ? '버프' : n(s.dmg);
      return `<tr><td>${side === 'player' ? '' : `<span class="dim">${s.unit}</span> `}<b>${s.name}</b>${extra ? `<div class="dim sm">${extra}</div>` : ''}</td><td>${s.uses}</td><td>${tried ? `${s.hits}/${tried}` : '-'}</td><td>${dmgCell}</td><td>${s.hits ? n(s.dmg / s.hits) : '-'}</td><td>${s.hits ? `${s.crit} (${Math.round(s.crit / s.hits * 100)}%)` : '-'}</td><td>${s.dot >= 1 ? n(s.dot) : '-'}</td><td>${s.dmg + s.dot > 0 ? Math.round((s.dmg + s.dot) / tot * 100) + '%' : '-'}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  };
  return `<h3>${r.result === 'win' ? '승리' : '패배'} · 전투 기록 <span class="dim">(${r.time}초)</span></h3>
    <div class="rpt-sum">
      <div><span class="dim">입힌 피해</span><b>${n(r.dealt)}</b></div>
      <div><span class="dim">받은 피해</span><b>${n(r.taken)}</b></div>
      <div><span class="dim">전투 중 회복</span><b>${n(r.heal.steal + r.heal.regen)}</b></div>
      <div><span class="dim">막은 피해</span><b>${n(r.blocked)}</b></div>
    </div>
    <p class="dim sm">회복: 흡혈 ${n(r.heal.steal)} · 재생 등 ${n(r.heal.regen)} | 반사로 입힌 ${n(r.reflectDealt)} · 반사로 받은 ${n(r.reflectTaken)} | 끝날 때 체력 ${r.hpEnd}/${r.maxHp}</p>
    <p class="dim sm">내가 건 지속 피해: ${dotTxt(r.dots.enemy)} | 내가 받은 지속 피해: ${dotTxt(r.dots.player)}${r.enemyHeal >= 1 ? ` | 적 회복 ${n(r.enemyHeal)}` : ''}</p>
    ${r.events.length ? `<p class="sm">⚡ ${r.events.map((e) => `${e.t}초 ${e.text}`).join(' · ')}</p>` : ''}
    <h4>내 스킬</h4>${tbl('player')}
    <h4>적 스킬 <span class="dim sm">(${r.enemies.map((e) => e.name).join(', ')})</span></h4>${tbl('enemy')}
    <p class="dim sm">피해 = 방어·치명타 계산 뒤 한 번에 들어간 수치(보호막·남은 체력 초과분 포함). 입힌/받은 피해 합계는 실제로 깎인 체력(보호막·초과분 제외)이라 스킬 피해 합과 조금 달라요. 몫은 직접+지속 피해 비율이에요.</p>`;
}
function openReport() {
  let el = $('#rpt');
  if (!el) { el = document.createElement('div'); el.id = 'rpt'; el.className = 'rpt'; document.body.appendChild(el); }
  el.innerHTML = `<div class="rpt-card"><button class="rpt-x" data-act="report-close" aria-label="닫기">✕</button>${reportHtml(S.report)}</div>`;
  el.hidden = false;
}
function endBattle() {
  const b = S.battle;
  const p = profile();
  logFight(b.result === 'win');
  S.report = b.report();
  if (b.result === 'lose') { S.phase = 'gameover'; S.battle = null; render(); return; }
  const hpEnd = Math.max(1, Math.round(b.player.hp));
  S.wounds = Math.max(0, p.maxHp - hpEnd - Math.round(p.maxHp * ((D.config.postBattleHealPct || 0) + (p.healBonus || 0)) * (p.healTaken ?? 1)));
  S.lastBattle = { hpEnd, healed: p.maxHp - S.wounds - hpEnd };
  applyPartDamage(b.player);
  S.fightIndex++;
  S.fightsWon++;
  if (meta && !S.tutRun && !S.startRace && S.door.enemyIds.some((id) => D.enemies.units[id].grade === 'transcend')) { meta.flags.transcend = true; saveMeta(); }
  // 선택지는 항상 rewardChoices개. 약탈 특성·정예 처치는 선택지 대신 무료 다시 뽑기를 준다
  const plunder = Math.min(2, p.traits.plunder || 0);
  const BLc = D.config.bloodlines?.[blOf()] || {};
  S.freeRerolls = plunder + (S.door.tier === 'elite' ? 1 : 0); // 고블린은 약탈 특성을 기본으로 가진다(혈통 traits)
  S.rewards = generateRewards(D, S.door.enemyIds, BLc.rewardExtra || 0, allowedRaces(), Math.min(3, p.traits.lucky || 0)); // 혈통(고블린): 선택지 +1
  for (const r of S.rewards || []) if (r.kind === 'part') noteSeen('part', r.id);
  S.winFlesh = false; // 정예·영웅·초월을 이기면 보상을 안 골라도 확률로 살점
  if (!S.tutRun && D.config.skipRewardFlesh && Math.random() < fleshChance(D, S.floor, S.fleshGot, S.door.grade || 'normal', p.fx?.fleshMult || 1)) { S.flesh += 1; fleshEv(1, 'win'); S.winFlesh = true; }
  if (S.tutRun) S.rewards = [{ kind: 'part', id: 'orc_arm', level: 1 }, { kind: 'part', id: 'human_arm', level: 1 }, { kind: 'potion' }];
  S.phase = 'reward';
  S.battle = null;
  render();
}

function onBattleEvent(type, data) {
  if (type === 'float') spawnFloat(data.u, data.text, data.cls);
  if (type === 'skill') flashSkill(data.u, data.s);
  battleFxEvent(S.battle, type, data); // 전투 연출(파츠 움직임)
}

// ---------- 그리드 조작 ----------
// 판은 하나(S.body). 몸 둘레의 열리지 않은 칸이 임시 보관 바닥이다. hover = { g: 'body', x, y }
let view = { x0: 0, y0: 0, w: 1, h: 1 }; // 몸 판에서 화면에 그리는 범위
const VIEW_PAD = 1; // 몸 둘레로 보여 줄 보관 바닥 폭
const gridOf = () => S.body;
const allParts = () => S.body.parts.flatMap((p) => [p, ...p.organs]);
const calcView = () => bounds(S.body, VIEW_PAD, (p) => partSize(D, p));

function sameKind(p, q) {
  const a = D.parts[p.id], b = D.parts[q.id];
  return p !== q && a.race === b.race && a.slot === b.slot && a.socket === b.socket;
}
function canAbsorb(p, q) {
  const a = D.parts[p.id], b = D.parts[q.id];
  return p !== q && a.race === b.race && a.slot === b.slot && a.socket === b.socket && q.level < maxLv();
}

// 몸 판에서 그 자리에 놓으면 몸통에 이어지는지
function wouldConnect(p, x, y) {
  if (D.parts[p.id].slot === 'torso') return true;
  placePart(D, S.body, p, x, y);
  const ok = connectedSet(D, S.body).has(p);
  removePart(S.body, p);
  return ok;
}

// 누른 칸을 덮는 배치 중 가장 좋은 것을 찾는다: 회전·위치를 자동으로 맞춤.
// swapWith가 있으면 그 파츠를 뗀 상태로 계산하고, 그 파츠와 같은 방향·자리를 가장 먼저 시도한다.
function findFit(g, p, x, y, swapWith = null) {
  const G = gridOf(g);
  const i = swapWith ? G.parts.indexOf(swapWith) : -1;
  if (i >= 0) G.parts.splice(i, 1);
  const rot0 = rotOf(p);
  let best = null;
  const consider = (rot, ax, ay, bonus) => {
    p.rot = rot;
    if (!canPlace(D, G, p, ax, ay)) return;
    let score = bonus + (rot === rot0 ? 2 : 0) + (swapWith && rot === rotOf(swapWith) ? 2 : 0);
    // 몸에 놓을 때는 몸통에 이어지는 자리가 무엇보다 우선(긴 팔을 짧은 팔로 바꿔도 몸통 쪽에 붙게)
    if (g === 'body' && wouldConnect(p, ax, ay)) score += 20;
    if (!best || score > best.score) best = { rot, x: ax, y: ay, score };
  };
  // 손으로 회전·반전한 파츠는 그 방향을 그대로 쓴다(자동 맞춤이 방향을 바꿔 버리면 반전이 회전처럼 보임). 그 방향으로 못 놓을 때만 자동.
  const locked = S.rotLock && S.rotLock.uid === p.uid && S.rotLock.rot === rot0;
  const rots = locked ? [rot0] : rotations(D, p);
  if (swapWith) {
    const qKey = shapeKey(partCells(D, swapWith));
    for (const rot of rots) {
      p.rot = rot;
      if (shapeKey(partCells(D, p)) === qKey) consider(rot, swapWith.x, swapWith.y, 10); // 같은 모양이면 같은 방향으로
      consider(rot, swapWith.x, swapWith.y, 5);
      // 떼어낸 파츠가 있던 칸을 덮는 다른 위치도 (꺾인 모양끼리 맞바꿀 때)
      for (const [qx, qy] of partCells(D, swapWith))
        for (const [dx, dy] of partCells(D, p)) consider(rot, swapWith.x + qx - dx, swapWith.y + qy - dy, 3);
    }
  }
  for (const rot of rots) {
    p.rot = rot;
    for (const [dx, dy] of partCells(D, p)) consider(rot, x - dx, y - dy, dx === 0 && dy === 0 ? 1 : 0);
  }
  p.rot = rot0;
  if (i >= 0) G.parts.splice(i, 0, swapWith);
  if (!best && locked) { const sv = S.rotLock; S.rotLock = null; const r = findFit(g, p, x, y, swapWith); S.rotLock = sv; return r; }
  return best;
}

const shapeKey = (cells) => cells.map((c) => c.join(',')).sort().join(';');

function placeAt(g, p, fit) {
  S.rotLock = null;
  p.rot = fit.rot;
  return placePart(D, gridOf(g), p, fit.x, fit.y);
}

// 들고 있는 것을 놓을 때 일어날 일 (미리보기와 실제 동작이 같은 판단을 쓴다)
function curTorso() { return mainTorso(D, S.body); }

function planDrop(g, x, y) {
  const G = gridOf(g);
  const q = occupancy(D, G)[y]?.[x];
  if (!S.held) return null;
  if (q && canAbsorb(S.held, q)) return { type: 'absorb', q };
  if (q && sameKind(S.held, q) && q.level >= maxLv()) return { type: 'maxed', q }; // 최대 레벨: 교체하지 않는다
  if (isOrgan(D, S.held) && q) return socketType(D, q) ? { type: 'socket', q } : null; // 장기는 소켓에, 빈 곳이면 바닥에 내려놓기
  // 몸통은 몸통 자리에 놓으면 교체: 몸통 칸이 새 몸통 크기에 맞춰 바뀐다
  if (g === 'body' && D.parts[S.held.id].slot === 'torso') {
    const old = curTorso();
    const onTorso = (q && q === old) || G.cells[y]?.[x]?.zone === 'torso';
    if (onTorso) { // 몸통 칸을 누를 때만 교체·복귀. 다른 곳을 누르면 머리처럼 그 자리에 놓는다(몸통 칸으로 돌아와야 진행)
      const tp = torsoPlan(D, G, S.held, old);
      // 몸통이 커져서 새로 생기는 칸만큼 살점이 든다
      if (tp.opened.length > S.flesh) return { type: 'torso-poor', q: old, tp };
      return { type: 'torso', q: old, tp };
    }
  }
  const fit = findFit(g, S.held, x, y);
  if (fit) return { type: 'place', fit };
  if (q && (!onBody(G, D, q) || zoneFor(D, q) === zoneFor(D, S.held))) {
    const sf = findFit(g, S.held, x, y, q);
    if (sf) return { type: 'swap', q, fit: sf };
  }
  return null;
}

// 머리는 몸에 하나 이상 붙어(작동) 있어야 한다: 마지막 머리는 떼거나 바칠 수 없고, 없으면 문·확정이 막힌다
const isHead = (q) => D.parts[q.id]?.slot === 'head';
const liveHeads = () => { const live = attachedSet(D, S.body); return S.body.parts.filter((q) => isHead(q) && live.has(q)); };
// 몸통 규칙: 몸통은 머리처럼 옮길 수 있지만, 진행하려면 ① 몸통 칸 위에 있어야 하고 ② 살점을 치르지 못한 칸에 걸쳐 있지 않아야 한다.
function debtCells() { const out = []; S.body.cells.forEach((row, y) => row.forEach((c, x) => { if (c?.debt) out.push([x, y]); })); return out; }
function torsoGuard() {
  if (!mainTorso(D, S.body)) { toast('몸통이 몸통 칸 위에 있어야 진행할 수 있어요. 몸통을 몸 한가운데 몸통 칸에 놓으세요'); return false; }
  const debt = debtCells();
  if (!debt.length) return true;
  if (S.flesh >= debt.length) { // 살점이 충분하면 그 칸 값을 치르고 진행
    S.flesh -= debt.length; fleshEv(-debt.length, 'torso'); for (const [x, y] of debt) delete S.body.cells[y][x].debt;
    toast(`몸통이 차지한 칸 ${debt.length}개 값으로 살점 ${debt.length}개를 썼어요`); render(); return true;
  }
  toast(`몸통이 살점이 모자란 칸 ${debt.length}개에 걸쳐 있어요(필요 ${debt.length}, 보유 ${S.flesh}). 살점을 더 얻거나 더 작은 몸통으로 바꾸세요`);
  return false;
}
function headGuard() { if (!torsoGuard()) return false; if (liveHeads().length) return true; toast('머리가 하나는 있어야 해요. 머리 파츠를 몸통에 붙이세요'); return false; }
let sacBypass = false; // 제단에서 후보 선택 대신 평소처럼 집기(들기 버튼)
function cellClick(g, x, y) {
  if (S.phase === 'battle') return;
  const G = gridOf(g);
  const q = occupancy(D, G)[y]?.[x];
  if (S.unlockMode) {
    if (q) { toast('임시로 둔 파츠가 있는 칸은 늘릴 수 없어요'); return; }
    if (g === 'body' && expand(S.body, x, y)) {
      S.flesh = Math.max(0, S.flesh - 1); fleshEv(-1, 'grow');
      if (S.flesh <= 0) S.unlockMode = false;
      toast(`칸이 하나 늘었어요${S.flesh ? ` (남은 살점 ${S.flesh})` : ''}`); render();
    } else toast('몸 바깥쪽 점선 칸을 누르세요');
    return;
  }
  if (S.fleshUp) { if (q) fleshUpgrade(q); return; }
  if (S.levelPick) { if (q) levelPick(q); return; }
  if (sacPhase() && !S.held && !sacBypass && S.sacReq !== -1 && q && sacCandidates().includes(q)) { sacSelect(q); return; } // 제단이 원하는 파츠만 '바칠 후보'로 고르고, 나머지·이미 바친 뒤에는 평소처럼 집어 교체·보관할 수 있다
  if (S.held) {
    const plan = planDrop(g, x, y);
    if (!plan) { toast(isOrgan(D, S.held) ? '장기는 몸통·머리 파츠의 소켓이나 몸 밖 바닥에 놓아요' : '여기에는 놓을 수 없어요'); return; }
    if (plan.type === 'absorb') { absorbInto(S.held, plan.q); return; }
    if (plan.type === 'maxed') { toast(`${D.parts[plan.q.id].name}은(는) 이미 최대 레벨(Lv${maxLv()})이라 더 강화할 수 없어요`); return; }
    if (plan.type === 'socket') { socketInsert(plan.q, plan.q.organs.length); return; }
    if (plan.type === 'place') { placeAt(g, S.held, plan.fit); S.held = null; render(); return; }
    if (plan.type === 'torso' || plan.type === 'torso-poor') { swapTorso(S.held, plan.q); return; } // 살점이 모자라도 일단 교체(모자란 칸은 진행할 때 값을 치러야 함)
    if (plan.type === 'swap') {
      const q2 = plan.q;
      removePart(G, q2);
      const p2 = S.held;
      placeAt(g, p2, plan.fit);
      hover = null;
      // 같은 종류 소켓이면 떼어낸 파츠 안의 장기를 새 파츠로 옮긴다(자리만큼)
      let moved = 0;
      if (socketType(D, q2) && socketType(D, q2) === socketType(D, p2)) {
        while (q2.organs.length && socketFree(D, gridOf(g), p2) >= organSlots(D, q2.organs[0])) { p2.organs.push(q2.organs.shift()); moved++; }
      }
      if (moved) toast(`장기 ${moved}개를 새 ${D.parts[p2.id].name}(으)로 옮겼어요`);
      // 떼어낸 파츠는 장기째로 몸 밖 바닥에 내려놓는다. 자리가 없으면 손에 든다.
      if (stashPart(q2)) {
        S.held = null;
        toast(`${D.parts[q2.id].name}을(를) 몸 밖에 내려놓았어요`);
      } else {
        S.held = q2;
        toast(`${D.parts[q2.id].name}을(를) 떼어 손에 들었어요`);
      }
      render(); return;
    }
  }
  if (q && D.parts[q.id].slot === 'torso' && g === 'body') { toast('몸통은 시작 종족에 고정돼요. 옮기거나 바꿀 수 없어요'); return; } // 혈통 규칙: 몸통 고정
  if (q) { S.heldFrom = { uid: q.uid, id: q.id, rot: rotOf(q), x: q.x, y: q.y }; removePart(G, q); S.held = q; hover = { g, x: S.heldFrom.x, y: S.heldFrom.y }; render(); }
}

// 몸통 교체: 장기 옮기기 → 몸통 칸 다시 잡기 → 밀려난 파츠와 옛 몸통은 임시 칸으로
function swapTorso(nt, old) {
  S.held = null;
  if (old && socketType(D, old) === socketType(D, nt)) {
    while (old.organs.length && socketFree(D, S.body, nt) >= organSlots(D, old.organs[0])) nt.organs.push(old.organs.shift());
  }
  // 손에서 내려놓기 전에 혹시 바닥에 있던 새 몸통이면 판에서 뺀다
  if (S.body.parts.includes(nt)) removePart(S.body, nt);
  const r = resizeTorso(D, S.body, nt, old);
  const pay = Math.min(S.flesh, r.opened.length); // 새로 생긴 칸만큼 살점 소모. 모자란 칸은 '외상'으로 표시하고, 진행할 때 값을 치러야 한다
  S.flesh -= pay; fleshEv(-pay, 'torso');
  for (const [x, y] of r.opened.slice(pay)) if (S.body.cells[y]?.[x]) S.body.cells[y][x].debt = true;
  let lost = 0;
  for (const p of [...(old ? [old] : []), ...r.dropped]) {
    if (stashPart(p)) continue;
    if (!S.held) S.held = p;
    else { lost++; spillOrgans(p); }
  }
  hover = null;
  const [w, h] = partSize(D, nt);
  const movedN = [...r.moved.values()].filter(([mx, my]) => mx || my).length;
  toast(`몸통 교체: 몸통 칸 ${w}×${h}${movedN ? `, 파츠 ${movedN}개를 몸통에 맞춰 옮김` : ''}${r.opened.length ? `(살점 ${r.opened.length}개로 칸 ${r.opened.length}개를 늘림)` : ''}${r.dropped.length ? `, 붙일 자리가 없는 ${r.dropped.length}개는 몸 밖으로` : ''}${lost ? ` (${lost}개는 자리가 없어 사라짐)` : ''}`);
  render();
}

function absorbInto(p, q) {
  q.level++;
  if ((p.q || 0) > (q.q || 0)) q.q = p.q; // 흡수하면 더 좋은 품질을 이어받는다
  toast(`${D.parts[q.id].name} 흡수 → Lv${q.level}`);
  if (S.held === p) S.held = null;
  spillOrgans(p);
  render();
}

// 사라지는 파츠에 들어 있던 장기는 임시 칸으로 (자리가 없으면 사라짐)
function spillOrgans(p) {
  for (const o of p.organs) {
    if (!stashPart(o)) toast(`내려놓을 자리가 없어 ${D.parts[o.id].name}이(가) 사라졌어요`);
  }
  p.organs = [];
}

// 몸 밖 바닥(열리지 않은 칸)에 내려놓기: 지금 보이는 범위 안에서 몸에 가까운 빈자리부터
function stashPart(p) {
  const B = S.body, V = bounds(B, VIEW_PAD);
  const t = curTorso();
  const [cx, cy] = t ? [t.x + partSize(D, t)[0] / 2, t.y + partSize(D, t)[1] / 2] : [B.w / 2, B.h / 2];
  const r0 = rotOf(p);
  let best = null;
  const nearBody = (x, y) => [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => B.cells[y + dy]?.[x + dx]);
  for (const [wide, gap] of [[false, true], [true, true], [false, false], [true, false]]) {
    const [x0, y0, x1, y1] = wide ? [0, 0, B.w, B.h] : [V.x0, V.y0, V.x0 + V.w, V.y0 + V.h];
    for (const rot of [r0, ...rotations(D, p).filter((r) => r !== r0)]) {
      p.rot = rot;
      const [w, h] = partSize(D, p);
      for (let y = y0; y + h <= y1; y++) for (let x = x0; x + w <= x1; x++) {
        if (partCells(D, p).some(([dx, dy]) => B.cells[y + dy]?.[x + dx])) continue; // 열린 칸은 피한다(몸에 붙지 않게)
        if (gap && partCells(D, p).some(([dx, dy]) => nearBody(x + dx, y + dy))) continue; // 되도록 몸과 한 칸 띄워서(붙은 것처럼 보이지 않게)
        if (!canPlace(D, B, p, x, y)) continue;
        const d = Math.abs(x + w / 2 - cx) + Math.abs(y + h / 2 - cy) + (rot === r0 ? 0 : 0.5);
        if (!best || d < best.d) best = { d, rot, x, y };
      }
    }
    if (best) break;
  }
  if (!best) { p.rot = r0; return false; }
  p.rot = best.rot;
  return placePart(D, B, p, best.x, best.y);
}

// 소켓 조작: 넣기, 같은 종족 장기 위면 흡수, 다른 장기면 맞바꾸기
function socketInsert(host, i) {
  hoverSock = null;
  const type = socketType(D, host);
  const n = socketCount(D, S.body, host);
  if (!type || n === 0) { toast('이 파츠에는 소켓이 없어요'); return; }
  if (D.parts[S.held.id].socket !== type) { toast(`${D.parts[S.held.id].name}은(는) ${D.body.socketNames[D.parts[S.held.id].socket]}에 넣어요`); return; }
  const cur = host.organs[i];
  const need = organSlots(D, S.held);
  if (!cur) {
    if (socketFree(D, S.body, host) < need) {
      const same = host.organs.find((o) => canAbsorb(S.held, o));
      if (same) { absorbInto(S.held, same); return; }
      toast(need > 1 && socketFree(D, S.body, host) > 0 ? `이 장기는 소켓 ${need}칸이 필요해요. 장기를 눌러 비우세요` : '소켓이 가득 찼어요. 장기를 눌러 바꾸세요'); return;
    }
    host.organs.push(S.held); S.held = null; render(); return;
  }
  if (canAbsorb(S.held, cur)) { absorbInto(S.held, cur); return; }
  if (sameKind(S.held, cur)) { toast(`${D.parts[cur.id].name}은(는) 이미 최대 레벨(Lv${maxLv()})이라 더 강화할 수 없어요`); return; }
  if (socketFree(D, S.body, host) + organSlots(D, cur) < need) { toast(`이 장기는 소켓 ${need}칸이 필요해서 이 자리에 들어가지 않아요`); return; }
  host.organs[i] = S.held;
  if (stashPart(cur)) { S.held = null; toast(`${D.parts[cur.id].name}을(를) 몸 밖에 내려놓았어요`); }
  else S.held = cur;
  render();
}

function socketTap(g, hostUid, i) {
  if (S.phase === 'battle') return;
  const host = gridOf(g).parts.find((p) => p.uid === hostUid);
  if (!host) return;
  const organ = host.organs[i];
  if (S.fleshUp) { fleshUpgrade(organ || host); return; }
  if (S.levelPick) { levelPick(organ || host); return; }
  if (sacPhase() && !S.held && !sacBypass && S.sacReq !== -1 && organ && sacCandidates().includes(organ)) { sacSelect(organ); return; }
  if (S.unlockMode) { toast('몸 바깥쪽 점선 칸을 누르세요'); return; }
  if (S.held && isOrgan(D, S.held)) { socketInsert(host, i); return; }
  if (S.held) { cellClick(g, host.x, host.y); return; }
  if (organ) { host.organs.splice(i, 1); S.held = organ; render(); return; }
  toast('빈 소켓이에요. 장기를 넣을 수 있어요');
}

// 탭/클릭 좌표 → 칸 좌표. 파츠가 칸을 덮고 있어도 손가락 아래 칸을 찾는다.
function gridPos(e, wrap) {
  const g = wrap.dataset.grid;
  const G = gridOf(g);
  const r = wrap.getBoundingClientRect();
  const ox = view.x0, oy = view.y0;
  const x = ox + Math.floor((e.clientX - r.left) / CELL), y = oy + Math.floor((e.clientY - r.top) / CELL);
  if (x < 0 || y < 0 || x >= G.w || y >= G.h) return null;
  return { g, x, y };
}

function gridTap(e, wrap) {
  const sock = e.target.closest('[data-sock]');
  if (sock && !(S.held && !isOrgan(D, S.held))) {
    const [u, i] = sock.dataset.sock.split(':').map(Number);
    // 터치로 장기를 든 채 소켓을 처음 누르면 비교만 보여 주고, 같은 소켓을 다시 누르면 넣는다
    if (S.held && isOrgan(D, S.held) && lastPointer !== 'mouse' && !(hoverSock && hoverSock.uid === u && hoverSock.i === i)) { hoverSock = { uid: u, i }; renderHeldBar(); return; }
    socketTap(wrap.dataset.grid, u, i); return;
  }
  const pos = gridPos(e, wrap);
  if (!pos) return;
  // 터치: 첫 탭은 미리보기, 같은 칸을 한 번 더 탭하면 놓기
  const same = hover && hover.g === pos.g && hover.x === pos.x && hover.y === pos.y;
  if (S.held && lastPointer !== 'mouse' && !same && !(isOrgan(D, S.held) && pos.g === 'body')) {
    hover = pos; renderBody(); renderHeldBar(); return;
  }
  cellClick(pos.g, pos.x, pos.y);
}

function rotateHeld() {
  if (!S.held) return;
  const cur = rotOf(S.held), fl = cur & 4;
  S.held.rot = fl | ((cur + 1) & 3); // 반전 상태는 유지하고 90° 돌림
  S.rotLock = { uid: S.held.uid, rot: S.held.rot };
  render();
}
function flipHeld() {
  if (!S.held) return;
  const before = partShape(D, S.held.id, rotOf(S.held));
  // 화면에서 보이는 좌우를 뒤집는다(90° 돌아가 있어도): 거울 → 회전 순서라서 회전 방향도 반대로
  const cur = rotOf(S.held);
  S.held.rot = ((4 - (cur & 3)) & 3) | ((cur & 4) ^ 4);
  S.rotLock = { uid: S.held.uid, rot: S.held.rot };
  const after = partShape(D, S.held.id, S.held.rot);
  if (before.bent === false && before.w === after.w && before.h === after.h && (cur & 3) === 0) toast('좌우가 같은 모양이라 반전해도 똑같아요');
  render();
}
function stashHeld() {
  if (!S.held) return;
  if (!stashPart(S.held)) { toast('몸 밖에 내려놓을 자리가 없어요'); return; }
  S.held = null; render();
}
// 보상으로 꺼낸 파츠는 '선택 취소'(보상 되돌리기). 버리기는 없다: 필요 없는 파츠는 몸 밖 바닥에 두면 확정 때 사라진다
function trashOrCancel() {
  if (S.held && S.rewardOut?.uid === S.held.uid) revertReward();
}
// 몸에 붙지 않은 파츠(손, 몸 밖 바닥, 몸통에서 떨어진 파츠)를 모두 없앤다
function looseParts() {
  const live = attachedSet(D, S.body);
  return [...(S.held ? [S.held] : []), ...S.body.parts.filter((p) => !live.has(p))];
}
const organsIn = (list) => list.reduce((n, p) => n + (isOrgan(D, p) ? 1 : 0) + p.organs.length, 0);
// 사라질 파츠가 있으면 첫 번째 누름은 경고만 하고, 5초 안에 한 번 더 누르면 진행
function looseGuard() {
  const l = looseParts();
  if (!l.length) return true;
  if (S.looseArmed && Date.now() - S.looseArmed < 5000) { S.looseArmed = 0; return true; }
  S.looseArmed = Date.now();
  const org = organsIn(l);
  toast(`몸에 붙지 않은 파츠 ${l.length}개${org ? `(장기 ${org}개 포함)` : ''}가 사라져요. 한 번 더 누르면 진행해요`);
  render();
  return false;
}
// 사라지기 전에, 버려질 장기는 몸에 붙은 파츠의 빈 소켓에 자동으로 넣는다
function rescueOrgans(loose) {
  const live = connectedSet(D, S.body);
  const hosts = S.body.parts.filter((h) => live.has(h) && socketType(D, h));
  const organs = loose.flatMap((p) => (isOrgan(D, p) ? [p] : p.organs));
  let saved = 0;
  for (const o of organs) {
    const h = hosts.find((x) => socketType(D, x) === D.parts[o.id].socket && socketFree(D, S.body, x) >= organSlots(D, o));
    if (h) { h.organs.push(o); saved++; }
  }
  return saved;
}
function commitLoose() {
  const loose = looseParts();
  const saved = rescueOrgans(loose);
  const live = attachedSet(D, S.body);
  S.body.parts = S.body.parts.filter((p) => live.has(p));
  S.looseArmed = 0;
  S.held = null;
  S.unlockMode = false;
  S.levelPick = false; S.fleshUp = false;
  hover = null;
  if (loose.length) toast(`몸에 붙지 않은 파츠 ${loose.length}개가 사라졌어요${saved ? ` (장기 ${saved}개는 빈 소켓으로 옮김)` : ''}`);
}

// ---------- 제단 ----------
function doSuture() {
  if (busy() || !looseGuard() || !fleshGate()) return;
  const p = profile();
  S.wounds = Math.max(0, S.wounds - Math.round(p.maxHp * D.config.sutureHealPct));
  ev('a', 'sut', Math.round(S.wounds)); toast('봉합: 상처를 꿰맸다');
  commitLoose();
  nextStep();
}
// 단련: 몸통에 이어진 파츠(또는 그 안의 장기) 하나를 골라 레벨 +1
function levelPick(q) {
  const live = connectedSet(D, S.body);
  const host = S.body.parts.find((h) => h === q || h.organs.includes(q));
  if (!host || !live.has(host)) { toast('몸통에 직접 닿은(작동하는) 파츠를 고르세요'); return; }
  if (q.level >= maxLv()) { toast('이미 최대 레벨이에요'); return; }
  if (q === S.lvFirst) { toast('이번엔 다른 파츠를 고르세요'); return; }
  q.level++; ev('a', 'lv', q.id + ':L' + q.level);
  toast(`단련: ${D.parts[q.id].name} Lv${q.level}`);
  const need = D.config.bloodlines?.[blOf()]?.levelPicks || 1;
  S.lvDone = (S.lvDone || 0) + 1;
  const more = [...live].some((h) => [h, ...h.organs].some((o) => o !== q && o !== S.lvFirst && o.level < maxLv()));
  if (S.lvDone < need && more) { S.lvFirst = q; toast(`단련 ${S.lvDone}/${need}: 다른 파츠를 하나 더 고르세요`); render(); return; }
  S.lvDone = 0; S.lvFirst = null;
  commitLoose();
  nextStep();
}
// 살점으로 강화: 몸에 이어진 파츠(또는 그 안의 장기) 하나의 레벨을 살점을 내고 +1 (config.fleshUpgrade.costs[현재 레벨-1], 단련과는 별개로 언제든)
const fleshUpCost = (lv) => { const T = D.config.fleshUpgrade?.costs || []; return T[Math.min(T.length - 1, Math.max(0, (lv || 1) - 1))] ?? 3; };
function fleshUpgrade(q) {
  const live = connectedSet(D, S.body);
  const host = S.body.parts.find((h) => h === q || h.organs.includes(q));
  if (!host || !live.has(host)) { toast('몸통에 직접 닿은(작동하는) 파츠를 고르세요'); return; }
  if (q.level >= maxLv()) { toast('이미 최대 레벨이에요'); return; }
  const cost = fleshUpCost(q.level);
  if (S.flesh < cost) { toast(`살점이 모자라요(필요 ${cost}개, 있는 것 ${S.flesh}개)`); return; }
  S.flesh -= cost; fleshEv(-cost, 'upgrade'); q.level++; ev('a', 'fup', q.id + ':L' + q.level);
  toast(`강화: ${D.parts[q.id].name} Lv${q.level} (살점 ${cost}개 사용, 남은 ${S.flesh}개)`);
  if (S.flesh < fleshUpCost(1)) S.fleshUp = false;
  render();
}
function levelFinish() { if (S.lvDone > 0) { S.lvDone = 0; S.lvFirst = null; S.levelPick = false; commitLoose(); nextStep(); } else { S.levelPick = false; render(); } }

function removeAnywhere(p) {
  if (S.held === p) { S.held = null; return true; }
  for (const G of [S.body]) {
    if (G.parts.includes(p)) { removePart(G, p); return true; }
    for (const h of G.parts) { const i = h.organs.indexOf(p); if (i >= 0) { h.organs.splice(i, 1); return true; } }
  }
  return false;
}

// ---------- 보상 ----------
// 보상은 하나만 꺼낼 수 있고, 확정 전까지는 되돌릴 수 있다.
function takeReward(i) {
  const r = S.rewards[i];
  if (S.rewardOut) {
    if (S.rewardOut.i === i) { revertReward(); return; }
    // 다른 카드를 누르면 꺼낸 보상을 되돌리고 바로 그 카드로 바꾼다
    if (S.held && S.held.uid !== S.rewardOut.uid) { toast('손에 든 파츠를 먼저 놓으세요'); return; }
    revertReward(true);
  }
  // 꺼내기 직전 상태를 통째로 저장해 두고, 다시 누르면 그대로 되돌린다
  const snap = structuredClone({ body: S.body, held: S.held, wounds: S.wounds, flesh: S.flesh, vault: meta?.vault ?? [] }); // 보관함도 같이 저장: 보상을 꺼낸 채 보관함을 써도 되돌리면 같이 돌아온다
  if (r.kind === 'part') {
    if (S.held && !stashPart(S.held)) { toast('손에 든 파츠를 먼저 내려놓으세요'); return; }
    S.held = makePart(r.id, r.level || 1, r.q || 0);
    S.rewardOut = { i, kind: 'part', uid: S.held.uid, snap };
    hover = null;
    // 폰: 파츠를 쥔 채 장비창 화면으로 전환(취소하면 다시 선택 화면). 튜토리얼은 기존 흐름(스크롤)을 쓴다
    if (isNarrow() && !S.tutRun) { S.focus = 'body'; focusJump = true; }
  } else {
    const heal = Math.round(profile().maxHp * D.config.potionHealPct * (profile().healTaken ?? 1));
    S.rewardOut = { i, kind: 'potion', snap };
    S.wounds = Math.max(0, S.wounds - heal);
    toast('물약을 마셨어요');
  }
  render();
  if (isNarrow() && S.held && S.tutRun) document.getElementById('body')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function revertReward(quiet = false) {
  const ro = S.rewardOut;
  if (!ro) return;
  if (!quiet) S.rwRevert = (S.rwRevert || 0) + 1;
  const snap = structuredClone(ro.snap);
  if (meta && 'vault' in snap) { meta.vault = normVault(snap.vault); saveMeta(); } else if (ro.vaulted && meta?.vault?.some((x) => x.uid === ro.uid)) { meta.vault = meta.vault.filter((x) => x.uid !== ro.uid); saveMeta(); }
  S.body = snap.body; S.held = snap.held; S.wounds = snap.wounds; S.flesh = snap.flesh;
  S.unlockMode = false;
  S.rewardOut = null;
  hover = null;
  S.focus = null; focusJump = 'top';
  if (quiet) return;
  toast('보상을 꺼내기 전 상태로 되돌렸어요');
  render();
}

// 다시 뽑기: 무료 횟수가 있으면 그걸 쓰고, 없으면 살점을 쓴다. 꺼낸 보상이 있으면 먼저 되돌린다.
function rerollRewards() {
  if (S.phase !== 'reward' || (S.held && S.held.uid !== S.rewardOut?.uid)) { toast('손에 든 파츠를 먼저 놓으세요'); return; }
  const cost = D.config.rerollCost ?? 1;
  if (!S.freeRerolls && S.flesh < cost) { toast('살점이 모자라요'); return; }
  if (S.rewardOut) revertReward(true);
  if (S.freeRerolls) S.freeRerolls--; else { S.flesh -= cost; fleshEv(-cost, 'reroll'); }
  S.rewards = generateRewards(D, S.door.enemyIds, D.config.bloodlines?.[blOf()]?.rewardExtra || 0, allowedRaces(), Math.min(3, profile().traits.lucky || 0));
  for (const r of S.rewards || []) if (r.kind === 'part') noteSeen('part', r.id);
  S.rerolls = (S.rerolls || 0) + 1;
  toast('전리품을 다시 뽑았어요');
  render();
}

// 보상을 건너뛸 때 살점을 얻을 확률: 층이 오를수록 낮아진다
function skipFleshChance() {
  return fleshChance(D, S.floor, S.fleshGot, 'skip');
}

function confirmReward() {
  if (!headGuard()) return;
  let unpicked = false; // 보상을 꺼냈지만 몸에 붙이지 않고 확정 = 미선택
  if (S.held && S.rewardOut?.uid === S.held.uid) { revertReward(true); unpicked = true; } // 보상 파츠를 들기만 하고 확정
  if (S.held) { toast('손에 든 파츠를 먼저 놓거나 몸 밖 바닥에 내려놓으세요'); return; }
  if (S.rewardOut?.kind === 'part') { // 몸 옆(바닥)에 미적용 상태로 둔 보상 파츠도 미선택으로 본다
    const rp = S.body.parts.find((q) => q.uid === S.rewardOut.uid);
    if (rp && !attachedSet(D, S.body).has(rp)) { removePart(S.body, rp); S.rewardOut = null; unpicked = true; }
  }
  if (!looseGuard()) return;
  { // 이번 보상: 나온 선택지·고른 것·되돌린 횟수·다시 뽑은 횟수
    const opts = S.rewards.map((r) => (r.kind === 'part' ? r.id + (r.level > 1 ? ':L' + r.level : '') : r.kind));
    const picked = S.rewardOut ? (S.rewards[S.rewardOut.i]?.kind === 'part' ? S.rewards[S.rewardOut.i].id : S.rewards[S.rewardOut.i]?.kind) : '';
    ev('r', opts, picked || '', S.rwRevert || 0, S.rerolls || 0);
    S.rwRevert = 0; S.rerolls = 0;
  }
  // 아무 보상도 안 고르면 살점
  if (!S.rewardOut && D.config.skipRewardFlesh) {
    const pre = unpicked ? '미선택 처리: 보상을 몸에 붙이지 않았어요. ' : '';
    if (Math.random() < skipFleshChance()) { S.flesh += D.config.skipRewardFlesh; fleshEv(D.config.skipRewardFlesh, 'skip'); toast(`${pre}살점 +${D.config.skipRewardFlesh}`); }
    else toast(`${pre}살점은 얻지 못했어요`);
  }
  S.unlockMode = false;
  commitLoose();
  S.rewards = null;
  S.rewardOut = null;
  S.focus = null; focusJump = 'top';
  nextStep();
}

// ---------- 렌더링 ----------
let focusShown = false;
let focusJump = null; // 'body': 장비창을 화면 중앙으로, 'top': 선택 화면 맨 위로
function applyFocus() {
  const on = !!(isNarrow() && !S.tutRun && ((S.focus === 'body' && S.phase === 'reward') || sacPhase()));
  if (S.focus && !on) S.focus = null;
  if (on && sacPhase() && !focusShown) { focusShown = true; focusJump = true; }
  if (!sacPhase()) focusShown = false;
  document.body.classList.toggle('focus-body', on);
  document.body.classList.toggle('reward-pick', !!(isNarrow() && S.phase === 'reward' && !S.focus && !S.tutRun));
  if (focusJump === 'body' || (on && focusJump === true)) setTimeout(() => (sacPhase() ? document.querySelector('#body .sacbar')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) : (document.querySelector('#body .boards') || document.getElementById('body'))?.scrollIntoView({ behavior: 'smooth', block: 'center' })), 30);
  else if (focusJump === 'top') setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 30);
  focusJump = null;
}
function render() {
  hideTip();
  // 다시 그려도 몸 판이 화면에서 튀지 않도록, 그리기 전후 격자의 화면 위치 차이만큼 스크롤을 보정한다
  const anc = document.querySelector('#body .boards');
  const y0 = anc && anc.getBoundingClientRect().height > 0 ? anc.getBoundingClientRect().top : null;
  const jumping = focusJump != null;
  renderHeader();
  renderBody();
  renderStage();
  renderHeldBar();
  applyFocus();
  if (y0 != null && !jumping) {
    const a2 = document.querySelector('#body .boards');
    if (a2 && a2.getBoundingClientRect().height > 0) {
      const d = a2.getBoundingClientRect().top - y0;
      if (Math.abs(d) > 1) window.scrollBy({ top: d, behavior: 'instant' });
    }
  }
  checkTutorial();
  checkAchievements();
  checkHints();
  syncBgm();
  autoSave();
}

// 파츠를 집으면 화면 아래에 떠 있는 도구 줄: 스크롤하지 않고 바로 회전·반전·내려놓기(보상은 선택 취소)

// 들고 있는 파츠를 지금 가리키는 자리에 놓았을 때 몸 전체 능력치가 어떻게 바뀌는지(복제 몸으로 미리 계산)
const CMP_ROWS = [['str', '힘', 0], ['agi', '민첩', 0], ['vit', '건강', 0], ['int', '지능', 0], ['spi', '정신', 0], ['dur', '내구', 0], ['maxHp', '체력', 0], ['def', '방어', 1], ['mdef', '마방', 1], ['eva', '회피', 0, '%'], ['speed', '속도', 2, '', '×']];

// 교체 미리보기: 빠지는 파츠와 들어오는 파츠를 줄 맞춰 비교(능력치·스킬·특성·칸 수)
function swapDiffHtml(oldQ, newQ) {
  const info = (q) => {
    const d = D.parts[q.id], lv = q.level || 1;
    const ps = partStats(D, { id: q.id, level: lv, q: q.q || 0, uid: q.uid, dmg: dmgOf(q) });
    const sk = d.skill ? { name: d.skill.name, pow: Math.round(d.skill.power * (1 + D.config.levelSkillBonus * (lv - 1)) * (D.config.gradeSkillPow?.[d.grade || 'normal'] ?? 1) * 100), cd: Math.round(d.skill.cd * skillCdMult(D, lv) * 100) / 100, magic: d.skill.type === 'magic', barrier: d.skill.barrier } : null;
    const tc = {}; for (const t of [...defTraits(D, q.id), ...(q.extraTraits || [])]) tc[t] = (tc[t] || 0) + 1;
    return { d, lv, ps, sk, tc, cells: partCells(D, q).length };
  };
  const o = info(oldQ), n = info(newQ), f1 = (v) => Math.round(v * 10) / 10;
  const cls = (a, b) => (b > a ? 'up' : b < a ? 'dn' : '');
  const sign = (v) => (v > 0 ? '+' : '') + f1(v);
  const rows = [];
  for (const k of Object.keys(STAT_NAMES)) {
    const a = o.ps[k] || 0, b = n.ps[k] || 0;
    if (!a && !b) continue;
    rows.push(`<tr class="${cls(a, b)}"><th>${STAT_NAMES[k]}</th><td>${sign(a)}</td><td class="ar">→</td><td>${sign(b)}</td></tr>`);
  }
  const skTxt = (s) => (s ? `${s.name} <span class="dim">${s.barrier ? '보호막' : s.magic ? '마법' : '물리'} ${s.pow}% · ${s.cd}초</span>` : '<span class="dim">없음</span>');
  if (o.sk || n.sk) rows.push(`<tr class="sk ${o.sk && n.sk ? cls(o.sk.pow, n.sk.pow) : n.sk ? 'up' : 'dn'}"><th>스킬</th><td>${skTxt(o.sk)}</td><td class="ar">→</td><td>${skTxt(n.sk)}</td></tr>`);
  const tn = (t, c) => `<span class="trait ${c}" title="${traitDesc(t)}">${D.traits[t].name}</span>`;
  const keys = [...new Set([...Object.keys(o.tc), ...Object.keys(n.tc)])];
  if (keys.length) {
    const left = keys.filter((t) => o.tc[t]).map((t) => tn(t, n.tc[t] ? '' : 'rm')).join('') || '<span class="dim">없음</span>';
    const right = keys.filter((t) => n.tc[t]).map((t) => tn(t, o.tc[t] ? '' : 'add')).join('') || '<span class="dim">없음</span>';
    rows.push(`<tr><th>특성</th><td>${left}</td><td class="ar">→</td><td>${right}</td></tr>`);
  }
  if (o.cells !== n.cells) rows.push(`<tr class="${n.cells > o.cells ? 'dn' : 'up'}"><th>칸 수</th><td>${o.cells}칸</td><td class="ar">→</td><td>${n.cells}칸</td></tr>`);
  return `<div class="swapdiff"><div class="sdhead"><span class="sdold">− ${o.d.name}${o.lv > 1 ? ` Lv${o.lv}` : ''}</span><span class="sdnew">+ ${n.d.name}${n.lv > 1 ? ` Lv${n.lv}` : ''}</span></div><table>${rows.join('')}</table></div>`;
}
function compareHtml() {
  if (!S.held || S.phase === 'battle') return '';
  if (isOrgan(D, S.held) && hoverSock) { const h = compareSocketHtml(); if (h) return h; }
  if (!hover) return '';
  const plan = planDrop(hover.g, hover.x, hover.y);
  if (!plan || !['place', 'swap', 'absorb', 'socket', 'torso', 'torso-poor'].includes(plan.type)) return '';
  let B = JSON.parse(JSON.stringify(S.body));
  const held = JSON.parse(JSON.stringify(S.held));
  let tInfo = null;
  try {
    if (plan.type === 'torso' || plan.type === 'torso-poor') {
      // 몸통 교체: 실제 교체와 같은 계산을 복제 몸에서 돌려 능력치·살점·밀려나는 파츠를 본다
      const c = structuredClone({ B: S.body, nt: S.held });
      const old = plan.q ? c.B.parts.find((x) => x.uid === plan.q.uid) : null;
      if (old && socketType(D, old) === socketType(D, c.nt)) while (old.organs.length && socketFree(D, c.B, c.nt) >= organSlots(D, old.organs[0])) c.nt.organs.push(old.organs.shift());
      if (c.B.parts.some((x) => x.uid === c.nt.uid)) c.B.parts = c.B.parts.filter((x) => x.uid !== c.nt.uid);
      const r = resizeTorso(D, c.B, c.nt, old);
      if (old) c.B.parts = c.B.parts.filter((x) => x.uid !== old.uid);
      B = c.B;
      const [tw, th] = partSize(D, c.nt);
      tInfo = { opened: r.opened.length, dropped: r.dropped.length, moved: [...r.moved.values()].filter(([mx, my]) => mx || my).length, w: tw, h: th, poor: plan.type === 'torso-poor' };
    } else if (plan.type === 'absorb') { const q = B.parts.find((x) => x.uid === plan.q.uid); if (!q) return ''; q.level++; }
    else if (plan.type === 'socket') { const q = B.parts.find((x) => x.uid === plan.q.uid); if (!q) return ''; q.organs.push(held); }
    else {
      if (plan.type === 'swap') B.parts = B.parts.filter((x) => x.uid !== plan.q.uid);
      held.rot = plan.fit.rot; held.x = plan.fit.x; held.y = plan.fit.y; held.organs = held.organs || [];
      B.parts.push(held);
      if (plan.type === 'swap' && socketType(D, plan.q) && socketType(D, plan.q) === socketType(D, held)) {
        const src = JSON.parse(JSON.stringify(plan.q.organs));
        while (src.length && socketFree(D, B, held) >= organSlots(D, src[0])) held.organs.push(src.shift());
      }
    }
  } catch (e) { return ''; }
  const a = profile(), b = computePlayer(D, B, playOpts());
  const rows = cmpRows(a, b);
  if (tInfo) {
    const t = tInfo;
    rows.unshift(`<span class="cmp ${t.poor ? 'dn' : ''}">몸통 ${t.w}×${t.h} · 살점 ${t.opened}개 필요(보유 ${S.flesh})${t.poor ? ' — 모자라서 교체 불가' : ''}</span>`);
    if (t.moved) rows.push(`<span class="cmp">붙은 파츠 ${t.moved}개를 몸통에 맞춰 옮겨요</span>`);
    if (t.dropped) rows.push(`<span class="cmp dn">자리가 없어 몸 밖으로 밀려나는 파츠 ${t.dropped}개</span>`);
  }
  const label = tInfo ? '몸통 교체' : plan.type === 'absorb' ? `${D.parts[plan.q.id].name} Lv${plan.q.level}→${plan.q.level + 1} 강화` : plan.type === 'swap' ? `교체: ${D.parts[plan.q.id].name} 대신` : plan.type === 'socket' ? '소켓에 장착' : '장착';
  const diff = !tInfo && plan.type === 'swap' ? swapDiffHtml(plan.q, held) : '';
  return diff + `<div class="cmprow"><span class="cmphead">${diff ? '몸 전체 변화' : label}${lastPointer === 'mouse' ? '' : ' · 같은 칸을 한 번 더 탭하면 놓기'}</span>${rows.length ? rows.join('') : '<span class="cmp">능력치 변화 없음</span>'}</div>`;
}

function cmpRows(a, b) {
  const rows = [];
  for (const [k, name, , unit = '', pre = ''] of CMP_ROWS) {
    const get = (pl) => (STAT_NAMES[k] ? pl.stats[k] : pl[k]) ?? 0;
    const d = get(b) - get(a); const dd = k === 'speed' ? Math.round(d * 100) / 100 : Math.round(d);
    if (!dd) continue;
    const show = (v) => pre + (k === 'speed' ? v.toFixed(2) : Math.round(v)) + unit;
    rows.push(`<span class="cmp ${dd > 0 ? 'up' : 'dn'}"><i class="stn st-${k}">${name}</i> <span class="cv">${show(get(a))}→${show(get(b))}</span> <b>${dd > 0 ? '+' : ''}${k === 'speed' ? dd.toFixed(2) : dd}${unit}</b></span>`);
  }
  const names = (pl) => pl.skills.map((x) => x.name);
  const sa = names(a), sb = names(b);
  for (const n of sb.filter((n) => !sa.includes(n))) rows.push(`<span class="cmp up">스킬 + ${n}</span>`);
  for (const n of sa.filter((n) => !sb.includes(n))) rows.push(`<span class="cmp dn">스킬 − ${n}</span>`);
  const ta = Object.keys(a.traits), tb = Object.keys(b.traits);
  for (const t of tb.filter((t) => !ta.includes(t))) rows.push(`<span class="cmp up">특성 + ${D.traits[t]?.name || t}</span>`);
  for (const t of ta.filter((t) => !tb.includes(t))) rows.push(`<span class="cmp dn">특성 − ${D.traits[t]?.name || t}</span>`);
  // 스킬에 붙는 특성(흡혈·맹독·필중)은 전체 특성 목록에 없어 스킬별로 따로 비교
  const bnd = (pl) => { const m = {}; for (const sk of pl.skills) for (const t of Object.keys(sk.bound || {})) (m[t] ||= []).push(sk.name); return m; };
  const ba = bnd(a), bb = bnd(b);
  for (const t of new Set([...Object.keys(ba), ...Object.keys(bb)])) {
    const la = ba[t] || [], lb = bb[t] || [];
    for (const n of lb.filter((n) => !la.includes(n))) rows.push(`<span class="cmp up">특성 + ${D.traits[t]?.name || t} <span class="dim">(${n})</span></span>`);
    for (const n of la.filter((n) => !lb.includes(n))) rows.push(`<span class="cmp dn">특성 − ${D.traits[t]?.name || t} <span class="dim">(${n})</span></span>`);
  }
  const td = Math.round((b.takenBonus - a.takenBonus) * 100);
  if (td) rows.push(`<span class="cmp ${td > 0 ? 'dn' : 'up'}"><i class="stn st-taken">받는 피해</i> ${a.takenBonus ? '+' + Math.round(a.takenBonus * 100) + '%' : '0%'}→+${Math.round(b.takenBonus * 100)}% <b>${td > 0 ? '+' : ''}${td}%</b></span>`);
  if (b.detached > a.detached) rows.push(`<span class="cmp dn">몸통에 안 닿는 파츠 ${b.detached - a.detached}개 비활성</span>`);
  return rows;
}
function cmpBlock(label, a, b, extra = '', hint = '') {
  const rows = cmpRows(a, b);
  return `<div class="cmprow"><span class="cmphead">${label}${lastPointer === 'mouse' ? '' : hint}</span>${rows.length ? rows.join('') : '<span class="cmp">능력치 변화 없음</span>'}${extra}</div>`;
}

const MIRROR_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M9 3v17H2z"/><path d="M15 3v17h7z"/><path d="M12 1v22" stroke="#e8707e" stroke-width="1.4" stroke-dasharray="3 2"/></svg>';
// 장기를 가리킨 소켓에 넣을 때: 비어 있으면 그냥 장착, 차 있으면 기존 장기를 밀어낸다(몸 밖 바닥으로)
function compareSocketHtml() {
  const host = S.body.parts.find((x) => x.uid === hoverSock.uid);
  if (!host || !isOrgan(D, S.held) || D.parts[S.held.id].socket !== socketType(D, host)) return '';
  const need = organSlots(D, S.held), cur = host.organs[hoverSock.i];
  const B = JSON.parse(JSON.stringify(S.body));
  const bh = B.parts.find((x) => x.uid === host.uid), held = JSON.parse(JSON.stringify(S.held));
  let label, pushed = null;
  if (cur) {
    if (canAbsorb(S.held, cur)) { bh.organs[hoverSock.i].level++; label = `${D.parts[cur.id].name} Lv${cur.level}→${cur.level + 1} 강화`; }
    else if (sameKind(S.held, cur)) return '';
    else if (socketFree(D, S.body, host) + organSlots(D, cur) < need) return '';
    else { bh.organs[hoverSock.i] = held; pushed = cur; label = `장기 교체: ${D.parts[cur.id].name} 대신`; }
  } else if (socketFree(D, S.body, host) < need) {
    const same = host.organs.find((o) => canAbsorb(S.held, o));
    if (!same) return '';
    bh.organs.find((o) => o.uid === same.uid).level++; label = `${D.parts[same.id].name} 강화`;
  } else { bh.organs.push(held); label = '소켓에 장착'; }
  const diff = pushed ? swapDiffHtml(pushed, held) : '';
  return diff + cmpBlock(diff ? '몸 전체 변화' : label, profile(), computePlayer(D, B, playOpts()), pushed ? `<span class="cmp dn">밀려나는 장기: ${D.parts[pushed.id].name}(몸 밖 바닥으로)</span>` : '', ' · 같은 소켓을 한 번 더 누르면 넣기');
}

// 미리보기 중인 자리가 교체(파츠·몸통)일 때 하단 줄에 나오는 교체 버튼: 같은 칸을 한 번 더 누르는 것과 같다
function swapBtn(b) {
  if (S.held && isOrgan(D, S.held) && hoverSock) {
    const host = S.body.parts.find((x) => x.uid === hoverSock.uid), cur = host?.organs[hoverSock.i];
    if (!host || D.parts[S.held.id].socket !== socketType(D, host)) return '';
    if (!cur) return b('swap', '＋', '장착', 'primary');
    if (canAbsorb(S.held, cur)) return b('swap', '▲', '강화', 'primary');
    if (sameKind(S.held, cur)) return '';
    return b('swap', '⇄', '교체', 'primary');
  }
  if (!S.held || !hover) return '';
  const plan = planDrop(hover.g, hover.x, hover.y);
  if (!plan) return '';
  if (plan.type === 'swap') return b('swap', '⇄', '교체', 'primary');
  if (plan.type === 'torso' || plan.type === 'torso-poor') return b('swap', '⇄', '몸통 교체', 'primary');
  return '';
}
function renderHeldBar() {
  let el = document.getElementById('heldbar');
  const on = S.held && S.phase !== 'battle' && S.phase !== 'gameover' && S.phase !== 'victory';
  document.body.classList.toggle('has-held', !!on);
  if (!on) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'heldbar'; document.body.appendChild(el); }
  const fromReward = S.rewardOut?.uid === S.held.uid, organ = isOrgan(D, S.held);
  const b = (act, icon, label, cls = '') => `<button class="hb ${cls}" data-act="${act}"><span class="ic">${icon}</span><span class="lb">${label}</span></button>`;
  el.innerHTML = compareHtml() + `<span class="hname">${D.parts[S.held.id].name}</span>`
    + (organ ? '' : b('rotate', '↻', '회전') + b('flip', MIRROR_SVG, '좌우반전'))
    + swapBtn(b)
    + b('stash', '⤓', '내려놓기')
    + (fromReward ? b('trash', '✕', '선택 취소', 'danger') : '');
}

// ---------- 시작 화면 · 튜토리얼 ----------
// 시작 화면에서 '시작'을 누르면, 튜토리얼 생략이 꺼져 있을 때 연습용 런(S.tutRun)에서 처음부터 하이라이트로 짚어 준다:
// 화면 보는 법 → 문 고르기 → 전투(일시정지 상태로 설명) → 파밍(전리품) → 파츠 교체 → 같은 파츠 강화 → 살점.
// 화면을 어둡게 덮고 지금 눌러야 할 곳만 뚫어 보여 준다. 끝나면 연습 런을 버리고 새 런을 시작한다.
const TUT_KEY = 'chimera.tutorial.v2';
const q$ = (sel) => [...document.querySelectorAll(sel)].filter((el) => el.offsetParent !== null);
const swapTarget = () => (S.held && isOrgan(D, S.held) ? q$('[data-grid=body] [data-sock]') : q$('[data-grid=body] .cell.can').length ? q$('[data-grid=body]') : q$('[data-grid=body] .part.can-swap, [data-grid=body] .part.swap-now, [data-grid=body] .part.preview'));
const TUTORIALS = {
  guide: { title: '기본 배우기', steps: [
    { target: () => q$('#header'), info: true, text: '맨 위는 <b>체력</b>과 이번 층의 <b>진행 줄</b>이에요. ⚔ 전투, ⛩ 제단, 👑 보스가 차례로 이어져요.' },
    { target: () => q$('#body .topinfo'), info: true, text: '여기에는 지금 걸린 <b>패널티</b>와 <b>종족 시너지</b> 이름이 떠요. 이름을 누르면 설명이 나와요. 오른쪽 위 <b>격자 가리기</b>는 몸 그림만 크게 볼 때 써요.' },
    { target: () => q$('#body .statrow'), info: true, text: '이건 내 <b>능력치와 스킬</b>이에요(장비창 아래쪽). 숫자나 이름을 누르면 설명이 떠요.' },
    { target: () => q$('[data-grid=body]'), info: true, text: '이건 <b>장비창</b>이에요. 몸통에 파츠를 붙여 캐릭터를 만들어요. 몸통에 <b>직접 닿은</b> 파츠만 작동해요.' },
    { target: () => q$('.doors'), info: true, text: '이건 <b>갈림길</b>이에요. 카드마다 만날 적과 환경이 달라요.' },
    { target: () => q$('.doors'), text: '문을 하나 눌러 <b>전투</b>를 시작해 보세요. (연습이라 적이 약해요)', done: () => S.phase === 'battle' },
    { target: () => q$('#u-player-0'), info: true, text: '왼쪽이 나, 오른쪽이 적이에요. 초록 줄은 <b>체력</b>이에요. 지금은 멈춰 있어요.' },
    { target: () => q$('#u-player-0 .skills'), info: true, text: '파츠마다 <b>스킬</b>이 있어요. 막대가 차면 자동으로 발동해요.' },
    { target: () => q$('[data-act=pause]'), text: '<b>계속</b>을 눌러 싸우세요. ×2·×4는 빨리 감기예요.', done: () => !S.paused },
    { target: () => q$('.controls'), text: '끝날 때까지 지켜보세요.', done: () => S.phase === 'reward' },
    { target: () => q$('.rewards'), info: true, text: '이겼어요! 이게 <b>전리품</b>이에요. 3개 중 <b>하나</b>만 골라요. 확정 전에는 바꿀 수 있어요.' },
    { target: () => q$('[data-reward="0"]'), text: '첫 번째 카드를 눌러 <b>손에 드세요</b>.', done: () => !!S.rewardOut },
    { target: swapTarget,
      text: () => (q$('[data-grid=body] .cell.can').length
        ? '<b>초록 칸</b>을 눌러 붙이세요. 폰은 첫 탭이 미리보기, 한 번 더 누르면 놓아요.'
        : '<b>밝은 파츠 위</b>에 놓으면 <b>교체</b>돼요. 폰은 첫 탭이 미리보기, 한 번 더 누르면 바뀌어요.'),
      done: () => !!S.rewardOut && !S.held },
    { target: () => q$('[data-reward="1"]'), text: '이번엔 <b>두 번째 카드</b>를 눌러 보세요. 방금 배치는 자동으로 취소돼요.', done: () => S.rewardOut?.i === 1 && !!S.held },
    { target: () => q$('[data-grid=body] .part.can-absorb, [data-grid=body] .part.absorb'), text: '<b>노란 테두리</b>가 같은 파츠예요. 그 위에 놓으면 <b>흡수</b>해서 강해져요.', done: () => !S.held },
    { target: () => q$('#stage [data-act=confirm]'), text: '<b>확정하고 다음으로</b>를 누르세요. 몸에 안 붙은 파츠는 사라져요.', done: () => S.phase !== 'reward' },
    { target: () => q$('.flesh-bar'), enter: () => { S.flesh += 2; tut.flesh0 = S.flesh; render(); }, info: true, text: '<b>살점</b> 2개를 드렸어요. 살점으로 몸을 한 칸씩 <b>넓혀요</b>.' },
    { target: () => q$('.flesh-bar'), text: '<b>칸 늘리기</b>를 누르세요.', done: () => !!S.unlockMode },
    { target: () => q$('[data-grid=body]'), text: '몸 바깥의 <b>점선 칸</b>을 눌러 보세요.', done: () => S.flesh < tut.flesh0 || !S.unlockMode },
    { target: () => q$('[data-act=flesh-done]'), text: '<b>완료</b>를 누르세요.', done: () => !S.unlockMode },
    { target: () => [], info: true, text: '<b>끝!</b> 파츠가 너무 많으면 <b>비대화</b> 같은 규칙이 생겨요. 그건 처음 만날 때 따로 알려 드려요. 이제 진짜 런을 시작해요.' },
  ] },
};
let tut = null; // { id, step, flesh0 }
let tutRaf = 0;
const title = { armed: 0 };
let unlockedRace = 'human'; // 해금한 종족 중 고른 시작 종족
let titleTab = 'normal'; // 시작 화면 탭: 'normal' | 'test'
let startRace = 'human'; // 테스트용: 시작 화면에서 고르는 시작 종족
function tutState() {
  try { return JSON.parse(localStorage.getItem(TUT_KEY)) || { seen: {}, skip: false }; } catch { return { seen: {}, skip: false }; }
}
function saveTut(st) { try { localStorage.setItem(TUT_KEY, JSON.stringify(st)); } catch { /* 저장소 없음 */ } }
function enterTutStep() {
  const st = TUTORIALS[tut.id].steps[tut.step];
  st.enter?.();
  const t = st.target();
}
function startGuide() {
  newRun();
  S.tutRun = true;
  tut = { id: 'guide', step: 0, flesh0: 0 };
  document.getElementById('hint')?.remove();
  S.bodyOpen = true;
  render();
  enterTutStep();
}
function checkTutorial() { renderTutorial(); }
function endTutorial() {
  if (!tut) return;
  const st = tutState(); st.seen[tut.id] = true; saveTut(st);
  const replay = !!tut.replay;
  tut = null;
  if (S.tutRun && replay) { showTitle(); newRun(); renderTutorial(); return; } // 다시 보기는 연습 런을 버리고 시작 화면으로
  if (S.tutRun) { newRun(); return; } // 연습 런은 버리고 새로 시작
  renderTutorial();
}
function nextTutStep() {
  if (!tut) return;
  const T = TUTORIALS[tut.id];
  if (tut.step >= T.steps.length - 1) { endTutorial(); return; }
  tut.step++;
  enterTutStep();
  renderTutorial();
}

// ---------- BGM ----------
// 화면 상황에 맞는 곡을 고른다: 전투(보스전은 따로)·제단·그 밖(탐험). 첫 터치에서 오디오를 깨운다(브라우저 자동재생 제한).
function syncBgm() {
  const mood = S.phase === 'battle' ? (S.door?.tier === 'boss' ? 'boss' : 'battle') : S.phase === 'altar' ? 'altar' : 'explore';
  setMood(mood);
}
const bgmLabel = () => { const b = bgmState(); return b.muted ? '🔇 BGM 꺼짐' : `🔊 BGM ${Math.round(b.vol * 100)}%`; };
const bgmRefresh = () => { document.querySelectorAll('[data-act=bgm-toggle]').forEach((b) => { b.textContent = bgmLabel(); }); };
function bgmBtn() { const b = bgmState(); setBgmMuted(!b.muted); bgmRefresh(); }
function bgmStep(d) { const b = bgmState(); if (b.muted) setBgmMuted(false); setBgmVolume(Math.round((b.vol + d) * 10) / 10); bgmRefresh(); }
document.addEventListener('pointerdown', () => { unlockAudio(); }, { passive: true });
globalThis.__bgm = bgmState; // 디버그용

// ---------- 단계별 규칙 안내 ----------
// 처음에는 배치·교체만 보이고, 비대화·손꼬임·구조 결함 같은 고급 규칙은 처음 걸리는 순간 한 번만 짧게 알려 준다(알았다고 누르면 다시 안 뜸).
const HINT_KEY = 'chimera.hints.v1';
const HINTS = {
  overgrowth: { when: (P) => !D.config.instability && P.overgrowth > 0, text: '<b>비대화</b>예요. 몸에 단 파츠(몸통·장기 제외)가 너무 많아졌어요. 넘친 칸 3개마다 단계가 올라 충전이 느려지고 받는 피해가 늘어요. 파츠 크기를 줄이거나 몸통을 키우면 풀려요.' },
  instab: { when: (P) => P.instab > 0, text: '<b>불안정</b>이에요. 몸이 커지거나 팔이 많아서 점수가 쌓였어요. 점수 1점마다 주는 피해가 늘지만 받는 피해도 늘고 회피가 줄어요. 장비창 이름표를 눌러 점수 구성을 보세요.' },
  tangle: { when: (P) => (P.traits && P.traits.tangled) || P.armPow > 0 || P.armAcc > 0, text: '<b>손꼬임</b>이에요. 팔이 기본 3개를 넘으면 명중률과 스킬 위력이 단계적으로 떨어져요. 팔을 늘릴 때는 그만한 이득이 있는지 능력치 비교로 확인하세요.' },
  flaw: { when: (P) => P.structFlaw > 0, text: '<b>구조 결함</b>이에요. 파츠 개수가 몸이 버틸 수 있는 한도를 넘었어요. 안 쓰는 파츠를 떼거나 더 큰 몸통으로 바꾸면 사라져요.' },
};
function checkHints() {
  if (tut || S.phase === 'battle' || S.tutRun || document.getElementById('hint')) return;
  let st; try { st = JSON.parse(localStorage.getItem(HINT_KEY)) || {}; } catch { st = {}; }
  if (tutState().skip && !st._force) return;
  let P; try { P = profile(); } catch { return; }
  for (const [k, h] of Object.entries(HINTS)) {
    if (st[k] || !h.when(P)) continue;
    const el = document.createElement('div');
    el.id = 'hint'; el.className = 'hint-card';
    el.innerHTML = `<div class="hint-body">${h.text}</div><button class="big">알겠어요</button>`;
    el.querySelector('button').onclick = () => { st[k] = true; try { localStorage.setItem(HINT_KEY, JSON.stringify(st)); } catch { /* 저장소 없음 */ } el.remove(); };
    document.body.appendChild(el);
    return;
  }
}

// ---------- 저장 ----------
// 안정된 시점(문 고르기·전리품·제단·층 정리)마다 자동 저장한다. 전투 중에는 저장하지 않으므로 새로고침하면 그 전투를 고르기 직전으로 돌아간다.
// 저장 데이터에는 버전을 넣어, 데이터 구조가 바뀌면 깨진 저장은 안전하게 버린다. 브라우저 저장소가 막힌 환경에선 '저장 코드'(복사·붙여넣기)로 옮길 수 있다.
const SAVE_KEY = 'chimera.save';
const SAVE_VER = 2; // 2: 층 계획(plan)·이벤트 칸 추가
function storageOk() { try { localStorage.setItem('chimera.probe', '1'); localStorage.removeItem('chimera.probe'); return true; } catch { return false; } }
function snapshotRun() {
  const o = {};
  for (const k of Object.keys(S)) if (k !== 'battle' && k !== 'manual' && k !== 'tutRun' && k !== 'view' && k !== 'sheet' && k !== 'focus' && k !== 'menuOpen' && k !== 'sacPick' && k !== 'dexTab') o[k] = S[k];
  o.manual = [...S.manual];
  return JSON.stringify({ v: SAVE_VER, t: Date.now(), run: o });
}
function validRun(run) {
  try {
    if (!run || !run.body || !Array.isArray(run.body.parts) || !Array.isArray(run.plan) || !['map', 'reward', 'altar', 'floorclear'].includes(run.phase)) return false;
    const okPart = (p) => D.parts[p.id] && (p.organs || []).every((o) => D.parts[o.id]);
    if (!run.body.parts.every(okPart)) return false;
    if (run.held && !D.parts[run.held.id]) return false;
    if (run.doors && !run.doors.every((d) => d.envId in D.environments && d.enemyIds.every((id) => D.enemies.units[id]))) return false;
    if (run.rewards && !run.rewards.every((r) => r.kind !== 'part' || D.parts[r.id])) return false;
    return true;
  } catch { return false; }
}
function parseSave(text) {
  try {
    const d = JSON.parse(text);
    if (!d || d.v !== SAVE_VER || !validRun(d.run)) return null;
    return d;
  } catch { return null; }
}
// 저장 위치: 1) 아티팩트 계정 저장소(db, 나만 읽는 개인 문서) 2) 브라우저 localStorage 3) 저장 코드. 가능한 곳에 모두 쓰고, 읽을 땐 가장 최근 것을 쓴다.
let saveCache = null; // 지금 이어할 수 있는 저장(파싱된 것)
let dbDoc = null; // 계정 저장소 문서(없으면 null)
let dbState = 'checking'; // checking | ok | none
let dbTimer = 0, dbPending = null, dbLastErr = '';
function localRead() { try { const t = localStorage.getItem(SAVE_KEY); return t ? parseSave(t) : null; } catch { return null; } }
function readSave() { return saveCache; }
function newer(a, b) { return !a ? b : !b ? a : (b.t > a.t ? b : a); }
function saveModeText() {
  const ls = storageOk();
  const parts = [];
  if (dbState === 'ok') parts.push('계정 저장소');
  if (ls) parts.push('이 브라우저');
  const head = dbState === 'checking' ? '저장소 확인 중…' : parts.length ? `저장: ${parts.join(' + ')} (자동)` : '저장: 이 환경에서는 저장 코드만 가능';
  return head;
}
function refreshSaveStatus() {
  document.querySelectorAll('.savestat').forEach((el) => { el.textContent = saveModeText(); });
}
async function initStore() {
  saveCache = localRead();
  try {
    if (typeof claude !== 'undefined') {
      const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
      const [db, user] = await Promise.all([withTimeout(claude.use('db'), 8000), withTimeout(claude.use('user'), 8000)]);
      const id = db && user ? await withTimeout(user.id(), 8000) : null;
      if (db && id) {
        dbDoc = db.collection(`data/users/${id}`).doc('chimera-save');
        runsCol = db.collection('runs');
        const snap = await withTimeout(dbDoc.get(), 8000);
        const txt = snap && snap.exists ? snap.data().text : null;
        saveCache = newer(saveCache, txt ? parseSave(txt) : null);
        metaDoc = db.collection(`data/users/${id}`).doc('chimera-meta');
        try {
          const ms = await withTimeout(metaDoc.get(), 8000);
          const remote = ms && ms.exists ? normalizeMeta(JSON.parse(ms.data().text)) : null;
          if (remote && remote.t > (meta?.t || 0)) { meta = remote; try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* 저장 불가 */ } if (S) render(); }
        } catch { /* 메타 읽기 실패: 이 기기 기록 사용 */ }
        dbState = 'ok';
      } else dbState = 'none';
    } else dbState = 'none';
  } catch (e) { dbState = 'none'; dbLastErr = String(e?.message || e); }
  refreshSaveStatus();
  if (document.getElementById('title')) { document.getElementById('title').remove(); showTitle(); }
}
function dbWrite(text) { // 문서당 한 번에 하나씩, 마지막 값만
  if (!dbDoc) return;
  dbPending = text;
  if (dbTimer) return;
  dbTimer = setTimeout(async () => {
    dbTimer = 0;
    const t = dbPending; dbPending = null;
    try { await dbDoc.set(t === null ? { text: '', t: 0 } : { text: t, t: Date.now() }); } catch (e) { dbLastErr = String(e?.message || e); dbState = 'none'; refreshSaveStatus(); }
  }, 1500);
}
function clearSave() {
  saveCache = null;
  try { localStorage.removeItem(SAVE_KEY); } catch { /* 저장 불가 */ }
  dbWrite(null);
}
function persist(text) {
  try { localStorage.setItem(SAVE_KEY, text); } catch { /* 저장 불가 */ }
  dbWrite(text);
  saveCache = parseSave(text);
}
let lastSaved = '';
let saveOn = false; // 시작 화면에서 고르기 전에는 저장하지 않는다(기존 저장을 덮어쓰지 않도록)
function autoSave() {
  if (!saveOn || !S || S.tutRun || document.getElementById('title')) return;
  if (S.phase === 'gameover' || S.phase === 'victory') { if (lastSaved !== 'x') { clearSave(); lastSaved = 'x'; } return; }
  if (S.phase === 'battle') return;
  stashRunLog();
  const t = snapshotRun();
  if (t === lastSaved) return;
  lastSaved = t;
  persist(t);
}
function manualSave() {
  if (S.tutRun) { toast('튜토리얼 중에는 저장하지 않아요'); return; }
  if (S.phase === 'gameover' || S.phase === 'victory') { toast('끝난 런은 저장할 수 없어요'); return; }
  if (S.phase === 'battle') { toast('전투 중이라 전투 직전 상태가 저장돼 있어요'); return; }
  saveOn = true; lastSaved = '';
  autoSave();
  toast(`저장했어요 · ${saveModeText().replace('저장: ', '').replace(' (자동)', '')}`);
}
function applySave(d) {
  const prevLog = readRunLog();
  newRun();
  const r = structuredClone(d.run);
  Object.assign(S, r, { manual: new Set(r.manual || []), battle: null, paused: false });
  runLog = prevLog && r.runLogId && prevLog.id === r.runLogId ? prevLog : null; // 같은 판의 기록일 때만 이어 붙인다
  if (!('race' in r)) S.race = null; // 혈통 도입 전 저장은 혈통 없이 이어한다
  S.looseArmed = 0;
  hover = null; hoverSock = null;
  lastSaved = '';
  saveOn = true;
  globalThis.__chimera = S;
  render();
}
const toCode = (t) => btoa(unescape(encodeURIComponent(t)));
const fromCode = (c) => { try { return decodeURIComponent(escape(atob(c.trim()))); } catch { return ''; } };
function saveSummary(d) { const r = d.run; return `${r.floor}층 · 전투 ${r.fightsWon}승`; }
function showCodeBox(mode) { // mode: 'export' | 'import'
  document.getElementById('codebox')?.remove();
  const el = document.createElement('div');
  el.id = 'codebox';
  const ex = mode === 'export';
  el.innerHTML = `<div class="codebox-in"><b>${ex ? '저장 코드' : '저장 코드 불러오기'}</b>
    <p class="dim">${ex ? '아래 코드를 복사해 두면 다른 기기나 브라우저에서 불러올 수 있어요. (전투 중이면 마지막 안정 시점의 저장이 담겨요)' : '복사해 둔 저장 코드를 붙여 넣으세요.'}</p>
    <textarea id="codetext" rows="6" ${ex ? 'readonly' : ''}></textarea>
    <div class="row"><button data-act="code-ok" class="big">${ex ? '복사' : '불러오기'}</button><button data-act="code-close">닫기</button></div></div>`;
  document.body.appendChild(el);
  const ta = el.querySelector('#codetext');
  if (ex) { const text = (S && !S.tutRun && S.phase !== 'battle' && S.phase !== 'gameover' && S.phase !== 'victory') ? snapshotRun() : (saveCache ? JSON.stringify({ v: SAVE_VER, t: saveCache.t, run: saveCache.run }) : ''); ta.value = text ? toCode(text) : '저장할 안정된 시점이 아직 없어요'; ta.select(); }
}
// ---------- 로그라이트 메타: 업적 → 보관 소켓 ----------
// 보관 소켓은 하나뿐이고 파츠(또는 장기) 하나만 넣을 수 있다. 처음엔 1칸 크기 이하만, 업적을 달성할 때마다 담을 수 있는 크기가 커진다.
// 넣어 둔 파츠는 그 판 안에서만 쓴다(새 판을 시작하면 비운다). 넣어 둔 채 층이 끝나면 썩어서 사라진다(꺼내서 몸에 붙인 파츠는 그대로).
// 저장은 런 저장과 별개이며 바로 기록한다.
const META_KEY = 'chimera.meta';
const META_VER = 2;
let meta = null;
let metaDoc = null, metaTimer = 0;
function emptyMeta() { return { v: META_VER, t: 0, ach: {}, flags: {}, vault: [], points: 0, earned: 0, races: [...D.config.meta.startRaces], raceRev: 2, vaultCells: [[0, 0]], fleshCarry: 0, seen: { part: {}, enemy: {} } }; }
function normalizeMeta(o) {
  try {
    if (!o || o.v !== META_VER) return null;
    const m = emptyMeta();
    m.t = o.t || 0; m.ach = o.ach || {}; m.flags = o.flags || {};
    for (const k of ['part', 'enemy']) for (const id of Object.keys(o.seen?.[k] || {})) if ((k === 'part' ? D.parts : D.enemies.units)[id]) m.seen[k][id] = 1; // 도감: 발견한 것(없어진 항목은 버림)
    m.points = Math.max(0, Number(o.points) || 0); m.earned = Math.max(0, Number(o.earned) || 0);
    m.races = [...new Set([...D.config.meta.startRaces, ...(o.raceRev === 2 ? (o.races || []) : [])])].filter((r) => Object.values(D.parts).some((p) => p.race === r)); // 없어진 종족은 버림
    m.fleshCarry = Math.max(0, Math.min(D.config.meta.fleshCarryCosts.length, Number(o.fleshCarry) || 0));
    m.vaultCells = validVaultCells(o.vaultCells) || VAULT_PRESETS[Math.max(0, Math.min(VAULT_PRESETS.length - 1, Number(o.vaultLv) || 0))];
    m.vault = normVault(o.vault); // 보관함은 여러 개(테트리스). 예전 저장(파츠 하나)은 배열로 옮김, 없어진 파츠는 조용히 버림
    { const placed = []; for (const p of m.vault) { // 자리(vcells)가 없거나 맞지 않으면 다시 맞춘다
        const f = (Array.isArray(p.vcells) && p.vcells.length && p.vcells.every(([x, y]) => m.vaultCells.some((c) => c[0] === x && c[1] === y)) && !p.vcells.some((c) => placed.some((q) => q.vcells.some((d) => d[0] === c[0] && d[1] === c[1])))) ? { rot: rotOf(p), cells: p.vcells } : vaultFit(p, m.vaultCells, placed);
        if (f) { p.vcells = f.cells; if (!isOrgan(D, p)) p.rot = f.rot; placed.push(p); } }
      m.vault = placed; }
    return m;
  } catch { return null; }
}
function loadMetaLocal() { try { return normalizeMeta(JSON.parse(localStorage.getItem(META_KEY))); } catch { return null; } }
// 도감: 발견 기록은 판이 바뀌어도 남는다(meta.seen). 파츠는 보상 카드로 보거나 몸에 달았을 때, 적은 전투에서 만났을 때 기록한다.
function noteSeen(kind, id) {
  if (!meta || !id) return;
  const m = (meta.seen ||= { part: {}, enemy: {} })[kind] ||= {};
  if (m[id]) return;
  m[id] = 1; saveMeta();
}
function noteSeenBody() { if (meta && S.body) for (const q of equippedAll(D, S.body)) noteSeen('part', q.id); for (const q of looseParts?.() || []) noteSeen('part', q.id); }
function saveMeta() {
  meta.t = Date.now();
  try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* 저장 불가 */ }
  if (metaDoc && !metaTimer) metaTimer = setTimeout(async () => { metaTimer = 0; try { await metaDoc.set({ text: JSON.stringify(meta), t: meta.t }); } catch { /* 저장 불가 */ } }, 1200);
}
// 보관 소켓 모양(해금 단계별): '#'이 칸. 파츠는 회전·반전해서 이 모양 안에 들어가야 한다.
const VAULT_PRESETS = [[[0, 0]], [[0, 0], [1, 0]], [[0, 0], [1, 0], [1, 1]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2]], [[0, 0], [1, 0], [0, 1], [1, 1], [0, 2], [1, 2]]]; // 옛 저장(단계식) 변환용
// 칸 목록 검증: 서로 이어져 있고 최대 vaultMax칸. 맞으면 (0,0)부터 오게 옮겨 돌려준다
function validVaultCells(c) {
  if (!Array.isArray(c) || !c.length || c.length > D.config.meta.vaultBox * D.config.meta.vaultBox || !c.every((p) => Array.isArray(p) && Number.isInteger(p[0]) && Number.isInteger(p[1]))) return null;
  const key = (p) => p.join(','), set = new Set(c.map(key));
  if (set.size !== c.length) return null;
  const seen = new Set([key(c[0])]), st = [c[0]];
  while (st.length) { const [x, y] = st.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [x + dx, y + dy]; if (set.has(key(n)) && !seen.has(key(n))) { seen.add(key(n)); st.push(n); } } }
  if (seen.size !== c.length) return null;
  const mx = Math.min(...c.map((p) => p[0])), my = Math.min(...c.map((p) => p[1]));
  const out = c.map(([x, y]) => [x - mx, y - my]), B = D.config.meta.vaultBox;
  if (out.some(([x, y]) => x >= B || y >= B)) return null;
  return out;
}
const vaultShape = () => meta.vaultCells;
const vaultCells = (p) => (isOrgan(D, p) ? organSlots(D, p) : partShape(D, p.id, 0).cells.length);
// 보관 소켓 칸 모양에 파츠를 맞춘다: 지금 방향을 먼저, 안 되면 회전·반전해 본다. 맞으면 {rot, cells(소켓 좌표)}
function normVault(v) {
  const arr = Array.isArray(v) ? v : v ? [v] : [];
  return arr.filter((p) => p && D.parts[p.id] && (p.organs || []).every((x) => D.parts[x.id]));
}
function vaultFit(p, shape = vaultShape(), items = meta.vault) {
  const cap = new Set(shape.map((c) => c.join(',')));
  for (const q of items) if (q !== p && q.uid !== p.uid) for (const c of q.vcells || []) cap.delete(c.join(',')); // 이미 들어 있는 파츠가 차지한 칸은 뺀다
  const organ = isOrgan(D, p), n = organ ? organSlots(D, p) : 0;
  const cur = organ ? 0 : rotOf(p);
  const rots = organ ? [0, 1] : [cur, ...[0, 1, 2, 3, 4, 5, 6, 7].filter((r) => r !== cur)];
  for (const r of rots) {
    const cells = organ ? Array.from({ length: n }, (_, i) => (r ? [0, i] : [i, 0])) : partShape(D, p.id, r).cells;
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) if (cells.every(([x, y]) => cap.has(`${x + dx},${y + dy}`))) return { rot: r, cells: cells.map(([x, y]) => [x + dx, y + dy]) };
  }
  return null;
}
const vaultFits = (p) => !!vaultFit(p);
const vaultIcon = (cells = meta.vaultCells) => {
  const w = Math.max(...cells.map((c) => c[0])) + 1, h = Math.max(...cells.map((c) => c[1])) + 1, on = new Set(cells.map((c) => c.join(',')));
  let s = '';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) s += `<i class="${on.has(`${x},${y}`) ? 'on' : ''}"></i>`;
  return `<span class="vshape" style="grid-template-columns:repeat(${w},11px)">${s}</span>`;
};
const vaultNextCost = () => (meta.vaultCells.length >= D.config.meta.vaultBox ** 2 ? null : D.config.meta.capacityCosts[meta.vaultCells.length - 1]);
const achDone = (id) => !!meta.ach[id];
function addPoints(n) { meta.points += n; meta.earned += n; }
function grant(id) {
  if (achDone(id)) return;
  meta.ach[id] = Date.now();
  const a = D.config.meta.achievements.find((x) => x.id === id);
  addPoints(a.points); saveMeta();
  toast(`업적 달성: ${a.name} +${a.points}포인트`);
}
const racePrice = (r) => D.config.meta.raceCost[D.enemies.races[r]?.rank || 'D'] ?? 10;
const raceUnlocked = (r) => meta.races.includes(r);
// 등장 가능한 종족: 해금한 종족 + (테스트 메뉴로 고른 시작 종족)
const allowedRaces = () => new Set([...(D.config.meta.encounterRaces || D.config.meta.startRaces), ...(meta?.races || []), ...(S.startRace ? [S.startRace] : [])]); // 적·전리품 종족(시작 종족 해금과는 별개)
function unlockRace(r) {
  if (raceUnlocked(r)) return;
  const c = racePrice(r);
  if (meta.points < c) { toast(`포인트가 모자라요(${meta.points}/${c})`); return; }
  meta.points -= c; meta.races.push(r); saveMeta(); toast(`${RACE_NAMES[r] || r} 해금!`); refreshUnlockBox();
}
// 해금 창에서 보관 소켓 칸을 하나씩 골라 붙인다(살점으로 몸을 넓히는 것과 같은 방식). 칸은 이어져야 하고, 한 번 정하면 되돌릴 수 없다.
function unlockFleshCarry() {
  const c = D.config.meta.fleshCarryCosts[fleshUnlocked()];
  if (c == null) return;
  if (meta.points < c) { toast(`포인트가 모자라요(${meta.points}/${c})`); return; }
  meta.points -= c; meta.fleshCarry++; saveMeta(); toast(`살점을 ${fleshCarry()}개까지 들고 갈 수 있어요`); refreshUnlockBox();
}
function addVaultCell(x, y) {
  const c = vaultNextCost();
  if (c == null) { toast('이미 최대 크기예요'); return; }
  if (meta.points < c) { toast(`포인트가 모자라요(${meta.points}/${c})`); return; }
  const next = validVaultCells([...meta.vaultCells, [x, y]]);
  if (!next) { toast('기존 칸에 이어지는 자리만 고를 수 있어요'); return; }
  meta.points -= c; meta.vaultCells = next; saveMeta(); toast(`보관 소켓 ${next.length}칸`); refreshUnlockBox();
}
function vaultEditorHtml() {
  const cells = meta.vaultCells, on = new Set(cells.map((c) => c.join(',')));
  const w = Math.max(...cells.map((c) => c[0])) + 1, h = Math.max(...cells.map((c) => c[1])) + 1;
  const cost = vaultNextCost();
  let g = '';
  for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
    const k = `${x},${y}`;
    if (on.has(k)) { g += '<i class="vc on"></i>'; continue; }
    const adj = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => on.has(`${x + dx},${y + dy}`));
    const okAdd = adj && cost != null && validVaultCells([...cells, [x, y]]);
    g += okAdd ? `<button class="vc add" data-act="vault-add" data-x="${x}" data-y="${y}" ${meta.points < cost ? 'disabled' : ''}>+</button>` : '<i class="vc"></i>';
  }
  return `<div class="vedit" style="grid-template-columns:repeat(${w + 2},28px)">${g}</div>`;
}
function checkAchievements() {
  if (!meta || !S || S.tutRun || S.startRace || S.phase === 'battle') return;
  const cleared = S.floor - 1 + (S.phase === 'floorclear' || S.phase === 'victory' ? 1 : 0);
  if (cleared >= 1) grant('f1');
  if (cleared >= 2) grant('f2');
  if (cleared >= (D.config.floorCount ?? 4) || S.phase === 'victory') grant('f4');
  const maxL = D.config.maxPartLevel;
  if (S.body.parts.some((q) => q.level >= maxL || q.organs.some((o) => o.level >= maxL))) grant('lv5');
  if (S.fightsWon >= 1 && profile().raceBonus.some((b) => b.on && b.at >= 4 && b.race !== 'human')) grant('race4');
  if (meta.flags.transcend) grant('transcend');
  // 런이 끝나면 도달한 층과 이긴 전투 수만큼 포인트
  if ((S.phase === 'gameover' || S.phase === 'victory') && !S.pointsGiven) {
    S.pointsGiven = true;
    logEnd(S.phase === 'victory' ? 'victory' : 'death');
    const P = D.config.meta.points;
    S.pointsEarned = cleared * P.perFloorCleared + Math.floor(S.fightsWon / P.fightsPerPoint);
    addPoints(S.pointsEarned); saveMeta(); renderStage();
  }
}
// 보관함에 넣어 둔 채로 층이 끝나면 그 파츠는 썩어서 사라진다(런이 끝나고 다음 런으로 넘어오는 건 괜찮고, 그 런의 첫 층이 끝날 때까지가 기한)
function rotVault() {
  if (!meta?.vault?.length) return;
  const names = meta.vault.map((p) => D.parts[p.id].name).join(', ');
  meta.vault = []; saveMeta();
  toast(`보관함의 ${names}이(가) 층이 끝나 썩어서 사라졌어요`);
}
function vaultUsable() { return S.phase !== 'battle' && S.phase !== 'gameover' && S.phase !== 'victory' && !S.tutRun && !S.unlockMode && !S.levelPick; }
function vaultTap(uid = null) {
  if (!vaultUsable()) { toast(S.rewardOut ? '다른 보상을 꺼낸 상태에서는 보관함을 쓸 수 없어요. 먼저 놓거나 취소하세요' : '지금은 보관함을 쓸 수 없어요'); return; }
  if (S.held) { // 빈 자리 중 처음 맞는 곳에 자동 배치(회전·반전 포함)
    const f = vaultFit(S.held);
    if (!f) { toast('보관함에 이 파츠가 들어갈 빈 자리가 없어요(회전·반전해도). 다른 파츠를 꺼내거나 시작 화면의 해금 창에서 칸을 늘려요'); return; }
    const item = structuredClone(S.held);
    item.vcells = f.cells; if (!isOrgan(D, S.held)) item.rot = f.rot;
    if (S.rewardOut && S.rewardOut.uid === S.held.uid) S.rewardOut = { ...S.rewardOut, vaulted: true }; // 보상을 보관함으로: 카드를 다시 누르면 되돌린다
    meta.vault.push(item);
    toast(`${D.parts[item.id].name}을(를) 보관했어요(${meta.vault.length}개). 새 판에는 넘어가지 않고, 넣어 둔 채 층이 끝나면 썩어요`);
    S.held = null; saveMeta(); render(); return;
  }
  const i = uid == null ? -1 : meta.vault.findIndex((p) => p.uid === uid);
  if (i < 0) { toast(meta.vault.length ? '꺼낼 파츠를 누르세요' : '보관함이 비었어요. 파츠를 들고 누르면 보관해요'); return; }
  const p = structuredClone(meta.vault[i]);
  delete p.vcells;
  meta.vault.splice(i, 1); S.held = p; saveMeta();
  if (S.rewardOut?.vaulted && S.rewardOut.uid === p.uid) S.rewardOut = { ...S.rewardOut, vaulted: false };
  toast(`${D.parts[p.id].name}을(를) 꺼냈어요`);
  render();
}
function vaultHtml() {
  if (!meta) return '';
  const items = meta.vault, nc = vaultNextCost(), next = nc != null ? `확장: 시작 화면 해금 창(${nc}포인트)` : '최대 크기';
  const cells = vaultShape(), on = new Set(cells.map((c) => c.join(',')));
  const w = Math.max(...cells.map((c) => c[0])) + 1, h = Math.max(...cells.map((c) => c[1])) + 1, CS = 30;
  const used = new Set(items.flatMap((p) => (p.vcells || []).map((c) => c.join(','))));
  const fit = S.held ? vaultFit(S.held) : null;
  const pv = new Set((fit?.cells || []).map((c) => c.join(',')));
  const big = S.held && !fit;
  let g = '';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = `${x},${y}`;
    g += `<i class="vcell${on.has(k) ? ' on' : ' off'}${used.has(k) ? ' full' : ''}${pv.has(k) ? ' pv' : ''}${big && on.has(k) && !used.has(k) ? ' bad' : ''}"></i>`;
  }
  let art = '';
  for (const p of items) {
    const cs = p.vcells || []; if (!cs.length) continue;
    const xs = cs.map((c) => c[0]), ys = cs.map((c) => c[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), bw = Math.max(...xs) - x0 + 1, bh = Math.max(...ys) - y0 + 1;
    art += `<span class="vart vitem race-${D.parts[p.id].race}" data-vitem="${p.uid}" title="${D.parts[p.id].name} Lv${p.level} — 누르면 꺼내요" style="left:${x0 * (CS + 2)}px;top:${y0 * (CS + 2)}px;width:${bw * (CS + 2) - 2}px;height:${bh * (CS + 2) - 2}px">${artSvg(D, p.id, isOrgan(D, p) ? 0 : rotOf(p), 'vart-svg', 'xMidYMid meet')}</span>`;
  }
  const label = big ? `✕ 빈 자리가 없어요 (${vaultCells(S.held)}칸, 회전·반전해도)` : S.held ? '✔ 들어가요. 누르면 빈 자리에 보관(자동으로 회전·반전해서 맞춰요)'
    : items.length ? items.map((p) => `<b>${D.parts[p.id].name}</b> Lv${p.level}(${vaultCells(p)}칸)`).join(' · ') + ' — 파츠를 누르면 꺼내요' : `빈 보관함 · ${cells.length}칸`;
  const slot = `<div class="vslot vgridbtn ${items.length ? 'full' : S.held && !big ? 'armed' : ''} ${S.held && !big ? 'armed' : ''} ${big ? 'toobig' : ''}" data-vault="0"><span class="vgrid" style="grid-template-columns:repeat(${w},${CS}px);grid-auto-rows:${CS}px">${g}${art}</span><span class="vlabel">${label}</span></div>`;
  return `<div class="vault"><div class="vhead"><b>보관함</b> <span class="dim">파츠를 보관할 수 있고, 층이 지나면 사라져요 · ${next}</span></div><div class="vslots">${slot}</div></div>`;
}
function unlockBoxHtml() {
  const M = D.config.meta;
  const ach = M.achievements.map((a) => `<div class="achrow ${achDone(a.id) ? 'done' : ''}"><span>${achDone(a.id) ? '✔' : '○'}</span><div><b>${a.name}</b><div class="dim">${a.desc}</div></div><span class="dim">+${a.points}P</span></div>`).join('');
  const races = Object.keys(RACE_NAMES).filter((r) => r !== 'human' && D.config.bloodlines?.[r] && Object.values(D.parts).some((p) => p.race === r)).map((r) => {
    const rk = D.enemies.races[r]?.rank || 'D', open = raceUnlocked(r), c = racePrice(r);
    return `<div class="achrow ${open ? 'done' : ''}"><span>${open ? '✔' : '🔒'}</span><div><b>${RACE_NAMES[r]}</b> <span class="dim">${rk}랭크</span></div>${open ? '<span class="dim">해금됨</span>' : `<button data-act="unlock-race" data-race="${r}" ${meta.points < c ? 'disabled' : ''}>${c}P 해금</button>`}</div>`;
  }).join('');
  const fc = fleshCarry(), fcCost = D.config.meta.fleshCarryCosts[fleshUnlocked()];
  const flesh = `<div class="achrow"><span>🥩</span><div><b>살점 보관</b><div class="dim">살점은 얻으면 그 자리에서 써야 해요. 해금하면 다음 방으로 들고 갈 수 있어요 · 지금 ${fc}개까지</div></div>${fcCost == null ? '<span class="dim">최대</span>' : `<button data-act="unlock-flesh" ${meta.points < fcCost ? 'disabled' : ''}>${fcCost}P → ${fc + 1}개</button>`}</div>`;
  const nc = vaultNextCost();
  const vault = flesh + `<div class="achrow"><span>📦</span><div><b>보관 소켓</b><div class="dim">지금 ${vaultIcon()} ${vaultShape().length}칸 · 파츠를 보관할 수 있고, 층이 지나면 사라져요</div></div></div>
    <div class="vedit-wrap">${vaultEditorHtml()}<div class="dim">${nc == null ? `최대 크기(${D.config.meta.vaultBox}×${D.config.meta.vaultBox})예요.` : `+ 칸을 눌러 이어 붙여요 · 다음 칸 ${nc}P(칸마다 비싸져요) · 가로·세로 최대 ${D.config.meta.vaultBox}칸 · 한 번 붙이면 되돌릴 수 없어요`}</div></div>`;
  return `<b>해금</b> <span class="pts">${meta.points} 포인트</span>
    <p class="dim">업적, 도달한 층, 이긴 전투로 포인트를 모아 종족과 보관 소켓을 해금해요. 해금한 종족은 시작 화면에서 골라 그 몸으로 시작할 수 있어요(장기는 1개씩만 들고 시작).</p>
    <div class="unlock-sec"><b>시작 종족</b>${races || '<div class="dim">해금할 시작 종족이 아직 없어요(고유 규칙이 정해진 종족부터 추가돼요).</div>'}</div><div class="unlock-sec"><b>보관함</b>${vault}<p class="dim">보관 중: ${meta.vault.length ? meta.vault.map((p) => `${D.parts[p.id].name} Lv${p.level}`).join(', ') : '비어 있음'}</p></div>
    <div class="unlock-sec"><b>업적</b>${ach}</div>
    <div class="row"><button data-act="unlock-close">닫기</button> <button data-act="test-points" class="dim">🧪 테스트: +50P</button></div>`;
}

// ---- 도감: 지금까지 만난 파츠·적·종족·특성을 모아 보여 준다(판이 바뀌어도 남음) ----
function dexData() {
  const seenP = meta?.seen?.part || {}, seenE = meta?.seen?.enemy || {};
  const traitSeen = new Set(), raceSeen = new Set();
  for (const id of Object.keys(seenP)) { const d = D.parts[id]; if (!d) continue; if (d.race && d.race !== 'neutral') raceSeen.add(d.race); for (const t of defTraits(D, id)) traitSeen.add(t); }
  for (const id of Object.keys(seenE)) { const u = D.enemies.units[id]; if (!u) continue; raceSeen.add(u.race); for (const t of u.traits || []) traitSeen.add(t); }
  return { seenP, seenE, traitSeen, raceSeen };
}

// 도감의 "방법" 탭: 규칙은 설정값에서 읽어 와서 바뀌어도 문구가 어긋나지 않게 한다
function redesignGuide() {
  const C = D.config, NT = C.natures, L = C.layoutRule, F = C.armFormula, out = [];
  const sec = (t, items) => `<div class="dexrow"><b>${t}</b><ul class="gdlist">${items.map((x) => `<li>${x}</li>`).join('')}</ul></div>`;
  if (NT) out.push(sec('지역과 적의 체질', [`문에 적힌 지역마다 주로 나오는 적의 체질이 있어요. 약 ${Math.round(NT.mainShare * 100)}%는 그 체질이고 나머지는 예외예요. 누가 나올지는 싸움이 시작돼야 알아요(정찰 특성이 있으면 미리 보여요).`, '체질은 적에게만 있어요. 아래 숫자는 지금 층 기준이고, 층이 오르면 함께 세져요.', ...Object.entries(NT.types).map(([k, N]) => `${N.icon} <b>${N.name}</b>: ${natureRule(k)} 잘 통함: ${N.weak}. 안 통함: ${N.strong}. <span class="dim">(${Object.keys(NT.races).filter((r) => NT.races[r] === k && r !== 'human').map((r) => RACE_NAMES[r]).join('·')})</span>`)]));
  if (L) out.push(sec('층별 배치 벌', [`${L.fromFloor}층부터 층마다 벌이 하나씩 무작위로 걸려요. 걸린 파츠는 그 층 동안 스킬 위력이 ${Math.round(L.powerLoss * 100)}% 줄어요. 파츠를 옮기면 바로 풀려요.`, '다음 층의 벌은 미리 보여 줘요. 몸통과 확장 마디는 걸리지 않고, 스킬도 꼬리 추가타도 없는 파츠는 걸려도 손해가 없어요. 그런 파츠로 가리는 것도 방법이에요.', ...Object.values(L.kinds).map((K) => `<b>${K.name}</b>: ${K.text} (${K.how})`)]));
  if (F) out.push(sec('팔의 세기', [`팔 스킬의 초당 피해는 칸 수에 비례해요. 랭크가 오르면 D 1배 · C ${F.rank.C}배 · B ${F.rank.B}배, 등급이 오르면 일반 1배 · 정예 ${F.grade.elite}배 · 영웅 ${F.grade.chief}배 · 초월 ${F.grade.transcend}배예요.`, `강화는 레벨마다 스킬 위력 +${Math.round(C.levelSkillBonus * 100)}%예요. 많이 강화한 낮은 랭크 팔이 강화하지 않은 높은 랭크 팔보다 셀 수 있어요.`]));
  return out;
}
function guideHtml() {
  const C = D.config, sb = C.sizeBonus, og = C.overgrowth, sm = C.smallBonus, sf = C.structFlaw, J = C.joint, FU = C.fleshUpgrade?.costs || [];
  const heavy = (sb.heavyBands || []).map(([n, v], i, a) => `${n}${a[i + 1] ? `~${a[i + 1][0] - 1}` : '~12'}칸 ${Math.round(v * 100)}%`).join(' · ');
  const sec = (t, items) => `<div class="dexrow"><b>${t}</b><ul class="gdlist">${items.map((x) => `<li>${x}</li>`).join('')}</ul></div>`;
  return '<div class="dexlist">' + [
    sec('한 판의 흐름', [`${C.floorCount}층을 차례로 올라가요. 한 층은 전투 ${C.floor.steps.filter((x) => x === 'fight').length}번과 보스 한 번이에요.`, `전투 사이에 성소·제물 같은 이벤트가 ${C.floor.events.min}~${C.floor.events.max}번 끼어들어요(다음 칸이 전투인지 이벤트인지는 도착하기 전까지 몰라요).`, '문(갈림길) 카드마다 만날 적과 환경이 달라요.', `층을 깨면 체력이 ${Math.round((C.floorClearHealPct ?? 1) * 100)}% 회복돼요(시작 종족 특성으로 달라질 수 있어요).`]),
    sec('몸 만들기', ['몸통에 파츠를 붙여 캐릭터를 만들어요. 파츠의 <b>접합부(🟧 칸)</b>가 몸통에 변으로 직접 닿아야 작동해요. 닿지 않은 파츠는 몸에 있어도 꺼져 있어요.', '전투에서 이기면 전리품 카드 중 하나를 골라요. 카드를 누르면 손에 들고, 칸을 눌러 붙이거나 다른 파츠 위에 놓으면 맞바꿔요. 회전·반전은 아래 도구 줄(키보드 R·F)이에요.', '확정하기 전에는 마음대로 되돌릴 수 있어요. 확정하거나 문에 들어가면 몸에 붙지 않은 파츠는 사라져요.', '같은 종류의 파츠를 겹쳐 놓으면 흡수해서 강해져요(장기는 같은 장기 위에).']),
    sec('싸움', ['스킬은 쿨타임(막대)이 차면 자동으로 나가요. 여러 스킬이 동시에 찼으면 찬 순서대로 하나씩 나가고, 한 스킬을 쓴 뒤 ' + (C.skillGap ?? 0.5) + '초 뒤에 다음 스킬이 나가요.', '명중과 회피가 따로 판정돼요. 치명타는 확률로 터져요.', '팔·머리 같은 파츠마다 스킬이 달려 있어요. 스킬 이름을 누르면 설명이 떠요.']),
    J?.parts?.length && J.chanceByGrade ? sec('확장 마디', [`정예 이상 전투의 보상 카드에 낮은 확률(정예 ${Math.round((J.chanceByGrade.elite || 0) * 100)}%·영웅 ${Math.round((J.chanceByGrade.chief || 0) * 100)}%·초월 ${Math.round((J.chanceByGrade.transcend || 0) * 100)}%)로 1칸짜리 <b>확장 마디</b>가 섞여요.`, '마디의 접합부가 몸통에 닿으면 작동하고, 마디의 바깥 세 변에 다른 파츠의 접합부를 하나 더 붙일 수 있어요(몸에 붙일 자리가 늘어나요).', '마디끼리는 이어 붙지 않아요. 마디는 칸 수에 세지 않아요.']) : sec('중계 관절', [`전투 보상 카드에 ${Math.round((J?.chance ?? 0) * 100)}% 확률로 중계 관절이 섞여요(1칸·2칸·3칸·4칸 모양).`, '관절의 접합부가 몸통에 닿으면 작동하고, 관절 끝의 포트(청록 구멍)에 접합부가 닿은 파츠도 작동해요. 관절끼리는 이어지지 않아요.']),
    sec('살점·단련', [`살점으로 몸 바깥의 점선 칸을 한 칸씩 이어 붙여 몸을 넓혀요. 살점으로 파츠를 강화할 수도 있어요(레벨당 ${FU.join('·')}개).`, `살점은 기본 ${C.meta.fleshCarryBase}개까지만 다음 방으로 들고 가요. 해금하면 더 들고 가요.`, '성소에서는 봉합(체력 회복)·살점·단련(파츠 레벨 +1) 중 하나를 골라요. 제물의 제단에서는 몸의 파츠를 바쳐 살점이나 체력을 얻어요.', '전리품을 안 고르면 확률로 살점을 얻어요.']),
    ...redesignGuide(),
    C.noSizePenalty ? sec('몸 크기 규칙', [`몸이 커지거나 팔이 많아도 벌은 없어요. 대신 칸을 많이 차지하는 팔일수록 스킬이 세고, 작은 팔은 약한 대신 여러 개 달아 종족 본능을 더 켤 수 있어요.`, `소형화: 장기를 뺀 칸 합이 ${sm.below}칸 미만이면 모자란 ${sm.stepCells}칸마다 1단계(최대 ${sm.maxStacks}단계). 민첩과 회피가 올라가요(파츠 레벨이 ${og.levelCellCut.join('·')}에 닿을 때마다 그 파츠를 1칸 적게 쳐요, 최대 ${og.levelCellCutMax}칸).`]) : sec('몸 크기 규칙', [`큰 파츠: 한 파츠가 5칸 이상이면 받는 피해가 늘어요(${heavy}).`, `비대화: 장기를 뺀 모든 파츠의 칸 합이 ${og.baseCells}칸을 넘으면 ${og.cellsPerStack}칸마다 1단계. 민첩·정신이 깎이고 받는 피해가 늘어요. 파츠 레벨이 ${og.levelCellCut.join('·')}에 닿을 때마다 그 파츠를 1칸 적게 쳐요(파츠당 최대 ${og.levelCellCutMax}칸).`, `소형화: 칸 합이 ${sm.below}칸 미만이면 모자란 ${sm.stepCells}칸마다 1단계(최대 ${sm.maxStacks}단계). 민첩과 회피가 올라가요.`, `구조적 결함: 작동하는 파츠(장기 제외)가 ${sf.max}개를 넘으면 내구·정신이 깎여요.`, '이름표를 누르면 지금 걸린 패널티와 보너스를 자세히 볼 수 있어요.']),
    sec('종족 본능과 시작 종족', ['같은 종족 파츠(장기 포함)를 2개, 4개 모으면 종족 본능이 켜져요. 4개를 모으면 2개짜리 효과 대신 더 센 4개짜리 효과가 켜져요(더하지 않아요). 켤 수 있는 종족 수에는 제한이 없어서, 한 종족을 깊게 모을지 여러 종족을 2개씩 모을지 고를 수 있어요. 장비창 왼쪽에 종족별 단계가 비쳐요.', '시작 종족마다 특성이 하나씩 있어요: ' + ['human', 'goblin', 'orc', 'skeleton'].map((r) => `${RACE_NAMES[r]} — ${bloodlineLines(D, r).join(' / ')}`).join(' · ')]),
    sec('보관함·해금', ['보관함에는 파츠를 모양 그대로 여러 개 보관할 수 있고, 층이 지나면 사라져요. 필요한 파츠를 다음 전투 뒤에 쓰려고 맡겨 두는 용도예요.', '업적과 도달한 층, 이긴 전투로 포인트를 모아 시작 종족과 보관 칸을 해금해요(시작 화면의 🔓 해금 버튼).', '이 도감에는 만나거나 얻은 것이 판이 바뀌어도 남아요.', '처음부터 다시 배우고 싶으면 시작 화면의 📘 튜토리얼 다시 보기를 눌러요(저장한 판은 그대로예요).']),
  ].join('') + '</div>';
}
function dexHtml() {
  const tab = S.dexTab || 'guide', { seenP, seenE, traitSeen, raceSeen } = dexData();
  const SLOTN = { arm: '팔', leg: '다리', head: '머리', torso: '몸통', organ: '장기', wing: '날개', tail: '꼬리', joint: '관절' };
  const partIds = Object.keys(D.parts), enemyIds = Object.keys(D.enemies.units);
  const races = Object.keys(RACE_NAMES).filter((r) => r !== 'neutral' && partIds.some((i) => D.parts[i].race === r) || enemyIds.some((i) => D.enemies.units[i].race === r));
  const traitIds = Object.keys(D.traits);
  const cnt = { part: [Object.keys(seenP).filter((i) => D.parts[i]).length, partIds.length], enemy: [Object.keys(seenE).filter((i) => D.enemies.units[i]).length, enemyIds.length], race: [raceSeen.size, races.length], trait: [traitSeen.size, traitIds.length] };
  const names = { guide: '방법', part: '파츠', enemy: '적', race: '종족', trait: '특성' };
  const tabs = Object.keys(names).map((k) => `<button data-act="dex-tab" data-tab="${k}" class="${tab === k ? 'on' : ''}">${names[k]}${cnt[k] ? ` ${cnt[k][0]}/${cnt[k][1]}` : ''}</button>`).join('');
  let body = '';
  if (tab === 'guide') body = guideHtml();
  else if (tab === 'part') {
    for (const r of [...races, 'neutral']) {
      const ids = partIds.filter((i) => (D.parts[i].race || 'neutral') === r).sort((a, b) => ['head', 'torso', 'arm', 'leg', 'wing', 'tail', 'organ', 'joint'].indexOf(D.parts[a].slot) - ['head', 'torso', 'arm', 'leg', 'wing', 'tail', 'organ', 'joint'].indexOf(D.parts[b].slot));
      if (!ids.length) continue;
      const got = ids.filter((i) => seenP[i]).length;
      body += `<div class="dexsec"><b>${r === 'neutral' ? '공용' : RACE_NAMES[r]}</b> <span class="dim">${got}/${ids.length}</span></div><div class="dexgrid dexparts">` + ids.map((i) => {
        const d = D.parts[i], on = !!seenP[i];
        const st = on ? Object.entries(d.stats || {}).filter(([, v]) => v).map(([k, v]) => `${STAT_NAMES[k]}${v > 0 ? '+' : ''}${v}`).join(' ') : '';
        const sk = on && d.skill ? `<span class="dexsk">${d.skill.name} · ${d.skill.type === 'magic' ? '마법' : '물리'} ${Math.round(d.skill.power * 100)}%${d.skill.hits > 1 ? `×${d.skill.hits}` : ''} · ${Math.round(d.skill.cd * 10) / 10}초 · ${skBase(d.skill)}</span>` : '';
        const trs = on ? [...new Set(defTraits(D, i))].filter((t) => D.traits[t]) : [];
        const tr = trs.length ? `<span class="dextr">${trs.map((t) => D.traits[t].name).join(' · ')}</span>` : '';
        const tip = on ? [`${d.name} · ${SLOTN[d.slot] || d.slot}${st ? ' · ' + st : ''}`, d.skill ? `스킬 ${d.skill.name}` : '', ...trs.map((t) => `${D.traits[t].name}: ${traitDesc(t)}`)].filter(Boolean).join('\n').replace(/"/g, '') : '아직 못 만났어요';
        return `<div class="dexcard${on ? '' : ' unseen'}" title="${tip}"><span class="dexart">${artSvg(D, i, 0, 'dexsvg', 'fit')}</span><span class="dexn">${on ? d.name : '???'}</span><span class="dim dexs">${on ? `${SLOTN[d.slot] || ''}${st ? ' ' + st : ''}` : ''}</span>${sk}${tr}</div>`;
      }).join('') + '</div>';
    }
  } else if (tab === 'enemy') {
    const GN = D.config.grades.names;
    body = '<div class="dexlist">' + enemyIds.map((i) => {
      const u = D.enemies.units[i], on = !!seenE[i];
      return `<div class="dexrow${on ? '' : ' unseen'}"><b>${on ? u.name : '???'}</b> <span class="dim">${on ? `${RACE_NAMES[u.race] || u.race} · ${GN?.[u.grade || 'normal'] || u.grade || ''}` : ''}</span>${on ? `<div class="dim dexs">${(u.skills || []).map((k) => k.name).join(' · ')}${(u.traits || []).length ? ' · 특성 ' + u.traits.map((t) => D.traits[t]?.name || t).join(', ') : ''}</div>` : ''}</div>`;
    }).join('') + '</div>';
  } else if (tab === 'race') {
    body = '<div class="dexlist">' + races.map((r) => {
      const on = raceSeen.has(r), tiers = D.config.raceBonus?.[r] || [], got = partIds.filter((i) => D.parts[i].race === r && seenP[i]).length, all = partIds.filter((i) => D.parts[i].race === r).length;
      return `<div class="dexrow${on ? '' : ' unseen'}"><b>${on ? RACE_NAMES[r] : '???'}</b> <span class="dim">${on ? `${D.enemies.races[r]?.rank || ''}랭크 · 파츠 ${got}/${all}` : ''}</span>${on && D.config.natures?.races?.[r] && r !== 'human' ? ` <span class="natchip" data-nature="${D.config.natures.races[r]}">${D.config.natures.types[D.config.natures.races[r]].icon} 적일 때 ${D.config.natures.types[D.config.natures.races[r]].name}</span>` : ''}${on ? tiers.map((b) => `<div class="dim dexs">${b.at}개: ${b.text}</div>`).join('') : ''}</div>`;
    }).join('') + '</div>';
  } else {
    body = '<div class="dexlist">' + traitIds.map((t) => { const on = traitSeen.has(t); return `<div class="dexrow${on ? '' : ' unseen'}"><b>${on ? D.traits[t].name : '???'}</b>${on ? `<div class="dim dexs">${traitDesc(t)}</div>` : ''}</div>`; }).join('') + '</div>';
  }
  return `<div class="dexhead"><b>📖 도감</b><button data-act="dex-close" class="dexclose">✕ 닫기</button></div><div class="dim dexsub">만나거나 얻은 것만 채워져요 · 판이 바뀌어도 남아요</div><div class="dextabs">${tabs}</div><div class="dexbody">${body}</div>`;
}
function showDex() {
  document.getElementById('codebox')?.remove();
  noteSeenBody();
  const el = document.createElement('div'); el.id = 'codebox';
  el.innerHTML = `<div class="codebox-in dex">${dexHtml()}</div>`;
  document.body.appendChild(el);
}
function showMetaBox() {
  document.getElementById('codebox')?.remove();
  const el = document.createElement('div'); el.id = 'codebox';
  el.innerHTML = `<div class="codebox-in unlock">${unlockBoxHtml()}</div>`;
  document.body.appendChild(el);
}
function refreshUnlockBox() { const b = document.querySelector('#codebox .unlock'); if (b) b.innerHTML = unlockBoxHtml(); }

// ---------- 테스트: 전투 시뮬레이션 ----------
// 플레이어 규칙을 받는 종족(시작 몸)과 적 규칙을 받는 종족(유닛 직접값)을 골라 헤드리스로 여러 판 싸운다.
const SIM_GRADES = [['normal', '일반'], ['elite', '정예'], ['chief', '영웅'], ['transcend', '초월']];
function simPanelHtml() {
  const opt = (list, sel) => list.map(([k, n]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${n}</option>`).join('');
  const plRaces = Object.entries(RACE_NAMES).filter(([k]) => Object.values(D.parts).some((p) => p.race === k));
  const enRaces = Object.entries(D.enemies.races).map(([k, v]) => [k, `${v.name} (${v.rank || 'D'})`]);
  return `<details class="simbox"><summary>전투 시뮬레이션 (플레이어 규칙 vs 적 규칙)</summary>
    <div class="simgrid">
      <label>플레이어 종족(시작 몸)<select id="sim-pl">${opt(plRaces, 'human')}</select></label>
      <label>적 종족<select id="sim-en">${opt(enRaces, 'orc')}</select></label>
      <label>적 등급<select id="sim-gr">${opt(SIM_GRADES, 'normal')}</select></label>
      <label>적 수<select id="sim-cnt">${opt([['1', '1'], ['2', '2'], ['3', '3']], '1')}</select></label>
      <label>층<select id="sim-fl">${opt([['1', '1층'], ['2', '2층'], ['3', '3층'], ['4', '4층']], '1')}</select></label>
      <label>전투 번호(0부터)<input id="sim-fi" type="number" min="0" max="80" value="0"></label>
      <label>난이도 배율(체력·공격)<input id="sim-df" type="number" min="0.1" max="5" step="0.05" value="1"></label>
      <label>판 수<select id="sim-n">${opt([['50', '50'], ['100', '100'], ['300', '300']], '100')}</select></label>
    </div>
    <button class="small" data-act="sim-run">시뮬레이션 실행</button>
    <div id="sim-out" class="dim">종족을 고르고 실행하세요. 적 등급에 유닛이 없으면 일반으로 대신해요.</div>
    <p class="dim">양쪽 모두 비대화·소형화·종족 보너스·파츠 회피·체력 100+건강×2.5가 적용되고, 적도 그 종족의 시작 몸을 같은 규칙으로 계산하고, 등급 배수와 층·전투 번호별 단계 배수(config.difficulty)를 곱해요. 전투는 실시간이라 턴 대신 전투 시간(초)으로 보여요.</p>
    <hr>
    <b>성향 시뮬레이션 (1런 자동 플레이)</b>
    <div class="simgrid">
      <label>성향<select id="bot-style">${opt([['all', '전부 비교'], ...Object.entries(BOT_STYLES).map(([k, v]) => [k, v.name])], 'all')}</select></label>
      <label>판 수<select id="bot-n">${opt([['10', '10'], ['20', '20'], ['40', '40']], '20')}</select></label>
    </div>
    <button class="small" data-act="bot-run">성향 시뮬레이션 실행</button>
    <div id="bot-out" class="dim">성향은 공격·방어·회피·균형·핵심 우선형이에요. 파츠마다 잠깐 끼워 보고 가장 이득인 선택을 하되, 15%는 무작위로 고릅니다. 판이 느려서 20판 안팎을 권해요(전부 비교는 몇 분 걸려요).</div>
  </details>`;
}
let botRunning = false;
async function botSim() {
  const out = document.getElementById('bot-out');
  if (!out || botRunning) return;
  const v = (id) => document.getElementById(id)?.value;
  const N = Number(v('bot-n')) || 20, sel = v('bot-style') || 'all';
  const keys = sel === 'all' ? Object.keys(BOT_STYLES) : [sel];
  botRunning = true;
  const rows = [];
  for (const k of keys) {
    const res = [];
    for (let i = 0; i < N; i++) {
      out.textContent = `${BOT_STYLES[k].name} ${i + 1}/${N}판 진행 중…`;
      await new Promise((r) => setTimeout(r, 0)); // 화면이 멈추지 않게 한 판마다 쉰다
      res.push(botRun(D, k));
    }
    rows.push([k, botSummary(D, res)]);
  }
  botRunning = false;
  const floors = D.config.floorCount ?? 1;
  out.innerHTML = `<table class="bottab"><tr><th>성향</th><th>10전 생존</th>${Array.from({ length: floors }, (_, i) => `<th>${i + 1}층 끝</th>`).join('')}<th>완주</th><th>평균 전투</th></tr>${rows.map(([k, s]) => `<tr><td>${BOT_STYLES[k].name}</td><td>${s.alive10.toFixed(0)}%</td>${s.floorEnd.map((x) => `<td>${x.toFixed(0)}%</td>`).join('')}<td>${s.win.toFixed(0)}%</td><td>${s.avgFight.toFixed(1)}</td></tr>`).join('')}</table><div class="dim">${N}판씩. 무작위는 기준선이고, 성향이 현실 플레이어와 같다는 보장은 없어요.</div>`;
}
function simRun() {
  const out = document.getElementById('sim-out');
  const v = (id) => document.getElementById(id)?.value;
  const plRace = v('sim-pl'), enRace = v('sim-en'), gr = v('sim-gr'), cnt = Number(v('sim-cnt')), fl = Number(v('sim-fl')), fi = Number(v('sim-fi')), N = Number(v('sim-n')), df = Number(v('sim-df')) || 1;
  const R = D.enemies.races[enRace];
  let grade = gr, ids = R[grade] || [];
  if (!ids.length) { grade = 'normal'; ids = R.normal || []; }
  if (!ids.length) { out.textContent = '그 종족에는 쓸 수 있는 유닛이 없어요.'; return; }
  const ectx = { fight: fi, floor: fl, diff: df };
  const st = stageMult(D, ectx);
  const pBody = createRaceBody(D, plRace), P = computePlayer(D, pBody);
  const eu = enemyUnit(D, ids[0], ectx);
  const fmt = (u, hp) => `체력 ${Math.round(hp)} · 공격 ${u.atk.toFixed(1)} · 마공 ${u.matk.toFixed(1)} · 방어 ${u.def.toFixed(1)} · 회피 ${u.eva.toFixed(1)}% · 속도 ${u.speed.toFixed(2)}`;
  const head = `<div><b>${RACE_NAMES[plRace]}</b> (플레이어): ${fmt(P, P.maxHp)}</div><div><b>${D.enemies.units[ids[0]].name}</b> ×${cnt} (${SIM_GRADES.find((x) => x[0] === grade)[1]}, 난이도 ×${df} · 단계 배수 체력 ×${st.hp.toFixed(2)}·공격 ×${st.atk.toFixed(2)}·방어 ×${st.def.toFixed(2)}): ${fmt(eu, eu.maxHp)}</div>`;
  let w = 0, lose = 0, draw = 0, hpSum = 0, hpWin = 0, tSum = 0, i = 0;
  const step = () => {
    const end = Math.min(N, i + 10);
    for (; i < end; i++) {
      const en = Array.from({ length: cnt }, (_, k) => enemyUnit(D, ids[k % ids.length], ectx));
      const b = new Battle(D, playerUnit(D, P, P.maxHp, new Set()), en, null);
      let t = 0;
      while (!b.result && t < 120) { b.update(0.05); t += 0.05; }
      if (b.result === 'win') { w++; hpWin += b.player.hp / b.player.maxHp; } else if (b.result) lose++; else draw++;
      hpSum += Math.max(0, b.player.hp) / b.player.maxHp; tSum += b.time;
    }
    if (i < N) { out.innerHTML = head + `<div class="dim">진행 ${i}/${N}…</div>`; setTimeout(step, 0); return; }
    out.innerHTML = head + `<table class="simres"><tr><th>승률</th><th>패배</th><th>시간 초과</th><th>평균 남은 체력(전체)</th><th>평균 남은 체력(승리 시)</th><th>평균 전투 시간</th></tr><tr><td><b>${(w / N * 100).toFixed(0)}%</b> (${w}/${N})</td><td>${lose}</td><td>${draw}</td><td>${(hpSum / N * 100).toFixed(0)}%</td><td>${w ? (hpWin / w * 100).toFixed(0) + '%' : '-'}</td><td>${(tSum / N).toFixed(1)}초</td></tr></table>`;
  };
  out.innerHTML = head + '<div class="dim">계산 중…</div>';
  setTimeout(step, 0);
}
// 시작 종족 고르기: 몸통은 바꿀 수 없고, 종족마다 혈통(특수 규칙)이 하나씩 붙는다
function showRacePicker(fromRestart = false) {
  document.getElementById('racepick')?.remove();
  const cards = meta.races.filter((r) => D.config.bloodlines?.[r]).map((r) => {
    const B = D.config.bloodlines[r];
    return `<button class="racecard race-${r}" data-act="race-pick" data-startrace="${r}"><b class="rc-name">${RACE_NAMES[r]}</b><span class="rc-desc">${bloodlineLines(D, r).map((l) => `<span>• ${l}</span>`).join('')}</span></button>`;
  }).join('');
  const el = document.createElement('div');
  el.id = 'racepick';
  el.innerHTML = `<div class="racepick-box"><h2>시작 종족을 고르세요</h2><p class="dim">고른 종족의 몸통은 바꿀 수 없어요. 종족 고유 규칙은 이 런 내내 플레이어에게만 적용돼요. 이후 파츠는 어떤 종족이든 붙일 수 있어요.</p><div class="racecards">${cards}</div><div class="title-btns"><button class="small" data-act="race-cancel">취소</button></div></div>`;
  document.body.appendChild(el);
}
function pickStartRace(r) {
  if (!raceUnlocked(r)) return;
  document.getElementById('racepick')?.remove();
  clearSave(); lastSaved = ''; saveOn = true;
  if (meta && meta.vault.length) { meta.vault = []; saveMeta(); } // 보관함은 그 판 안에서만: 새 판을 시작하면 비운다
  document.getElementById('title')?.remove();
  startRace = 'human'; unlockedRace = 'human';
  curRace = r;
  const ts = tutState();
  if (!ts.skip && (r === 'human' || !ts.seen.guide)) { curRace = 'human'; startGuide(); S.race = 'human'; curRace = r; return; } // 연습 런은 인간으로, 끝나면 고른 종족으로 새로 시작
  newRun(r);
}
function showTitle() {
  if (document.getElementById('title')) return;
  const st = tutState(), sv = readSave();
  const el = document.createElement('div');
  el.id = 'title';
  titleTab = 'normal';
  const testSel = `<label class="small racepick">테스트용 시작 종족(해금·업적 무관) <select id="start-race">${[['human', '사용 안 함'], ...Object.entries(RACE_NAMES).filter(([k]) => k !== 'human' && Object.values(D.parts).some((p) => p.race === k))].map(([k, n]) => `<option value="${k}" ${startRace === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
  el.innerHTML = `<div class="title-box">
    <h1>Chimera</h1>
    <div class="title-tabs"><button data-act="title-tab" data-tab="normal" class="on">일반</button><button data-act="title-tab" data-tab="test">테스트</button></div>
    <div class="tab-normal">
      <p class="dim">시작을 누르면 시작 종족을 고릅니다.</p>
    </div>
    <div class="tab-test" hidden><div class="title-btns">${testSel}</div><p class="dim">종족을 고르면 그 런은 업적·포인트가 쌓이지 않아요.</p>${simPanelHtml()}</div>
    <div class="title-btns">
      ${sv ? `<button class="big" data-act="title-continue">이어하기<small>${saveSummary(sv)}</small></button>` : ''}
      <button class="${sv ? '' : 'big'}" data-act="title-start">${sv ? '새로 시작' : '시작'}</button>
      <button class="small" data-act="title-skip">${st.skip ? '☑' : '☐'} 튜토리얼 생략</button>
      <button class="small" data-act="tut-replay">📘 튜토리얼 다시 보기</button>
    </div>
    <div class="title-btns"><button class="small" data-act="bgm-toggle">${bgmLabel()}</button><button class="small" data-act="bgm-down">볼륨 −</button><button class="small" data-act="bgm-up">볼륨 +</button></div>
    <div class="dim build-ver">${buildLabel()}</div>
    <div class="title-btns"><button class="small" data-act="code-import">저장 코드 불러오기</button>
      <span class="tab-normal"><button class="small" data-act="meta-open">🔓 해금 (${meta.points}P)</button></span></div>
    <p class="dim savestat">${saveModeText()}</p>
  </div>`;
  document.body.appendChild(el);
  setMood('explore'); // 시작 화면 BGM(첫 터치 뒤부터 들린다)
}
function renderTutorial() {
  let el = document.getElementById('tut');
  document.body.classList.toggle('has-tut', !!tut);
  if (!tut) { if (el) el.remove(); cancelAnimationFrame(tutRaf); tutRaf = 0; return; }
  if (!el) {
    el = document.createElement('div'); el.id = 'tut';
    el.innerHTML = '<div class="tut-hole"></div><div class="tut-block" data-b="t"></div><div class="tut-block" data-b="b"></div><div class="tut-block" data-b="l"></div><div class="tut-block" data-b="r"></div><div class="tut-card"></div>';
    document.body.appendChild(el);
  }
  const T = TUTORIALS[tut.id], st = T.steps[tut.step], n = T.steps.length, last = tut.step === n - 1;
  el.querySelector('.tut-card').innerHTML = `<div class="tut-head"><span class="tut-title">튜토리얼 · ${T.title}</span><span class="dim">${tut.step + 1} / ${n}</span>
      <button class="tut-x" data-act="tut-close">튜토리얼 닫기</button></div>
    <div class="tut-body">${typeof st.text === 'function' ? st.text() : st.text}</div>
    ${st.info ? `<div class="tut-nav"><span></span><button class="big" data-act="tut-next">${last ? '알겠어요' : '다음'}</button></div>` : '<div class="dim tut-follow">밝은 곳을 따라 해 보세요</div>'}`;
  if (!tutRaf) tutRaf = requestAnimationFrame(tutFrame);
}
// 매 프레임 구멍 위치를 대상에 맞추고, 단계가 끝났는지 본다
function tutFrame() {
  tutRaf = 0;
  if (!tut) return;
  const st = TUTORIALS[tut.id].steps[tut.step];
  if (!st.info && st.done()) { nextTutStep(); return; }
  const el = document.getElementById('tut');
  if (!el) return;
  const els = st.target();
  const pad = 6, W = innerWidth, H = innerHeight;
  // 대상이 화면 밖이면 한 번 스크롤해서 보이게 한다(단계마다 한 번)
  let r = null;
  for (const e of els) {
    const b = e.getBoundingClientRect();
    r = r ? { l: Math.min(r.l, b.left), t: Math.min(r.t, b.top), r: Math.max(r.r, b.right), b: Math.max(r.b, b.bottom) } : { l: b.left, t: b.top, r: b.right, b: b.bottom };
  }
  const hole = el.querySelector('.tut-hole'), bl = (k) => el.querySelector(`[data-b="${k}"]`);
  const set = (e, x, y, w, h) => Object.assign(e.style, { left: `${x}px`, top: `${y}px`, width: `${Math.max(0, w)}px`, height: `${Math.max(0, h)}px` });
  if (r) {
    const L = Math.max(0, r.l - pad), Tp = Math.max(0, r.t - pad), R = Math.min(W, r.r + pad), B = Math.min(H, r.b + pad);
    hole.hidden = false; set(hole, L, Tp, R - L, B - Tp);
    set(bl('t'), 0, 0, W, Tp); set(bl('b'), 0, B, W, H - B); set(bl('l'), 0, Tp, L, B - Tp); set(bl('r'), R, Tp, W - R, B - Tp);
    // 카드는 위/아래 중 대상과 덜 겹치는 쪽에 붙이고(높이 36vh 이하), 겹치면 대상을 빈 띠 안으로 스크롤한다
    const card = el.querySelector('.tut-card');
    card.style.maxHeight = `${Math.round(H * 0.36)}px`; card.style.overflowY = 'auto';
    const ch = card.offsetHeight + 14;
    const ovBottom = Math.max(0, Math.min(B, H) - (H - ch)), ovTop = Math.max(0, ch - Math.max(Tp, 0));
    const hb = document.getElementById('heldbar'), hbTop = hb && document.body.classList.contains('has-held') ? hb.getBoundingClientRect().top : H;
    const dockTop = hbTop < H || (tut.dock && tut.dockStep === tut.step ? tut.dock === 'top' : ovTop < ovBottom);
    tut.dock = dockTop ? 'top' : 'bottom'; tut.dockStep = tut.step;
    card.style.top = dockTop ? '8px' : 'auto'; card.style.bottom = dockTop ? 'auto' : '8px';
    const fTop = dockTop ? ch : 0, fBot = dockTop ? Math.min(H, hbTop - 4) : H - ch;
    if (tut.adjStep !== tut.step) { tut.adjStep = tut.step; tut.adjN = 0; }
    const rT = r.t - pad, rB = r.b + pad;
    if (els[0] && tut.adjN < 14 && (rT < fTop || rB > fBot)) {
      let dy = 0;
      if (rB - rT <= fBot - fTop) dy = rT < fTop ? rT - fTop - 4 : rB - fBot + 4;
      else dy = rT - fTop - 4;
      tut.adjN++;
      if (Math.abs(dy) > 2) { scrollBy(0, dy); tutRaf = requestAnimationFrame(tutFrame); return; }
    }
    // 구멍은 카드가 덮지 않는 띠 안으로만 보여 준다
    const cT = Math.max(Tp, fTop), cB = Math.min(B, fBot);
    if (cB > cT) { set(hole, L, cT, R - L, cB - cT); set(bl('t'), 0, 0, W, cT); set(bl('b'), 0, cB, W, H - cB); set(bl('l'), 0, cT, L, cB - cT); set(bl('r'), R, cT, W - R, cB - cT); }
  } else {
    hole.hidden = true; set(bl('t'), 0, 0, W, H); for (const k of ['b', 'l', 'r']) set(bl(k), 0, 0, 0, 0);
    const card = el.querySelector('.tut-card'); card.style.top = 'auto'; card.style.bottom = '12px';
  }
  tutRaf = requestAnimationFrame(tutFrame);
}

function renderHeader() {
  const steps = S.plan;
  // 칸이 많으면 현재 위치 주변만 보여 준다 (지난 2칸 + 앞으로 8칸 + 보스). 앞 칸이 전투인지 이벤트인지는 도착 전까지 모른다.
  const from = Math.max(0, S.step - 2), to = Math.min(steps.length - 1, S.step + 8);
  const EV = { sanctuary: ['⛩', '성소'], sacrifice: ['🩸', '제물의 제단'] };
  const node = (k, i) => {
    const cls = i < S.step ? 'done' : i === S.step ? 'cur' : '';
    if (k === 'boss') return `<span class="node ${cls}" title="보스">👑</span>`;
    if (i > S.step) return `<span class="node unk ${cls}" title="아직 알 수 없는 칸">？</span>`;
    const ev = isEvent(k) ? EV[k.split(':')[1]] : null;
    return `<span class="node ${cls}" title="${ev ? ev[1] : '전투'}">${ev ? ev[0] : '⚔'}</span>`;
  };
  const fightNo = steps.slice(0, S.step + 1).filter((k) => k === 'fight').length;
  const total = steps.filter((k) => k === 'fight').length;
  const icons = `<span class="dim tcount">${fightNo}/${total}</span>${from > 0 ? '<span class="dim">…</span>' : ''}`
    + steps.slice(from, to + 1).map((k, j) => node(k, from + j)).join('')
    + (to < steps.length - 1 ? `<span class="dim">…</span>${node(steps.at(-1), steps.length - 1)}` : '');
  const p = profile();
  const hp = curHp(p);
  $('#header').innerHTML = `
    <div class="title">키메라 <small>프로토타입 · ${S.floor}/${D.config.floorCount ?? 1}층</small></div>
    <div class="trackrow"><div class="track">${icons}</div><button class="menubtn" data-act="menu-toggle">${S.menuOpen ? '✕ 닫기' : '☰ 메뉴'}</button></div>
    <div class="hpbox">
      <div class="bar"><div class="fill hp" style="width:${(hp / p.maxHp) * 100}%"></div></div>
      <span>${hp} / ${p.maxHp}</span>
    </div>
    <div class="hbtns hmenu">
      <button data-act="to-title">🏠 시작 화면</button>
      <button data-act="toggle-body">${S.bodyOpen ? '장비창 닫기' : '장비창 열기'}</button>
      <button data-act="dex-open">📖 도감</button>
      <button data-act="tuning">수치 조절</button>
      <button data-act="restart">처음부터</button>
      <button data-act="savenow">저장</button>
      <button data-act="savecode">저장 코드</button>
      <button data-act="bgm-toggle">${bgmLabel()}</button>
      <button data-act="bgm-down">볼륨 −</button><button data-act="bgm-up">볼륨 +</button>
      <div class="dim build-ver">${buildLabel()}</div>
      <button data-act="runs-copy">플레이 기록 복사 (${loadRuns().length}판)</button>
      <button data-act="runs-clear">기록 지우기</button>
      <div class="dim savestat" style="font-size:11px;flex-basis:100%">${saveModeText()}</div>
    </div>`;
  $('#header').classList.toggle('menuopen', !!S.menuOpen);
}

function partShort(p) {
  const d = D.parts[p.id];
  return d.name.replace('의 ', ' ').split(' ').slice(-2).join(' ');
}

// 그림 방향 = 파츠 방향
function visualRot(g, q, shp) {
  return sideMirror(D, S.body, q, rotOf(q)); // 연결점(어깨·엉덩이)이 그림의 붙는 쪽과 같다. 한 그림을 양쪽에 쓰는 파츠는 오른쪽에서 반전
}

// 한 판(몸 또는 임시 칸)을 그린다
function gridHtml(g) {
  const G = gridOf(g);
  const V = (view = calcView());
  if (V.w !== viewCols) { viewCols = V.w; fitCell(); }
  const occ = occupancy(D, G);
  const holdingOrgan = S.held && isOrgan(D, S.held);
  // 미리보기: 지금 마우스/손가락 위치에 놓으면 어떻게 되는지
  const plan = S.held && hover && hover.g === g ? planDrop(g, hover.x, hover.y) : null;
  const ghost = new Map(); // "x,y" -> ok
  if (S.held && hover && hover.g === g && !(holdingOrgan && g === 'body')) {
    if (plan?.type === 'torso' || plan?.type === 'torso-poor') {
      const ok = plan.type === 'torso'; // 살점이 모자라면 빨간 미리보기
      for (const [dx, dy] of plan.tp.cells) ghost.set(`${plan.tp.x + dx},${plan.tp.y + dy}`, ok);
      for (const m of plan.tp.moves) for (const [dx, dy] of partShape(D, m.id, rotOf(m)).cells) ghost.set(`${m.x + dx},${m.y + dy}`, ok);
    } else if (plan?.fit) {
      for (const [dx, dy] of partShape(D, S.held.id, plan.fit.rot).cells) ghost.set(`${plan.fit.x + dx},${plan.fit.y + dy}`, true);
    } else if (!plan) ghost.set(`${hover.x},${hover.y}`, false);
  }
  // 불 켜기: 몸 판에서 들고 있는 파츠를 몸통에 이어지게 놓을 수 있는 칸 (회전 포함)
  const can = new Set();
  if (g === 'body' && S.held && D.parts[S.held.id].slot === 'torso') {
    G.cells.forEach((row, y) => row.forEach((c, x) => { if (c?.zone === 'torso') can.add(`${x},${y}`); }));
  } else if (g === 'body' && S.held && !holdingOrgan) {
    const p = S.held, r0 = p.rot;
    for (const rot of rotations(D, p)) {
      p.rot = rot;
      const [w, h] = partSize(D, p);
      for (let y = V.y0 - h; y < V.y0 + V.h; y++)
        for (let x = V.x0 - w; x < V.x0 + V.w; x++)
          if (canPlace(D, G, p, x, y) && wouldConnect(p, x, y))
            for (const [dx, dy] of partCells(D, p)) can.add(`${x + dx},${y + dy}`);
    }
    p.rot = r0;
  }
  let cells = '';
  for (let y = V.y0; y < V.y0 + V.h; y++)
    for (let x = V.x0; x < V.x0 + V.w; x++) {
      const c = G.cells[y][x];
      if (!c) {
        const z = S.unlockMode && g === 'body' && expansionZone(G, x, y);
        const gk = `${x},${y}`;
        const gh = ghost.has(gk) ? (ghost.get(gk) ? ' ghost-ok' : ' ghost-bad') : '';
        cells += z && !occ[y][x] ? `<div class="cell cand" title="이 칸을 이어 붙이기"></div>` : `<div class="cell void${gh}" title="몸 밖 바닥: 파츠를 임시로 둘 수 있어요(다음 진행 때 사라짐)"></div>`;
        continue;
      }
      const k = `${x},${y}`;
      let cls = `cell z-${c.zone}${c.extra ? ' extra' : ''}${c.debt ? ' debt' : ''}${can.has(k) ? ' can' : ''}`;
      if (ghost.has(k)) cls += ghost.get(k) ? ' ghost-ok' : ' ghost-bad';
      cells += `<div class="${cls}"${c.debt ? ' title="살점을 아직 치르지 못한 칸: 진행하려면 살점이 필요해요"' : ''}></div>`;
    }
  const live = connectedSet(D, G);
  const kept = attachedSet(D, G);
  // 남아 있는 파츠끼리 합쳐 강화할 수 있는 것(같은 종족·부위, 최대 레벨 아님): 몸에 안 붙은 잉여 파츠에만, 손에 든 게 없을 때 표시
  const upg = new Set();
  if (!S.held && S.phase !== 'battle') for (const a of G.parts) if (!kept.has(a)) for (const b of G.parts) if (a !== b && canAbsorb(a, b)) { upg.add(a.uid); break; }
  const layHit = g === 'body' ? layoutHits(D, G, layoutAt()) : new Set(); // 이번 층 배치 벌에 걸린 파츠
  const parts = [...G.parts].map((q) => { // 복사본: 미리보기 계산이 판을 잠시 건드림
    const d = D.parts[q.id];
    const [w, h] = partSize(D, q);
    const n = socketCount(D, G, q);
    const fits = holdingOrgan && d.sockets?.type === D.parts[S.held.id].socket && g === 'body';
    let hl = '';
    if (plan && plan.q === q) hl = plan.type === 'absorb' ? ' absorb' : plan.type === 'maxed' ? ' maxed' : ' swap-now';
    else if (plan?.type === 'torso' && plan.tp.dropped.has(q.uid)) hl = ' displace';
    else if (S.held && g === 'body' && D.parts[S.held.id].slot === 'torso' && d.slot === 'torso') hl = ' can-swap';
    else if (S.held && !holdingOrgan && g === 'body') hl = canAbsorb(S.held, q) ? ' can-absorb' : sameKind(S.held, q) ? ' maxed' : zoneFor(D, q) === zoneFor(D, S.held) && findFit(g, S.held, q.x, q.y, q) ? ' can-swap' : '';
    if ((S.levelPick || S.fleshUp) && g === 'body' && live.has(q)) hl += ' pickable';
    let socks = '';
    q.organs.forEach((o, i) => {
      const wide = organSlots(D, o) > 1;
      const sk = holdingOrgan && g === 'body' && D.parts[S.held.id].socket === d.sockets.type ? (canAbsorb(S.held, o) ? ' can-absorb' : sameKind(S.held, o) ? ' maxed' : ' can-swap') : '';
      socks += `<span class="sock race-${D.parts[o.id].race} lv${o.level}${dmgOf(o) ? (isBroken(D, o) ? ' hurt broken' : ' hurt') : ''}${wide ? ' wide' : ''}${sk}${sacCls(o)}${S.levelPick && live?.has(q) ? ' pickable' : ''}" data-sock="${q.uid}:${i}" title="${D.parts[o.id].name}${wide ? ' (소켓 2칸)' : ''}">${artSvg(D, o.id, 0, 'sock-art', 'xMidYMid meet')}${o.level > 1 ? `<b class="slv">${o.level}</b>` : ''}${wide ? `<i class="slots">${organSlots(D, o)}칸</i>` : ''}</span>`;
    });
    for (let k = 0, free = socketFree(D, G, q); k < free; k++) {
      socks += `<span class="sock empty${fits ? ' open' : ''}" data-sock="${q.uid}:${q.organs.length + k}" title="빈 ${D.body.socketNames[d.sockets.type]}: 장기를 넣을 수 있어요">+</span>`;
    }
    const reward = (S.rewardOut?.uid === q.uid ? ' reward-part' : '') + sacCls(q);
    const shp = partShape(D, q.id, rotOf(q));
    const art = artSvg(D, q.id, visualRot(g, q, shp));
    // 연결점 표시: 이 칸이 몸통에 (어느 방향으로든) 닿아야 작동
    let joint = '';
    if (shp.attach) {
      const on = g === 'body' && live?.has(q);
      joint = shp.attach.map(([ax, ay]) => `<i class="joint${on ? ' on' : ''}" style="left:${(ax + 0.5) * CELL - 2}px;top:${(ay + 0.5) * CELL - 2}px" title="연결점: 이 칸이 몸통에 닿아야 작동"></i>`).join('');
    }
    const [lx, ly] = shp.bent ? [...shp.cells].sort((a, b) => a[1] - b[1] || a[0] - b[0])[0] : [0, 0];
    const pcs = shp.bent ? shp.cells.map(([cx, cy]) => `<i class="pc" style="left:${cx * CELL - 2}px;top:${cy * CELL - 2}px;width:${CELL - 4}px;height:${CELL - 4}px"></i>`).join('') : '';
    return `<div class="part race-${d.race} lv${q.level}${dmgOf(q) ? (isBroken(D, q) ? ' hurt broken' : ' hurt') : ''}${upg.has(q.uid) ? ' can-up' : ''}${shp.bent ? ' shaped' : ''}${hl}${fits ? ' sock-target' : ''}${w * h === 1 ? ' tiny' : ''}${live && !live.has(q) ? ' detached' : ''}${layHit.has(q) && layoutHurts(D, q) ? ' layhit' : ''}${!kept.has(q) ? ' loose' : ''}${!kept.has(q) && S.looseArmed ? ' doomed' : ''}${reward}" data-uid="${q.uid}"
      style="left:${(q.x - V.x0) * CELL + 2}px;top:${(q.y - V.y0) * CELL + 2}px;width:${w * CELL - 4}px;height:${h * CELL - 4}px">
      ${pcs}${art}${joint}<span class="pname"${shp.bent ? ` style="position:absolute;left:${lx * CELL + 2}px;top:${ly * CELL + 1}px;width:${CELL - 8}px"` : ''}>${w * h === 1 ? d.name.split(' ')[0] : partShort(q)}</span>
      ${d.skill ? '<span class="sk">⚔</span>' : ''}
      ${q.level > 1 ? `<span class="lv">Lv${q.level}</span>` : ''}${dmgOf(q) ? `<span class="badtag hurttag" title="손상: 내구 칸이 닳을수록 능력치와 스킬 위력이 줄고, 다 닳으면 파손돼 기능이 멈춰요. 살점 1개로 이 파츠를 수리해요">${isBroken(D, q) ? '✖ 파손' : `⚠ 내구 ${(D.config.partDamage?.maxDur ?? 3) - dmgOf(q)}/${D.config.partDamage?.maxDur ?? 3}`}</span>` : ''}
      ${layHit.has(q) && layoutHurts(D, q) ? `<span class="badtag laytag" title="이번 층 배치 벌에 걸렸어요. 자리를 옮기면 풀려요">🧱 위력 -${Math.round(D.config.layoutRule.powerLoss * 100)}%</span>` : ''}${upg.has(q.uid) ? '<span class="uptag" title="같은 파츠끼리 겹치면 흡수해서 레벨이 올라요. 하나를 눌러 다른 쪽 위에 놓으세요">⬆ 강화</span>' : ''}
      ${!kept.has(q) ? '<span class="badtag" title="몸에 붙지 않았어요. 확정하거나 문에 들어가면 사라져요">✕ 미장착</span>' : live && !live.has(q) ? '<span class="badtag" title="몸통에 직접 닿지 않아 작동하지 않아요">✕ 비작동</span>' : ''}
      ${n ? `<span class="sockets">${socks}</span>` : ''}
    </div>`;
  }).join('');
  // 집어 든 파츠의 원래 자리: 반투명 잔상
  const hf = S.held && S.heldFrom?.uid === S.held.uid ? S.heldFrom : null;
  const lifted = hf ? (() => {
    const sh = partShape(D, hf.id, hf.rot);
    return `<div class="part lifted race-${D.parts[hf.id].race}" style="left:${(hf.x - V.x0) * CELL + 2}px;top:${(hf.y - V.y0) * CELL + 2}px;width:${sh.w * CELL - 4}px;height:${sh.h * CELL - 4}px">${artSvg(D, hf.id, hf.rot)}<span class="pname">들어 올림</span></div>`;
  })() : '';
  // 놓을 자리 미리보기: 첫 탭(마우스는 올려 둘 때)에 반투명한 파츠 그림이 그 자리에 보이고, 바로 아래에 회전·반전 버튼이 붙는다. 같은 곳을 한 번 더 누르면 확정.
  const pvT = (plan?.type === 'torso' || plan?.type === 'torso-poor') && g === 'body' && S.held && !holdingOrgan ? (() => { // 몸통 교체·복귀 미리보기: 새 몸통이 놓일 자리에 반투명하게
    const sh = partShape(D, S.held.id, 0);
    return `<div class="part preview race-${D.parts[S.held.id].race}${plan.type === 'torso-poor' ? ' poor' : ''}" style="left:${(plan.tp.x - V.x0) * CELL + 2}px;top:${(plan.tp.y - V.y0) * CELL + 2}px;width:${sh.w * CELL - 4}px;height:${sh.h * CELL - 4}px">${artSvg(D, S.held.id, 0)}</div>`;
  })() : '';
  const pv = pvT || (plan?.fit && g === 'body' && S.held && !holdingOrgan ? (() => {
    const sh = partShape(D, S.held.id, plan.fit.rot), left = (plan.fit.x - V.x0) * CELL + 2, top = (plan.fit.y - V.y0) * CELL + 2;
    const w = sh.w * CELL - 4, h = sh.h * CELL - 4, onTop = top + h + 38 > V.h * CELL; // 아래 공간이 없으면 위에
    return `<div class="part preview race-${D.parts[S.held.id].race}" style="left:${left}px;top:${top}px;width:${w}px;height:${h}px">${artSvg(D, S.held.id, plan.fit.rot)}</div>`;
  })() : '');
  return `<div class="gridwrap" data-grid="${g}" style="width:${V.w * CELL}px;height:${V.h * CELL}px">
      <div class="grid" style="grid-template-columns:repeat(${V.w},${CELL}px);grid-auto-rows:${CELL}px">${cells}</div>
      ${lifted}${parts}${pv}
    </div>`;
}

// 장비창 옆 확정 줄: 파츠를 붙이거나 강화한 뒤 스크롤 없이 바로 확정하거나 되돌린다
// 폰에서 파츠를 쥐고 장비창에 있을 때: 왼쪽 위에 쥔 파츠(그림·능력치), 몸의 파츠를 눌러 보면 그 파츠를 옆에 놓고 비교
function holdCompareHtml() {
  if (!S.held || !(S.focus === 'body' && isNarrow())) return '';
  let tq = null;
  if (hoverSock) tq = S.body.parts.find((p) => p.uid === hoverSock.uid)?.organs[hoverSock.i] || null;
  else if (hover && hover.g === 'body') tq = occupancy(D, S.body)[hover.y]?.[hover.x] || null;
  if (tq === S.held) tq = null;
  const mini = (q, label) => `<div class="hcbox"><div class="hclabel">${label}</div>${partCard(q, 'mini')}</div>`;
  return `<div class="holdcmp">${mini(S.held, '쥔 파츠')}${tq ? mini(tq, '바꿀 파츠(지금)') : '<div class="hcbox hchint dim">몸의 파츠나 소켓을 누르면 여기에 옆으로 놓고 비교해 줘요</div>'}</div>`;
}
function bodyConfirmHtml() {
  const ro = S.rewardOut;
  const label = S.held ? '파츠를 먼저 놓으세요' : ro ? '✔ 확정하고 다음으로' : '선택 없이 다음으로';
  return `<div class="bodyconfirm">${ro && !S.held ? '<button data-act="reward-back">↩ 선택 취소</button>' : ''}<button class="big" data-act="confirm" ${S.held ? 'disabled' : ''}>${label}</button></div>`;
}
function renderBody() {
  const panel = $('#body');
  panel.classList.toggle('closed', !S.bodyOpen);
  noteSeenBody();
  if (!S.bodyOpen) { panel.innerHTML = ''; const r0 = document.getElementById('racefx'); if (r0) r0.innerHTML = ''; return; }
  const p = profile();
  const B = S.body;
  const holdingOrgan = S.held && isOrgan(D, S.held);
  const editable = S.phase !== 'battle';
  const fromReward = S.held && S.rewardOut?.uid === S.held.uid;
  const held = S.held ? `
    <div class="held">
      <div class="label">손에 든 파츠${fromReward ? ' (보상 · 아직 확정 전)' : ''}: ${holdingOrgan ? `${D.body.socketNames[D.parts[S.held.id].socket]}(빛나는 동그라미)을 눌러 넣기. 같은 종족 장기 위면 흡수, 다른 장기 위면 맞바꾸기` : `${lastPointer === 'mouse' ? '칸을 눌러 놓기' : '칸을 탭해 미리보기, 한 번 더 탭하면 놓기'}. 초록 칸은 몸통에 직접 닿아 작동하는 자리예요. 방향은 자동으로 맞춰요. 같은 종족·부위 위면 흡수, 다른 파츠 위면 맞바꾸기`}</div>
      ${partCard(S.held)}
      <div class="dim">회전·반전·내려놓기는 화면 아래 도구 줄에서 바로 눌러요(키보드 R·F·Esc).</div>
    </div>` : '';
  // 살점: 장비창 오른쪽 위에 겹쳐 놓는 작은 표시
  const needUse = S.flesh > fleshCarry() ? S.flesh - fleshCarry() : 0;
  const unlock = S.unlockMode
    ? `<div class="flesh-ov on" title="몸 바깥쪽 점선 칸을 눌러 이어 붙이세요. 비대화는 늘린 칸이 아니라 장착한 파츠가 차지한 칸 수로 정해져요.">🥩 <b>${S.flesh}</b> · 점선 칸을 누르세요 <button data-act="flesh-done">그만</button></div>`
    : editable && S.flesh > 0 && !S.levelPick
      ? `<div class="flesh-bar flesh-ov${needUse ? ' need' : ''}" title="${needUse ? `넘어가기 전에 ${needUse}개를 써야 해요` : `다음으로 들고 갈 수 있어요(보관 ${fleshCarry()}개)`}">🥩 살점 <b>${S.flesh}</b>${needUse ? ` <span class="warnc">(${needUse}개 사용 필요)</span>` : ''} <button data-act="flesh" ${S.held ? 'disabled' : ''}>칸 늘리기</button> <button data-act="flesh-up" ${S.held || S.flesh < fleshUpCost(1) ? 'disabled' : ''} title="몸에 붙은 파츠 하나를 골라 살점을 내고 레벨 +1. 필요한 살점은 레벨이 오를수록 늘어요(Lv1→2 ${fleshUpCost(1)}개, Lv2→3 ${fleshUpCost(2)}개 …)">살점으로 강화</button></div>`
      : '';
  const fupDigest = S.fleshUp ? `<div class="held"><div class="label">살점으로 강화: 레벨을 올릴 몸의 파츠나 장기를 누르세요(점선 표시). 필요 살점 = 현재 레벨 기준(Lv1→2 ${fleshUpCost(1)}개, Lv2→3 ${fleshUpCost(2)}개, Lv3→4 ${fleshUpCost(3)}개 …). <button data-act="flesh-up-done">그만</button></div></div>` : '';
  const digest = S.fleshUp ? fupDigest : S.levelPick ? `<div class="held"><div class="label">단련: 레벨을 올릴 몸의 파츠나 장기를 누르세요(점선 표시). <button data-act="level-cancel">${S.lvDone ? '그만 올리기' : '취소'}</button></div></div>` : '';
  const loose = looseParts().length;
  const traits = Object.entries(p.traits).map(([t, n]) => `<span class="trait" data-trait="${t}" title="${traitDesc(t)}">${D.traits[t].name}${n > 1 ? `×${n}` : ''}</span>`).join('') || '<span class="dim">없음</span>';
  const skills = p.skills.map((s, i) => `<li class="skinfo" data-skill="${i}">${s.name} <span class="dim">${skBase(s)} 기반 ${s.barrier ? `마법 보호막(${s.barrier}초)` : s.type === 'magic' ? '마법' : '물리'} ${Math.round(s.power * 100)}%${s.hits > 1 ? `×${s.hits}` : ''} · ${s.cd}s${(() => { const h = Math.max(D.config.accuracy.min, Math.min(D.config.accuracy.max ?? 100, (s.acc ?? 100) + (p.acc || 0) - (s.fromArm ? p.armAcc || 0 : 0))); return s.sure || s.bound?.sure ? '' : h < 100 ? ` · 명중 ${Math.round(h)}%` : ''; })()}${s.pierce ? ` · 방어 ${Math.round(s.pierce * 100)}% 무시` : ''}${s.extra ? ' · 추가 팔' : ''}${Object.entries(s.bound || {}).map(([t, n]) => ` · ${D.traits[t].name}${n > 1 ? '×' + n : ''}`).join('')}</span></li>`).join('') || '<li class="dim">스킬 없음 (팔이나 머리를 다세요)</li>';

  panel.classList.toggle('bodyonly', !!S.view);
  const info = infoBarHtml(p);
  let rfx = document.getElementById('racefx');
  if (!rfx) { rfx = document.createElement('div'); rfx.id = 'racefx'; document.body.appendChild(rfx); }
  rfx.innerHTML = S.phase === 'battle' ? '' : racefxHtml(p);
  panel.innerHTML = `
    ${sacPhase() ? sacBarHtml() : ''}
    <div class="topinfo">${info.top}</div>
    <div class="boards${S.phase === 'reward' && editable && !S.held ? ' hasconf' : ''}">
      <div class="board">${unlock}${gridHtml('body')}</div>
      ${holdCompareHtml()}
      ${S.phase === 'reward' && editable && !S.held ? bodyConfirmHtml() : ''}
    </div>
    ${editable && !S.tutRun ? vaultHtml() : ''}
    <div class="topinfo statrow">${info.stats}</div>
    ${held}${digest}${editable ? repairHtml() : ''}
    ${editable && loose ? `<div class="warn">몸에 붙지 않은 파츠 ${loose}개${organsIn(looseParts()) ? `(장기 ${organsIn(looseParts())}개 포함)` : ''}(빨간 점선)는 확정하거나 문에 들어가면 사라져요. 버려질 장기는 빈 소켓이 있으면 자동으로 옮겨져요.</div>` : ''}`;
}

// 혈통 카드: 상태창 맨 위에 눈에 띄게(켜짐 여부 포함)
function bloodlineCardHtml(p) {
  if (!p.bl) return '';
  const id = p.bl.id, B = D.config.bloodlines[id];
  let live = '';
  if (B.adapt) live = `<span class="bl-live ${p.bl.adapt ? 'on' : ''}">지금 ${p.bl.kinds}종 → 주는 피해 ${p.bl.adapt ? `+${Math.round(p.bl.adapt * 100)}% 켜짐` : `+0% (${B.adapt[0][0]}종부터)`}</span>`;
  if (B.durMult) live = `<span class="bl-live on">내구 ${Math.round(p.stats.dur)} (원래 대비 -${Math.round((1 - B.durMult) * 100)}%)</span>`;
  return `<div class="blcard race-${id}"><b class="bl-name">🩸 ${RACE_NAMES[id]}</b>${live}<div class="bl-lines">${bloodlineLines(D, id).map((l) => `<span>• ${l}</span>`).join('')}</div></div>`;
}
// 장비창 위 요약: 능력치·종족 보너스·특성·스킬을 한눈에 (상세는 누르거나 마우스를 올리면)
function infoBarHtml(p) {
  const stat = Object.entries(p.stats).map(([k, v]) => `<span class="stat" data-stat="${k}">${STAT_NAMES[k]} <b>${Math.round(v)}</b></span>`).join('')
    + `<span class="stat sep" data-stat="crit">치명 <b>${critPctOf(p)}%</b></span><span class="stat" data-stat="def">방어 <b>${p.def}</b></span><span class="stat" data-stat="mdef">마방 <b>${p.mdef}</b></span><span class="stat" data-stat="eva">회피 <b>${Math.round(p.eva)}%</b></span><span class="stat" data-stat="speed">속도 <b>×${p.speed.toFixed(2)}</b></span>`;
  const allT = { ...p.traits }; // 흡혈·맹독·필중은 스킬에 붙어서 따로 모은다
  for (const sk of p.skills) for (const [t, n] of Object.entries(sk.bound || {})) allT[t] = (allT[t] || 0) + n;
  const traits = Object.entries(allT).map(([t, n]) => `<span class="trait" data-trait="${t}" title="${traitDesc(t)}">${D.traits[t].name}${n > 1 ? `×${n}` : ''}</span>`).join('');
  const skills = p.skills.map((s, i) => `<span class="skchip" data-skill="${i}" title="${s.name}: 누르면 상세">${s.name} <b>${Math.round(s.power * 100)}%${s.hits > 1 ? `×${s.hits}` : ''}</b></span>`).join('');
  const synChips = Object.entries(p.races).sort((a, b) => b[1] - a[1]).map(([r, n]) => {
    const tiers = p.raceBonus.filter((b) => b.race === r);
    if (!tiers.length) return '';
    const on = tiers.filter((b) => b.on).length;
    return `<span class="rchip${on ? ' on' : ''}" data-race="${r}" title="누르면 종족 본능 단계를 보여 줘요"><b class="race-dot race-${r}"></b>${RACE_NAMES[r]} ${n}${on ? ` ✔${on}` : ''}</span>`;
  }).join('');
  return { top: `<div class="infobar"><div class="toprow">${penaltyRow(p)}<button data-act="view-toggle" class="viewbtn ${S.view ? 'on' : ''}">${S.view ? '▦ 격자 보이기' : '▦ 격자 가리기'}</button></div><div class="irow"><span class="dim">종족 본능</span>${synChips || '<span class="dim">없음</span>'}</div></div>`,
    stats: `<div class="infobar statblock">
    ${bloodlineCardHtml(p)}
    <div class="irow">${stat}</div>
    <div class="irow"><span class="dim">특성</span>${traits || '<span class="dim">없음</span>'}</div>
    <div class="irow"><span class="dim">스킬</span>${skills || '<span class="dim">없음 (팔이나 머리를 다세요)</span>'}</div>
  </div>` };
}

// 화면 왼쪽에 고정되는 종족 효과 목록: 반투명, 눌러지지 않고 보기만 한다
function racefxHtml(p) {
  const rows = Object.entries(p.races).sort((a, b) => b[1] - a[1]).map(([r, n]) => {
    const tiers = p.raceBonus.filter((b) => b.race === r);
    if (!tiers.length) return '';
    return `<div class="rfx-r"><b class="race-dot race-${r}"></b><b>${RACE_NAMES[r]} ${n}</b>${tiers.map((b) => `<div class="rfx-t${b.on ? ' on' : ''}">${b.on ? '✔' : '·'} ${b.at}+ ${b.text}</div>`).join('')}</div>`;
  }).join('');
  return rows || '';
}

// 종족 보너스: 몸에 있는 종족마다 단계와 켜짐 여부
function raceHtml(p) {
  const rows = Object.entries(p.races).sort((a, b) => b[1] - a[1]).map(([race, n]) => {
    const tiers = p.raceBonus.filter((b) => b.race === race);
    if (!tiers.length) return '';
    const t = tiers.map((b) => `<span class="rtier${b.on ? ' on' : ''}" title="${b.at}개 이상">${b.at}+ ${b.text}</span>`).join(' ');
    return `<div class="rrow"><b class="race-dot race-${race}"></b>${RACE_NAMES[race]} <b>${n}</b>개 ${t}</div>`;
  }).join('');
  return rows ? `<div class="racebonus"><div class="dim">종족 본능 (작동 중인 파츠·장기 수)</div>${rows}</div>` : '';
}

// 비대화·소형화·구조적 결함·이동 부위 상태 줄
function balanceHtml(p) {
  const hv = p.balance.heavy;
  const heavy = p.takenBonus ? `<div class="warnc">받는 피해 +${Math.round(p.takenBonus * 100)}%${hv && hv.taken ? ` (큰 파츠 ${Math.round(hv.taken * 100)}%)` : ''}</div>` : '';
  const o = D.config.overgrowth, ogLine = `<div class="${p.overgrowth ? 'warnc' : 'dim'}">비대화: 장착 칸 ${p.equippedCells}/${p.ogBase ?? o.baseCells ?? 30}${p.overgrowth ? ` · ${p.overgrowth}단계 → ${overgrowthText(p.overgrowth)}` : ` · 없음 (${p.ogBase ?? o.baseCells}칸 초과 ${o.cellsPerStack}칸마다 1단계, 예: ${o.baseCells + 1}~${o.baseCells + o.cellsPerStack}칸 1단계: 1단계 ${overgrowthText(1)} / 2단계 ${overgrowthText(2)} / 3단계 ${overgrowthText(3)} (누적))`}</div>`;
  const sbn = D.config.smallBonus, smallTxt = (n) => { const e = smallEffect(D, n); return `민첩 +${e.agi}, 회피 +${e.eva}%`; }, smallLine = sbn ? `<div class="dim">소형화: ${p.smallDeficit ? `${smallStacks(D, p.smallDeficit)}단계 (${sbn.stepCells}칸당 1단계, ${p.smallDeficit}칸 부족) → ${smallTxt(smallStacks(D, p.smallDeficit))}` : `없음 (장기 제외 ${sbn.below}칸 미만일 때, ${sbn.stepCells}칸당 1단계, 예: ${sbn.below - sbn.stepCells}~${sbn.below - 1}칸 1단계: 1단계 ${smallTxt(1)} / 2단계 ${smallTxt(2)} / 3단계 ${smallTxt(3)})`}</div>` : '';
  const F = D.config.structFlaw, flawTxt = (n) => { const e = structFlawEffect(D, n); return `내구 -${e.dur}${e.spi ? `, 정신 -${e.spi}` : ''}`; };
  const flawLine = F ? `<div class="${p.structFlaw ? 'warnc' : 'dim'}">구조적 결함: 작동 파츠 ${p.partCount}/${F.max}개(장기 제외)${p.structFlaw ? ` · ${p.structFlaw}단계 → ${flawTxt(p.structFlaw)}` : ` · 없음 (${F.max}개 초과 1개마다 1단계: 1단계 ${flawTxt(1)} / 2단계 ${flawTxt(2)} / 3단계 ${flawTxt(3)} (누적))`}</div>` : '';
  const legLine = p.hasLegs ? '' : `<div class="warnc">이동불가 — ${traitDesc('immobile')}</div>`;
  const IN = D.config.instability;
  const instLine = IN ? `<div class="${p.instab ? 'warnc' : 'dim'}">불안정 ${p.instab || 0}: 칸 ${p.instabCells || 0}점(장착 칸 ${p.equippedCells}/${p.ogBase ?? o.baseCells ?? 30}) + 팔 ${p.instabArms || 0}점(팔 ${p.arms}개/${IN.armFree ?? 3}, 4번째 1·5번째 2·6번째 3점) → 주는 피해 +${Math.round((p.instab || 0) * IN.damagePerPoint * 100)}%, 받는 피해 +${Math.round((p.instab || 0) * IN.takenPerPoint * 100)}%${IN.evaPerPoint ? `, 회피 −${Math.round((p.instab || 0) * IN.evaPerPoint)}%p` : ''} <span class="dim">(1점당 +${Math.round(IN.damagePerPoint * 100)}% / +${Math.round(IN.takenPerPoint * 100)}%)</span></div>` : '';
  return `<div class="balance">${heavy}${IN ? instLine : D.config.noSizePenalty ? '' : ogLine}${smallLine}${IN || D.config.noSizePenalty ? '' : flawLine}${legLine}</div>`;
}

// 걸린 패널티(와 소형화 보너스)를 이름표로 보여 준다. 이름을 누르면 어떻게 적용 중인지 펼친다.
function penaltyList(p) {
  const out = [];
  const o = D.config.overgrowth, F = D.config.structFlaw, hv = p.balance.heavy;
  const IN = D.config.instability;
  if (IN && p.instab) out.push({ k: 'instab', name: `불안정 ${p.instab}`, d: `칸 점수 ${p.instabCells ?? 0}(장착 칸 ${p.equippedCells}/${p.ogBase ?? o.baseCells ?? 30}, 기준을 넘은 ${o.cellsPerStack}칸마다 1점) + 팔 점수 ${p.instabArms ?? 0}(팔 ${p.arms}개, ${IN.armFree ?? 3}개를 넘은 팔마다 1·2·3점으로 점점 비싸짐: 4번째 1점, 5번째 2점, 6번째 3점). 1점마다 주는 피해 +${Math.round(IN.damagePerPoint * 100)}%, 받는 피해 +${Math.round(IN.takenPerPoint * 100)}% → 지금 주는 피해 +${Math.round(p.instab * IN.damagePerPoint * 100)}%, 받는 피해 +${Math.round(p.instab * IN.takenPerPoint * 100)}%. 칸을 줄이거나 팔을 덜어 내면 풀려요.` });
  if (!IN && p.overgrowth) out.push({ k: 'og', name: `비대화 ${p.overgrowth}단계`, d: `장착 칸 ${p.equippedCells}/${p.ogBase ?? o.baseCells ?? 30}(장기·몸통 제외, ${p.ogBase ?? o.baseCells}칸 초과 ${o.cellsPerStack}칸마다 1단계). 효과: ${overgrowthText(p.overgrowth)}, 충전 속도 ×${Math.pow(0.8, p.overgrowth).toFixed(2)} 안팎. 파츠 크기를 줄이거나 몸통을 키우면 풀려요.` });
  if (!IN && p.structFlaw) { const e = structFlawEffect(D, p.structFlaw); out.push({ k: 'flaw', name: `구조적 결함 ${p.structFlaw}단계`, d: `작동 파츠 ${p.partCount}/${F.max}개(장기 제외)로 한도를 넘었어요. 효과: 내구 -${e.dur}${e.spi ? `, 정신 -${e.spi}` : ''}. 안 쓰는 파츠를 떼면 풀려요.` }); }
  if (!p.hasLegs) out.push({ k: 'immobile', name: '이동불가', d: traitDesc('immobile') });
  if (!IN && ((p.armPow ?? 0) > 0 || (p.armAcc ?? 0) > 0)) out.push({ k: 'tangle', name: '손꼬임', d: `팔이 너무 많아요. 팔 스킬 명중 -${Math.round(p.armAcc || 0)}%p, 스킬 위력 -${Math.round((p.armPow || 0) * 100)}%. 팔을 줄이면 풀려요.` });
  if (p.layoutHit?.length) { const L = D.config.layoutRule, K = L.kinds[p.layout]; out.push({ k: 'layout', name: `배치 벌 ${p.layoutHit.length}개`, d: `이번 층의 ${K.name}: ${K.text}의 스킬 위력 -${Math.round(L.powerLoss * 100)}%. 걸린 파츠: ${p.layoutHit.map((uid) => D.parts[S.body.parts.find((q) => q.uid === uid)?.id]?.name).filter(Boolean).join(', ')}. ${K.how}가 걸려요. 자리를 옮기면 풀려요.` }); }
  if (p.takenBonus) out.push({ k: 'taken', name: `받는 피해 +${Math.round(p.takenBonus * 100)}%`, d: `원인: ${[p.overgrowth ? `비대화 ${Math.round((overgrowthEffect(D, p.overgrowth).taken || 0) * 100)}%` : '', hv && hv.taken ? `큰 파츠 ${Math.round(hv.taken * 100)}%` : ''].filter(Boolean).join(', ') || '파츠·종족 효과'}.` });
  if (p.detached) out.push({ k: 'detached', name: `미연결 파츠 ${p.detached}개`, d: '몸통에 직접 닿지 않은 파츠는 작동하지 않아요. 몸통에 닿게 옮기세요.' });
  const bad = equippedAll(D, S.body).filter((q) => dmgOf(q) > 0);
  if (bad.length) out.push({ k: 'dmg', name: `손상 ${bad.length}개`, d: bad.map((q) => `${D.parts[q.id].name} ${isBroken(D, q) ? '파손(기능 정지)' : `${dmgOf(q)}/${D.config.partDamage?.maxDur ?? 3}칸`}`).join(' · ') + '. 살점 1개로 파츠 하나씩 수리해요.' });
  if (p.smallDeficit) out.push({ k: 'small', good: true, name: `소형화 ${smallStacks(D, p.smallDeficit)}단계`, d: `파츠가 적어 가벼워졌어요(보너스): ${smallEffect(D, smallStacks(D, p.smallDeficit)).agi ? `민첩 +${smallEffect(D, smallStacks(D, p.smallDeficit)).agi}, ` : ''}회피 +${smallEffect(D, smallStacks(D, p.smallDeficit)).eva}%.` });
  return out;
}
function penaltyRow(p) { // 걸린 패널티 이름표. 누르면 적용 내용이 말풍선(오버레이)으로 뜬다
  const list = penaltyList(p);
  return `<div class="irow penrow"><span class="dim">패널티</span>${list.length ? list.map((x) => `<span class="pen${x.good ? ' good' : ''}" data-pen="${x.k}" title="누르면 적용 내용을 보여 줘요">${x.good ? '✚' : '⚠'} ${x.name}</span>`).join('') : '<span class="dim">없음</span>'}</div>`;
}
function overgrowthText(n) {
  const e = overgrowthEffect(D, n);
  return `민첩 -${e.agi}${e.spi ? `, 정신 -${e.spi}` : ''}, 받는 피해 +${Math.round(e.taken * 100)}%`;
}

// 특정 파츠의 스킬/내장에서만 작동하는 특성은 지금 어느 파츠에서 작동 중인지 이름만 알려 준다
const PART_ONLY = new Set(['lifesteal', 'venom', 'bleed', 'stun', 'sure', 'pierce', 'spellpierce', 'ignite', 'drench', 'fear', 'regen']);
function traitHosts(t) {
  if (!PART_ONLY.has(t) || !S.body) return '';
  const names = [...new Set(equippedAll(D, S.body).filter((q) => defTraits(D, q.id).includes(t)).map((q) => D.parts[q.id].name))];
  return names.join(', ');
}
function traitDesc(t) {
  const T = D.traits[t];
  return T.desc.replace(/\{(\w+)\}/g, (_, k) => T[k]);
}

function partCard(q, extraCls = '') {
  const d = D.parts[q.id ?? q];
  const lv = q.level || 1;
  const qv = q.q || 0, ps = partStats(D, { id: q.id ?? q, level: lv, q: qv, uid: q.uid, dmg: dmgOf(q) }), f1 = (v) => Math.round(v * 10) / 10;
  const stats = Object.entries(ps).map(([k, v]) => `${STAT_NAMES[k]} ${v > 0 ? '+' : ''}${f1(v)}${f1(v) !== d.stats[k] ? `<span class="up">(기본 ${d.stats[k]})</span>` : ''}`).join(', ');
  const skPow = d.skill ? d.skill.power * (1 + D.config.levelSkillBonus * (lv - 1)) * (D.config.gradeSkillPow?.[d.grade || 'normal'] ?? 1) * Math.max(0, 1 - (D.config.partDamage?.skillLossPerStep ?? 0) * dmgOf(q)) : 0;
  const tc = {}; for (const t of [...defTraits(D, q.id ?? q), ...(q.extraTraits || [])]) tc[t] = (tc[t] || 0) + 1;
  const traits = Object.entries(tc).map(([t, n]) => `<span class="trait" data-trait="${t}" title="${traitDesc(t)}">${D.traits[t].name}${n > 1 ? `×${n}` : ''}</span>`).join('');
  const sk = d.skill ? `<div class="pc-sk">스킬 <b>${d.skill.name}</b> <span class="dim">${skBase(d.skill)} 기반 ${d.skill.barrier ? `마법 보호막(${d.skill.barrier}초)` : d.skill.type === 'magic' ? '마법' : '물리'} ${Math.round(skPow * 100)}%${d.skill.hits > 1 ? `×${d.skill.hits}` : ''} · ${Math.round(d.skill.cd * skillCdMult(D, lv) * 100) / 100}s${tc.sure ? '' : d.skill.acc < 100 ? ` · 명중 ${d.skill.acc}%` : ''}${(d.skill.effects || []).map(effText).join('')}${d.skill.pierce ? ` · 방어 ${Math.round(d.skill.pierce * 100)}% 무시` : ''}</span></div>` : '';
  const tailLine = '';
  return `<div class="pcard race-${d.race} ${extraCls}">
    <span class="thumb race-${d.race}">${artSvg(D, q.id ?? q, 0, 'thumb-art', 'xMidYMid meet')}</span>
    <div class="pc-title">${d.special ? '<span class="sptag">★특수</span> ' : ''}${d.name}${lv > 1 ? ` Lv${lv}` : ''}${qv ? ` <span class="qtag q${qv > 0 ? 'p' : 'm'}${Math.abs(qv)}">${qualityName(D, qv)}</span>` : ''}${d.rank && d.rank !== 'D' ? ` <span class="grade g-${d.rank}">${d.rank}급</span>` : ''} <span class="dim">${RACE_NAMES[d.race]} · ${d.slot === 'organ' ? `${D.body.socketNames[d.socket]} · ${d.slots || 1}칸` : `${D.body.zoneNames[d.slot]} · ${d.shape ? `꺾인 모양 ${partShape(D, q.id ?? q, 0).cells.length}칸` : `${d.size[0]}×${d.size[1]}`}`}${d.sockets ? ` · ${D.body.socketNames[d.sockets.type]} ${d.sockets.count}` : ''}</span></div>
    <div class="pc-stats">${stats || '<span class="dim">스탯 없음</span>'}</div>${dmgOf(q) ? `<div class="warn">${isBroken(D, q) ? '✖ 파손: 기능이 멈췄어요' : `⚠ 손상 ${dmgOf(q)}칸: 양수 능력치 -${Math.round(dmgOf(q) * (D.config.partDamage?.statLossPerStep ?? 0) * 100)}%, 스킬 위력 -${Math.round(dmgOf(q) * (D.config.partDamage?.skillLossPerStep ?? 0) * 100)}%`}. 살점 ${D.config.partDamage?.repairFlesh ?? 1}개로 이 파츠를 수리</div>` : ''}${sizeText(q.id ?? q)}${modsText(d.mods)}${sk}${tailLine}
    <div>${traits}</div>
    ${d.note ? `<div class="dim">${d.note}</div>` : ''}
    ${q.organs?.length ? `<div class="dim">장기: ${q.organs.map((o) => D.parts[o.id].name + (o.level > 1 ? ` Lv${o.level}` : '')).join(', ')}</div>` : ''}
  </div>`;
}
function modsText(m) {
  if (!m) return '';
  const t = [];
  if (m.evaAdd) t.push(`회피 ${m.evaAdd > 0 ? '+' : ''}${m.evaAdd}`);
  if (m.speedMult) t.push(`속도 ${m.speedMult > 1 ? '+' : ''}${Math.round((m.speedMult - 1) * 100)}%`);
  if (m.takenAdd) t.push(`받는 피해 +${Math.round(m.takenAdd * 100)}%`);
  if (m.defMult) t.push(`방어 ${m.defMult > 1 ? '+' : ''}${Math.round((m.defMult - 1) * 100)}%`);
  if (m.penaltyRelief) t.push(`균형: 체형 페널티 ${Math.round(m.penaltyRelief * 100)}% 감소`);
  return `<div class="modsline">특수: ${t.join(', ')}</div>`;
}
function sizeText(id) {
  const b = sizeBonus(D, id);
  if (!b.amount && !b.heavy) return '';
  const t = [];
  if (b.amount) t.push(`크기 ${b.cells}칸: ${STAT_NAMES[b.stat]} +${b.amount} 포함`);
  if (b.heavy && b.taken) t.push(`<span class="warnc">큰 파츠: 받는 피해 +${Math.round(b.taken * 100)}%</span>`);
  return `<div class="dim">${t.join(' · ')}</div>`;
}
const DOT_NAME = { poison: '독', bleed: '출혈', burn: '화상' };
function effText(e) {
  if (e.type === 'stun') return ` · 기절 ${e.dur}s`;
  return ` · ${DOT_NAME[e.type] || '출혈'} ${e.dps}/s ${e.dur}s`;
}

function renderStage() {
  const st = $('#stage');
  if (S.phase === 'map') st.innerHTML = renderDoors();
  else if (S.phase === 'altar') st.innerHTML = renderAltar();
  else if (S.phase === 'reward') st.innerHTML = renderRewards();
  else if (S.phase === 'battle') { st.innerHTML = renderBattle(); mountBattleFx(D, S.battle, S.body); }
  else if (S.phase === 'gameover' || S.phase === 'victory') st.innerHTML = renderEnd();
  else if (S.phase === 'floorclear') st.innerHTML = renderFloorClear();
}

function renderDoors() {
  const p = profile();
  const kind = stepKind();
  const doors = S.doors.map((d, i) => {
    const env = D.environments[d.envId];
    const NT = D.config.natures, nk = d.tier === 'boss' ? NT?.races?.[d.race] : env.nature, NN = NT?.types?.[nk];
    const nat = NN ? `<div class="natline"><b>${NN.icon} ${d.tier === 'boss' ? NN.name : `주로 ${NN.name}`}</b>${d.tier === 'boss' ? '' : ` <span class="dim">약 ${Math.round(NT.mainShare * 100)}%</span>`}<div>${natureRule(nk)}</div><div class="natw">잘 통함: ${NN.weak}</div></div>` : '';
    let intel;
    if (d.tier === 'boss') intel = `<div class="enemy boss">${racePortrait(D.enemies.units[d.enemyIds[0]].race, 44)}👑 ${D.enemies.units[d.enemyIds[0]].name}</div>`;
    else if (p.scout >= 1) intel = `<div class="enemy ${d.tier}">${d.enemyIds.map((id) => racePortrait(D.enemies.units[id].race, 44)).join('')}👁 ${d.enemyIds.map((id) => D.enemies.units[id].name).join(', ')} <span class="tier">${gradeName(d.grade) || TIER_NAMES[d.tier]}</span>${p.scout >= 2 ? `<div class="dim">${[...new Set(d.enemyIds.flatMap((id) => D.enemies.units[id].traits || []))].map((t) => D.traits[t]?.name || t).join(', ')}</div>` : ''}</div>`;
    else intel = `<div class="enemy unknown">??? ${d.grade && d.grade !== 'normal' ? `<span class="tier">위험한 기운이 느껴진다</span>` : ''} <span class="dim">(정찰 특성이 있으면 누군지 보임)</span></div>`;
    return `<button class="door" data-door="${i}" style="--ec:${env.color || '#5a4a64'}" ${busy() ? 'disabled' : ''}>
      <div class="env">${envIcon(D, d.envId, 30)}<span>${env.name}</span></div>
      <div class="dim flavor">"${env.text}"</div>
      <div class="effect">${env.effectText}</div>
      ${nat}
      ${intel}
    </button>`;
  }).join('');
  return `<h2>${kind === 'boss' ? '보스의 방 앞' : `${S.floor}층 갈림길 · 전투 ${floorFight()}/${S.plan.filter((k) => k === 'fight').length}`}</h2>${hpStrip()}${layoutBanner()}
    ${S.held ? '<p class="warn">손에 든 파츠를 먼저 놓아야 문에 들어갈 수 있어요.</p>' : ''}
    ${looseParts().length ? `<p class="warn">문에 들어가면 몸에 붙지 않은 파츠 ${looseParts().length}개가 사라져요.</p>` : '<p class="dim">문을 골라 들어가세요. 들어가면 자동 전투가 시작돼요.</p>'}
    <div class="doors">${doors}</div>`;
}

// 전투 밖 화면 위에 보이는 내 체력 줄(전투 직후에는 남은 체력과 회복량도)
function hpStrip(after = false) {
  const p = profile(), hp = curHp(p), lb = after && S.lastBattle;
  const endW = lb ? (Math.min(lb.hpEnd, hp) / p.maxHp) * 100 : 0;
  return `<div class="hpstrip"><span class="who">키메라</span>
    <div class="bar"><div class="fill hp${lb ? ' healed' : ''}" style="width:${(hp / p.maxHp) * 100}%"></div>${lb ? `<div class="fill hp" style="width:${endW}%"></div>` : ''}<span class="hptext">${hp} / ${p.maxHp}</span></div>
    ${lb ? `<span class="dim">전투 끝 ${lb.hpEnd} → 회복 +${lb.healed}</span>` : ''}</div>`;
}

function renderAltar() {
  if (S.eventKind === 'sacrifice') return renderSacrifice();
  return `<h2>⛩ 성소</h2><p class="dim flavor">"무너진 성소에 아직 온기가 남아 있다."</p>${hpStrip()}
    ${S.held ? '<p class="warn">손에 든 파츠를 먼저 놓으세요.</p>' : '<p class="dim">하나만 고를 수 있어요. 고르면 몸에 붙지 않은 파츠는 사라져요.</p>'}
    <div class="doors">
      <button class="door" data-act="suture" ${busy() ? 'disabled' : ''}>
        <div class="env">봉합</div><div class="effect">최대 체력의 ${Math.round(D.config.sutureHealPct * 100)}% 회복</div>
      </button>
      <button class="door" data-act="altar-flesh" ${busy() ? 'disabled' : ''}>
        <div class="env">살점</div><div class="effect">살점 ${D.config.altarFlesh ?? 2}개. 아무 때나 몸 바깥으로 한 칸씩 이어 붙여요</div>
      </button>
      <button class="door ${S.levelPick ? 'sel' : ''}" data-act="levelup" ${busy() ? 'disabled' : ''}>
        <div class="env">단련</div><div class="effect">몸에 붙은 파츠나 장기 ${D.config.bloodlines?.[blOf()]?.levelPicks || 1}개를 골라 레벨 +1 (최대 Lv${maxLv()}). 레벨마다 양수 스탯 +${D.config.levelFlatBonus ?? 1}, 스킬 위력 +${Math.round(D.config.levelSkillBonus * 100)}%${(D.config.levelSkillCd || []).map(([lv, r]) => `, Lv${lv}부터 쿨타임 -${Math.round(r * 100)}%`).join('')}</div>
      </button>
    </div>`;
}

// ---------- 제물의 제단 ----------
function sacCells(q) { return isOrgan(D, q) ? 1 : partSize(D, q)[0] * partSize(D, q)[1]; }
function sacValue(q) { return { cells: sacCells(q), flesh: D.config.sacrifice.fixedFlesh ?? 1 }; }
// 제단이 그때그때 요구하는 파츠 크기: 지금 바칠 수 있는 파츠들의 칸 수 중 하나를 무작위로 정한다(없으면 null)
function rollSacReq() {
  const sizes = [...new Set(sacAll().map(sacCells))];
  return sizes.length ? sizes[Math.floor(Math.random() * sizes.length)] : null;
}
function sacAll() {
  const live = attachedSet(D, S.body), torso = mainTorso(D, S.body), out = [];
  for (const q of S.body.parts) {
    if (!live.has(q)) continue;
    if (q !== torso && !(isHead(q) && liveHeads().length <= 1)) out.push(q);
    for (const o of q.organs) out.push(o);
  }
  return out;
}
function sacCandidates() { return sacAll().filter((q) => S.sacReq == null || sacCells(q) === S.sacReq); }
const sacPhase = () => S.phase === 'altar' && S.eventKind === 'sacrifice';
const sacCls = (q) => (sacPhase() && S.sacReq !== -1 ? ` ${sacCandidates().includes(q) ? 'sac-ok' : 'sac-no'}${S.sacPick === q.uid ? ' sac-pick' : ''}` : '');
// 장비창에서 바칠 파츠를 직접 눌러 고른다(다시 누르면 취소)
function sacSelect(q) {
  if (!q) return;
  if (!sacCandidates().includes(q)) { toast(S.sacReq == null ? '바칠 수 없는 파츠예요' : `이번에는 ${S.sacReq}칸짜리 파츠만 받아요`); return; }
  S.sacPick = S.sacPick === q.uid ? null : q.uid;
  render();
}
const reqText = () => (S.sacReq === -1 ? '이미 제물을 받았어요(떠나세요)' : S.sacReq == null ? '바칠 수 있는 파츠가 없어요' : S.sacReq === 1 ? '1칸짜리 파츠(장기 포함)' : `${S.sacReq}칸짜리 파츠`);
function sacBarHtml() {
  const q = S.sacPick ? sacCandidates().find((x) => x.uid === S.sacPick) : null;
  const info = q ? `<div class="sacinfo"><b>${D.parts[q.id].name}</b> <span class="dim">Lv${q.level || 1}${isOrgan(D, q) ? ' · 장기' : ` · ${sacCells(q)}칸`}</span></div>
      <div class="sacbtns"><button data-act="sac" data-uid="${q.uid}" data-mode="flesh">🩸 바치고 살점 +${D.config.sacrifice.fixedFlesh ?? 1}</button><button data-act="sac-hold" data-uid="${q.uid}">✋ 들기(교체·보관)</button></div>`
    : `<div class="sacinfo dim">제단이 원하는 것: <b>${reqText()}</b>. 장비창에서 눌러 고르세요(붉은 점선 = 바칠 수 있음)</div>`;
  const intro = `<div class="sacintro"><b>🩸 제물의 제단</b><div class="dim">제단이 <b>${reqText()}</b>를 원해요. 바치면 <b>살점 ${D.config.sacrifice.fixedFlesh ?? 1}개</b>를 줘요. 몸통은 바칠 수 없어요.</div></div>`;
  return `<div class="sacbar">${intro}${info}<button data-act="event-leave" ${S.held ? 'disabled' : ''}>떠나기</button></div>`;
}
function renderSacrifice() {
  return `<h2>🩸 제물의 제단</h2><p class="dim flavor">"몸의 일부를 바치면 제단이 대가를 돌려준다."</p>${hpStrip()}
    ${S.held ? '<p class="warn">손에 든 파츠를 먼저 놓으세요.</p>' : `<p class="dim">제단이 원하는 것: <b>${reqText()}</b>. 장비창에서 눌러 고른 뒤 바치면 살점 ${D.config.sacrifice.fixedFlesh ?? 1}개를 받아요.</p>`}
    <div class="reroll-row"><button class="big" data-act="event-leave" ${S.held ? 'disabled' : ''}>떠나기</button></div>`;
}
// 제단에서 고른 파츠를 바치지 않고 집어 든다(다른 파츠와 교체하거나 보관함에 넣을 때)
function sacHold(uid) {
  const q = sacAll().find((x) => x.uid === uid);
  if (!q || S.held) return;
  S.sacPick = null;
  sacBypass = true;
  try {
    const host = S.body.parts.find((h) => h.organs.includes(q));
    if (host) socketTap('body', host.uid, host.organs.indexOf(q)); else cellClick('body', q.x, q.y);
  } finally { sacBypass = false; }
}
function doSacrifice(uid) {
  if (S.held) { toast('손에 든 파츠를 먼저 놓으세요'); return; }
  const q = sacCandidates().find((x) => x.uid === uid);
  if (!q) return;
  const v = sacValue(q);
  const name = D.parts[q.id].name;
  const host = S.body.parts.find((h) => h.organs.includes(q));
  if (host) host.organs.splice(host.organs.indexOf(q), 1);
  else { removePart(S.body, q); spillOrgans(q); }
  S.flesh += v.flesh; fleshEv(v.flesh, 'sac'); ev('a', 'sac', S.sacReq, q.id + (q.level > 1 ? ':L' + q.level : '')); toast(`${name}을(를) 바쳐 살점 ${v.flesh}개를 얻었어요`);
  S.sacPick = null;
  S.sacReq = -1; // 제단은 한 번만 받는다
  render();
}
function leaveEvent() {
  if (busy() || !looseGuard() || !fleshGate()) return;
  if (S.eventKind === 'sacrifice' && S.sacReq !== -1) ev('a', 'leave', S.sacReq);
  commitLoose();
  nextStep();
}

function renderRewards() {
  const ro = S.rewardOut;
  const cards = S.rewards.map((r, i) => {
    let inner;
    if (r.kind === 'part') inner = partCard(makePart(r.id, r.level || 1, r.q || 0)) + compareText(r.id);
    else inner = `<div class="pcard"><div class="pc-title">회복 물약</div><div>최대 체력의 ${Math.round(D.config.potionHealPct * 100)}% 회복</div></div>`;
    const taken = ro && ro.i === i;
    const state = taken ? `<div class="rstate">꺼냄 · 다시 누르면 되돌리기</div>` : '';
    return `<button class="reward${taken ? ' taken' : ''}${ro && !taken ? ' other' : ''}" data-reward="${i}">${inner}${state}</button>`;
  }).join('');
  const skipTxt = D.config.skipRewardFlesh ? '살점을 얻을 수도 있어요' : '';
  const skipTile = `<button class="reward skip${ro ? ' other' : ''}" data-act="confirm" ${S.held || ro ? 'disabled' : ''}><div class="pcard"><div class="pc-title">선택 안 함</div><div class="dim">아무것도 고르지 않고 넘어가요${skipTxt ? `<br>${skipTxt}` : ''}</div></div></button>`;
  const loose = looseParts().length;
  return `<h2>승리 · 전리품 <button class="rptbtn" data-act="report">📊 전투 기록</button></h2>${hpStrip(true)}${S.winFlesh ? '<p class="fleshgain">전투에서 이겨 <b>살점 +1</b>을 얻었어요.</p>' : ''}

    <p class="dim">전투에서 승리하여 전리품을 얻었다. 전리품은 적의 살점이다.</p>
    <div class="rewards">${cards}${skipTile}</div>
    <div class="reroll-row"><button data-act="reroll" ${(S.held && S.held.uid !== ro?.uid) || (!S.freeRerolls && S.flesh < (D.config.rerollCost ?? 1)) ? 'disabled' : ''}>🎲 다시 뽑기 ${S.freeRerolls ? `(무료 ${S.freeRerolls}회)` : `(살점 ${D.config.rerollCost ?? 1} · 보유 ${S.flesh})`}</button>
      <span class="dim">${ro ? '꺼낸 보상은 되돌린 뒤 다시 뽑아요. ' : ''}약탈 특성과 정예 처치는 무료 다시 뽑기를 줘요.</span></div>
    <div class="confirm-row">
      ${ro ? `<button class="big" data-act="confirm" ${S.held ? 'disabled' : ''}>${S.held ? '손에 든 파츠를 먼저 놓으세요' : ro ? '확정하고 다음으로' : D.config.skipRewardFlesh ? `안 고르고 넘어가기 (${Math.round(skipFleshChance() * 100)}% 확률로 살점 +${D.config.skipRewardFlesh})` : '아무것도 안 고르고 다음으로'}</button>` : ''}
      ${loose ? `<span class="warn">몸에 붙지 않은 파츠 ${loose}개는 사라져요</span>` : ''}
    </div>`;
}

function compareText(id) {
  const d = D.parts[id];
  const B = S.rewardOut?.snap?.body ?? S.body; // 꺼내기 전 몸과 비교
  if (d.slot === 'organ') {
    const hosts = B.parts.filter((q) => D.parts[q.id].sockets?.type === d.socket);
    const organs = hosts.flatMap((q) => q.organs);
    const free = hosts.reduce((n, q) => n + socketFree(D, B, q), 0);
    const absorb = organs.find((o) => D.parts[o.id].race === d.race);
    return `<div class="cmp dim">${D.body.socketNames[d.socket]}: ${organs.map((o) => D.parts[o.id].name + (organSlots(D, o) > 1 ? `(${organSlots(D, o)}칸)` : '')).join(', ') || '비어 있음'} · 빈 소켓 ${free}칸 · 이 장기는 ${d.slots || 1}칸을 차지${absorb ? ' · <b>흡수 가능</b>' : ''}</div>`;
  }
  const same = B.parts.filter((q) => D.parts[q.id].slot === d.slot);
  if (!same.length) return `<div class="cmp dim">현재 ${D.body.zoneNames[d.slot]} 비어 있음</div>`;
  const absorb = same.find((q) => D.parts[q.id].race === d.race);
  return `<div class="cmp dim">현재: ${same.map((q) => D.parts[q.id].name + (q.level > 1 ? ` Lv${q.level}` : '')).join(', ')}${absorb ? ' · <b>흡수 가능</b>' : ''}</div>`;
}

// 적 초상: 종족의 시작 몸(몸통·머리·팔·다리·날개)을 작게 그린다. 정찰이나 전투에서 누구인지 한눈에 보이게
const portraitCache = {};
function racePortrait(race, maxPx = 64) {
  if (!race) return '';
  const key = `${race}:${maxPx}`;
  if (portraitCache[key]) return portraitCache[key];
  let html = '';
  try {
    const body = createRaceBody(D, race);
    const items = body.parts.map((q) => { const [w, h] = partSize(D, q); return { q, w, h }; });
    const x0 = Math.min(...items.map((i) => i.q.x)), y0 = Math.min(...items.map((i) => i.q.y));
    const bw = Math.max(...items.map((i) => i.q.x + i.w)) - x0, bh = Math.max(...items.map((i) => i.q.y + i.h)) - y0;
    const cs = Math.max(3, Math.min(9, Math.floor(maxPx / Math.max(bw, bh))));
    // 파츠 그림 가장자리의 빈 여백 때문에 벌어져 보이므로, 몸통 쪽으로 살짝 당겨 겹치고 조금 키운다
    const torso = items.find((i) => i.q === mainTorso(D, body)) || items[0];
    const tcx = torso.q.x + torso.w / 2, tcy = torso.q.y + torso.h / 2, pull = cs * 0.2, grow = cs * 0.25;
    const spans = items.map(({ q, w, h }) => {
      let dx = 0, dy = 0;
      if (q !== torso.q) {
        const ex = tcx - (q.x + w / 2), ey = tcy - (q.y + h / 2);
        if (Math.abs(ex) * (torso.h + h) >= Math.abs(ey) * (torso.w + w)) dx = Math.sign(ex) * pull; else dy = Math.sign(ey) * pull;
      }
      return `<span class="pp race-${D.parts[q.id].race}" style="left:${(q.x - x0) * cs + dx - grow / 2}px;top:${(q.y - y0) * cs + dy - grow / 2}px;width:${w * cs + grow}px;height:${h * cs + grow}px">${artSvg(D, q.id, rotOf(q), 'vart-svg', 'xMidYMid meet')}</span>`;
    }).join('');
    html = `<span class="portrait" style="width:${bw * cs}px;height:${bh * cs}px">${spans}</span>`;
  } catch (e) { html = ''; }
  return (portraitCache[key] = html);
}
function unitHtml(u, i) {
  const sk = u.skills.map((s, j) => `
    <div class="skill ${u.side === 'player' && s.manual ? 'manual' : ''}" data-skill="${u.side === 'player' ? j : ''}" ${u.side === 'enemy' ? `data-eskill="${i}:${j}"` : ''} id="sk-${u.side}-${i}-${j}">
      <div class="sname">${s.name}${u.side === 'player' ? `<label class="mt"><input type="checkbox" data-manual="${s.partUid}" ${s.manual ? 'checked' : ''}>수동</label>` : ''}</div>
      <div class="bar small"><div class="fill cd"></div></div>
    </div>`).join('');
  return `<div class="unit ${u.side} ${u.tier || ''}" id="u-${u.side}-${i}" data-target="${u.side === 'enemy' ? i : ''}">
    ${u.side === 'enemy' ? `<div class="uportrait">${racePortrait(u.race, 72)}</div>` : ''}<div class="uname">${u.name}${u.grade && (u.grade !== 'normal' || u.rank !== 'D') ? ` <span class="tier rk-${u.rank}">${u.rank !== 'D' ? `${u.rank}급 ` : ''}${gradeName(u.grade)}</span>` : u.tier && u.tier !== 'normal' ? ` <span class="tier">${TIER_NAMES[u.tier]}</span>` : ''}${u.nature ? ` <span class="natchip" data-nature="${u.nature.key}" title="누르면 체질 설명을 보여 줘요">${u.nature.icon} ${u.nature.name}</span>` : ''}</div>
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
    <div class="fxstage" id="fxstage" data-env="${S.door?.envId || ''}">${envBackdrop(D, S.door?.envId)}<div class="fxside l"></div><div class="fxside r"></div></div>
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
    if (u.shield > 0) st.push(`<span class="st buff">보호막 ${Math.ceil(u.shield)}</span>`);
    const poison = u.dots.filter((d) => d.kind === 'poison').length;
    const bleed = u.dots.filter((d) => d.kind === 'bleed').length;
    if (poison) st.push(`<span class="st poison">독×${poison}</span>`);
    if (bleed) st.push(`<span class="st bleed">출혈×${bleed}</span>`);
    const burn = u.dots.filter((d) => d.kind === 'burn').length;
    if (burn) st.push(`<span class="st burn">화상×${burn}</span>`);
    if (u.buffs.length) st.push('<span class="st buff">강화</span>');
    if (u.bl?.rage) { const n = Math.min(u.bl.rage.cap, Math.floor((u.taken || 0) / (u.maxHp * u.bl.rage.step)) * u.bl.rage.speed); if (n > 0) st.push(`<span class="st buff">전투광기 충전 +${Math.round(n * 100)}%</span>`); }
    if (u.bl?.lowHp && u.hp <= u.maxHp * u.bl.lowHp.at) st.push(`<span class="st buff">전투광기 +${Math.round(u.bl.lowHp.dmg * 100)}%</span>`);
    if (u.bl?.burst && S.battle && S.battle.time < u.bl.burst.sec) st.push(`<span class="st buff">기습 ${Math.ceil(u.bl.burst.sec - S.battle.time)}초</span>`);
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
  el.style.left = cls.startsWith('heal') ? `${6 + Math.random() * 24}%` : `${20 + Math.random() * 60}%`; // 회복 숫자는 왼쪽·아래에 띄워 피해 숫자와 안 겹치게
  host.appendChild(el);
  setTimeout(() => el.remove(), 900);
  if (side === 'player' && (typeof text === 'number' || cls === 'tail')) {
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

function renderFloorClear() {
  const heal = Math.round(floorHealPct() * 100), fl = D.config.floorClearFlesh ?? 0;
  return `<div class="end">
    <h2>${S.floor}층 돌파!</h2>
    <p>${S.floor + 1}층으로 오르는 계단이 열렸다. 올라가면 체력 ${heal}% 회복${fl ? `, 살점 +${fl}` : ''}.</p>
    ${layoutBanner(true)}
    <p class="dim">지금까지 승리한 전투 ${S.fightsWon}회. 적은 층이 오를수록 더 강해져요.</p>
    ${S.held ? '<p class="warn">손에 든 파츠를 먼저 놓으세요.</p>' : ''}
    <button data-act="next-floor" class="big" ${busy() ? 'disabled' : ''}>${S.floor + 1}층으로</button>
  </div>`;
}

function renderEnd() {
  const won = S.phase === 'victory';
  const mins = ((Date.now() - S.startedAt) / 60000).toFixed(1);
  const body = S.body.parts.flatMap((q) => [q, ...q.organs]).map((q) => `${D.parts[q.id].name}${q.level > 1 ? ` Lv${q.level}` : ''}`).join(', ');
  return `<div class="end">
    <h2>${won ? `${S.floor}층 돌파! 프로토타입 끝` : `${S.floor}층에서 사망`}</h2>
    <p>${won ? '탑의 꼭대기로 향하는 문이 열렸다. (프로토타입은 여기까지)' : `${S.fightsWon}번째 전투 이후 쓰러졌다.`}</p>
    <p class="dim">플레이 시간 ${mins}분 · 승리한 전투 ${S.fightsWon}회</p>
    ${S.pointsEarned != null ? `<p>획득 포인트 <b>+${S.pointsEarned}</b> · 보유 ${meta.points}P <span class="dim">(시작 화면의 해금 창에서 사용)</span></p>` : ''}
    <p class="dim">최종 신체: ${body}</p>
    ${S.report ? '<button data-act="report" class="big">📊 마지막 전투 기록 보기</button>' : ''}
    <p class="dim">이 판의 기록이 저장됐어요(${loadRuns().length}판). 메뉴의 ‘플레이 기록 복사’로 내보낼 수 있어요.</p>
    ${autoOk() && shareOn() ? `<p class="dim">${S.sendState === 'fail' ? '⚠ 전송에 실패했어요. 아래 버튼으로 복사해 메신저로 보내 주세요.' : '이번 판 기록을 개발자에게 자동 전송했어요(이름·메일은 안 담겨요).'} <button class="small" data-act="share-off2">전송 끄기</button></p>` : autoOk() ? `<p class="dim">기록 전송이 꺼져 있어요. <button class="small" data-act="share-on2">켜기</button></p>` : `<p class="dim">테스터라면 아래 버튼으로 이번 판 결과 코드를 복사해 메신저로 보내 주세요(이름·계정 정보는 안 담겨요). 이 화면에서는 자동 전송이 막혀 있어요.</p>`}
    <button class="big" data-act="send-run">이번 판 결과 복사</button>
    <div id="send-fallback" hidden><p class="warn">복사가 막혀 있어요. 아래 글자를 전체 선택해 복사하세요.</p><textarea readonly rows="4" style="width:100%"></textarea></div>
    <p class="dim" style="font-size:11px">메신저가 어렵다면 복사한 뒤 <a href="${FORM_VIEW}" target="_blank" rel="noopener">구글 폼</a>의 '기록' 칸에 붙여넣어 제출해도 돼요.</p>
    <button data-act="runs-copy">플레이 기록 복사</button>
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

// 마우스를 올린 파츠의 능력치를 커서 옆에 띄운다
function showTip(uid, e) {
  const q = allParts().find((p) => p.uid === uid);
  let tip = $('#tip');
  if (!q) { if (tip) tip.hidden = true; return; }
  if (!tip) { tip = document.createElement('div'); tip.id = 'tip'; tip.className = 'tip'; document.body.appendChild(tip); }
  if (tip.dataset.uid !== String(uid) || tip.dataset.lv !== String(q.level) + ':' + (q.q || 0) || tip.hidden) {
    tip.innerHTML = partCard(q); tip.dataset.uid = uid; tip.dataset.lv = String(q.level) + ':' + (q.q || 0); tip.dataset.text = '';
  }
  tip.hidden = false;
  const pad = 16, r = tip.getBoundingClientRect();
  let x = e.clientX + pad, y = e.clientY + pad;
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - pad;
  if (y + r.height > innerHeight - 8) y = e.clientY - r.height - pad;
  tip.style.left = `${Math.max(8, x)}px`; tip.style.top = `${Math.max(8, y)}px`;
}
// 능력치를 누르면 보이는 설명(수치는 config.derive에서)
function skillDesc(s) {
  const d = D.config.derive, p = profile(), g = D.config.globalDamageMult;
  if (s.barrier) return `<b>${s.name}</b><br>자신에게 보호막: 마공 ${Math.round(p.matk)} × 위력 ${Math.round(s.power * 100)}% ≈ <b>${Math.round(p.matk * s.power * (D.config.skillBase?.int?.mult ?? 1) * g)}</b><br>${s.barrier}초 동안 직접 피해를 먼저 막아요(독·출혈 같은 지속 피해는 못 막음). 최대 체력의 ${Math.round((D.config.barrierCapPct ?? 0.6) * 100)}%까지 쌓여요.`;
  const base = s.base || (s.type === 'magic' ? 'int' : 'str');
  const mult = D.config.skillBase?.[base]?.mult ?? 1;
  const sa = p.stats, bonus = (v, raw) => (raw > 0 && Math.abs(v / raw - 1) > 0.005 ? ` × 종족 보너스 ${(v / raw).toFixed(2)}` : '');
  const expr = {
    str: [p.atk, `힘 ${Math.round(sa.str)} × ${d.atkPerStr}${bonus(p.atk, sa.str * d.atkPerStr)}`],
    agi: [p.dex, `민첩 ${Math.round(sa.agi)} × ${d.dexPerAgi}${bonus(p.dex, sa.agi * d.dexPerAgi)}`],
    hybrid: [Math.round((p.atk + p.dex) / 2), `(힘 ${Math.round(sa.str)} × ${d.atkPerStr} + 민첩 ${Math.round(sa.agi)} × ${d.dexPerAgi}) ÷ 2`],
    int: [p.matk, `지능 ${Math.round(sa.int)} × ${d.matkPerInt}${bonus(p.matk, sa.int * d.matkPerInt)}`],
  }[base] || [p.atk, `힘 ${Math.round(sa.str)} × ${d.atkPerStr}`];
  const stat = [expr[1], expr[0]];
  const per = Math.round(stat[1] * s.power * mult * g * 10) / 10;
  // 부가 효과(기절·독·출혈), 스킬에 붙은 특성(흡혈·맹독·필중), 명중
  const P = profile(), A = D.config.accuracy;
  const hit = Math.max(A.min, Math.min(A.max ?? 100, (s.acc ?? 100) + (P.acc || 0) - (s.fromArm ? P.armAcc || 0 : 0)));
  const sure = s.bound?.sure;
  const effLines = (s.effects || []).map((e) => e.type === 'stun' ? `기절 ${e.dur}초` : `${DOT_NAME[e.type] || '출혈'} 초당 ${e.dps} · ${e.dur}초`);
  const bl = Object.entries(s.bound || {}).filter(([t]) => t !== 'sure').map(([t, n]) => {
    const T = D.traits[t];
    if (t === 'lifesteal') return `흡혈${n > 1 ? '×' + n : ''}: 준 피해의 ${Math.min(n, T.max || 99) * T.pct}% 회복`;
    if (t === 'venom') return `맹독${n > 1 ? '×' + n : ''}: 초당 (공격력×위력)의 ${T.pct * Math.min(n, T.maxStack || 1)}% · ${T.dur}초 독 부여`;
    if (t === 'bleed') return `출혈${n > 1 ? '×' + n : ''}: 초당 (공격력×위력)의 ${T.pct * Math.min(n, T.maxStack || 1)}% · ${T.dur}초 출혈 부여`;
    if (t === 'stun') return `기절: ${T.dur}초 기절`;
    if (t === 'drench') return `속박${n > 1 ? '×' + n : ''}: 적 충전 속도 -${T.pct}% (${T.dur}초, 맞을수록 중첩 최대 ${T.max}) = 쿨타임이 길어짐`;
    if (t === 'ignite') return `점화${n > 1 ? '×' + n : ''}(마법 전용): 초당 (마법 공격력×위력)의 ${T.pct * Math.min(n, T.maxStack || 1)}% · ${T.dur}초 화상 부여`;
    if (t === 'pierce') return `관통${n > 1 ? '×' + n : ''}: 방어 ${Math.min(n, T.max) * T.pct}% 무시`;
    if (t === 'spellpierce') return `마력 관통(마법 전용)${n > 1 ? '×' + n : ''}: 마방 ${Math.min(n, T.max) * T.pct}% 무시`;
    return `${T.name}${n > 1 ? '×' + n : ''}`;
  });
  const extra = `<br>명중 <b>${sure ? '필중' : Math.round(hit) + '%'}</b>${sure ? ' (명중·회피 판정 없음)' : ` (스킬 ${s.acc ?? 100}% + 민첩 보정 ${Math.round(P.acc || 0)}${s.fromArm && P.armAcc ? ` − 손꼬임 ${P.armAcc}` : ''}, 최대 ${A.max ?? 100}%)`}${s.fromArm && P.armPow ? `<br>손꼬임: 위력 −${Math.round(P.armPow * 100)}% (이미 반영된 값)` : ''}${effLines.length ? `<br>효과: ${effLines.join(', ')}` : ''}${bl.length ? `<br>특성: ${bl.join(' · ')}` : ''}`;
  // 지속 피해(독·출혈·화상) 설명: 맞을 때마다 걸리는 양과 규칙
  const dots = [];
  const addD = (name, dps, dur, tick, n = 1) => dots.push(`${name}${n > 1 ? ` ${n}중첩` : ''} 초당 ${dps} × ${dur}초 = <b>${Math.round(dps * dur * g * 10) / 10}</b> (${tick}초마다 합쳐서 적용)`);
  for (const e of s.effects || []) if (e.type !== 'stun') addD(DOT_NAME[e.type] || '출혈', e.dps, e.dur, D.traits.venom?.tick ?? 2);
  const stk = (k, n) => Math.min(n, D.traits[k].maxStack || 1);
  const dotPs = (k, n) => Math.round(stat[1] * s.power * (D.traits[k].pct / 100) * stk(k, n) * 10) / 10; // 초당 피해 = 공격 능력치 × 위력 × 비율 × 중첩
  if (s.bound?.venom) addD('독', dotPs('venom', s.bound.venom), D.traits.venom.dur, D.traits.venom.tick ?? 2, stk('venom', s.bound.venom));
  if (s.bound?.bleed) addD('출혈', dotPs('bleed', s.bound.bleed), D.traits.bleed.dur, D.traits.bleed.tick ?? 2, stk('bleed', s.bound.bleed));
  if (s.type === 'magic' && s.bound?.ignite) addD('화상', dotPs('ignite', s.bound.ignite), D.traits.ignite.dur, D.traits.ignite.tick ?? 2, stk('ignite', s.bound.ignite));
  const dotNote = dots.length ? `<br><b>지속 피해</b> (맞힐 때마다 한 번 걸림): ${dots.join(' · ')}<br><span class="dim">공격력×위력에 비례해요(치명타는 안 타고, 방어·보호막은 무시해요). 특성이 여러 개 겹치면(예: 맹독 2중첩) 초당 피해가 중첩 수만큼 늘어요(최대 3중첩). 또 같은 종류는 맞힐 때마다 따로 쌓여 최대 ${D.traits.maxDotStacks ?? 5}중첩이고, 가득 차면 남은 시간이 가장 짧은 것의 시간만 갱신돼요. 해독(독)·응혈(출혈)·방염(화상) 저항이 있으면 줄고, 3중첩이면 면역이에요. 시간이 끝날 때 못 채운 마지막 간격의 피해는 사라져요.</span>` : '';
  const hostQ = equippedAll(D, S.body).find((q) => q.uid === s.partUid), bs = hostQ && D.parts[hostQ.id].skill;
  let cmp = '';
  if (bs) {
    const line = (label, a, b, fmt, upGood = true) => { const same = Math.abs(a - b) < 1e-6; const good = upGood ? b > a : b < a; return `<div>${label} ${fmt(a)} → <b class="${same ? 'dim' : good ? 'cmp-up' : 'cmp-down'}">${fmt(b)}</b>${same ? ' (변화 없음)' : ''}</div>`; };
    const stunMul = (s.effects || []).some((e) => e.type === 'stun') || s.bound?.stun ? D.config.stunCdMult ?? 1 : 1;
    const qk = s.type === 'magic' ? 1 + ((P.traits?.quicken || 0) * (D.traits.quicken?.pct || 0)) / 100 : 1; // 주문 가속: 마법 스킬 충전 속도(전투 계산과 같은 식)
    cmp = `<div class="cmpbox"><div class="dim">원래 → 지금 실제(레벨·등급·손상·손꼬임·속도·주문 가속 반영)</div>`
      + line('위력', bs.power * 100, s.power * 100, (v) => `${Math.round(v)}%`)
      + line('쿨타임', bs.cd, (s.cd * stunMul) / ((P.speed || 1) * qk), (v) => `${v.toFixed(1)}초`, false)
      + (sure ? '' : line('명중', bs.acc ?? 100, hit, (v) => `${Math.round(v)}%`))
      + `</div>`;
  }
  return `<b>${s.name}</b>${cmp}<br>${stat[0]} = <b>${stat[1]}</b><br>× 위력 ${Math.round(s.power * 100)}% × ${skBase(s)} 보정 ${mult} × 전체 피해 ${g}<br>= 타당 약 <b>${per}</b>${s.hits > 1 ? ` × ${s.hits}타` : ''}${extra}${dotNote}<br><span class="dim">${s.type === 'magic' ? '마방' : '방어'}${s.pierce ? `의 ${Math.round((1 - s.pierce) * 100)}%만큼(산성: ${Math.round(s.pierce * 100)}% 무시)` : '만큼'} 줄고, 치명타·상태 보정은 별도예요. 쿨타임 ${s.cd}s.</span>`;
}
const critPctOf = (p) => Math.round(Math.min(0.75, D.config.critChance + ((p.traits.keen || 0) * D.traits.keen.pct) / 100) * 100);
// 적 스킬 정보: 종류·위력·쿨타임·명중·부가 효과, 지금 이 적이 주는 대략적인 피해
function enemySkillDesc(u, s) {
  const magic = s.type === 'magic', g = D.config.globalDamageMult, A = D.config.accuracy || {};
  const stat = (s.base || (magic ? 'int' : 'str')) === 'int' ? u.matk : u.atk;
  const per = Math.round(stat * s.power * g * 10) / 10;
  const hit = s.sure ? '필중' : `${Math.round(Math.max(A.min ?? 0, Math.min(A.max ?? 100, (s.acc ?? 100) + (u.acc || 0))))}%`;
  const fx = (s.effects || []).map((e) => (e.type === 'stun' ? '기절: 맞으면 충전 중인 내 스킬 쿨타임이 처음부터' : `${DOT_NAME[e.type] || '출혈'} 초당 ${e.dps} · ${e.dur}초`));
  return `<b>${u.name} · ${s.name}</b><br>${s.barrier ? `보호막 ${s.barrier}초` : magic ? '마법' : '물리'} 위력 ${Math.round(s.power * 100)}%${s.hits > 1 ? ` × ${s.hits}타` : ''}<br>쿨타임 약 ${(s.cd / ((u.speed || 1) * (magic ? 1 + ((u.traits?.quicken || 0) * (D.traits.quicken?.pct || 0)) / 100 : 1))).toFixed(1)}초 · 명중 ${hit}<br>방어 전 피해 약 <b>${per}</b>${s.hits > 1 ? ` × ${s.hits}` : ''}${fx.length ? `<br>${fx.join('<br>')}` : ''}`;
}
function statDesc(k) {
  const d = D.config.derive, C = D.config.defConstant, p = profile();
  const red = (v) => Math.round((1 - C / (C + v)) * 100);
  return ({
    str: `<b>힘</b><br>힘 기반 스킬(내려찍기·참수 등 큰 한 방)의 피해 바탕이에요. 피해 = 힘 × ${d.atkPerStr} × 스킬 위력%.`,
    agi: `<b>민첩</b><br>1당 회피 +${d.evaPerAgi}%(최대 ${d.evaCap}%), 스킬 속도 +${Math.round(d.speedPerAgi * 100)}%. 명중도 결정해요: 민첩이 ${d.accRefAgi}보다 1 높을 때마다 스킬 명중 +${d.accPerAgi}%p(최대 ${D.config.accuracy.max}%까지, 낮으면 감소, 최저 ${D.config.accuracy.min}%). 명중 판정 뒤에 상대 회피 판정을 굴려요(물리·마법 모두, 필중 스킬은 둘 다 건너뜀). 팔이 ${D.config.accuracy.armFree + 1}개 이상이면 손꼬임: 팔 스킬 명중 -${D.config.accuracy.armPenalty}%p(팔 ${D.config.accuracy.armFree + 1}개부터 1개당). 타수마다 명중·회피·치명타를 따로 굴리고, 독·출혈·기절은 한 번만 걸려요.`,
    vit: `<b>건강</b><br>1당 최대 체력 +${d.hpPerVit}, 전투 후 회복 +${(D.config.healPerVit * 100).toFixed(1)}%p(최대 체력 대비).`,
    int: `<b>지능</b><br>마법 스킬 피해의 바탕이에요. 피해 = 지능 × ${d.matkPerInt} × 스킬 위력%.`,
    spi: `<b>정신</b><br>1당 마방 +${d.mdefPerSpi}. 마법 피해를 줄여 줘요.`,
    dur: `<b>내구</b><br>1당 방어 +${d.defPerDur}. 방어는 받는 물리 피해를 줄여요.`,
    crit: `<b>치명타 ${critPctOf(p)}%</b><br>스킬이 치명타가 될 확률이에요. 기본 ${Math.round(D.config.critChance * 100)}% + 예리 특성(중첩당 ${D.traits.keen.pct}%p, 최대 75%). 치명타는 피해 ×${D.config.critMult}.`,
    def: `<b>방어 ${p.def}</b><br>받는 물리 피해 × ${C}/(${C}+방어). 지금 물리 피해 ${red(p.def)}% 감소.`,
    mdef: `<b>마방 ${p.mdef}</b><br>정신 × ${d.mdefPerSpi}. 받는 마법 피해 × ${C}/(${C}+마방). 지금 마법 피해 ${red(p.mdef)}% 감소.`,
    eva: `<b>회피 ${Math.round(p.eva)}% → 실효 ${Math.round(evaEffective(D.config, p.eva))}%</b><br>공격을 통째로 피할 확률. 민첩·소형화·경량·날렵함·날개로 오르고, 비대화로 내려가요. 회피가 높을수록 효율이 줄어서(소프트캡) 올려도 덜 올라요. 표시 최대 ${d.evaCap}%.`,
    speed: `<b>속도 ×${p.speed.toFixed(2)}</b><br>스킬 쿨타임이 차는 속도. ×1.2면 쿨타임이 약 17% 짧아져요. 민첩·날개로 오르고 이동 부위 없음·중량 파츠·비대화로 내려가요.`,
  })[k] || '';
}

function showTextTip(html, e) {
  let tip = $('#tip');
  if (!tip) { tip = document.createElement('div'); tip.id = 'tip'; tip.className = 'tip'; document.body.appendChild(tip); }
  tip.innerHTML = `<div class="pcard">${html}</div>`; tip.dataset.uid = ''; tip.dataset.text = '1'; tip.hidden = false;
  const r = tip.getBoundingClientRect();
  tip.style.left = `${Math.max(8, Math.min(innerWidth - r.width - 8, e.clientX - r.width / 2))}px`;
  tip.style.top = `${Math.max(8, e.clientY + 14 + r.height > innerHeight ? e.clientY - r.height - 14 : e.clientY + 14)}px`;
}
function hideTip() { const tip = $('#tip'); if (tip) tip.hidden = true; }

// ---------- 이벤트 ----------
function bindEvents() {
  document.addEventListener('click', (e) => {
    const t = e.target;
    // 메뉴: 토글 버튼이 아닌 곳을 누르면(메뉴 안 버튼 포함) 닫는다
    if (S.menuOpen && !t.closest('[data-act=menu-toggle]') && !t.closest('.savestat') && !t.closest('[data-act^=bgm-]') && !t.closest('[data-act=share-toggle]')) { S.menuOpen = false; renderHeader(); }
    // 특성 이름을 누르면 설명
    const st = t.closest('[data-stat]');
    const pn = t.closest('[data-pen]');
    if (pn) { e.stopPropagation(); e.preventDefault(); const it = penaltyList(profile()).find((x) => x.k === pn.dataset.pen); if (it) showTextTip(`<b>${it.name}</b><br>${it.d}`, e); return; }
    if (st) { e.stopPropagation(); e.preventDefault(); showTextTip(statDesc(st.dataset.stat), e); return; }
    const esk = t.closest('[data-eskill]');
    if (esk && S.battle) { e.stopPropagation(); e.preventDefault(); const [ei, ej] = esk.dataset.eskill.split(':').map(Number), eu = S.battle.enemies[ei], es = eu?.skills[ej]; if (es) showTextTip(enemySkillDesc(eu, es), e); return; }
    const ski = t.closest('[data-skill]');
    if (ski) { e.stopPropagation(); e.preventDefault(); const sk = profile().skills[+ski.dataset.skill]; if (sk) showTextTip(skillDesc(sk), e); return; }
    const na = t.closest('[data-nature]');
    if (na) { e.stopPropagation(); e.preventDefault(); showTextTip(natureTip(na.dataset.nature), e); return; }
    const rc = t.closest('[data-race]');
    if (rc) { e.stopPropagation(); e.preventDefault(); const r = rc.dataset.race, tiers = profile().raceBonus.filter((b) => b.race === r); showTextTip(`<b>${RACE_NAMES[r]}</b> (작동 중 ${profile().races[r]}개)<br>${tiers.map((b) => `${b.on ? '✔' : '○'} ${b.at}개 이상: ${b.text}`).join('<br>')}`, e); return; }
    const tr = t.closest('[data-trait]');
    if (tr) { e.stopPropagation(); e.preventDefault(); const tk = tr.dataset.trait, hosts = traitHosts(tk); showTextTip(`<b>${D.traits[tk].name}</b><br>${traitDesc(tk)}${hosts ? `<br><span class="dim">작동 파츠: ${hosts}</span>` : ''}`, e); return; }
    if (!t.closest('#tip')) { const tip = $('#tip'); if (tip?.dataset.text) hideTip(); }
    if (t.id === 'rpt') { t.hidden = true; return; }
    const actEl = t.closest('[data-act]');
    const act = actEl?.dataset.act;
    if (act) {
      ({
        restart: () => { if (S.phase === 'gameover' || S.phase === 'victory' || confirmRestart()) showRacePicker(true); },
        tuning: () => { const p = $('#tuning'); p.hidden = !p.hidden; if (!p.hidden) renderTuning(); },
        'tuning-reset': () => { store(null); D.config = structuredClone(D.defaultConfig); delete D.config._comment; renderTuning(); render(); },
        'tuning-copy': () => {
          Promise.resolve(navigator.clipboard?.writeText(JSON.stringify(D.config, null, 2)))
            .then(() => toast('config JSON을 복사했어요'), () => toast('복사가 막혀 있어요'));
        },
        'toggle-body': () => { if (isNarrow() && S.phase === 'reward' && !S.tutRun) { S.focus = S.focus ? null : 'body'; focusJump = S.focus ? true : 'top'; render(); return; } S.bodyOpen = !S.bodyOpen; render(); },
        'next-floor': nextFloor,
        rotate: rotateHeld, flip: flipHeld, swap: () => { if (S.held && isOrgan(D, S.held) && hoverSock) { const hs = hoverSock; socketTap('body', hs.uid, hs.i); } else if (hover) cellClick(hover.g, hover.x, hover.y); }, stash: stashHeld, trash: trashOrCancel, confirm: confirmReward,
        suture: doSuture,
        sac: () => doSacrifice(Number(actEl.dataset.uid)),
        'sac-hold': () => sacHold(Number(actEl.dataset.uid)),
        repair: () => repairPart(Number(actEl.dataset.uid)),
        report: () => openReport(),
        'report-close': () => { const el = $('#rpt'); if (el) el.hidden = true; },
        'event-leave': leaveEvent,
        reroll: rerollRewards,
        levelup: () => { if (S.held) { toast('손에 든 파츠를 먼저 놓으세요'); return; } if (!looseGuard()) return; S.levelPick = true; render(); },
        'level-cancel': () => levelFinish(),
        flesh: () => { if (S.held) { toast('손에 든 파츠를 먼저 놓으세요'); return; } if (S.flesh > 0) { S.unlockMode = 'multi'; render(); } },
        'flesh-done': () => { S.unlockMode = false; render(); },
        'flesh-up': () => { if (S.held) { toast('손에 든 파츠를 먼저 놓으세요'); return; } if (S.flesh < fleshUpCost(1)) { toast(`살점이 모자라요(가장 싼 강화가 ${fleshUpCost(1)}개)`); return; } S.unlockMode = false; S.fleshUp = !S.fleshUp; render(); },
        'flesh-up-done': () => { S.fleshUp = false; render(); },
        'altar-flesh': () => { if (busy() || !looseGuard() || !fleshGate()) return; S.flesh += D.config.altarFlesh ?? 2; fleshEv(D.config.altarFlesh ?? 2, 'altar'); ev('a', 'fl'); toast(`살점 ${D.config.altarFlesh ?? 2}개를 얻었어요`); commitLoose(); nextStep(); },
        pause: () => { S.paused = !S.paused; renderStageControls(); },
        'tut-next': nextTutStep,
        'title-start': () => {
          if (readSave() && !(title.armed && Date.now() - title.armed < 5000)) { title.armed = Date.now(); const b = document.querySelector('[data-act=title-start]'); if (b) b.textContent = '저장이 지워져요. 한 번 더'; return; }
          startRace = titleTab === 'test' ? (document.getElementById('start-race')?.value || 'human') : 'human';
          if (titleTab === 'test' && startRace !== 'human') { clearSave(); lastSaved = ''; saveOn = true; document.getElementById('title')?.remove(); curRace = 'human'; newRun(); S.body = createRaceBody(D, startRace); S.race = null; S.startRace = startRace; render(); return; }
          if (titleTab === 'test') { clearSave(); lastSaved = ''; saveOn = true; document.getElementById('title')?.remove(); curRace = 'human'; if (tutState().skip) newRun(); else startGuide(); S.race = null; return; }
          showRacePicker();
        },
        'race-pick': () => pickStartRace(actEl.dataset.startrace),
        'race-cancel': () => { document.getElementById('racepick')?.remove(); },
        'sim-run': simRun,
        'bot-run': botSim,
        'title-tab': () => {
          titleTab = actEl.dataset.tab === 'test' ? 'test' : 'normal';
          document.querySelectorAll('#title .title-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === titleTab));
          document.querySelectorAll('#title .tab-normal').forEach((e) => { e.hidden = titleTab !== 'normal'; });
          document.querySelectorAll('#title .tab-test').forEach((e) => { e.hidden = titleTab !== 'test'; });
        },
        'title-continue': () => { const d = readSave(); document.getElementById('title')?.remove(); if (d) applySave(d); else newRun(); },
        'code-import': () => showCodeBox('import'),
        'view-toggle': () => { if (S.held && !S.view) { toast('손에 든 파츠를 먼저 놓으세요'); return; } S.view = !S.view; renderBody(); },
        'tut-replay': () => { const t = tutState(); t.skip = false; saveTut(t); document.getElementById('title')?.remove(); const keep = curRace; curRace = 'human'; startGuide(); S.race = 'human'; curRace = keep; tut.replay = true; }, // 저장은 건드리지 않고, 끝나면 시작 화면으로 돌아간다
        'meta-open': showMetaBox,
        'dex-open': () => { S.menuOpen = false; renderHeader(); showDex(); },
        'dex-tab': () => { S.dexTab = actEl.dataset.tab; const b = document.querySelector('#codebox .dex'); if (b) { const top = b.scrollTop; b.innerHTML = dexHtml(); b.scrollTop = top; } },
        'dex-close': () => document.getElementById('codebox')?.remove(),
        'unlock-race': () => unlockRace(actEl.dataset.race),
        'test-points': () => { meta.points += 50; saveMeta(); refreshUnlockBox(); },
        'to-title': () => {
          if (S.phase === 'battle') { toast('전투 중에는 시작 화면으로 갈 수 없어요'); return; }
          if (S.held) { toast('손에 든 파츠를 먼저 놓으세요'); return; }
          autoSave(); showTitle();
        },
        'menu-toggle': () => { S.menuOpen = !S.menuOpen; renderHeader(); },
        'bgm-toggle': bgmBtn, 'bgm-down': () => bgmStep(-0.1), 'bgm-up': () => bgmStep(0.1), 'send-run': sendRun, 'share-off2': () => setShareOn(false), 'share-on2': () => setShareOn(true), 'runs-copy': copyRuns, 'runs-clear': clearRuns,
        'reward-back': () => { if (S.rewardOut) revertReward(); },
        'stats-toggle': () => { S.statsOpen = !S.statsOpen; renderBody(); },
        'race-more': () => { S.raceOpen = !S.raceOpen; renderBody(); },
        'unlock-flesh': unlockFleshCarry,
        'vault-add': () => addVaultCell(Number(actEl.dataset.x), Number(actEl.dataset.y)),
        'unlock-close': () => { document.getElementById('codebox')?.remove(); if (document.getElementById('title')) { document.getElementById('title').remove(); showTitle(); } },
        savecode: () => showCodeBox('export'),
        savenow: manualSave,
        'code-close': () => document.getElementById('codebox')?.remove(),
        'code-ok': () => {
          const ta = document.getElementById('codetext');
          if (ta.readOnly) { ta.select(); try { navigator.clipboard?.writeText(ta.value); } catch { /* 수동 복사 */ } document.execCommand?.('copy'); toast('복사했어요'); return; }
          const d = parseSave(fromCode(ta.value));
          if (!d) { toast('저장 코드가 올바르지 않거나 이 버전과 맞지 않아요'); return; }
          document.getElementById('codebox')?.remove(); document.getElementById('title')?.remove(); applySave(d);
        },
        'title-skip': () => { const st = tutState(); st.skip = !st.skip; saveTut(st); const b = document.querySelector('[data-act=title-skip]'); if (b) b.textContent = `${st.skip ? '☑' : '☐'} 튜토리얼 생략`; },
        'tut-close': endTutorial,
      })[act]?.();
      return;
    }
    const wrap = t.closest('.gridwrap');
    if (wrap) { gridTap(e, wrap); return; }
    const vi = t.closest('[data-vitem]');
    if (vi) { vaultTap(Number(vi.dataset.vitem)); return; }
    const vs = t.closest('[data-vault]');
    if (vs) { vaultTap(); return; }
    const door = t.closest('[data-door]');
    if (door && !door.disabled) { if (!headGuard()) return; startBattle(S.doors[Number(door.dataset.door)]); return; }
    const reward = t.closest('[data-reward]');
    if (reward && !reward.disabled) { takeReward(Number(reward.dataset.reward)); return; }
    const sp = t.closest('[data-speed]');
    if (sp) { D.config.battleSpeed = Number(sp.dataset.speed); store(D.config); renderStageControls(); return; }
    if (S.phase === 'battle') {
      const tgt = t.closest('[data-target]');
      if (tgt && tgt.dataset.target !== '') { S.battle.target = Number(tgt.dataset.target); return; }
      const sk = t.closest('[data-skill]');
      if (sk && sk.dataset.skill !== '' && !t.closest('label')) S.battle.fireManual(Number(sk.dataset.skill));
    }
  });

  document.addEventListener('change', (e) => { if (e.target.id === 'sim-fl') { const f = document.getElementById('sim-fi'); if (f) f.value = (Number(e.target.value) - 1) * 15; } if (e.target.id === 'start-race') startRace = e.target.value; });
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

  // PC 드래그 앤 드롭(마우스 전용): 몸의 파츠·소켓의 장기·전리품 카드를 끌어서 칸·소켓에 놓는다.
  // 끌기 시작 = 기존의 '집기'와 같고, 이후 칸 위 미리보기(비교창·초록 칸)는 마우스 이동 처리가 그대로 갱신한다.
  // 놓는 순간 = 그 자리를 클릭한 것과 같다. 놓을 수 없는 곳이면 원래 자리(전리품은 카드)로 돌아간다. R·F 회전·반전, Esc 취소.
  let drag = null; // { e, kind, x, y, active, origin }
  let dragEndAt = 0;
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || S.held || S.unlockMode || S.levelPick || S.phase === 'battle' || e.target.closest('#tut, #tip, button:not([data-reward])')) return;
    let kind = null, origin = null;
    const sock = e.target.closest('[data-sock]');
    const rw = e.target.closest('[data-reward]');
    const part = e.target.closest('.gridwrap .part[data-uid]');
    if (sock) {
      const [u, i] = sock.dataset.sock.split(':').map(Number);
      const host = S.body.parts.find((p) => p.uid === u);
      if (host?.organs[i]) { kind = 'sock'; origin = { u, i }; }
    } else if (rw && !rw.disabled) kind = 'reward';
    else if (part) kind = 'part';
    if (kind) drag = { e, kind, x: e.clientX, y: e.clientY, active: false, origin };
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (!drag || drag.active || e.pointerType !== 'mouse') return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    const d = drag, de = d.e;
    d.active = true;
    hideTip();
    if (d.kind === 'reward') takeReward(Number(de.target.closest('[data-reward]').dataset.reward));
    else gridTap(de, de.target.closest('.gridwrap'));
    if (!S.held) { drag = null; return; } // 집지 못했다
    document.body.classList.add('dragging');
    lastPointer = 'mouse';
    hover = null; renderBody(); renderHeldBar();
  }, true);
  const returnHeld = (d) => {
    const h = S.held; if (!h) return;
    if (S.rewardOut?.uid === h.uid) { revertReward(); return; }
    if (d?.kind === 'sock' && d.origin) { const host = S.body.parts.find((p) => p.uid === d.origin.u); if (host) { socketInsert(host, d.origin.i); if (!S.held) return; } }
    const hf = S.heldFrom;
    if (hf && hf.uid === h.uid) {
      h.rot = hf.rot; S.rotLock = null;
      const plan = planDrop('body', hf.x, hf.y);
      if (plan?.type === 'place') { placeAt('body', h, plan.fit); S.held = null; hover = null; render(); return; }
    }
    stashHeld();
  };
  const endDrag = (e, cancel) => {
    const d = drag; drag = null;
    if (!d || !d.active) return;
    document.body.classList.remove('dragging');
    dragEndAt = Date.now();
    if (!S.held) return;
    if (!cancel) {
      const t = document.elementFromPoint(e.clientX, e.clientY);
      if (t?.closest('[data-act=trash]')) { trashOrCancel(); return; }
      if (t?.closest('[data-vault]')) { vaultTap(); if (!S.held) return; }
      const wrap = t?.closest('.gridwrap');
      if (wrap) {
        const held = S.held;
        gridTap({ target: t, clientX: e.clientX, clientY: e.clientY }, wrap);
        if (!S.held || S.held !== held) return; // 놓였다
        toast('놓을 수 없는 곳이라 원래 자리로 돌아가요');
      }
    }
    returnHeld(d);
  };
  document.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') endDrag(e, false); }, true);
  document.addEventListener('pointercancel', (e) => endDrag(e, true), true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && drag?.active) endDrag(e, true); });
  document.addEventListener('click', (e) => { if (Date.now() - dragEndAt < 400) { e.stopPropagation(); e.preventDefault(); dragEndAt = 0; } }, true);

  // 길게 누르기(터치·펜): 파츠·장기·보상 카드의 능력치 카드를 띄운다. 길게 누른 뒤의 탭은 집기로 처리하지 않는다.
  let lp = null, lpFired = 0;
  const lpTarget = (t) => t.closest('[data-sock]') || t.closest('.part[data-uid]');
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    const el = lpTarget(e.target);
    if (!el) { if (!e.target.closest('#tip')) hideTip(); return; }
    const x = e.clientX, y = e.clientY;
    clearTimeout(lp?.timer);
    lp = { x, y, timer: setTimeout(() => {
      let uid = null;
      if (el.dataset.sock) { const [u, i] = el.dataset.sock.split(':').map(Number); uid = S.body.parts.find((p) => p.uid === u)?.organs[i]?.uid ?? u; }
      else uid = Number(el.dataset.uid);
      showTip(uid, { clientX: x, clientY: y });
      lpFired = Date.now();
      navigator.vibrate?.(15);
    }, 450) };
  }, true);
  const lpCancel = (e) => { if (lp && (e.type !== 'pointermove' || Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10)) { clearTimeout(lp.timer); lp = null; } };
  document.addEventListener('pointermove', lpCancel, true);
  document.addEventListener('pointerup', lpCancel, true);
  document.addEventListener('pointercancel', lpCancel, true);
  document.addEventListener('contextmenu', (e) => { if (lpTarget(e.target)) e.preventDefault(); });
  document.addEventListener('click', (e) => { if (Date.now() - lpFired < 700) { e.stopPropagation(); e.preventDefault(); lpFired = 0; } }, true);
  window.addEventListener('resize', () => {
    const before = CELL; fitCell();
    if (CELL !== before && S.phase !== 'battle') renderBody();
  });

  document.addEventListener('mousemove', (e) => {
    if (lastPointer !== 'mouse') return;
    const sock = e.target.closest('[data-sock]');
    const part = e.target.closest('.part[data-uid]');
    const so = sock && S.body.parts.find((p) => p.uid === Number(sock.dataset.sock.split(':')[0]))?.organs[Number(sock.dataset.sock.split(':')[1])];
    if (so) showTip(so.uid, e);
    else if (part) showTip(Number(part.dataset.uid), e);
    else if (!$('#tip')?.dataset.text) hideTip();
    if (!S.held) return;
    if (isOrgan(D, S.held)) {
      const sk = sock ? sock.dataset.sock.split(':').map(Number) : null;
      if ((sk && (!hoverSock || hoverSock.uid !== sk[0] || hoverSock.i !== sk[1])) || (!sk && hoverSock)) { hoverSock = sk ? { uid: sk[0], i: sk[1] } : null; renderHeldBar(); }
    }
    const wrap = e.target.closest('.gridwrap');
    const pos = wrap ? gridPos(e, wrap) : null;
    if (pos && (!hover || hover.g !== pos.g || hover.x !== pos.x || hover.y !== pos.y)) { hover = pos; renderBody(); renderHeldBar(); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'r' || e.key === 'R') rotateHeld();
    if (e.key === 'f' || e.key === 'F') flipHeld();
    if (e.key === 'Escape') { if (S.held) stashHeld(); else if (S.levelPick) levelFinish(); }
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
    // 파츠 그림을 도트로 굽는다(실패하면 벡터 그림 그대로)
    globalThis.__chimeraSend = (r) => autoSend(r); // 디버그: 기록 전송 확인용
    globalThis.__chimeraGoto = (n) => { S.step = n; prepareStep(); render(); }; // 디버그: 지정 단계로 이동
    globalThis.__chimeraArt = { D, artSvg, partShape }; // 디버그·그림 확인용
    const css = getComputedStyle(document.documentElement);
    try { await bakePixelArt(D, (race) => css.getPropertyValue(`--${race}`).trim() || '#999'); } catch { /* 벡터로 */ }
  } catch (err) {
    $('#stage').innerHTML = `<div class="end"><h2>데이터를 불러오지 못했어요</h2>
      <p>${err.message}</p><p class="dim">index.html을 파일로 바로 열면 브라우저가 JSON 읽기를 막아요. README의 실행 방법(로컬 서버 또는 GitHub Pages)을 참고하세요.</p></div>`;
    return;
  }
  fitCell();
  bindEvents();
  meta = loadMetaLocal() || emptyMeta();
  globalThis.__chimeraMeta = { get meta() { return meta; }, rotVault, grant, vaultFits };
  newRun();
  if (!location.search.includes('notitle')) { showTitle(); initStore(); }
})();

// 12/11 밸런스·규칙 정리 패스. genraces가 데이터를 다시 만들어도 같은 결과가 나오도록 멱등으로 짠다(genraces 끝에서 호출, 단독 실행도 가능).
// 하는 일: 층 구조(11전투+보스)·살점 규칙·층별 랭크표·보스 보정·기절 정리·재생=내장 전용·특성 분산·스켈레톤 수정·언데드·파츠 손상/등급 위력 설정.
import fs from 'node:fs';
import { applyRedesign } from './redesign.mjs';
const J = (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const W = (f, o) => fs.writeFileSync(new URL('../data/' + f, import.meta.url), JSON.stringify(o, null, 2) + '\n');
const SKILL_TRAITS = new Set(['lifesteal', 'venom', 'bleed', 'stun', 'sure', 'pierce', 'spellpierce', 'ignite', 'drench']);
const EXEMPT = { dragon: ['fireproof'], wyvern: ['fireproof'], sahagin: ['coldblood'] }; // 종족 전체에 붙는 특성은 한도에서 뺀다
const STUN_DROP_RACES = new Set(['insect', 'harpy', 'lizard', 'naga', 'mycoid', 'slime', 'gnoll', 'merfolk', 'abomination', 'shoggoth', 'arachne', 'behemoth', 'leviathan', 'kraken', 'asura', 'illithid', 'titan', 'lich']);
const TRAIT_CAP = 2;

export function tuneAll() {
  const parts = J('parts.json'), en = J('enemies.json'), cfg = J('config.json'), tr = J('traits.json'), env = J('environments.json');
  for (const k of Object.keys(parts)) if (k.startsWith('sp_')) delete parts[k]; // 12/24 새로 만든 특수 파츠는 매번 새로 만든다(다른 블록이 종족 파츠를 훑을 때 섞이지 않게)
  for (const d of Object.values(parts)) if (Array.isArray(d.traits)) d.traits = d.traits.filter((t) => t !== 'counter'); // 12/24 반격은 맨 끝에서만 붙인다(앞쪽 블록이 종족 안에서 특성을 퍼뜨리는 것을 막기 위해 저장값에서 먼저 뺀다)
  const log = [];

  // ---- 설정 ----
  cfg.floor.steps = [...Array(10).fill('fight'), 'boss']; // 한 층 = 전투 10회 + 보스(마지막) = 11칸
  cfg.floorClearFlesh = 0; // 층 돌파 살점 없음
  cfg.altarFlesh = 1;
  cfg.skipFleshChanceByFloor = [0.4, 0.35, 0.28, 0.2, 0.16, 0.12, 0.1, 0.08, 0.08]; cfg.normalWinFleshByFloor = [0.2, 0.18, 0.12, 0.08, 0.04, 0, 0, 0, 0]; cfg.fleshDecayMin = 0.4; cfg.fleshFloorMult = [1.35, 1.3, 1.25, 0.85, 0.85, 0.85, 0.9, 0.9, 0.9]; // 층별 배수(1~3층 상향, 4층부터 하향): 모든 살점 확률에 곱한다(한 곳 조정) // 보상을 안 고를 때 살점 확률(층별)
  cfg.grades.floorRankWeights.rows[7] = [0.5, 1, 14, 45, 39.5]; // 8층: B 미만은 거의 안 나온다
  cfg.grades.floorRankWeights.rows[8] = [0, 0.5, 9, 45, 45.5]; // 9층
  cfg.enemyMinHit = [0, 0, 0, 0, 0, 0, 0, 0, 0]; // (시험값 [0.05,0.045,0.04,...]는 너무 세서 꺼 둠) // 적 최소 타격(내 최대 체력 비율×스킬 위력, 층별). 전역 피해 보정 때문에 초반 적 피해가 1로 뭉개지는 것을 막음
  // 12/11 피해·체력 단위 확대: 전역 피해 보정 0.35를 1로 두고 체력 쪽을 ×(1/0.35)로 키워 비율은 같게 유지(반올림에 초반 피해가 1로 뭉개지는 문제 해소)
  cfg.globalDamageMult = 1; cfg.derive.hpBase = 100; cfg.derive.hpPerVit = 15; cfg.derive.enemyHpPerVit = 28.6;
  // 12/12 저층 고등급·고랭크 줄이기(사용자: 1층에 바실리스크·고등급이 너무 자주 나옴). B랭크는 1층에서 '가끔 억까' 수준(문 0.3%)
  { const w = cfg.grades.floorWeights; w[0] = [84, 15, 1, 0]; w[1] = [62, 28, 9, 1]; w[2] = [46, 32, 17, 5]; w[3] = [34, 32, 23, 11];
    const r = cfg.grades.floorRankWeights.rows; r[0] = [96.7, 3, 0.3, 0, 0]; r[1] = [82, 16, 2, 0, 0]; r[2] = [64, 30, 6, 0, 0]; r[3] = [46, 38, 14, 2, 0]; }
  cfg.fleshDecay = 0.95; cfg.winFleshChance = { elite: 0.22, chief: 0.38, transcend: 0.55 }; // 살점: 얻은 수가 늘수록 확률 ×0.95^얻은수, 정예 이상 승리 시 보상과 별개로 확률 지급
  cfg.stunCdMult = 1.3; // 기절이 붙은 스킬의 쿨타임 배수
  cfg.gradeSkillPow = { normal: 1, elite: 1.08, chief: 1.16, transcend: 1.25 }; // 파츠 등급별 스킬 위력 배수
  cfg.levelFlatBonus = 0.5;
  cfg.sacrifice.fixedFlesh = 1; // 제단: 요구한 크기의 파츠를 바치면 살점 1개

  // ---- 특성 ----
  tr.regen = { ...tr.regen, desc: '2초당 최대 체력의 {pct}% 회복 (중첩당, 내장 전용)', pct: 1 };
  tr.scout = { name: '정찰', desc: '갈림길에서 적의 종족과 등급을 미리 본다. 2중첩: 적의 특성도 본다' };
  tr.lucky = { name: '행운', desc: '전리품에서 정예 이상 등급 파츠가 나올 가중치 +{pct}%, 파츠가 고품질(+1)로 나올 확률 +{qpct}%p (중첩당, 최대 3)', pct: 40, qpct: 10 };
  tr.preempt = { name: '선제', desc: '전투가 시작되면 무작위 스킬 1개가 쿨타임 없이 즉시 발동 (중첩당 1개, 최대 3)' };
  // 12/14 사용자 결정: 독·출혈·점화 피해를 능력치 고정값(초당 2·2·3)이 아니라 그 스킬의 (공격 능력치 × 위력) 비율로. 중첩당 같은 양 추가
  for (const [k, pct, nm, what] of [['venom', 20, '맹독', '독을'], ['bleed', 20, '출혈', '출혈을'], ['ignite', 20, '점화', '화상을']]) {
    delete tr[k].dps; tr[k].pct = pct;
    tr[k].desc = `${k === 'ignite' ? '[마법 전용] ' : ''}이 파츠(와 소켓 장기)의 ${k === 'ignite' ? '마법 ' : ''}스킬이 ${what} 부여: 초당 피해 = 그 스킬의 (${k === 'ignite' ? '마법 공격력' : '공격 능력치'} × 위력) × {pct}%, {dur}초, {tick}초마다 모아서 적용. 중첩당 초당 피해 +같은 양, 최대 {maxStack}중첩`;
  }
  tr.hardened.pct = 10; // 12/13 도감 댓글 요청: 중첩당 -5% → -10%, 대신 경질화 파츠를 38→19개로 줄임(아래 REMOVE_H). 적 유닛은 모두 1중첩이라 적도 -5%→-10%
  tr.stun.desc = '이 파츠(와 소켓 장기)의 스킬이 맞힌 적의 스킬 충전을 처음부터 다시 시작시킴 (적은 멈추지 않음, 쿨타임이 길다)';
  tr.steadfast = { ...tr.steadfast, desc: '기절(쿨타임 초기화)을 막을 확률 {pct}% (중첩당, 3중첩이면 면역)' };
  delete tr.undead; // 언데드 트레잇 삭제(12/12): 독·출혈 내성은 스켈레톤 종족 보너스(파츠 수)로
  delete tr.stun.dur;

  // ---- 파츠 ----
  const byRace = {};
  for (const [id, d] of Object.entries(parts)) { if (d && typeof d === 'object' && d.slot) (byRace[d.race || '?'] ||= []).push(id); }
  // 스켈레톤 몸통에도 언데드
  // (스켈레톤 몸통 언데드 부여는 삭제)
  // 재생은 내장에만
  for (const [race, ids] of Object.entries(byRace)) {
    const organs = ids.filter((i) => parts[i].slot === 'organ');
    for (const id of ids) {
      const d = parts[id];
      if (d.slot === 'organ' || !(d.traits || []).includes('regen')) continue;
      d.traits = d.traits.filter((t) => t !== 'regen');
      const tgt = organs.filter((o) => !parts[o].traits.includes('regen')).sort((a, b) => parts[a].traits.length - parts[b].traits.length)[0];
      if (tgt) { parts[tgt].traits.push('regen'); log.push(`regen ${id} -> ${tgt}`); } else log.push(`regen ${id} 제거(내장 없음)`);
    }
  }
  // 특성 분산: 파츠당 최대 TRAIT_CAP개(종족 공통 특성 제외). 넘친 것은 같은 종족의 여유 있는 파츠로.
  const ex = (race, t) => (EXEMPT[race] || []).includes(t);
  const cnt = (d, race) => (d.traits || []).filter((t) => !ex(race, t)).length;
  const okTarget = (d, t) => (SKILL_TRAITS.has(t) ? !!d.skill || (d.slot === 'organ' && ['head', 'arm'].includes(d.socket)) : t === 'regen' ? d.slot === 'organ' : true);
  const prefer = { arm: 0, head: 1, organ: 2, torso: 3, leg: 4, wing: 5, tail: 6 };
  for (const [race, ids] of Object.entries(byRace)) {
    for (const id of ids) {
      const d = parts[id];
      let keep = [], extras = [];
      const ordered = [...(d.traits || [])].sort((a, b) => (SKILL_TRAITS.has(b) ? 1 : 0) - (SKILL_TRAITS.has(a) ? 1 : 0)); // 스킬 귀속 특성을 먼저 남기고 나머지를 옮긴다
      for (const t of ordered) { if (ex(race, t) || keep.filter((x) => !ex(race, x)).length < TRAIT_CAP) keep.push(t); else extras.push(t); }
      if (!extras.length) continue;
      const left = [];
      for (const t of extras) {
        const cand = ids.filter((o) => o !== id && (parts[o].slot !== 'torso' || !SKILL_TRAITS.has(t)))
          .filter((o) => cnt(parts[o], race) < TRAIT_CAP && okTarget(parts[o], t) && !(parts[o].traits || []).includes(t));
        cand.sort((a, b) => cnt(parts[a], race) - cnt(parts[b], race) || (prefer[parts[a].slot] ?? 9) - (prefer[parts[b].slot] ?? 9));
        if (cand[0]) { (parts[cand[0]].traits ||= []).push(t); log.push(`${t}: ${id} -> ${cand[0]}`); } else left.push(t);
      }
      d.traits = [...keep, ...left];
    }
  }

  // ---- 적 ----
  for (const [uid, u] of Object.entries(en.units)) {
    if (!u || typeof u !== 'object') continue;
    if (u.race === 'skeleton' && u.drops) u.drops = u.drops.filter((x) => x !== 'lich_brain'); // 스켈레톤이 리치 뇌를 떨어뜨리던 버그
    const drop = STUN_DROP_RACES.has(u.race) || u.grade === 'normal'; // 기절 적 줄이기: 일부 종족 전부 + 일반 등급
    for (const s of u.skills || []) {
      if (s.effects && drop) { const n = s.effects.length; s.effects = s.effects.filter((e) => e.type !== 'stun'); if (s.effects.length !== n) log.push(`stun 제거 ${uid}/${s.name}`); if (!s.effects.length) delete s.effects; }
    }
  }
  // ---- 12/12 환경별 종족 출현: 환경마다 어울리는 종족 몇 개에 배수(raceWeights). 랭크별 층 가중치가 먼저 걸리므로 높은 랭크 종족은 낮은 층에서 여전히 드물다 ----
  const ENV_RACES = { // 환경별 후보 종족과 배수. 목록에 없는 종족은 그 환경에서 나오지 않는다(52종 모두 어딘가엔 속해야 함)
    cramped: { goblin: 6, kobold: 5, ratman: 5, insect: 3, troll: 2, arachne: 2, hydra: 1, dragon: 1 },
    mud: { orc: 6, sahagin: 3, lizard: 2, ogre: 4, slime: 3, troll: 3, shoggoth: 2, behemoth: 2, hydra: 2, titan: 1 },
    plague: { skeleton: 6, ghoul: 5, ratman: 3, mycoid: 2, abomination: 3, specter: 3, shoggoth: 2, vampire: 2, lich: 2 },
    nest: { insect: 6, scorpion: 4, arachne: 5, ratman: 2, mycoid: 1 },
    cliff: { harpy: 6, pixie: 2, wyvern: 4, griffin: 4, phoenix: 2 },
    swamp: { lizard: 6, sahagin: 4, merfolk: 3, naga: 3, slime: 2, hydra: 3, leviathan: 1 },
    bloody: { gnoll: 4, orc: 2, goblin: 1, minotaur: 3, vampire: 5, asura: 3 },
    dark: { imp: 2, ratman: 2, beholder: 5, specter: 4, shoggoth: 3, illithid: 4, vampire: 2, lich: 1 },
    moonforest: { wolf: 6, gnoll: 2, dryad: 2, pixie: 2, treant: 2, fenrir: 4, vampire: 1 },
    quarry: { kobold: 3, goblin: 2, golem: 6, gargoyle: 3, troll: 1, titan: 2 },
    wasteland: { gnoll: 3, harpy: 2, wolf: 1, scorpion: 3, wyvern: 2, manticore: 6, basilisk: 3, cyclops: 1, behemoth: 2 },
    volcano: { imp: 6, kobold: 2, wyvern: 1, ifrit: 5, phoenix: 3, dragon: 3 },
    oldgrove: { dryad: 6, pixie: 4, wolf: 2, treant: 5, griffin: 1, worldtree: 3 },
    sunkentemple: { naga: 6, merfolk: 4, sahagin: 3, lizard: 1, kraken: 3, leviathan: 3 },
    crypt: { ghoul: 6, skeleton: 3, ratman: 1, specter: 2, abomination: 1, vampire: 3, lich: 3 },
    bridge: { troll: 6, ogre: 2, gnoll: 2, goblin: 2 },
    cathedral: { skeleton: 2, imp: 1, gargoyle: 6, succubus: 3, specter: 3, vampire: 3 },
    sporecave: { mycoid: 6, ratman: 1, abomination: 3, insect: 2, slime: 1, shoggoth: 3 },
    giantsteps: { orc: 2, ogre: 3, cyclops: 6, behemoth: 3, titan: 3 },
    labyrinth: { skeleton: 2, ghoul: 1, minotaur: 6, cockatrice: 3, basilisk: 3, hydra: 2 },
    ogrecamp: { orc: 3, gnoll: 3, goblin: 2, ogre: 6, troll: 1 },
    slimepit: { mycoid: 2, ratman: 1, slime: 6, abomination: 3, shoggoth: 3 },
  };
  const ENV_COLOR = { cramped: '#c9a27a', mud: '#8a6b3e', plague: '#9acd32', nest: '#e8e8f0', cliff: '#8fb4d9', swamp: '#4f9a6a', bloody: '#d62839', dark: '#9b7bd6', moonforest: '#7fd3e8', quarry: '#b0b0b8', wasteland: '#e0703a', volcano: '#ff9d1f', oldgrove: '#3fae4a', sunkentemple: '#2fb5b0', crypt: '#cbbf9a', bridge: '#b8793f', cathedral: '#f2d46a', sporecave: '#d46ac2', giantsteps: '#7a8bd8', labyrinth: '#e8c040', ogrecamp: '#e0584f', slimepit: '#6be08a' };
  for (const [id, c] of Object.entries(ENV_COLOR)) if (env[id]) { env[id].color = c; env[id].icon = id; } // icon: art.js ENV_ICONS의 코드 SVG 키(나중에 PNG로 교체 가능)
  cfg.grades.envMinRankMass = 10; // 층의 랭크 가중치에서 환경 후보 종족이 최소 이 %를 차지해야 그 층에 그 환경이 나온다
  for (const [id, w] of Object.entries(ENV_RACES)) if (env[id]) { env[id].raceWeights = w; delete env[id].raceBias; delete env[id].bias; }
  { const all = new Set(Object.values(ENV_RACES).flatMap((w) => Object.keys(w))); const miss = Object.keys(en.races).filter((r) => !all.has(r)); if (miss.length) log.push('환경에 배정 안 된 종족: ' + miss.join(',')); }
  // 광란: 주는 '직접' 피해만 +20%(지속 피해·보호막 제외), 회피 -10, 시전하려는 순간 확률로 시전 실패(그 스킬 쿨타임 다시)
  Object.assign(tr.frenzy, { desc: '주는 직접 피해 +{pct}% (중첩당, 독·화상 같은 지속 피해와 보호막은 제외), 회피 -{evaLoss}. 스킬을 시전하려는 순간 {resetPct}% 확률(중첩당, 최대 {resetMax}%)로 시전에 실패하고 그 스킬의 쿨타임이 처음부터 다시 돎', resetPct: 15, resetMax: 60 });
  // ---- 12/12 리치 심장 → 라이프 베슬(핵심), 파츠 손상 규칙 개편 ----
  tr.lifevessel = { name: '라이프 베슬', desc: '죽을 때 한 번, 그 전투 동안 전투력 +{pct}%로 체력 {hp}%를 되찾고 부활. 쓰고 나면 이 파츠는 파손돼 다시 발동하지 않음(살점으로 수리)', pct: 30, hp: 50 };
  if (parts.lich_heart) Object.assign(parts.lich_heart, { name: '리치 라이프 베슬', traits: ['lifevessel'], core: true });
  // 손상: 체력이 40% 이하면 파츠 1개, 부활(불굴·라이프 베슬) 때 2개에 내구 1칸씩. 파츠당 내구 3칸, 칸마다 능력치·스킬이 줄고 3칸이면 파손(기능 정지). 살점 repairFlesh로 전부 회복.
  cfg.partDamage = { thresholds: [{ hp: 0.6, parts: 1 }], reviveParts: 2, maxDur: 3, statLossPerStep: 0.25, skillLossPerStep: 0.20, repairFlesh: 1 };
  // ---- 12/12 파츠 모양 다양화(테트리스): 직사각형 팔·다리·머리를 같은 칸 수의 L·J·S·T 모양으로 바꾼다. 칸 수가 같아 능력치 균형은 그대로. 시작 인간 파츠(normal)는 직사각형 유지. 이미 shape가 있으면 건드리지 않음.
  {
    const SH = { // 칸 수 → 후보 모양(위쪽 줄이 몸통 쪽). null = 직사각형 유지
      'arm3': [null, ['XX', 'X.'], ['XX', '.X'], ['X.', 'XX']], 'leg3': [null, ['XX', 'X.'], ['XX', '.X'], ['X.', 'XX']],
      'arm4': [null, ['X.', 'X.', 'XX'], ['XX', '.X', '.X'], ['XXX', '.X.'], ['XX', '.XX'], ['XXX', 'X..']], 'leg4': [null, ['X.', 'X.', 'XX'], ['XX', '.X', '.X'], ['XX', '.XX'], ['XXX', '.X.']],
      'arm6': [null, ['XX', 'XX', 'X.'], ['XXX', 'XX.'], ['XXX', '.XX']], 'leg6': [null, ['XX', 'XX', '.X'], ['XXX', 'XX.'], ['XX', 'X.', 'XX']],
      'head4': [null, ['X.', 'X.', 'XX'], ['.X', '.X', 'XX'], ['XXX', '.X.'], ['.XX', 'XX.']], 'head6': [null, ['XXX', 'XX.'], ['XX', 'XX', 'X.']],
    };
    const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const KEEP = { head: 0.5, arm: 0.6, leg: 0.6 }; // 부위·칸 수 묶음마다 이 비율은 직사각형(직선)으로 남긴다(해시 순서 고정)
    for (const p of Object.values(parts)) if (p.rectSize) { delete p.shape; p.size = p.rectSize; } // 다시 계산하려고 자동 모양 되돌림(rectSize = 원래 직사각형)
    const groups = {};
    for (const [id, p] of Object.entries(parts)) {
      if (id.startsWith('_') || p.shape || !p.size || !['arm', 'leg', 'head'].includes(p.slot)) continue;
      if (p.race === 'human' && p.grade === 'normal') continue;
      const key = p.slot + p.size[0] * p.size[1];
      if (SH[key]) (groups[key] ||= []).push(id);
    }
    let n = 0;
    for (const [key, ids] of Object.entries(groups)) {
      ids.sort((a, b) => hash(a) - hash(b) || (a < b ? -1 : 1));
      const keep = Math.round(ids.length * KEEP[key.replace(/\d+$/, '')]);
      const opts = SH[key].filter(Boolean);
      ids.slice(keep).forEach((id) => {
        const p = parts[id], pick = opts[hash(id + 's') % opts.length];
        p.rectSize = p.size; p.shape = pick; p.size = [Math.max(...pick.map((r) => r.length)), pick.length]; n++;
      });
    }
    if (n) log.push(`직사각형 → 테트리스 모양: ${n}개`);
  }
  // 손으로 확정한 파츠 값(genraces를 다시 돌려도 유지되게 여기서 마지막에 덮어쓴다)
  if (parts.skull_head) parts.skull_head.skill.power = 1.04; // 12/12 해골 머리 저주 1.56→1.04(초반 D 파츠 최고 위력이었음)
  if (parts.ifrit_arm) parts.ifrit_arm.traits = ['ignite']; // 12/12
  if (parts.slime_tooth && !(parts.slime_tooth.traits || []).includes('lifesteal')) parts.slime_tooth.traits = [...(parts.slime_tooth.traits || []), 'lifesteal']; // 12/12 슬라임 흡혈: 집어삼키기 내장(스킬 있는 내장)에 // 12/12 이프리트 팔 출혈→점화
  // ---- 12/12 데이터 변경 묶음(사용자 요청 10건). 직사각형→모양 자동 변환·특성 정리 뒤에 마지막으로 덮어써서 genraces를 다시 돌려도 유지된다 ----
  {
    tr.spellpierce.desc = '[마법 전용] 이 파츠(와 소켓 장기)의 마법 스킬이 대상 마방의 {pct}%를 무시 (중첩당, 최대 {max}중첩). 몸통 장기에 달면 모든 스킬에 적용';
    tr.pierce.desc = '이 파츠(와 소켓 장기)의 스킬이 대상 방어의 {pct}%를 무시 (중첩당, 최대 {max}중첩, 물리 방어 기준). 몸통 장기에 달면 모든 스킬에 적용';
    // 지속 피해 간격: 초당 피해는 그대로 두고 tick초마다 모아서 준다(설명에 그대로 적혀 있어 계산 가능, 층별 숨은 보정 없음)
    for (const k of ['bleed', 'venom', 'ignite']) { // 같은 스킬에 독·출혈·화상 특성이 여러 개 겹치면 초당 피해가 중첩 수만큼 늘어난다(최대 maxStack중첩)
      tr[k].maxStack = 4;
      tr[k].desc = tr[k].desc.replace(', 중첩돼도 수치는 같음)', ', 중첩당 초당 피해 +{dps}, 최대 {maxStack}중첩)');
    }
    for (const k of ['bleed', 'venom', 'ignite']) { tr[k].tick = 1.5; // 12/14: 틱 2초→1.5초
      if (!tr[k].desc.includes('{tick}')) tr[k].desc = tr[k].desc.replace('{dur}초,', '{dur}초, {tick}초마다 모아서 적용,'); }
    tr.fear = { name: '공포', desc: '이 파츠(와 소켓 장기)의 스킬이 맞힌 적의 공격력·방어력을 {pct}%씩 깎음 (적중마다 중첩, 최대 {max}중첩, {dur}초, 다시 맞으면 시간 갱신)', pct: 8, max: 3, dur: 5 };
    tr.might = { name: '괴력', desc: '힘 +{pct}% (배율, 중첩당)', pct: 10 };
    tr.barrier = { name: '배리어', desc: '전투 시작 때 한 번 보호막을 만듦 (양 = 마공(지능) × {coef} × 중첩, 최대 체력의 60%까지). 깨질 때까지 유지되고 다시 생기지 않음. 독·출혈 같은 지속 피해는 막지 못함', coef: 2.4, cd: 9999, dur: 9999 }; // 12/16: 시작 때 1회·깨질 때까지 유지(재생 없음), 계수 1.6→2.4
    delete cfg.overgrowth.levelRelief; cfg.overgrowth.levelCellCut = [3, 5, 7]; cfg.overgrowth.levelCellCutMax = 3; cfg.smallBonus.maxStacks = 4; // 12/16: 강화 레벨 3·5·7마다 그 파츠의 계산 칸 -1(파츠당 최대 -3, 최소 1칸), 소형화 상한 4단계
    cfg.fleshUpgrade = { costs: [1, 2, 2, 3, 3, 4], _comment: '12/16: 살점으로 파츠 강화(12/26부터는 성소의 단련에서 공짜 선택을 다 쓴 뒤 살점을 내고 더 올림, 따로 누르는 "살점으로 강화"는 없앰). 1→2는 1개, 2→3·3→4는 2개, 4→5·5→6은 3개, 6→7은 4개(그 이상도 4개)' };
    cfg.meta.fleshCarryBase = 1; // 12/16: 해금 없이 기본으로 다음 방에 들고 갈 수 있는 살점(해금 3번 더 해서 최대 4개)
    tr.waterproof = { name: '속박 저항', desc: '속박에 걸리지 않을 확률 {pct}% (중첩당)', pct: 40 };
    if (parts.web_gland) parts.web_gland.traits = ['drench']; // 12/21 거미줄샘: 기민함 대신 속박
    const P = (id, f) => { if (parts[id]) f(parts[id], id); };
    const setShape = (p, shape, attach) => { delete p.shape; delete p.rectSize; delete p.attach; if (shape) { p.shape = shape; p.size = [Math.max(...shape.map((r) => r.length)), shape.length]; } if (attach) p.attach = attach; };
    const setRect = (p, w, h) => { delete p.shape; delete p.rectSize; delete p.attach; p.size = [w, h]; };
    // 1 펜리르: 머리 = 2×2에 한 칸을 위로 얹은 귀 모양(5칸), 몸통 2×4, 다리 4칸 ㄱ자, 팔은 끝의 1칸에서 연결. 회피·민첩·출혈 특화(힘 일부를 민첩으로)
    P('fenrir_heart', (p) => { p.traits = [...new Set([...(p.traits || []), 'nimble'])]; }); // 12/13 도감 댓글 요청: 건강 +7 장기에 날렵함
    P('fenrir_brain', (p) => { p.traits = [...new Set([...(p.traits || []), 'hunter'])]; });
    P('fenrir_head', (p) => { setShape(p, ['X.', 'XX', 'XX']); p.stats = { str: 6, agi: 5, int: -1 }; p.traits = ['bleed']; });
    P('fenrir_head', (p) => { p.traits = [...new Set([...(p.traits || []), 'hunter'])]; }); // 12/13 도감 댓글 요청: 펜리르 사냥꾼(머리+뇌 2중첩 = 체력 50% 이하 적에게 +30%)
    P('wolf_claw', (p) => { p.traits = (p.traits || []).filter((t) => t !== 'lifesteal'); }); // 12/13 도감 댓글 요청: 웨어울프 팔에서 흡혈 제거
    P('fenrir_torso', (p) => { setRect(p, 2, 4); p.stats = { vit: 6, str: 4, agi: 6, int: -1 }; p.traits = ['nimble']; });
    P('fenrir_leg', (p) => { setShape(p, ['XX', '.X', '.X']); p.traits = ['hardened', 'nimble']; });
    P('fenrir_arm', (p) => { setShape(p, ['XXX', 'X..'], [0, 1, 'left']); p.stats = { str: 5, agi: 6, int: -1 }; p.traits = ['bleed', 'nimble']; });
    // 12/13 펜리르 능력치 조정(도감 댓글): 민첩 합 33은 전 종족 최고(다음은 뱀파이어 19)라 26으로 줄이고 힘을 +2. 합계는 59→54(S 평균 72보다 낮고, 위력은 날렵함·사냥꾼·출혈 특성에서 나온다)
    P('fenrir_torso', (p) => { p.stats = { vit: 6, str: 5, agi: 5, int: -1 }; });
    P('fenrir_head', (p) => { p.stats = { str: 7, agi: 4, int: -1 }; });
    P('fenrir_arm', (p) => { p.stats = { str: 5, agi: 5, int: -1 }; });
    P('fenrir_leg', (p) => { p.stats = { agi: 7, vit: 2, int: -1 }; });
    P('fenrir_brain', (p) => { p.stats = { agi: 5 }; });
    // 12/13 관통 확산(도감 댓글): 스콜피온 팔 하나뿐이던 관통(방어 12% 무시, 최대 4중첩)을 물리 스킬 팔 4곳에 더 단다. 삼지창(사하긴 D)·발톱(리자드맨 D)·수라의 일격(아수라 A)·용발톱(드래곤 S)
    for (const id of ['sahagin_arm', 'lizard_arm', 'asura_arm2', 'dragon_arm']) P(id, (p) => { p.traits = [...new Set([...(p.traits || []), 'pierce'])].slice(-2); });
    // 2 리치 머리: 기절 대신 마력 관통, 6 리치 뇌: 주문 가속, 7 리치 몸통: 배리어 특성
    P('lich_head', (p) => { p.traits = ['arcane', 'spellpierce']; });
    P('lich_brain', (p) => { p.traits = ['quicken']; });
    P('lich_torso', (p) => { p.traits = ['barrier']; });
    // 3·5 드래곤: 머리 = 출혈·마력 관통 대신 공포, 심장 = 드래곤 하트(마력 관통·비전 증폭)
    P('dragon_head', (p) => { p.traits = ['fear', 'fireproof']; });
    P('dragon_heart', (p) => { p.name = '드래곤 하트'; p.traits = ['spellpierce', 'arcane']; });
    // 4 타이탄: 관통 대신 괴력(힘 배율). 같은 방식으로 관통을 가진 다른 종족 팔도 바꾼다(전갈은 관통 특화라 유지)
    for (const id of ['titan_arm', 'cyclops_arm', 'spider_foreleg', 'ogre_arm', 'manticore_arm', 'behemoth_arm']) P(id, (p) => { p.traits = p.traits.map((x) => (x === 'pierce' ? 'might' : x)); });
    // 8·9 세계수 화신: 물리(힘) 중심, 얇고 길게, 주문 가속 빼고 맹독·가시 특화, 머리 배리어는 스킬 → 특성
    P('worldtree_torso', (p) => { setRect(p, 2, 6); p.stats = { vit: 9, str: 7, dur: 7, agi: -1 }; p.traits = ['spiked']; });
    P('worldtree_head', (p) => { setRect(p, 1, 4); p.stats = { str: 7, int: 7, agi: -1 }; delete p.skill; p.traits = ['barrier']; });
    P('worldtree_arm', (p) => { setRect(p, 1, 5); p.stats = { str: 13, dur: 2, agi: -1 }; p.traits = ['venom', 'spiked']; });
    P('worldtree_leg', (p) => { setRect(p, 1, 5); p.traits = ['spiked']; });
    P('worldtree_heart', (p) => { p.traits = ['antidote', 'spiked']; });
    P('dryad_head', (p) => { delete p.skill; p.traits = [...new Set([...(p.traits || []), 'barrier'])]; });
    P('orc_torso', (p) => { setRect(p, 2, 3); }); // 오크 몸통 3×3 → 2×3(12/13 요청, 능력치·소켓은 그대로)
    P('bone_arm', (p) => { p.traits = (p.traits || []).filter((t) => t !== 'bleed'); }); // 스켈레톤 팔 출혈 제거(12/13 요청)
    // 12/13 크라켄 침수 3곳(도감 댓글): 팔(기존)·머리·뇌. 머리 스킬은 머리+뇌 2중첩, 팔 스킬은 1중첩. 머리는 기절 대신 침수(칸 2개 한도)
    P('kraken_head', (p) => { p.traits = ['spellpierce', 'drench']; });
    P('kraken_brain', (p) => { p.traits = ['barrier', 'drench']; });
    // 12/13 해독은 장기에만(도감 댓글): 팔다리·몸통·머리의 해독을 빼고, 고등급(A·S) 장기는 해독을 2중첩(같은 장기에 2칸)으로 단다. 2중첩은 독 피해 -70%, 3중첩부터 면역이라 면역에는 못 미친다
    for (const [id, d] of Object.entries(parts)) if (d.slot !== 'organ' && (d.traits || []).includes('antidote')) d.traits = d.traits.filter((t) => t !== 'antidote');
    P('hydra_heart', (p) => { p.traits = ['antidote', 'antidote']; });
    P('worldtree_heart', (p) => { p.traits = ['antidote', 'antidote']; });
    P('worldtree_brain', (p) => { p.traits = [...new Set([...(p.traits || []), 'spiked'])]; }); // 심장에서 밀려난 가시
    // 12/13 기절 줄이기(도감 댓글): 26곳 → 10곳. 기절은 '때려 눕힘·석화·매혹' 컨셉의 종족에만 남긴다(오거·미노타우로스·타이탄·베히모스 팔·골렘 팔·바실리스크·코카트리스·가고일·서큐버스·나가 머리)
    for (const id of ['orc_head', 'harpy_head', 'lizard_tail', 'manticore_head', 'naga_tail', 'mycoid_head', 'cyclops_head', 'gnoll_head', 'merfolk_head', 'abomination_head', 'specter_head', 'shoggoth_head', 'arachne_head', 'leviathan_head', 'asura_head', 'illithid_head']) P(id, (p) => { p.traits = (p.traits || []).filter((t) => t !== 'stun'); });
    // 12/13 맨티코어 광란 4곳→2곳(머리·팔 유지, 심장·뇌에서 제거): 심장은 응혈, 뇌는 예리함으로 채움
    P('manticore_heart', (p) => { p.traits = ['clot']; });
    P('manticore_brain', (p) => { p.traits = ['keen']; });
    // 12/13 임프 머리: 배리어·맹독 제거(요청). 맹독이 빠지면 스킬 계수 하향(×0.75)이 풀려 세지므로, 기본 스킬을 D 우두머리 수준(해골 머리 0.25)에 맞게 낮춰 최종 초당 위력을 0.25로 둔다
    P('imp_head', (p) => { p.traits = (p.traits || []).filter((t) => t !== 'venom' && t !== 'barrier'); if (p.skill) { p.skill._b = { power: 0.8, cd: 4 }; p.skill.hits = 1; } });
    // 12/13 공포(적중마다 적 공격·방어 -8%, 최대 3중첩): 스킬 귀속이라 위압감 있는 종족의 스킬 파츠 4곳에. 거인의 일갈(타이탄 머리)·뼈 창(리치 팔)·냉기 손길(스펙터 팔)·박치기(오거 머리)
    for (const id of ['titan_head', 'lich_arm', 'specter_arm', 'ogre_head']) P(id, (p) => { p.traits = [...new Set([...(p.traits || []), 'fear'])].slice(-2); });
    // 파츠 스킬을 랭크·등급이 오를수록 강하게(12/13): 초당 피해 배수 = 랭크 × 등급. 위력(power)에 m^0.7, 쿨타임(cd)에 m^-0.3로 나눠 반영.
    // 되풀이 실행해도 겹치지 않게 처음 값을 skill._b에 저장해 두고 항상 그 값에서 계산한다.
    const RANK_M = { D: 1, C: 1.2, B: 1.45, A: 1.7, S: 2 }, GRADE_M = { normal: 1, elite: 1.12, chief: 1.25, transcend: 1.4 };
    for (const d of Object.values(parts)) {
      const sk = d && d.slot && d.slot !== 'organ' ? d.skill : null;
      if (!sk || (sk.type !== 'phys' && sk.type !== 'magic') || sk.barrier) continue;
      if (!sk._b) sk._b = { power: sk.power, cd: sk.cd };
      const m = (RANK_M[d.rank || 'D'] ?? 1) * (GRADE_M[d.grade || 'normal'] ?? 1);
      const dotSk = (d.traits || []).some((t) => t === 'venom' || t === 'bleed') || (sk.effects || []).some((e) => e.type === 'poison' || e.type === 'bleed'); // 맹독·출혈 스킬은 다단 히트를 1회로(12/13). 직접 피해 ×0.75 감쇠는 12/14 폐지
      if (dotSk) sk.hits = 1;
      sk.power = +(sk._b.power * m ** 0.7).toFixed(3); // 12/14: 독·출혈 스킬의 위력 ×0.75 감쇠는 폐지(지속 피해가 위력에 비례하게 바뀌어 이중 감쇠가 됨)
      sk.cd = +Math.max(0.8, sk._b.cd * m ** -0.3).toFixed(2);
    }
    // 머리: 4칸짜리 꺾인 모양·세로 막대는 2×2로 통일(12/13 요청). 칸 수가 같아 능력치·무게 규칙은 그대로. 5칸 이상 큰 머리(펜리르·드래곤·베히모스·베홀더·티탄)는 무게 페널티가 의도라 그대로 둔다.
    for (const [id, d] of Object.entries(parts)) {
      if (!d || d.slot !== 'head') continue;
      const n = d.shape ? d.shape.join('').replace(/\./g, '').length : d.size[0] * d.size[1];
      if (n === 4 && (d.shape || d.size[0] !== d.size[1])) setRect(d, 2, 2);
    }
    P('harpy_wing', (p) => { p.traits = (p.traits || []).filter((t) => t !== 'flight'); }); // 비행은 날개 부위 자동 특성(autoTraits)으로 이미 붙어서 중복 제거(12/13)
    // 꺾인 팔·다리·날개·꼬리: 연결점(몸통에 닿는 칸)이 한 칸짜리 끝에 오도록 모양을 고친다(12/13). 원래 모양은 _shape0에 보관해 되풀이 실행해도 같은 결과.
    // 위로 붙는 파츠는 맨 윗줄이 한 칸, 왼쪽으로 붙는 날개는 맨 왼쪽 줄이 한 칸. 자동으로 상하·좌우를 뒤집어 맞추고, 안 되는 모양(3칸 폭 등)은 아래 손모양을 쓴다.
    const NARROW = { golem_leg: ['X.', 'XX', 'XX'], troll_arm: ['X.', 'XX', 'XX'], behemoth_arm: ['X.', 'XX', 'XX'], troll_leg: ['.X', 'XX', 'XX'], shoggoth_arm: ['X.', 'XX', 'X.'], asura_arm: ['X.', 'XX', '.X'] };
    const cellsOf = (sh) => sh.flatMap((r, y) => [...r].map((c, x) => (c === 'X' ? [x, y] : null)).filter(Boolean));
    for (const [id, d] of Object.entries(parts)) {
      if (!d || !d.shape || !['arm', 'leg', 'wing', 'tail'].includes(d.slot)) continue;
      if (id === 'asura_arm2') continue; // 오른쪽으로 붙는 한 칸 끝이라 이미 맞음
      if (!d._shape0) d._shape0 = { shape: [...d.shape], attach: d.attach ? [...d.attach] : null };
      const s0 = d._shape0.shape, dir = d._shape0.attach?.[2] || 'up';
      let sh = NARROW[id] || s0, at;
      const width = (shp, ay0) => { const c = cellsOf(shp); return dir === 'left' ? c.filter((q) => q[0] === 0).length : c.filter((q) => q[1] === 0).length; };
      if (!NARROW[id]) {
        const flip = dir === 'left' ? s0.map((r) => [...r].reverse().join('')) : [...s0].reverse();
        sh = width(s0) === 1 ? s0 : width(flip) === 1 ? flip : s0;
      }
      const cs = cellsOf(sh), line = dir === 'left' ? cs.filter((q) => q[0] === 0) : cs.filter((q) => q[1] === 0);
      if (line.length !== 1) { log.push(`접합부 한 칸 실패: ${id}`); continue; }
      d.shape = sh; at = line[0];
      d.attach = d._shape0.attach ? [at[0], at[1], d._shape0.attach[2]] : [at[0], at[1]];
      d.size = [Math.max(...sh.map((r) => r.length)), sh.length];
    }
    P('goblin_torso', (p) => { p.sockets = { type: 'torso', count: 2 }; }); // 고블린 몸통 소켓 2개(12/13 요청)
    // 12/13 시작 종족 격차 줄이기(측정: 인간 16·오크 14·고블린 36·스켈레톤 42%, 목표 20%). 인간·오크는 그대로.
    P('skull_head', (p) => { p.traits = (p.traits || []).filter((t) => t !== 'barrier'); }); // 스켈레톤 시작 배리어 2중첩 → 1중첩(몸통만). 배리어 파츠 수 유지를 위해 위 목록에 임프 머리로 대체
    P('goblin_hand', (p) => { p.stats = { ...p.stats, agi: 2 }; }); // 고블린 손 민첩 3→2(맹독을 빼면 스킬 계수 하향이 풀려 오히려 세져서 맹독은 유지)
    cfg.raceBonus.goblin = [{ at: 2, eva: 6, text: '회피 +6' }, { at: 4, speed: 1.05, atk: 1.03, text: '속도 +5%, 물리 피해 +3%' }]; // 12/14 회피 +3→+6(고블린 완주 0%라 소폭 상향). 이전: 회피 +5→+3, 속도 +8→+5%, 물리 +6→+3%
    P('bone_ribcage', (p) => { p.traits = ['barrier']; }); // 12/14: 가시 제거
    P('bone_ribcage', (p) => { p.stats = { vit: 3, dur: 3, int: 2, str: -1 }; });
    // 12/14: 스켈레톤 팔(뼈 가시)을 마법→물리로. 능력치 합 유지(지능 3→0, 힘 -1→2), 직접 피해는 기존 마법 팔과 비슷하게(위력 0.353→0.545)
    P('bone_arm', (p) => { p.stats = { agi: 2, str: 2 }; if (p.skill) { p.skill.type = 'magic'; p.skill.base = 'int'; p.skill.power = 0.28; p.skill._b = { power: 0.28, cd: 2.2 }; } }); // 12/14 팔은 다시 마법 스킬(위력 0.353→0.28), 능력치는 그대로(민첩 2·힘 2)
    // 12/13 혈통 규칙 개편: 인간=성장(단련 최대 Lv 5→7, 한 번에 2개, Lv3·5·7부터 스킬 쿨타임 -10%씩 누적), 오크=맞을수록 충전 가속(전투광기의 체력 30% 이하 피해 보너스는 대체)
    cfg.levelSkillCd = [[3, 0.1], [5, 0.1], [7, 0.1]];
    cfg.bloodlines.human = { name: '성장', levelCap: 2, levelPicks: 2 };
    cfg.bloodlines.goblin = { name: '약탈', rewardExtra: 1, traits: { plunder: 2 }, floorHeal: 0.5 }; // 고블린: 기습(전투 초반 충전·회피)을 보상 규칙으로 교체
    cfg.grades.enemyMult.transcend = 2.0; // 12/14: 2.6→2.0 (2.2로 올렸다가 사용자 요청으로 되돌림)
    // 12/14 일격 하향: 리치 '죽음의 마법' ×0.85, 타이탄 '거인의 주먹'·베히모스 '대지 강타'·'뿔 들이받기' ×0.85(9층 한 방이 체력의 30~34%로 가장 큼). 절대값으로 지정해 다시 돌려도 같다
    { const L = { lich_normal: ['죽음의 마법', 1.469], lich_boss: ['죽음의 마법', 1.616], titan_normal: ['거인의 주먹', 0.867], titan_boss: ['거인의 주먹', 0.954], behemoth_normal: ['대지 강타', 0.867], behemoth_boss: ['대지 강타', 0.954] };
      for (const [id, [nm, pw]] of Object.entries(L)) { const sk = en.units[id]?.skills?.find((x) => x.name === nm); if (sk) sk.power = pw; }
      for (const [id, pw] of Object.entries({ behemoth_normal: 1.148, behemoth_boss: 1.262 })) { const sk = en.units[id]?.skills?.find((x) => x.name === '뿔 들이받기'); if (sk) sk.power = pw; } }
    cfg.skillGap = 0.5; // 12/14 스킬 발동 간격: 쿨타임이 끝난 순서대로 대기, 스킬을 쓰면 0.5초 뒤 다음 스킬(처음 0.3초였다가 사용자 요청으로 0.5초)
    cfg.tail = { statRatio: 0.05, cutHpPct: 0.30 }; // 꼬리 트레잇(12/14): 꼬리치기=매 공격 추가타(위력 = 그 꼬리 능력치 합 × 5%, 12/24 3%→5%), 꼬리자르기=체력이 최대 체력의 30% 아래로 떨어지게 하는 피해를 꼬리 하나가 대신 받음(전투당 꼬리마다 1회, 다음 전투 복구)
    tr.tailstrike = { name: '꼬리치기', desc: '매 공격(스킬 발동)마다 이 특성을 가진 꼬리마다 각각 추가타(합치지 않고 따로 표시). 위력 = 그 꼬리 능력치 합 × {pct}% (항상 명중, 치명타 없음)', pct: Math.round(cfg.tail.statRatio * 100) };
    tr.tailcut = { name: '꼬리자르기', desc: '체력이 최대 체력의 {hp}% 아래로 떨어지게 하는 피해를 받으면 이 특성을 가진 꼬리 하나(무작위)가 그 피해를 대신 받아 막고, 그 꼬리는 이 전투에서 추가타를 못 쳐요. 다음 전투에 복구', hp: 30 };
    for (const p of Object.values(parts)) if (p.slot === 'tail') { delete p.skill; delete p.scout; p.traits = ['tailstrike', 'tailcut']; } // 꼬리의 공격 스킬 삭제(적 유닛의 꼬리 스킬은 그대로)
    for (const p of Object.values(parts)) if (p.slot !== 'tail' && p.traits) p.traits = p.traits.filter((x) => x !== 'tailstrike' && x !== 'tailcut'); // 12/15 꼬리치기·꼬리자르기는 꼬리 전용(나가 팔·머리, 레비아탄 장기에서 제거)
    // 12/16 중계 관절: 능력치 없이 중계만 한다. 접합부(attach) 1칸이 몸통에 닿으면 작동하고, 끝 칸(ports)의 노출된 세 변에 연결점이 닿은 파츠도 작동한다. 어느 종족에도 속하지 않고 전투 보상에서 나온다(config.joint).
    parts.relay_dot = { note: '중계가 주 역할. 호박색 접합부를 몸통에 붙이면 작동하고, 끝의 청록 포트(세 변)에 연결점이 닿은 파츠도 작동해요. 관절끼리는 이어지지 않아요. 건강은 칸 수 −1(1칸 0, 2칸 +1, 3칸 +2, 4칸 +3).', name: '중계 관절 (1칸)', race: 'neutral', slot: 'joint', size: [1, 1], attach: [0, 0], ports: [[0, 0]], stats: {}, traits: [], grade: 'normal', rank: 'D', core: false };
    parts.relay_two = { note: '중계가 주 역할. 호박색 접합부를 몸통에 붙이면 작동하고, 끝의 청록 포트(세 변)에 연결점이 닿은 파츠도 작동해요. 관절끼리는 이어지지 않아요. 건강은 칸 수 −1(1칸 0, 2칸 +1, 3칸 +2, 4칸 +3).', name: '중계 관절 (2칸)', race: 'neutral', slot: 'joint', size: [1, 2], attach: [0, 0], ports: [[0, 1]], stats: { vit: 1 }, traits: [], grade: 'normal', rank: 'D', core: false };
    parts.relay_bar = { note: '중계가 주 역할. 호박색 접합부를 몸통에 붙이면 작동하고, 끝의 청록 포트(세 변)에 연결점이 닿은 파츠도 작동해요. 관절끼리는 이어지지 않아요. 건강은 칸 수 −1(1칸 0, 2칸 +1, 3칸 +2, 4칸 +3).', name: '중계 관절 (직선 3칸)', race: 'neutral', slot: 'joint', size: [1, 3], attach: [0, 0], ports: [[0, 2]], stats: { vit: 2 }, traits: [], grade: 'normal', rank: 'D', core: false };
    parts.relay_bend = { note: '중계가 주 역할. 호박색 접합부를 몸통에 붙이면 작동하고, 끝의 청록 포트(세 변)에 연결점이 닿은 파츠도 작동해요. 관절끼리는 이어지지 않아요. 건강은 칸 수 −1(1칸 0, 2칸 +1, 3칸 +2, 4칸 +3).', name: '중계 관절 (ㄱ자 3칸)', race: 'neutral', slot: 'joint', shape: ['X.', 'XX'], attach: [0, 0], ports: [[1, 1]], stats: { vit: 2 }, traits: [], grade: 'normal', rank: 'D', core: false };
    parts.relay_zig = { note: '중계가 주 역할. 호박색 접합부를 몸통에 붙이면 작동하고, 끝의 청록 포트(세 변)에 연결점이 닿은 파츠도 작동해요. 관절끼리는 이어지지 않아요. 건강은 칸 수 −1(1칸 0, 2칸 +1, 3칸 +2, 4칸 +3).', name: '중계 관절 (번개 4칸)', race: 'neutral', slot: 'joint', shape: ['.X', 'XX', 'X.'], attach: [1, 0], ports: [[0, 2]], stats: { vit: 3 }, traits: [], grade: 'normal', rank: 'D', core: false };
    // 12/16 종족 보너스 특수 효과(요청): 숫자 보너스는 그대로 두고 규칙을 바꾸는 효과를 해당 단계에 더한다(글자가 이미 있으면 다시 붙이지 않는다)
    { const addFx = (race, at, extra, text) => { const tier = cfg.raceBonus[race]?.find((x) => x.at === at); if (!tier) return; Object.assign(tier, extra); tier.text = tier.text.replace(/, 출혈 4중첩이 되는 순간[^,]*$/, ''); if (!tier.text.includes(text)) tier.text += `, ${text}`; };
      addFx('wolf', 4, { bleedBurst: 0.7 }, '출혈이 4번 쌓이는 순간 남은 출혈 피해의 70%를 한꺼번에 입히고 출혈 해제');
      addFx('ghoul', 4, { fleshMult: 1.5 }, '전투 승리 때 살점을 얻을 확률 ×1.5');
      addFx('ratman', 2, { preempt: 1 }, '전투 시작 때 스킬 1개 즉시 발동');
      addFx('harpy', 2, { multiHit: 1 }, '쿨타임이 가장 짧은 스킬이 한 타 더(총 위력 +20%)');
      addFx('arachne', 2, { venomMult: 0.25 }, '독 피해 +25%');
      addFx('insect', 4, { venomMult: 0.2 }, '독 피해 +20%');
      addFx('ifrit', 4, { igniteDouble: 0.5 }, '점화가 틱마다 두 번 피해(두 번째는 50%)'); }
    if (parts.beholder_leg) parts.beholder_leg.attach = [0, 0, 'up']; // 12/18 접합부가 가운데 칸(기본 규칙)에 잡혀 있던 것을 목록 4-4처럼 끝 칸(왼쪽 위)으로
    cfg.joint = { chance: 0.1, parts: ['relay_dot', 'relay_two', 'relay_bar', 'relay_bend', 'relay_zig'] }; // 전투 보상 선택지에 중계 관절이 하나 섞일 확률(12/16 요청: 10%→5%→다시 10%)
    cfg.bloodlines.orc = { name: '전투광기', rage: { step: 0.1, speed: 0.1, cap: 0.5 }, durMult: 0.85 };
    // 12/13 도감 댓글: 정찰(scout 속성)을 트레잇으로 분리 — 1중첩 적 종족·등급 표시, 2중첩 적 특성까지 표시
    for (const p of Object.values(parts)) if (p.scout) { delete p.scout; p.traits = [...new Set([...(p.traits || []), 'scout'])]; }
    // 12/13 도감 댓글: 정찰은 머리 소켓 장기에만 — 몸통 장기(고블린 심장)·머리 파츠에서 제거, 하피 눈 2중첩, 스펙터 뇌에 1중첩
    P('goblin_heart', (p) => { p.traits = (p.traits || []).filter((t) => t !== 'scout'); });
    P('harpy_eye', (p) => { p.traits = ['scout', 'scout']; });
    P('specter_brain', (p) => { p.traits = [...new Set([...(p.traits || []), 'scout'])]; });
    P('harpy_head', (p) => { p.traits = []; });
    P('specter_head', (p) => { p.traits = ['fear']; }); // 12/13 도감 댓글: 공포는 머리, 주문 가속은 팔
    // 12/14 능력치와 무관한 장기 능력: 행운(전리품 등급·품질), 선제(전투 시작 즉발). 시작 장기에는 달지 않는다.
    for (const id of ['pixie_heart', 'kobold_heart', 'ratman_brain']) P(id, (p) => { p.traits = [...new Set([...(p.traits || []), 'lucky'])]; });
    for (const id of ['wolf_heart', 'scorpion_brain', 'wyvern_brain', 'cockatrice_brain']) P(id, (p) => { p.traits = [...new Set([...(p.traits || []), 'preempt'])]; });
    // 12/14 행운·선제 장기는 주 능력치 +1(절대값으로 지정해 다시 돌려도 같다), 고블린 머리는 지능 5→3·건강 1→3
    for (const [id, st] of Object.entries({ pixie_heart: { int: 2 }, kobold_heart: { vit: 2 }, ratman_brain: { int: 3 }, wolf_heart: { vit: 2 }, scorpion_brain: { dur: 4 }, ratman_heart: { vit: 2 }, wyvern_brain: { agi: 4 }, cockatrice_brain: { int: 4 } })) P(id, (p) => { p.stats = { ...p.stats, ...st }; });
    P('ratman_heart', (p) => { p.traits = (p.traits || []).filter((x) => x !== 'preempt'); }); // 12/16 래트맨 2개 보너스로 선제를 올려서 심장의 선제는 뺀다
    P('goblin_head', (p) => { p.stats = { ...p.stats, int: 3, vit: 3 }; });
    P('beholder_eye', (p) => { p.slots = 1; }); // 12/15 비홀더의 눈 소켓 2칸→1칸(요청)
    P('goblin_hand', (p) => { if (p.skill) p.skill.power = 0.23; }); // 12/15 고블린 손 맹독 스킬 위력 0.189→0.23(약 +22%, 맹독 스킬 직접 피해 ×0.75 너프 이후 상향 시험, 절대값이라 다시 돌려도 같다)
    P('specter_arm', (p) => { p.traits = ['quicken']; });
    P('lich_head', (p) => { p.traits = ['fear', 'spellpierce']; }); // 12/13 도감 댓글: 공포는 머리, 비전 증폭은 팔
    P('lich_arm', (p) => { p.traits = ['arcane']; });
    // 12/13 도감 댓글: 칸이 큰(중량) 팔·다리에 괴력 추가 — 6개→11개
    for (const id of ['troll_arm', 'ogre_leg', 'abomination_arm', 'treant_arm', 'shoggoth_arm']) P(id, (p) => { p.traits = [...new Set([...(p.traits || []), 'might'])]; });
    // 12/13 도감 댓글: 오크 힘·건강 -1씩, 민첩 +2(팔 -1→0, 다리 +1) — 합 유지
    P('orc_head', (p) => { p.stats = { str: 4, int: -1 }; });
    P('orc_torso', (p) => { p.stats = { vit: 3, dur: 2, int: -1 }; });
    P('orc_arm', (p) => { p.stats = { str: 3, vit: 2, agi: 0 }; });
    P('orc_leg', (p) => { p.stats = { vit: 3, agi: 1 }; });
    // 12/13 도감 댓글: 인간 보너스 단계 3/6→2/4(다른 종족과 동일), 단계가 빨라진 만큼 수치 하향(회복 +10→+7%p, 방어·마방 +10→+7%)
    cfg.raceBonus.human = [{ at: 2, heal: 0.07, text: '전투 후 회복 +7%p' }, { at: 4, def: 1.07, mdef: 1.07, text: '방어 +7%, 마방 +7%' }]; // 12/13 도감 댓글: 건강 4→3·내구 4→3, 지능 +2(합 유지) // 스켈레톤 몸통: 가시 + 배리어
    const UND = new Set(['skeleton', 'ghoul', 'specter', 'vampire', 'lich']); // 예전 언데드 특성 종족(무덤 환경의 회복 효과용)
    cfg.undeadRaces = [...UND];
    for (const d of Object.values(parts)) if (d && Array.isArray(d.traits)) d.traits = d.traits.filter((t) => t !== 'undead');
    for (const u of Object.values(en.units)) if (Array.isArray(u.traits)) u.traits = u.traits.filter((t) => t !== 'undead');
    cfg.raceBonus.skeleton = [ // 스켈레톤(뼈) 파츠 수 단계: 독·출혈 내성은 플레이어에게만 적용
      { at: 2, bleedResist: 0.5, text: '출혈 피해 -50%' }, // 12/14: 독 내성 제거, 출혈만
      { at: 4, bleedImmune: true, text: '출혈 면역' },
    ];
    // 배리어 파츠 확대(마법·정령 계열 몸통/머리 7개 추가, 파츠당 특성 2개 이하 유지)
    for (const id of ['specter_torso', 'naga_torso', 'imp_torso', 'merfolk_torso', 'ifrit_torso', 'gargoyle_head', 'lich_brain', 'phoenix_brain', 'kraken_brain', 'illithid_brain']) P(id, (p) => { p.traits = [...new Set([...(p.traits || []), 'barrier'])].slice(-2); });
    for (const u of Object.values(en.units)) { // 적도 배리어 스킬 → 특성
      const b = (u.skills || []).filter((s) => s.barrier);
      if (b.length) { u.skills = u.skills.filter((s) => !s.barrier); u.traits = [...new Set([...(u.traits || []), 'barrier'])]; }
      if (u.race === 'worldtree') u.traits = [...new Set([...(u.traits || []), 'spiked', 'venom'])].filter((x) => x !== 'regen'); // 맹독 특화라 재생은 뺀다(재생+공격형 DoT 금지 규칙)
    }
    // 10 오크·스켈레톤 팔다리 1×3 직선, 인어 다리 → 꼬리(4칸), 침수를 막는 방수, 약탈을 다른 종족에도
    for (const id of ['orc_arm', 'orc_leg', 'bone_arm', 'bone_leg']) P(id, (p) => setRect(p, 1, 3));
    P('merfolk_leg', (p) => { p.slot = 'tail'; p.name = '인어 꼬리'; setShape(p, ['X', 'X', 'X', 'X'], [0, 0, 'up']); p.stats = { agi: 4, vit: 2, int: -1 }; });
    for (const id of ['ifrit_leg', 'golem_leg', 'gargoyle_leg']) P(id, (p) => { if (!p.traits.includes('waterproof')) p.traits = [...p.traits, 'waterproof'].slice(-2); });
    for (const id of ['kobold_arm', 'ratman_arm', 'orc_arm']) P(id, (p) => { if (!p.traits.includes('plunder')) p.traits = [...p.traits, 'plunder'].slice(-2); });
  }
  // 12/12 가시 주력 종족 = 트렌트: 가시는 중첩된다(파츠 수만큼, 적은 특성 배열의 개수만큼). 몸통·팔에 가시, 적은 등급마다 가시 중첩이 늘어난다.
  for (const k of ['treant_torso', 'treant_arm']) if (parts[k]) parts[k].traits = [...new Set([...(parts[k].traits || []), 'spiked'])]; // 트렌트(C랭크): 가시 파츠 2개
  { const U = en.units, TR = { treant_normal: ['regen', 'hardened', 'spiked'], treant_elite: ['regen', 'hardened', 'spiked', 'spiked'], treant_chief: ['regen', 'hardened', 'spiked', 'spiked', 'tenacity'], treant_transcend: ['regen', 'hardened', 'spiked', 'spiked', 'spiked', 'tenacity'] };
    for (const [id, tr] of Object.entries(TR)) if (U[id]) U[id].traits = tr; }
  // 12/12 종족 컨셉 정리(특성 조합 규칙): ① 맹독+출혈은 한 종족에 같이 두지 않는다(컨셉에 맞는 쪽만) ② 재생 종족에는 맹독·출혈 같은 공격 지속 피해를 두지 않는다 ③ 흡혈 종족은 흡혈 차단(coldblood)을 두지 않는다
  // ④ 파츠에 붙은 서로 다른 특성이 한 종족에 5개를 넘으면 컨셉과 먼 단발 특성부터 뺀다(특화 종족의 주력 특성은 보호). 방어 특성(방염·해독·응혈)은 짝이 되는 공격 특성과 같이 가져도 된다.
  tr.coldblood.name = '혈액 차단'; // 12/12 이름 변경(냉혈 → 혈액 차단: 흡혈로 공격한 적의 회복을 줄임)
  {
    const KEEP_DOT = { skeleton: 'bleed', ghoul: 'bleed', imp: 'venom', manticore: 'venom', ratman: 'venom', wyvern: 'venom' };
    const REGEN_DROP_REGEN = new Set(['ratman']); // 재생 대신 독이 컨셉인 종족은 재생을 뺀다
    const PROTECT = { merfolk: ['drench'], naga: ['drench'], kraken: ['drench'], leviathan: ['drench'], manticore: ['frenzy'], cyclops: ['sure'], ifrit: ['ignite'], shoggoth: ['arcane'], arachne: ['venom'], basilisk: ['hardened'], gnoll: ['keen'], pixie: ['quicken'], scorpion: ['pierce'], ogre: ['stun'], griffin: ['hunter'], troll: ['clot'], treant: ['spiked'], illithid: ['spellpierce'], hydra: ['antidote'], behemoth: ['tenacity'], asura: ['execution'], titan: ['steadfast'] };
    const DROP_ORDER = ['arcane', 'quicken', 'hunter', 'keen', 'execution', 'spellpierce', 'coldblood', 'sure', 'steadfast', 'stun', 'tenacity', 'clot', 'antidote', 'pierce', 'agile', 'frenzy'];
    const rm = (list, race, x) => { for (const d of list) if (d.race === race && (d.traits || []).includes(x)) d.traits = d.traits.filter((y) => y !== x); };
    const units = Object.values(en.units), pl = Object.values(parts);
    for (const race of Object.keys(en.races)) {
      const P = pl.filter((d) => d.race === race), U = units.filter((d) => d.race === race), A = [...P, ...U];
      const has = (x) => A.some((d) => (d.traits || []).includes(x));
      const regen = has('regen'), prot = PROTECT[race] || [];
      if (regen && REGEN_DROP_REGEN.has(race)) rm(A, race, 'regen');
      else if (regen) { rm(A, race, 'venom'); rm(A, race, 'bleed'); }
      if (has('venom') && has('bleed')) rm(A, race, KEEP_DOT[race] === 'bleed' ? 'venom' : 'bleed');
      if (['lich', 'sahagin', 'specter'].includes(race)) rm(A, race, 'lifesteal'); // 이 종족들은 흡혈 차단(혈액 차단)이 컨셉이라 흡혈은 뺀다
      else if (has('lifesteal')) rm(A, race, 'coldblood');
      if (race === 'lich') for (const u of U) if (!(u.traits || []).includes('coldblood')) u.traits = [...(u.traits || []), 'coldblood']; // genraces의 리치 특성 유지
      const kinds = () => { const c = {}; for (const d of P) if (d.slot !== 'organ') for (const x of d.traits || []) c[x] = (c[x] || 0) + 1; return c; };
      for (const x of DROP_ORDER) { const c = kinds(); if (Object.keys(c).length <= 5) break; if (c[x] === 1 && !prot.includes(x)) rm(P, race, x); }
    }
  }
  // 12/12 소형화 회피 하향: 단계별 회피 3·6·9 → 2·4·6, 4단계부터 단계당 +3 → +2 (민첩은 그대로)
  cfg.smallBonus.stepTable = [{ agi: 3, eva: 2 }, { agi: 5, eva: 4 }, { agi: 7, eva: 6 }]; cfg.smallBonus.stepExtra = { agi: 2, eva: 2 };
  // 12/12 특성 특화 종족: 흩어져 있던 특성마다 주력 종족을 정해 그 종족 파츠에 같은 특성을 겹쳐 붙인다(파츠마다 중첩). 적도 그 종족이면 한 번씩 추가.
  { const SPEC = { // 랭크가 낮으면 특성 파츠 1개(종족 많이), C는 1~2개, A·S는 3개 다
      gnoll: ['keen', ['arm']], pixie: ['quicken', ['head']], scorpion: ['pierce', ['arm']], ogre: ['stun', ['head']], griffin: ['hunter', ['arm']],
      troll: ['clot', ['torso', 'leg']],
      illithid: ['spellpierce', ['head', 'torso', 'leg']], hydra: ['antidote', []], behemoth: ['tenacity', ['torso', 'leg', 'head']], asura: ['execution', ['head', 'arm', 'torso']], titan: ['steadfast', ['torso', 'arm', 'leg']],
      manticore: ['frenzy', ['head', 'arm']], cyclops: ['sure', ['head', 'arm']], ifrit: ['ignite', ['head', 'arm']], shoggoth: ['arcane', ['head', 'torso']], arachne: ['venom', ['arm', 'head']], basilisk: ['hardened', ['torso', 'head']] }; // B랭크는 2개
    for (const [race, [tr, slots]] of Object.entries(SPEC)) {
      for (const slot of slots) { const L = Object.values(parts).filter((x) => x.race === race && x.slot === slot); if (L.some((x) => (x.traits || []).includes(tr))) continue; const p = L.find((x) => cnt(x, race) < TRAIT_CAP); if (p) p.traits = [...(p.traits || []), tr]; } // 종족·부위의 첫 파츠(고정 순서)에만
      for (const u of Object.values(en.units)) if (u.race === race && !(u.traits || []).includes(tr)) u.traits = [...(u.traits || []), tr];
    } }
  // 12/12 침수(물 속성 스킬 특성: 적 충전 속도↓=쿨타임↑): 물 종족의 스킬 있는 파츠에. 인어(D)·나가(C)·크라켄(A)·리바이어던(A)
  tr.drench = { name: '속박', desc: '이 파츠(와 소켓 장기)의 스킬이 적을 얽어매 충전 속도 -{pct}% (적중마다 이 특성을 가진 파츠 수만큼 중첩, 최대 {max}, {dur}초 지속, 다시 맞으면 시간 갱신). 충전이 느려지면 쿨타임이 길어진다', pct: 12, max: 3, dur: 4 };
  for (const k of ['merfolk_arm', 'naga_arm', 'kraken_arm', 'leviathan_arm']) if (parts[k] && !(parts[k].traits || []).includes('drench')) parts[k].traits = [...(parts[k].traits || []), 'drench'];
  for (const u of Object.values(en.units)) if (['merfolk', 'naga', 'kraken', 'leviathan'].includes(u.race) && !(u.traits || []).includes('drench')) u.traits = [...(u.traits || []), 'drench'];
  // 12/12 약한 종족 보강 표(BONUS): 종족 스펙(랭크 평균 대비 스탯 합)이 낮은 종족에 컨셉에 맞는 특성을 더 붙인다. 파츠당 2개 한도는 지키고, 위의 컨셉 규칙(독+출혈·재생+DoT 금지)과 겹치지 않는 것만. 더 붙이고 싶으면 이 표에 한 줄 추가.
  { const BONUS = { golem: [['steadfast', 'torso'], ['steadfast', 'leg']], troll: [['tenacity', 'leg']], ghoul: [['frenzy', 'arm']], slime: [['clot', 'leg']] };
    for (const [race, list] of Object.entries(BONUS)) for (const [tr, slot] of list) {
      const L = Object.values(parts).filter((x) => x.race === race && x.slot === slot);
      if (L.some((x) => (x.traits || []).includes(tr))) continue;
      const p = L.find((x) => (x.traits || []).filter((y) => !(EXEMPT[race] || []).includes(y)).length < TRAIT_CAP); if (p) p.traits = [...(p.traits || []), tr];
    } }
  // 12/12 다리 방어형 특성 몰아주기: 다리에는 스킬이 없으니 스킬 귀속이 아닌 방어 특성을 붙인다. 종족이 이미 가진 방어 특성을 우선(컨셉 유지), 없으면 경질화. 컨셉 규칙(종류 5개 이내·흡혈 종족은 혈액 차단 제외·가시는 가시 종족만)을 지킨다.
  {
    const REMOVE_H = new Set(['goblin_leg', 'bone_marrow', 'harpy_talon', 'dryad_leg', 'lizard_leg', 'gnoll_leg', 'kobold_leg', 'pixie_leg', 'ratman_leg', 'merfolk_leg', 'griffin_leg', 'cockatrice_leg', 'succubus_leg', 'beholder_leg', 'manticore_leg', 'vampire_leg', 'illithid_leg', 'lich_leg', 'fenrir_leg', 'spider_shortleg']); // 12/13 경질화 파츠 줄이기(방어 컨셉 종족 골렘·가고일·오거·바실리스크·거미·아라크네·스콜피온·어보미네이션·레비아탄·아수라만 유지)
    const DEF = ['hardened', 'clot', 'fireproof', 'steadfast', 'spiked', 'tenacity', 'coldblood'];
    for (const race of Object.keys(en.races)) {
      const P = Object.values(parts).filter((d) => d.race === race), legs = P.filter((d) => d.slot === 'leg');
      if (!legs.length) continue;
      const kinds = new Set(P.filter((d) => d.slot !== 'organ').flatMap((d) => d.traits || []));
      const have = new Set(P.flatMap((d) => d.traits || []));
      const lifesteal = have.has('lifesteal');
      const ok = (x) => !(x === 'coldblood' && lifesteal) && !(x === 'spiked' && !['treant', 'skeleton', 'golem', 'gargoyle', 'abomination', 'dragon'].includes(race));
      for (const leg of legs) {
        if (REMOVE_H.has(Object.keys(parts).find((k) => parts[k] === leg))) continue; // 경질화를 뺀 다리에는 다시 채워 넣지 않는다
        if ((leg.traits || []).some((x) => DEF.includes(x))) continue;
        if ((leg.traits || []).filter((y) => !(EXEMPT[race] || []).includes(y)).length >= TRAIT_CAP) continue;
        const room = (x) => kinds.has(x) || kinds.size < 5; // 새 종류를 늘려 5개를 넘기지 않게
        let pick = DEF.find((x) => ok(x) && have.has(x) && room(x) && !(leg.traits || []).includes(x)); // 종족이 이미 가진 방어 특성
        if (!pick && room('hardened')) pick = 'hardened';
        if (pick) { leg.traits = [...(leg.traits || []), pick]; kinds.add(pick); }
      }
    }
  }
  { const RM = ['goblin_leg', 'bone_marrow', 'harpy_talon', 'dryad_leg', 'lizard_leg', 'gnoll_leg', 'kobold_leg', 'pixie_leg', 'ratman_leg', 'merfolk_leg', 'griffin_leg', 'cockatrice_leg', 'succubus_leg', 'beholder_leg', 'manticore_leg', 'vampire_leg', 'illithid_leg', 'lich_leg', 'fenrir_leg', 'spider_shortleg'];
    for (const id of RM) if (parts[id]) parts[id].traits = (parts[id].traits || []).filter((t) => t !== 'hardened'); }
  // 12/13 불굴: 파츠마다 1회. 쓰면 그 파츠가 손상(내구 1칸)돼 수리 전까지 못 쓴다. 종족당 한 파츠에만 달리고, A·S 종족만 여러 파츠에 달 수 있다(발동 횟수 = 온전한 불굴 파츠 수).
  tr.tenacity.desc = '치명상을 입으면 체력 1로 버틴다(이 파츠마다 1회). 발동하면 이 파츠가 손상(내구 1칸)돼 수리하기 전까지 다시 쓸 수 없다. 종족당 한 파츠에만 달리고, A·S 종족은 여러 파츠에 달려 그만큼 여러 번 버틴다(적은 전투마다 1회)';
  for (const id of ['troll_torso', 'cyclops_torso']) if (parts[id]) parts[id].traits = (parts[id].traits || []).filter((t) => t !== 'tenacity'); // 몸통은 고정이라 플레이어가 못 얻는다. 트롤은 다리로 옮김
  if (parts.troll_leg && !(parts.troll_leg.traits || []).includes('tenacity')) parts.troll_leg.traits = [...(parts.troll_leg.traits || []), 'tenacity'];
  for (const race of Object.keys(en.races)) { // 종족당 한 파츠만(A·S 제외)
    if (['A', 'S'].includes(en.races[race].rank)) continue;
    const L = Object.entries(parts).filter(([, d]) => d.race === race && (d.traits || []).includes('tenacity'));
    L.slice(1).forEach(([, d]) => { d.traits = d.traits.filter((t) => t !== 'tenacity'); });
  }
  // 12/12 날렵함(회피형 특성): 회피 +4%p(중첩당). 기민함은 스킬 속도 특성이라 회피와 별개. 다리에 붙이는 회피형 종족: 작고 빠른 종족 위주.
  tr.nimble = { name: '날렵함', desc: '회피 +{eva}%p (중첩당). 몸놀림이 가벼워 공격을 피하기 쉽다', eva: 3, mods: { evaAdd: 3 } };
  {
    const NIMBLE = ['goblin', 'kobold', 'harpy', 'pixie', 'wolf', 'ratman', 'imp', 'lizard', 'insect', 'griffin', 'wyvern', 'fenrir'];
    for (const race of NIMBLE) {
      const P = Object.values(parts).filter((d) => d.race === race), kinds = new Set(P.filter((d) => d.slot !== 'organ').flatMap((d) => d.traits || []));
      for (const leg of P.filter((d) => d.slot === 'leg')) {
        if ((leg.traits || []).includes('nimble')) continue;
        if ((leg.traits || []).filter((y) => !(EXEMPT[race] || []).includes(y)).length >= TRAIT_CAP) continue;
        if (!kinds.has('nimble') && kinds.size >= 5) continue; // 종족당 파츠 특성 종류 5개 이내
        leg.traits = [...(leg.traits || []), 'nimble']; kinds.add('nimble');
      }
      for (const u of Object.values(en.units)) if (u.race === race && !(u.traits || []).includes('nimble')) u.traits = [...(u.traits || []), 'nimble'];
    }
  }
  // 12/12 인간 파츠를 D랭크 일반 규칙(몸통 양수 합 약 5.5, 다리 약 3)에 맞춤: 몸통 체력 4→3, 다리 체력 1 제거. 주먹(팔 스킬)은 시작 공격 감을 위해 유지.
  if (parts.human_torso) parts.human_torso.stats = { dur: 2, vit: 3, str: 1, agi: -1 };
  if (parts.human_leg) parts.human_leg.stats = { dur: 1, agi: 2, str: -1 };
  // 12/12 회피를 모으기 어렵게: 소프트캡(evaSoft) 적용, 표시 회피 상한 90→80, 명중 최소치 30→40(명중이 너무 낮아져 아무것도 못 맞히는 것 방지). 필중 스킬은 그대로 회피를 무시한다.
  cfg.evaSoft = 0; cfg.derive.evaCap = 80; cfg.accuracy.min = 40; cfg.derive.evaPerAgi = 0.9; // 소프트캡은 끔(회피율 자체를 건드리지 않고 쌓이는 원천을 줄인다): 민첩당 회피 1→0.7
  // ---- 12/17 랭크 B·A·S 종족의 3칸 팔·다리는 4칸 직선으로 늘린다(사용자 요청, '등급'=랭크). 능력치는 그대로, 4칸이 되면 크기 페널티(받는 피해 +3%)가 붙는다. 정예 이상 등급 기준으로 먼저 바꿨던 7개 중 랭크 C·D인 것(하피 발톱다리·거미 앞다리·미노타우로스·워로드·늑대인간·구울)은 3칸으로 되돌린다.
  for (const [id, d] of Object.entries(parts)) {
    if (!d || !['arm', 'leg'].includes(d.slot) || !['B', 'A', 'S'].includes(d.rank) || !d.size) continue;
    const n = d.shape ? d.shape.join('').replace(/\./g, '').length : d.size[0] * d.size[1];
    if (n === 3) { delete d.shape; delete d.rectSize; delete d.attach; d.size = [1, 4]; log.push(`3칸→4칸: ${id}`); }
  }
  for (const id of ['harpy_talon', 'spider_foreleg', 'minotaur_axe_arm', 'warlord_arm', 'wolf_claw', 'ghoul_claw']) { const d = parts[id]; if (d) { delete d.shape; delete d.rectSize; delete d.attach; d.size = [1, 3]; } } // 12/17 등급 기준으로 잘못 늘렸던 랭크 C·D 파츠는 3칸 직선으로 되돌림
  // ---- 12/21 짐승형·곤충형(+하피·코카트리스) 3칸 팔·다리를 ㄱ자 3칸(목록 3-2)으로: 팔은 어깨(접합부)에서 옆으로 한 칸 나가 꺾여 내려가고, 다리는 위에서 내려와 아래에서 발 쪽으로 한 칸 꺾인다. 능력치·스킬·칸 수는 그대로.
  for (const id of ['wolf_claw', 'gnoll_arm', 'ratman_arm', 'griffin_arm', 'minotaur_axe_arm', 'scorpion_arm', 'cockatrice_arm']) { const d = parts[id]; if (d) { delete d.rectSize; d.shape = ['XX', '.X']; d.size = [2, 2]; d.attach = [0, 0, 'up']; } }
  for (const id of ['gnoll_leg', 'griffin_leg', 'minotaur_leg', 'scorpion_leg', 'cockatrice_leg', 'harpy_talon']) { const d = parts[id]; if (d) { delete d.rectSize; d.shape = ['X.', 'XX']; d.size = [2, 2]; d.attach = [0, 0, 'up']; } }
  // 12/21 거미(곤충) 다리: 사용자가 장비창 위에 그린 모양(칸 수는 원래대로 앞다리 3칸·뒷다리 3칸·여왕 다리 5칸). 앞다리=ㄴ자 3칸(바깥으로 두 칸, 위로 한 칸 꺾임), 뒷다리=ㄱ자 3칸(바깥으로 두 칸, 아래로 한 칸), 여왕 다리=계단 5칸(한 칸 내려가 바깥으로 꺾이고 두 칸 더 내려감).
  // 접합부는 기본 방향(회전 0)에서 오른쪽 몸통 옆에 붙는 그림 기준(왼쪽은 좌우 반전): 접합부 칸 → 바깥쪽 → 꺾임
  { const d = parts.spider_foreleg; if (d) { delete d.rectSize; d.shape = ['.X', 'XX']; d.size = [2, 2]; d.attach = [0, 1, 'left']; } } // 앞다리 ㄴ자 3칸(사용자 확인: 앞다리는 3칸. 몸통 옆에서 바깥으로 한 칸 간 뒤 위로 한 칸)
  { const d = parts.spider_shortleg; if (d) { delete d.rectSize; d.shape = ['XX', '.X']; d.size = [2, 2]; d.attach = [0, 0, 'left']; } } // 뒷다리 ㄱ자 3칸(바깥으로 두 칸 갔다 아래로 한 칸)
  { const d = parts.matriarch_leg; if (d) { delete d.rectSize; d.shape = ['X.', 'XX', '.X', '.X']; d.size = [2, 4]; d.attach = [0, 0, 'left']; } } // 여왕 다리 계단 5칸(한 칸 내려가 바깥으로 꺾이고 두 칸 더 내려감)
  // 12/21 거미(곤충) 시작 배치: 사용자 사진대로 앞다리·뒷다리·여왕 다리가 모두 몸통 좌우 옆에서 바깥으로 뻗는다(몸통 줄 기준: 윗줄 앞다리, 가운뎃줄 뒷다리, 맨 아랫줄 여왕 다리). [파츠, 몸통 왼쪽 위 기준 dx, dy, 회전] — 왼쪽은 좌우 반전(회전 4).
  cfg.startLayout = { insect: [
    ['spider_foreleg', -2, -1, 4], ['spider_foreleg', 2, -1, 0],
    ['spider_shortleg', -2, 1, 4], ['spider_shortleg', 2, 1, 0],
    ['matriarch_leg', -2, 2, 4], ['matriarch_leg', 2, 2, 0],
  ] };
  for (const id of ['dryad_arm', 'dryad_leg', 'beholder_arm', 'treant_leg']) { const d = parts[id]; if (d) { delete d.shape; delete d.rectSize; delete d.attach; d.size = [1, 3]; } } // 12/21 식물·촉수 팔다리는 직선 유지(목록에 ㄱ자 3-2가 생기면서 원래 꺾여 있던 모양이 되살아나는 걸 막는다)
  // ---- 12/17 파츠 모양 통일: 팔·다리·꼬리·날개를 data/shapes.json 목록(3칸 1종·4칸 5종·5칸 6종·6칸 이상 8종, 정·역 포함)의 모양으로 맞춘다. 칸 수는 그대로(능력치·무게 불변).
  // 목록과 이미 같은 모양이면 그대로 두고 번호(shapeId)만 붙인다. 아니면 같은 칸 수 중 접합부를 겹쳤을 때 겹치는 칸이 가장 많은 것(같으면 칸 영역이 작은 것, 그래도 같으면 번호가 앞선 것)으로 바꾼다. 목록에 없는 칸 수(2칸·8칸)는 그대로 둔다.
  {
    const SHP = J('shapes.json').shapes;
    const flip = (cells, w) => cells.map(([x, y]) => [w - 1 - x, y]);
    const rot = (cells, h) => cells.map(([x, y]) => [h - 1 - y, x]);
    const orient = (rows, r) => {
      let cells = [], star = null; rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'S') { star = [x, y]; cells.push([x, y]); } else if (ch === 'X') cells.push([x, y]); }));
      const idx = cells.findIndex((c) => c[0] === star[0] && c[1] === star[1]); let w = Math.max(...rows.map((q) => q.length)), h = rows.length;
      if (r & 4) cells = flip(cells, w);
      for (let i = 0; i < (r & 3); i++) { cells = rot(cells, h); [w, h] = [h, w]; }
      return { cells, star: cells[idx], w, h };
    };
    const toRows = (o) => { const g = Array.from({ length: o.h }, () => Array(o.w).fill('.')); for (const [x, y] of o.cells) g[y][x] = 'X'; return g.map((q) => q.join('')); };
    const loneTop = (o) => o.star[1] === 0 && o.cells.filter((c) => c[1] === 0).length === 1;
    const loneLeft = (o) => o.star[0] === 0 && o.cells.filter((c) => c[0] === 0).length === 1;
    const LINE = new Set(['3-1', '4-1', '5-1']);
    for (const [id, d] of Object.entries(parts)) {
      if (!d || !['arm', 'leg', 'tail', 'wing'].includes(d.slot) || !d.size) continue;
      const cells = d.shape ? d.shape.flatMap((q, y) => [...q].map((c, x) => (c === 'X' ? [x, y] : null)).filter(Boolean)) : Array.from({ length: d.size[0] * d.size[1] }, (_, i) => [i % d.size[0], Math.floor(i / d.size[0])]);
      const n = cells.length, wing = d.slot === 'wing';
      const at = d.attach ? [d.attach[0], d.attach[1]] : d.shape ? cells.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0])[0] : [Math.floor((d.size[0] - 1) / 2), 0];
      const cands = SHP.filter((s) => s.cells === n);
      if (!cands.length) { delete d.shapeId; continue; }
      const old = new Set(cells.map((c) => c.join(',')));
      const ovOf = (o) => o.cells.filter(([x, y]) => old.has((x - o.star[0] + at[0]) + ',' + (y - o.star[1] + at[1]))).length;
      let exact = null, best = null;
      for (const s of cands) for (let r = 0; r < 8; r++) {
        const o = orient(s.rows, r), ov = ovOf(o);
        if (ov === n && !exact) exact = { id: s.id };
        if (!(loneTop(o) || loneLeft(o))) continue;
        const pref = (wing || d.attach?.[2] === 'left' ? loneLeft(o) : loneTop(o)) ? 1 : 0, area = o.w * o.h;
        if (!best || ov > best.ov || (ov === best.ov && (pref > best.pref || (pref === best.pref && area < best.area)))) best = { id: s.id, ov, pref, area, o };
      }
      if (exact) { d.shapeId = exact.id; continue; }
      d.shapeId = best.id;
      if (LINE.has(best.id)) { // 직선: 직사각형으로 둔다(날개는 왼쪽 접합부)
        delete d.shape; delete d.rectSize;
        if (wing) { d.size = [n, 1]; d.attach = [0, 0, 'left']; } else { d.size = [1, n]; delete d.attach; }
      } else {
        d.shape = toRows(best.o); delete d.rectSize; d.size = [best.o.w, best.o.h];
        d.attach = [best.o.star[0], best.o.star[1], loneLeft(best.o) && (wing || !loneTop(best.o)) ? 'left' : 'up'];
      }
      log.push(`모양 통일: ${id} → ${best.id}`);
    }
  }
  // ---- 12/22 특수 파츠(확정안 v9, 시험판은 시작 종족 3종+거미·용 5개만): 종족마다 하나, 시작 몸을 대체하지 않는 추가 파츠. 적 드랍 목록이 아니라 전투 보상 선택지 한 칸을 확률로 대체해 나온다(config.specialDrop, map.js generateRewards).
  // 신체 특수(고블린 왕관·오크 전쟁군주 팔, 기존): 스킬 위력 ×1.5 + 능력치 합계 +3. 장기 특수(스켈레톤·거미·용, 신규): 같은 소켓 일반 장기 최대 합계 +4. 확률·보상 칸 점유·높은 랭크 보정은 미정(문서 v9 값을 임시로 사용).
  {
    cfg.specialDrop = { normal: 0.01, elite: 0.03, chief: 0.1, transcend: 0.2, _comment: '12/22 특수 파츠가 보상 선택지 한 칸을 대체해 나올 확률(그 전투 최고 등급 적 기준). 일반·정예는 사용자 지정, 영웅·초월은 v9 문서 값(미확정).' };
    cfg.specialParts = { goblin: 'goblin_crown', orc: 'warlord_arm', skeleton: 'skeleton_lantern', insect: 'insect_venom_sac', dragon: 'dragon_scale' };
    const sp = (id, d) => { parts[id] = { ...(parts[id] || {}), ...d, special: true }; };
    if (parts.goblin_crown) { parts.goblin_crown.special = true; parts.goblin_crown.stats = { agi: 7, vit: 2, int: -1 }; parts.goblin_crown.skill.power = 0.137; } // 합계 6→9, 위력 0.091→0.137(×1.5)
    if (parts.warlord_arm) { parts.warlord_arm.special = true; parts.warlord_arm.stats = { str: 6, vit: 2, dur: -1 }; parts.warlord_arm.skill.power = 4.209; } // 합계 5→8, 위력 2.806→4.209(×1.5)
    sp('skeleton_lantern', { name: '영혼 등불', race: 'skeleton', slot: 'organ', socket: 'torso', size: [1, 1], stats: { spi: 5 }, traits: ['tenacity'], grade: 'transcend', rank: 'D', core: false, note: '특수 장기(임시 이름·그림). 같은 소켓 일반 장기 최대 합계 1 +4.' });
    sp('insect_venom_sac', { name: '독샘(맹독 주머니)', race: 'insect', slot: 'organ', socket: 'torso', size: [1, 1], stats: { str: 6 }, traits: ['venom'], grade: 'transcend', rank: 'C', core: false, note: '특수 장기(임시 이름·그림). 같은 소켓 일반 장기 최대 합계 2 +4.' });
    sp('dragon_scale', { name: '고룡의 역린(드래곤 하트)', race: 'dragon', slot: 'organ', socket: 'torso', size: [1, 1], stats: { vit: 11 }, traits: ['spellpierce', 'arcane'], grade: 'transcend', rank: 'S', core: false, note: '특수 장기(임시 이름·그림). 같은 소켓 일반 장기 최대 합계 7 +4.' });
    const SPIDS = Object.values(cfg.specialParts);
    for (const u of Object.values(en.units)) if (Array.isArray(u.drops)) u.drops = u.drops.filter((x) => !SPIDS.includes(x)); // 특수 파츠는 적 드랍 목록에서 빼고 확률 굴림으로만 나온다
    for (const u of Object.values(en.units)) { // 특수 파츠만 떨어뜨리던 적(고블린 왕)은 같은 종족 일반 적의 드랍을 대신 쓴다(몸통 제외 후보가 비면 보상이 비어 버림)
      if (!Array.isArray(u.drops) || u.drops.some((x) => parts[x] && parts[x].slot !== 'torso')) continue;
      const kin = Object.values(en.units).find((k) => k.race === u.race && k.grade === 'normal' && Array.isArray(k.drops));
      if (kin) u.drops = [...new Set([...u.drops, ...kin.drops])];
    }
  }
  // 12/24 특수 파츠 나머지 46종 전체 적용(v9 확정표). 신체=기반 파츠를 복사해 새 이름·새 모양·서사 특성 추가·능력치 합 +3(스킬 있음, 위력 ×1.5)/+5(스킬 없음), 장기=1칸 몸통 소켓 단일 능력치(같은 소켓 일반 장기 최대 합 +4). 그림은 임시(기존 템플릿 자동 도트). 확률·보상 칸 점유·높은 랭크 보정은 미정.
  {
    const SPD = [{"race":"harpy","name":"폭풍 날개","base":"harpy_wing","rows":["X...","XXXX"],"skill":false,"trait":"fear","sum":[7,12]},{"race":"lizard","name":"재생 꼬리","base":"lizard_tail","rows":["XXX",".X."],"skill":false,"trait":"clot","sum":[6,11]},{"race":"wolf","name":"만월 아귀 머리","base":"wolf_head","skill":true,"trait":"frenzy","sum":[5,8]},{"race":"golem","name":"영혼 핵심","organ":true,"key":"dur","sum":[2,6],"trait":"steadfast"},{"race":"manticore","name":"독침 합성 꼬리","base":"manticore_tail","rows":["XXXX"],"skill":false,"trait":"lifevessel","sum":[8,13]},{"race":"imp","name":"지옥불 날개","base":"imp_wing","rows":["XXX"],"skill":false,"trait":"ignite","sum":[5,10]},{"race":"dryad","name":"정화의 꽃","organ":true,"key":"vit","sum":[3,7],"trait":"antidote"},{"race":"naga","name":"최면 꼬리","base":"naga_tail","rows":["XXX..","..XXX"],"skill":false,"trait":"stun","sum":[9,14]},{"race":"ghoul","name":"굶주린 아귀 머리","base":"ghoul_head","skill":true,"trait":"lifesteal","sum":[5,8]},{"race":"troll","name":"재생 곤봉 팔","base":"troll_arm","rows":["XX..",".XXX"],"skill":true,"trait":"bulky","sum":[9,12]},{"race":"gargoyle","name":"석화 날개","base":"gargoyle_wing","rows":["XXXX","...X"],"skill":false,"trait":"hardened","sum":[7,12]},{"race":"mycoid","name":"포자낭","organ":true,"key":"vit","sum":[3,7],"trait":"drench"},{"race":"cyclops","name":"거인의 외눈 머리","base":"cyclops_head","skill":true,"trait":"sure","sum":[9,12]},{"race":"minotaur","name":"미궁의 뿔 머리","base":"minotaur_head","skill":true,"trait":"frenzy","sum":[7,10]},{"race":"ogre","name":"대식 곤봉 팔","base":"ogre_arm","rows":["XX...",".XXXX"],"skill":true,"trait":"might","sum":[10,13]},{"race":"beholder","name":"폭군의 눈 머리","base":"beholder_head","skill":true,"trait":"spellpierce","sum":[15,18]},{"race":"gnoll","name":"광기의 웃음 머리","base":"gnoll_head","skill":true,"trait":"fear","sum":[5,8]},{"race":"sahagin","name":"피냄새 지느러미 꼬리","base":"sahagin_sp","skill":false,"trait":"hunter","sum":[4,9]},{"race":"kobold","name":"함정 주머니","organ":true,"key":"agi","sum":[2,6],"trait":"lucky"},{"race":"pixie","name":"요정 가루 날개","base":"pixie_sp","rows":["XX",".X"],"skill":false,"trait":"agile","sum":[5,10]},{"race":"ratman","name":"역병 주머니","organ":true,"key":"vit","sum":[2,6],"trait":"venom"},{"race":"merfolk","name":"바다 노래 머리","base":"merfolk_head","skill":true,"trait":"waterproof","sum":[5,8]},{"race":"abomination","name":"봉합 심장","organ":true,"key":"vit","sum":[2,6],"trait":"tenacity"},{"race":"wyvern","name":"독침 꼬리","base":"wyvern_sp","rows":["XXXX"],"skill":false,"trait":"flight","sum":[7,12]},{"race":"griffin","name":"매의 날개","base":"griffin_sp","rows":["XXXXX"],"skill":false,"trait":"keen","sum":[8,13]},{"race":"treant","name":"나이테 가지 팔","base":"treant_arm","rows":["XXXX"],"skill":true,"trait":"regen","sum":[6,9]},{"race":"cockatrice","name":"석화 눈 머리","base":"cockatrice_head","skill":true,"trait":"stun","sum":[6,9]},{"race":"succubus","name":"매혹의 날개","base":"succubus_sp","rows":["XX",".X"],"skill":false,"trait":"lifesteal","sum":[6,11]},{"race":"specter","name":"한 서린 영혼","organ":true,"key":"spi","sum":[2,6],"trait":"coldblood"},{"race":"scorpion","name":"독침 꼬리","base":"scorpion_sp","rows":["XXX",".X."],"skill":false,"trait":"venom","sum":[7,12]},{"race":"ifrit","name":"불꽃의 램프","organ":true,"key":"int","sum":[3,7],"trait":"ignite"},{"race":"shoggoth","name":"원형질 핵","organ":true,"key":"vit","sum":[3,7],"trait":"regen"},{"race":"arachne","name":"거미줄 방직샘","organ":true,"key":"agi","sum":[3,7],"trait":"drench"},{"race":"basilisk","name":"석화 시선 머리","base":"basilisk_head","skill":true,"trait":"fear","sum":[7,10]},{"race":"behemoth","name":"대지의 심장","organ":true,"key":"vit","sum":[5,9],"trait":"bulky"},{"race":"leviathan","name":"해일 꼬리","base":"leviathan_sp","rows":["XXXX"],"skill":false,"trait":"waterproof","sum":[10,15]},{"race":"phoenix","name":"불사 날개","base":"phoenix_sp","rows":["X...","XXXX"],"skill":false,"trait":"regen","sum":[11,16]},{"race":"kraken","name":"먹물 촉수 팔","base":"kraken_arm","rows":["XX.",".XX"],"skill":true,"trait":"drench","sum":[9,12]},{"race":"hydra","name":"재생 신경절","organ":true,"key":"vit","sum":[5,9],"trait":"regen"},{"race":"asura","name":"분노의 심장","organ":true,"key":"str","sum":[5,9],"trait":"frenzy"},{"race":"vampire","name":"불사의 송곳니 머리","base":"vampire_head","skill":true,"trait":"tenacity","sum":[9,12]},{"race":"illithid","name":"마인드 플레이어 머리","base":"illithid_head","skill":true,"trait":"arcane","sum":[9,12]},{"race":"titan","name":"원초의 주먹","base":"titan_arm","skill":true,"trait":"might","sum":[15,18]},{"race":"worldtree","name":"세계수 씨앗","organ":true,"key":"vit","sum":[7,11],"trait":"regen"},{"race":"lich","name":"생명함","organ":true,"key":"spi","sum":[7,11],"trait":"lifevessel"},{"race":"fenrir","name":"사슬 끊은 아귀 머리","base":"fenrir_head","skill":true,"trait":"execution","sum":[11,14]}];
    const SHPL = J('shapes.json').shapes;
    const cellsOf = (rows) => rows.flatMap((q, y) => [...q].map((c, x) => (c === 'X' ? [x, y] : null)).filter(Boolean));
    const normKey = (cells) => { const mx = Math.min(...cells.map((c) => c[0])), my = Math.min(...cells.map((c) => c[1])); return cells.map(([x, y]) => (x - mx) + ',' + (y - my)).sort().join(';'); };
    const orientAll = (rows) => { const base = []; rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'S' || ch === 'X') base.push([x, y]); })); const out = []; let w = Math.max(...rows.map((q) => q.length)), h = rows.length; for (let r = 0; r < 8; r++) { let c = base.map((q) => q.slice()), cw = w, ch2 = h; if (r & 4) c = c.map(([x, y]) => [cw - 1 - x, y]); for (let i = 0; i < (r & 3); i++) { c = c.map(([x, y]) => [ch2 - 1 - y, x]); [cw, ch2] = [ch2, cw]; } out.push(normKey(c)); } return out; };
    const shapeIdOf = (rows) => { const k = normKey(cellsOf(rows)); const n = cellsOf(rows).length; for (const s of SHPL) if (s.cells === n && orientAll(s.rows).includes(k)) return s.id; return null; };
    const KEYS = ['str', 'agi', 'vit', 'int', 'spi', 'dur'];
    for (const o of SPD) {
      const id = 'sp_' + o.race;
      cfg.specialParts[o.race] = id;
      if (o.organ) {
        parts[id] = { name: o.name, race: o.race, slot: 'organ', socket: 'torso', size: [1, 1], stats: { [o.key]: o.sum[1] }, traits: [o.trait], grade: 'transcend', rank: 'C', core: false, special: true, note: '특수 장기(v9, 12/24 적용). 그림은 임시 템플릿.' };
        continue;
      }
      const b = JSON.parse(JSON.stringify(parts[o.base]));
      const d = { ...b, name: o.name, race: o.race, grade: 'transcend', core: false, special: true, note: '특수 신체 파츠(v9, 12/24 적용). 그림은 임시 템플릿.' };
      delete d.unique; delete d._shape0; delete d._note;
      const delta = o.sum[1] - o.sum[0];
      const st = { ...d.stats }; const top = Object.entries(st).filter(([, v]) => v > 0).sort((a, c) => c[1] - a[1])[0][0]; st[top] += delta; d.stats = st;
      if (d.skill && o.skill) { d.skill = { ...d.skill, power: +(d.skill.power * 1.5).toFixed(3) }; delete d.skill._b; }
      d.traits = [...new Set([...(d.traits || []), o.trait])];
      if (o.rows) {
        const wing = d.slot === 'wing', cells = cellsOf(o.rows);
        d.shape = o.rows; d.size = [Math.max(...o.rows.map((q) => q.length)), o.rows.length]; delete d.rectSize;
        if (wing) { const lc = cells.filter((c) => c[0] === 0).sort((a, c) => a[1] - c[1])[0]; d.attach = [lc[0], lc[1], 'left']; } else { const tc = cells.filter((c) => c[1] === 0).sort((a, c) => a[0] - c[0])[0]; d.attach = [tc[0], tc[1], 'up']; }
        const sid = shapeIdOf(o.rows); if (sid) d.shapeId = sid; else delete d.shapeId;
        if (cells.length === o.rows.length * o.rows[0].length) { delete d.shape; d.size = [o.rows[0].length, o.rows.length]; if (!wing) delete d.attach; }
      }
      parts[id] = d;
    }
    const SPIDS2 = Object.values(cfg.specialParts);
    for (const u of Object.values(en.units)) if (Array.isArray(u.drops)) u.drops = u.drops.filter((x) => !SPIDS2.includes(x));
  }
  // 12/24 시작 건강을 인간 13·고블린 11·스켈레톤 9로 맞춤. 파츠 크기가 능력치 합의 기준이라 각 파츠의 합은 그대로 두고, 건강을 늘린 만큼 같은 파츠의 다른 능력치에서 빼고 줄인 만큼 다른 능력치로 옮긴다(절대값으로 설정, 몇 번을 돌려도 같다).
  const SS = (id, st) => { if (parts[id]) parts[id].stats = st; };
  SS('human_torso', { vit: 6, agi: -1, dur: 0, str: 0 });   // 건강 +3, 방어·힘 −3 (합 5 유지)
  SS('human_head', { int: 2, spi: 2, str: -1, vit: 1 });    // 건강 +1, 지능 −1 (합 4 유지)
  SS('human_arm', { str: 2, agi: 1, vit: 0 });              // 건강 +1(−1→0), 힘 −1 (합 3 유지)
  SS('human_leg', { dur: 1, agi: 1, str: -1, vit: 1 });     // 건강 +1, 민첩 −1 (합 2 유지)
  SS('goblin_hand', { agi: 3, vit: 0, str: -1 });           // 건강 −1, 민첩 +1 (합 2 유지)
  SS('bone_leg', { vit: 2, agi: 2, dur: -1 });              // 건강 −2, 민첩 +2 (합 3 유지)
  SS('bone_marrow', { spi: 1 });                            // 건강 −1, 정신 +1 (합 1 유지)
  // 12/25 불안정(1단계, 칸+팔 기준): 비대화·구조적 결함·손꼬임·큰 파츠 페널티를 불안정 하나로 합친다. 파츠 수 기준은 쓰지 않음(사용자 선택). 칸 점수=기준 칸을 넘은 3칸마다 1(기존 비대화 단계 계산 그대로, 종족별 기준 칸 유지), 팔 점수=팔 3개를 넘은 1개마다 1. 점수 1마다 주는 피해 +8%(광란·손상 스택과 합산)·받는 피해 +16%(문서 시작값, 칸+팔 기준 재확인 필요). 소형화·이동불가는 그대로.
  cfg.instability = { damagePerPoint: 0.08, takenPerPoint: 0.16, armFree: 3, _comment: '12/25 불안정 시작값(임시). 칸+팔 기준으로 승률 재확인 필요.' };
  // 12/25 범위 축소(사용자 요청): 종족 21종(시작 4종+D 7·C 6·B 4)만 적·전리품으로 나오고 나머지는 숨김(삭제 아님, hiddenRaces에 기록), 런은 4층까지. 되돌리려면 meta.encounterRaces를 전체 목록으로, floorCount를 9로.
  {
    const KEEP = ['human', 'goblin', 'orc', 'skeleton', 'wolf', 'lizard', 'harpy', 'imp', 'ghoul', 'dryad', 'sahagin', 'insect', 'golem', 'troll', 'gargoyle', 'naga', 'minotaur', 'manticore', 'cyclops', 'ifrit', 'arachne'];
    const all = [...new Set([...(cfg.meta.encounterRaces || []), ...(cfg.meta.hiddenRaces || [])])];
    cfg.meta.encounterRaces = KEEP;
    cfg.meta.hiddenRaces = all.filter((r) => !KEEP.includes(r));
    cfg.floorCountFull = 9; cfg.floorCount = 4;
  }
  // 12/25 4층 난이도 압축·적 기본 체력 +100·팔 누적 불안정·확장 마디(중계 관절 대체). 원래 9층 표는 *Full로 보관하고 거기서 매번 다시 만든다(몇 번을 돌려도 같은 결과).
  {
    cfg.instability.evaPerPoint = 3; // 12/25 사용자 결정: 불안정 1점마다 회피 −3%p(0 아래로는 내려가지 않음)
    cfg.instability.armCumulative = true; // 팔 점수: 4번째 팔 1점, 5번째 2점, 6번째 3점(누적 1·3·6)
    cfg.enemyHpFlat = 100; // 적 기본 체력 +100: 층·등급·보스 배수를 다 곱한 뒤 더한다(플레이어 hpBase 100과 같은 크기의 고정값)
    parts.body_node = { note: '몸통에 붙이면 그 칸이 몸 칸처럼 작동해, 닿은 변(세 변)에 다른 파츠의 연결점을 하나 더 붙일 수 있어요. 마디끼리는 이어지지 않아요. 칸 수·불안정에는 세지 않아요. 정예 이상 전투에서 낮은 확률로 나와요.', name: '확장 마디', race: 'neutral', slot: 'joint', size: [1, 1], attach: [0, 0], ports: [[0, 0]], stats: {}, traits: [], grade: 'chief', rank: 'D', core: false };
    cfg.joint = { parts: ['body_node'], chanceByGrade: { normal: 0, elite: 0.08, chief: 0.12, transcend: 0.2 }, _comment: '12/25 중계 관절 5종(relay_*)은 더 이상 보상으로 나오지 않는다(데이터는 보관). 대신 1칸 확장 마디가 정예 이상 전투 보상 선택지 한 칸을 낮은 확률로 대체한다(임시 확률).' };
    const Df = cfg.difficulty; Df.floorsFull ??= JSON.parse(JSON.stringify(Df.floors));
    const F = Df.floorsFull, K = 4, step = F.length / K, sc = { hp: [0.65, 1.1, 1.35, 1.6], atk: [0.8, 1.1, 1.3, 1.5] }; // 층별 임시 난이도 손잡이(12/25). 테스트 봇 4종 완주 70%(0.65/0.8 일괄)라 사망이 몰린 1층은 두고 2~4층만 올림, 12/25 사용자 요청으로 2층 이후 한 번 더 상향(완주 24%를 본 뒤)
    const at = (key, t) => { const f = Math.min(F.length - 1, Math.floor(t - 1e-9 > 0 ? t - 1e-9 : t)), fr = Math.max(0, Math.min(1, t - f)); return F[f][key][0] + (F[f][key][1] - F[f][key][0]) * fr; };
    const r3 = (v) => Math.round(v * 1000) / 1000;
    Df.floors = Array.from({ length: K }, (_, k) => { const t0 = k * step, t1 = (k + 1) * step, bf = Math.min(F.length - 1, Math.floor(t1 - 1e-9)); return { hp: [r3(at('hp', t0 + 1e-9) * sc.hp[k]), r3(at('hp', t1) * sc.hp[k])], atk: [r3(at('atk', t0 + 1e-9) * sc.atk[k]), r3(at('atk', t1) * sc.atk[k])], def: [r3(at('def', t0 + 1e-9)), r3(at('def', t1))], bossHpRel: F[bf].bossHpRel }; });
    Df.compressScale = sc;
    Df.boss.rampFloors = 2; // 보스 추가 보정은 2층부터 최대
    Df._compress = '12/25 원래 9층 표(floorsFull)를 4층에 압축: 새 k층의 시작·끝 값 = 원래 표를 (k-1)×2.25~k×2.25층 위치에서 읽은 값. compressScale로 전체를 한 번에 키우거나 줄인다(임시 난이도 손잡이).';
    const G = cfg.grades; G.floorWeightsFull ??= JSON.parse(JSON.stringify(G.floorWeights)); G.floorRankWeightsFull ??= JSON.parse(JSON.stringify(G.floorRankWeights));
    const IDX = [1, 3, 5, 8];
    G.floorWeights = IDX.map((i) => G.floorWeightsFull[i]);
    G.floorRankWeights = { ...G.floorRankWeightsFull, rows: IDX.map((i) => G.floorRankWeightsFull.rows[i]) };
    en.bossRankByFloorFull ??= JSON.parse(JSON.stringify(en.bossRankByFloor));
    en.bossRankByFloor = [['D'], ['D', 'C'], ['C', 'B'], ['B']]; // 4층·남긴 21종(최고 B랭크) 기준
  }
  // 12/24 빌드 확장 1차(사용자 결정 반영, 임시값은 임시 표시): 손상 스택 보너스·반격 특성·마법 반사. 꼬리 계수 5%·손상 하락률 −20%/−15%는 위에서 이미 조정.
  {
    cfg.damageStack = { increments: [6, 10, 14, 18, 22, 26, 30, 34, 38, 42, 46, 50, 54, 58, 62], _comment: '12/25 몸 전체 손상 단계 합(파츠당 최대 3)을 스택으로 보고, 스택이 쌓일수록 한 스택이 주는 증가폭이 커진다(1스택 +6%, 이후 +10·+14·+18…, 차이 +4씩). 누적 주는 직접 피해 +6/16/30/48/70/96/126/160/198/240/286/336/390/448/510%, 15스택 넘으면 마지막 값 유지. 합산 방식(광란·큰 파츠와 같은 자리). 손상 발생 체력 임계 40%→60%(12/25). 받는 피해 증가는 보류.' };
    cfg.counter = { chancePerStack: 15, maxChance: 60, powerPerStack: 0.25, maxPower: 1.0, _comment: '12/24 반격(임시값): 피격 시 확률 = 중첩×15%(최대 60%), 반격 위력 = 가장 쿨타임이 짧은 공격 스킬 위력 × 중첩×25%(최대 100%). 플레이어만. 수치는 사용자 확정 전 임시.' };
    tr.counter = { name: '반격', desc: '피해를 받으면 {chance}% 확률로 가장 쿨타임이 짧은 공격 스킬을 위력 {power}%로 되돌려 친다 (중첩당, 확률 최대 {maxChance}%, 위력 최대 100%) — 임시 수치', chance: 15, power: 25, maxChance: 60 };
    tr.spiked = { ...tr.spiked, desc: '피해를 받으면 {pct}%를 반사 (중첩당, 물리·마법 모두)' };
    for (const id of ['orc_leg', 'troll_torso', 'minotaur_torso', 'ogre_torso', 'gargoyle_arm', 'golem_torso', 'behemoth_torso', 'titan_leg', 'asura_torso', 'vampire_torso']) if (parts[id]) parts[id].traits = [...new Set([...(parts[id].traits || []), 'counter'])];
  }
  applyRedesign({ parts, cfg, env }); // 12/26 재설계 3판: 맨 끝에서 팔 세기·체질·본능·배치 벌을 확정한다
  W('parts.json', parts); W('enemies.json', en); W('config.json', cfg); W('traits.json', tr); W('environments.json', env);
  return log;
}
if (process.argv[1] && process.argv[1].endsWith('tune.mjs')) { const l = tuneAll(); console.log(l.join('\n')); console.log(`(${l.length}건 변경)`); }

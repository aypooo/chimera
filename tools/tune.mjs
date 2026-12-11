// 12/11 밸런스·규칙 정리 패스. genraces가 데이터를 다시 만들어도 같은 결과가 나오도록 멱등으로 짠다(genraces 끝에서 호출, 단독 실행도 가능).
// 하는 일: 층 구조(11전투+보스)·살점 규칙·층별 랭크표·보스 보정·기절 정리·재생=내장 전용·특성 분산·스켈레톤 수정·언데드·파츠 손상/등급 위력 설정.
import fs from 'node:fs';
const J = (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const W = (f, o) => fs.writeFileSync(new URL('../data/' + f, import.meta.url), JSON.stringify(o, null, 2) + '\n');
const SKILL_TRAITS = new Set(['lifesteal', 'venom', 'bleed', 'stun', 'sure', 'pierce', 'spellpierce', 'ignite']);
const EXEMPT = { dragon: ['fireproof'], wyvern: ['fireproof'], sahagin: ['coldblood'] }; // 종족 전체에 붙는 특성은 한도에서 뺀다
const STUN_DROP_RACES = new Set(['insect', 'harpy', 'lizard', 'naga', 'mycoid', 'slime', 'gnoll', 'merfolk', 'abomination', 'shoggoth', 'arachne', 'behemoth', 'leviathan', 'kraken', 'asura', 'illithid', 'titan', 'lich']);
const TRAIT_CAP = 2;

export function tuneAll() {
  const parts = J('parts.json'), en = J('enemies.json'), cfg = J('config.json'), tr = J('traits.json'), env = J('environments.json');
  const log = [];

  // ---- 설정 ----
  cfg.floor.steps = [...Array(10).fill('fight'), 'boss']; // 한 층 = 전투 10회 + 보스(마지막) = 11칸
  cfg.floorClearFlesh = 0; // 층 돌파 살점 없음
  cfg.altarFlesh = 1;
  cfg.skipFleshChanceByFloor = [0.25, 0.2, 0.1, 0.08, 0.065, 0.05, 0.04, 0.03, 0.02]; // 보상을 안 고를 때 살점 확률(층별)
  cfg.grades.floorRankWeights.rows[7] = [0.5, 1, 14, 45, 39.5]; // 8층: B 미만은 거의 안 나온다
  cfg.grades.floorRankWeights.rows[8] = [0, 0.5, 9, 45, 45.5]; // 9층
  cfg.enemyMinHit = [0, 0, 0, 0, 0, 0, 0, 0, 0]; // (시험값 [0.05,0.045,0.04,...]는 너무 세서 꺼 둠) // 적 최소 타격(내 최대 체력 비율×스킬 위력, 층별). 전역 피해 보정 때문에 초반 적 피해가 1로 뭉개지는 것을 막음
  // 12/11 피해·체력 단위 확대: 전역 피해 보정 0.35를 1로 두고 체력 쪽을 ×(1/0.35)로 키워 비율은 같게 유지(반올림에 초반 피해가 1로 뭉개지는 문제 해소)
  cfg.globalDamageMult = 1; cfg.derive.hpBase = 286; cfg.derive.hpPerVit = 7.1; cfg.derive.enemyHpPerVit = 28.6;
  // 12/12 저층 고등급·고랭크 줄이기(사용자: 1층에 바실리스크·고등급이 너무 자주 나옴). B랭크는 1층에서 '가끔 억까' 수준(문 0.3%)
  { const w = cfg.grades.floorWeights; w[0] = [84, 15, 1, 0]; w[1] = [62, 28, 9, 1]; w[2] = [46, 32, 17, 5]; w[3] = [34, 32, 23, 11];
    const r = cfg.grades.floorRankWeights.rows; r[0] = [96.7, 3, 0.3, 0, 0]; r[1] = [82, 16, 2, 0, 0]; r[2] = [64, 30, 6, 0, 0]; r[3] = [46, 38, 14, 2, 0]; }
  cfg.fleshDecay = 0.95; cfg.winFleshChance = { elite: 0.25, chief: 0.45, transcend: 0.65 }; // 살점: 얻은 수가 늘수록 확률 ×0.95^얻은수, 정예 이상 승리 시 보상과 별개로 확률 지급
  cfg.stunCdMult = 1.3; // 기절이 붙은 스킬의 쿨타임 배수
  cfg.gradeSkillPow = { normal: 1, elite: 1.08, chief: 1.16, transcend: 1.25 }; // 파츠 등급별 스킬 위력 배수
  cfg.levelFlatBonus = 0.5;
  cfg.sacrifice.fixedFlesh = 1; // 제단: 요구한 크기의 파츠를 바치면 살점 1개

  // ---- 특성 ----
  tr.regen = { ...tr.regen, desc: '2초당 최대 체력의 {pct}% 회복 (중첩당, 내장 전용)', pct: 1 };
  tr.hardened.pct = 5;
  tr.stun.desc = '이 파츠(와 소켓 장기)의 스킬이 맞힌 적의 스킬 충전을 처음부터 다시 시작시킴 (적은 멈추지 않음, 쿨타임이 길다)';
  tr.steadfast = { ...tr.steadfast, desc: '기절(쿨타임 초기화)을 막을 확률 {pct}% (중첩당, 3중첩이면 면역)' };
  tr.undead = { name: '언데드', desc: '마법 피해 -{pct}% (중첩당, 최대 60%)', pct: 10 };
  delete tr.stun.dur;

  // ---- 파츠 ----
  const byRace = {};
  for (const [id, d] of Object.entries(parts)) { if (d && typeof d === 'object' && d.slot) (byRace[d.race || '?'] ||= []).push(id); }
  // 스켈레톤 몸통에도 언데드
  if (parts.bone_ribcage && !parts.bone_ribcage.traits.includes('undead')) { parts.bone_ribcage.traits.push('undead'); log.push('bone_ribcage +undead'); }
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
  const ENV_RACES = {
    cramped: { goblin: 6, kobold: 5, ratman: 5, insect: 3 }, mud: { orc: 6, ogre: 4, slime: 3, sahagin: 3 }, plague: { skeleton: 6, ghoul: 5, abomination: 3, specter: 3, vampire: 2, lich: 2 },
    nest: { insect: 6, arachne: 5, scorpion: 4 }, cliff: { harpy: 6, wyvern: 4, griffin: 4, phoenix: 2 }, swamp: { lizard: 6, naga: 3, sahagin: 4, hydra: 3, merfolk: 3 },
    bloody: { vampire: 5, gnoll: 4, minotaur: 3, asura: 3, orc: 2 }, dark: { beholder: 5, illithid: 4, specter: 4, shoggoth: 3 }, moonforest: { wolf: 6, fenrir: 4, dryad: 2 },
    quarry: { golem: 6, gargoyle: 3, kobold: 2, titan: 2 }, wasteland: { manticore: 6, scorpion: 3, basilisk: 3, wyvern: 2 }, volcano: { imp: 6, ifrit: 5, phoenix: 3, dragon: 3 },
    oldgrove: { dryad: 6, treant: 5, pixie: 4, worldtree: 3, wolf: 2 }, sunkentemple: { naga: 6, merfolk: 4, kraken: 3, leviathan: 3, sahagin: 3 }, crypt: { ghoul: 6, skeleton: 3, vampire: 3, lich: 3, specter: 2 },
    bridge: { troll: 6, ogre: 2, gnoll: 2 }, cathedral: { gargoyle: 6, succubus: 3, specter: 3, vampire: 2 }, sporecave: { mycoid: 6, shoggoth: 3, abomination: 3, insect: 2 },
    giantsteps: { cyclops: 6, titan: 3, behemoth: 3, ogre: 3 }, labyrinth: { minotaur: 6, basilisk: 3, cockatrice: 3, hydra: 2 }, ogrecamp: { ogre: 6, orc: 3, gnoll: 3, goblin: 2 }, slimepit: { slime: 6, abomination: 3, shoggoth: 3, mycoid: 2 },
  };
  for (const [id, w] of Object.entries(ENV_RACES)) if (env[id]) { env[id].raceWeights = w; delete env[id].raceBias; delete env[id].bias; }
  // 광란: 주는 '직접' 피해만 +20%(지속 피해·보호막 제외), 회피 -10, 시전하려는 순간 확률로 시전 실패(그 스킬 쿨타임 다시)
  Object.assign(tr.frenzy, { desc: '주는 직접 피해 +{pct}% (중첩당, 독·화상 같은 지속 피해와 보호막은 제외), 회피 -{evaLoss}. 스킬을 시전하려는 순간 {resetPct}% 확률(중첩당, 최대 {resetMax}%)로 시전에 실패하고 그 스킬의 쿨타임이 처음부터 다시 돎', resetPct: 15, resetMax: 60 });
  // ---- 12/12 리치 심장 → 라이프 베슬(핵심), 파츠 손상 규칙 개편 ----
  tr.lifevessel = { name: '라이프 베슬', desc: '죽을 때 한 번, 그 전투 동안 전투력 +{pct}%로 체력 {hp}%를 되찾고 부활. 쓰고 나면 이 파츠는 파손돼 다시 발동하지 않음(살점으로 수리)', pct: 30, hp: 50 };
  if (parts.lich_heart) Object.assign(parts.lich_heart, { name: '리치 라이프 베슬', traits: ['lifevessel'], core: true });
  // 손상: 체력이 35% 이하면 파츠 1개, 10% 이하면 2개, 부활(불굴·라이프 베슬) 때 3개에 내구 1칸씩. 파츠당 내구 3칸, 칸마다 능력치·스킬이 줄고 3칸이면 파손(기능 정지). 살점 repairFlesh로 전부 회복.
  cfg.partDamage = { thresholds: [{ hp: 0.35, parts: 1 }, { hp: 0.10, parts: 2 }], reviveParts: 3, maxDur: 3, statLossPerStep: 0.15, skillLossPerStep: 0.12, repairFlesh: 1 };
  W('parts.json', parts); W('enemies.json', en); W('config.json', cfg); W('traits.json', tr); W('environments.json', env);
  return log;
}
if (process.argv[1] && process.argv[1].endsWith('tune.mjs')) { const l = tuneAll(); console.log(l.join('\n')); console.log(`(${l.length}건 변경)`); }

// 12/26 재설계 3판(사용자 승인): 팔 세기 공식, 적 체질과 지역, 종족 본능(2·4파츠), 층별 배치 벌, 불안정 제거.
// tune.mjs의 맨 끝에서 호출한다. 모든 값을 절대값으로 다시 쓰므로 몇 번을 돌려도 결과가 같다.

// ---- 팔 스킬 세기: 초당 피해 = 기준(칸 3개·D랭크·일반) × 칸수/3 × 랭크 × 등급. 위력은 여기서 거꾸로 계산한다. ----
export const ARM_FORMULA = { base: 0.4, cellsRef: 3, rank: { D: 1, C: 1.3, B: 1.7 }, grade: { normal: 1, elite: 1.15, chief: 1.3, transcend: 1.5 }, dotHits: { venom: 0.8, bleed: 0.6, ignite: 0.6 }, specialMult: 1.5 };
// 본능에 맞춘 때리는 방식(없는 팔은 원래 방식 그대로): [쿨타임, 타수, 스킬 이름]
const ARM_SHAPE = {
  naga_arm: [3, 2, '물의 쌍창'], spider_foreleg: [2.6, 2, '독니 연타'], sahagin_arm: [2.8, 3, '삼지창 연속 찌르기'],
  goblin_hand: [4, 1, '기습 할퀴기'], wolf_claw: [4, 1, '물어뜯어 끝내기'], minotaur_axe_arm: [5, 1, '참수'], arachne_arm: [2.8, 1, '독 바늘'],
};
const ARMS = ['cyclops_arm', 'ifrit_arm', 'arachne_arm', 'manticore_arm', 'minotaur_axe_arm', 'naga_arm', 'gargoyle_arm', 'golem_arm', 'troll_arm', 'spider_foreleg', 'goblin_hand', 'orc_arm', 'wolf_claw', 'ghoul_claw', 'human_arm', 'bone_arm', 'lizard_arm', 'imp_arm', 'dryad_arm', 'sahagin_arm'];
const cellCount = (d) => (d.shape ? d.shape.join('').split('X').length - 1 : d.size[0] * d.size[1]);
const r3 = (v) => Math.round(v * 1000) / 1000;
export function armStrength(d) {
  const F = ARM_FORMULA;
  return F.base * (cellCount(d) / F.cellsRef) * F.rank[d.rank || 'D'] * F.grade[d.grade || 'normal'];
}
function setArm(d, gradePow, strength) {
  const sk = d.skill, hits = sk.hits || 1;
  const dot = (d.traits || []).reduce((a, t) => a + (ARM_FORMULA.dotHits[t] || 0), 0); // 독·출혈·점화는 스킬 한 번에 한 번만 묻으므로 그만큼을 타수로 쳐서 뺀다
  sk.power = r3((strength * sk.cd) / (hits + dot) / (gradePow[d.grade || 'normal'] ?? 1)); // 등급 배수(gradeSkillPow)는 게임이 따로 곱하므로 미리 나눈다
}

// ---- 적 체질 ----
export const NATURES = {
  _comment: '12/26 적 체질(적에게만). races: 종족→체질. shell·thick·regrow는 층마다 값이 다르다([1층,2층,3층,4층]). mainShare: 그 지역의 주된 체질이 나올 확률.',
  mainShare: 0.7, minRankMass: 20,
  races: { golem: 'shell', gargoyle: 'shell', insect: 'shell', arachne: 'shell', orc: 'thick', minotaur: 'thick', cyclops: 'thick', human: 'thick', troll: 'regrow', lizard: 'regrow', dryad: 'regrow', skeleton: 'dry', ghoul: 'dry', harpy: 'dry', naga: 'smooth', imp: 'smooth', ifrit: 'smooth', goblin: 'wild', wolf: 'wild', sahagin: 'wild', manticore: 'wild' },
  types: {
    shell: { name: '단단한 몸', icon: '🪨', cut: [3, 7, 14, 22], floorPct: 0.25, rule: '한 대 맞을 때마다 피해가 {cut} 줄어요(원래 피해의 {floorPct}%보다 적어지지는 않아요). 지속 피해는 줄지 않아요.', weak: '묵직한 한 방, 독·출혈·점화', strong: '약하게 여러 번 치는 공격' },
    thick: { name: '질긴 몸', icon: '🐂', cap: [12, 22, 36, 55], over: 0.3, rule: '한 대의 피해 중 {cap}을 넘는 부분은 {over}%만 들어가요.', weak: '여러 번 치는 공격, 독·출혈·점화', strong: '느리고 묵직한 한 방' },
    regrow: { name: '아무는 몸', icon: '🌱', heal: [0.008, 0.012, 0.016, 0.018], rule: '매초 최대 체력의 {heal}%를 회복해요. 독·출혈·점화가 묻어 있는 동안은 아물지 못해요.', weak: '독·출혈·점화, 짧고 강한 공격', strong: '오래 버티는 싸움' },
    dry: { name: '메마른 몸', icon: '🦴', dotRes: 0.85, eva: 12, rule: '독·출혈·점화 피해를 {dotRes}% 덜 받고(스켈레톤·구울은 아예 안 받아요) 회피가 {eva}%p 높아요. 마법은 피하지 못해요.', weak: '마법', strong: '독·출혈·점화, 잘 빗나가는 물리 공격' },
    smooth: { name: '매끈한 몸', icon: '💧', magic: 0.6, rule: '마법 피해를 {magic}%만 받아요.', weak: '물리 공격', strong: '마법' },
    wild: { name: '날뛰는 몸', icon: '🐾', speed: 2, atk: 0.5, rule: '스킬을 {speed}배 빨리 쓰지만 한 대의 세기는 {atk}%예요.', weak: '맞을 때마다 이득을 보는 몸(반격·반사·오크 본능), 튼튼한 보호막', strong: '한 대만 막거나 피하는 몸(골렘·하피 본능)' },
  },
};
const ENV_NATURE = { cramped: 'wild', mud: 'thick', plague: 'dry', nest: 'shell', cliff: 'dry', swamp: 'regrow', bloody: 'thick', dark: 'smooth', moonforest: 'wild', quarry: 'shell', wasteland: 'wild', volcano: 'smooth', oldgrove: 'regrow', sunkentemple: 'smooth', crypt: 'dry', bridge: 'regrow', cathedral: 'shell', sporecave: 'shell', giantsteps: 'thick', labyrinth: 'thick', ogrecamp: 'thick', slimepit: 'smooth' };

// ---- 종족 본능: 2파츠와 4파츠의 값(4파츠가 켜지면 2파츠 값 대신 4파츠 값을 쓴다). text의 {키}는 값에서 채운다. ----
const T = (two, four, text) => ({ two, four, text });
export const INSTINCTS = {
  ifrit: T({ per: 0.7, max: 14 }, { per: 2.2, max: 44 }, '싸움이 1초 길어질 때마다 주는 피해 +{per}% (최대 +{max}%)'),
  cyclops: T({ mult: 1.5 }, { mult: 2.2 }, '네 번째 스킬마다 피해 {mult}배'),
  skeleton: T({ hp: 6 }, { hp: 28 }, '쓰러지면 전투마다 한 번 체력 {hp}%로 다시 조립'),
  troll: T({ heal: 7 }, { heal: 25 }, '체력이 처음 절반 아래로 내려가면 최대 체력의 {heal}% 회복 (전투마다 한 번)'),
  sahagin: T({ per: 1, max: 15 }, { per: 2.8, max: 42 }, '같은 적을 때릴 때마다 주는 피해 +{per}% (최대 +{max}%, 대상을 바꾸면 처음부터)'),
  imp: T({ mult: 1.4 }, { mult: 1.85 }, '세 번째 스킬마다 피해 {mult}배'),
  naga: T({ sec: 0.08 }, { sec: 0.14 }, '맞힐 때마다 그 적의 모든 스킬 충전을 {sec}초 되돌림'),
  golem: T({ cap: 13 }, { cap: 7 }, '한 대에 잃는 체력이 최대 체력의 {cap}%를 넘지 않음'),
  lizard: T({ shield: 2 }, { shield: 5 }, '전투 시작과 8초마다 최대 체력의 {shield}%만큼 보호막'),
  manticore: T({ chance: 11 }, { chance: 27 }, '공격 스킬이 {chance}% 확률로 한 번 더 나감'),
  dryad: T({ regen: 0.25 }, { regen: 0.65 }, '전투 중 매초 최대 체력의 {regen}% 회복'),
  ghoul: T({ heal: 7 }, { heal: 21 }, '적의 체력을 처음 절반 아래로 깎으면 최대 체력의 {heal}% 회복 (적마다 한 번)'),
  insect: T({ per: 0.6, max: 8 }, { per: 2, max: 26 }, '맞힐 때마다 그 적의 피해 -{per}% (최대 -{max}%)'),
  wolf: T({ speed: 20 }, { speed: 95 }, '노리는 적의 체력이 절반 아래면 스킬 충전 속도 +{speed}%'),
  gargoyle: T({ cut: 30 }, { cut: 85 }, '전투 시작 후 7초 동안 받는 직접 피해 -{cut}%'),
  human: T({ per: 1 }, { per: 3.2 }, '몸에 섞인 종족 하나마다 주는 피해 +{per}% (최대 8종)'),
  orc: T({ sec: 0.1 }, { sec: 0.32 }, '맞을 때마다 내 모든 스킬 충전을 {sec}초 당김'),
  goblin: T({ speed: 50 }, { speed: 180 }, '전투 시작 후 5초 동안 스킬 충전 속도 +{speed}%'),
  arachne: T({ sec: 1.75 }, { sec: 5.5 }, '적의 첫 스킬들이 {sec}초 늦게 나감'),
  minotaur: T({ mult: 1.85 }, { mult: 3.9 }, '전투의 처음 세 스킬 피해 {mult}배'),
  harpy: T({ sec: 24 }, { sec: 9 }, '전투 시작 {sec}초 뒤부터 {sec}초마다 공격 하나를 피하고, 다음 스킬 피해 1.5배'),
};
const fill = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k]);

// ---- 층별 배치 벌 ----
export const LAYOUT_RULE = {
  _comment: '12/26 층별 배치 벌: fromFloor층부터 층마다 kinds 중 하나가 무작위로 걸린다(직전 층과 다른 것). 걸린 파츠는 그 층 동안 스킬 위력(꼬리 추가타 포함)이 powerLoss만큼 준다. 몸통·장기·확장 마디는 걸리지 않는다.',
  fromFloor: 2, powerLoss: 0.3,
  kinds: {
    up: { name: '쏟아지는 돌', text: '위로 드러난 파츠', how: '몸을 위에서 내려다봤을 때 각 세로줄에서 가장 위에 있는 파츠' },
    down: { name: '솟는 가시', text: '아래로 드러난 파츠', how: '각 세로줄에서 가장 아래에 있는 파츠' },
    left: { name: '왼쪽 칼바람', text: '왼쪽으로 드러난 파츠', how: '각 가로줄에서 가장 왼쪽에 있는 파츠' },
    right: { name: '오른쪽 칼바람', text: '오른쪽으로 드러난 파츠', how: '각 가로줄에서 가장 오른쪽에 있는 파츠' },
    same: { name: '밀어내는 살', text: '같은 부위끼리 닿은 파츠', how: '팔과 팔처럼 같은 부위가 변으로 맞닿은 파츠(몸통 제외)' },
    diff: { name: '낯가리는 살', text: '다른 부위와 닿은 파츠', how: '팔과 다리처럼 다른 부위가 변으로 맞닿은 파츠(몸통 제외)' },
  },
};

// ---- 적 세기: 옛 층별 표에 곱하는 값(12/26 자동 플레이: 문을 아무렇게나 고르면 완주 약 10%, 지역을 보고 고르면 약 20%) ----
export const DIFFICULTY_SCALE = { hp: [0.75, 0.63, 0.58, 0.55], atk: [0.88, 0.8, 0.78, 0.75] };

export function applyRedesign({ parts, cfg, env }) {
  for (const id of ARMS) {
    const d = parts[id];
    if (ARM_SHAPE[id]) { const [cd, hits, name] = ARM_SHAPE[id]; Object.assign(d.skill, { cd, hits, name }); }
    setArm(d, cfg.gradeSkillPow, armStrength(d));
  }
  setArm(parts.sp_troll, cfg.gradeSkillPow, armStrength(parts.troll_arm) * ARM_FORMULA.specialMult); // 특수 팔 = 같은 종족 일반 팔 세기 × 1.5
  setArm(parts.warlord_arm, cfg.gradeSkillPow, armStrength(parts.orc_arm) * ARM_FORMULA.specialMult);
  cfg.armFormula = ARM_FORMULA;
  cfg.natures = NATURES;
  for (const [id, n] of Object.entries(ENV_NATURE)) env[id].nature = n;
  env.cramped.mods = { speedMult: 0.95 }; env.cramped.effectText = '행동이 약간 느려집니다.'; // 비대화가 없어져 원래 효과가 걸릴 일이 없다
  for (const [race, I] of Object.entries(INSTINCTS)) cfg.raceBonus[race] = [2, 4].map((at) => { const v = at === 2 ? I.two : I.four; return { at, inst: v, text: fill(I.text, v) }; });
  cfg.layoutRule = LAYOUT_RULE;
  { // 새 규칙(체질·약해진 작은 팔·불안정 피해 보너스 삭제)에 맞춘 적 세기. tune.mjs가 floors를 매번 새로 만든 뒤에 곱하므로 겹치지 않는다
    const S = DIFFICULTY_SCALE;
    cfg.difficulty.floors.forEach((f, i) => { f.hp = f.hp.map((v) => r3(v * S.hp[i])); f.atk = f.atk.map((v) => r3(v * S.atk[i])); });
    cfg.difficulty.redesignScale = S;
  }
  delete cfg.instability;
  cfg.noSizePenalty = true; // 불안정과 함께 비대화·구조적 결함·손꼬임·큰 파츠 벌도 쓰지 않는다(소형화 보너스와 이동 불가는 유지)
}

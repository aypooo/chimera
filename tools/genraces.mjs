// 기획서 52종 중 새로 넣는 종족을 한 표(SPECS)에서 만들어 data/parts.json · enemies.json · config.json 에 반영한다.
// 쓰는 법: node tools/genraces.mjs  (다시 돌려도 안전: gen:true 로 표시한 항목을 지우고 다시 만든다)
// 파츠 스탯 규칙(기존과 동일): 스탯 합 = 칸 수 + (핵심 파츠 +1) + 랭크 보정(C+1·B+2·A+4·S+6, 12/11 사용자 지정).
import fs from 'node:fs';
import { tuneAll } from './tune.mjs';
const J = (f) => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
import RACE_BONUS from './racebonus.mjs';
const W = (f, o) => fs.writeFileSync(new URL('../data/' + f, import.meta.url), JSON.stringify(o, null, 2) + '\n');
const RB = { D: 0, C: 1, B: 2, A: 4, S: 6 };
const KO = { str: '힘', agi: '민첩', vit: '건강', int: '지능', spi: '정신', dur: '내구' };

// 가중치 문자열 'vit3 str2' → 합이 total이 되도록 배분(펜 스탯 하나는 -1)
function dist(total, w, pen) {
  const ws = Object.fromEntries(w.trim().split(/\s+/).map((t) => [t.slice(0, 3), +t.slice(3) || 1]));
  const keys = Object.keys(ws);
  let p = null;
  if (pen !== false) { p = pen || ['agi', 'int', 'str', 'dur', 'spi', 'vit'].find((k) => !ws[k]); }
  const target = total + (p ? 1 : 0), sum = keys.reduce((a, k) => a + ws[k], 0);
  const raw = keys.map((k) => [k, (target * ws[k]) / sum]);
  const out = Object.fromEntries(raw.map(([k, v]) => [k, Math.floor(v)]));
  let left = target - Object.values(out).reduce((a, b) => a + b, 0);
  raw.sort((a, b) => (b[1] % 1) - (a[1] % 1));
  for (let i = 0; left > 0; i = (i + 1) % raw.length, left--) out[raw[i][0]]++;
  const res = {};
  for (const k of keys) if (out[k]) res[k] = out[k];
  if (p) res[p] = (res[p] || 0) - 1;
  return res;
}
const cellsOf = (size, shape) => (shape ? shape.join('').split('X').length - 1 : size[0] * size[1]);
const SH = { dwing: { shape: ['.XXX', 'XXXX'], size: [4, 2], attach: [0, 1, 'left'] }, wing: { shape: ['XXX', 'XX.'], size: [3, 2], attach: [0, 0, 'left'] }, swing: { shape: ['XX', 'X.'], size: [2, 2], attach: [0, 0, 'left'] }, tail: { shape: ['X.', 'XX', '.X'], size: [2, 3], attach: [0, 0, 'up'] }, stail: { shape: ['X', 'X'], size: [1, 2], attach: [0, 0, 'up'] } };
const EFF = { venom: { type: 'poison', dps: 2, dur: 4 }, bleed: { type: 'bleed', dps: 2, dur: 3 }, stun: { type: 'stun', dur: 1.5 } };
// 12/11 신규 특성(예리함·사냥꾼·관통 / 마법 전용: 비전 증폭·마력 관통·점화·주문 가속) 배치: 부품 id → 특성
const TRAIT_ADD = { ifrit_head: ['ignite'], lich_head: ['arcane'], illithid_head: ['spellpierce'], phoenix_head: ['ignite'], specter_head: ['quicken'], succubus_head: ['arcane'], pixie_head: ['quicken'], dragon_head: ['spellpierce'], leviathan_head: ['keen'], kraken_head: ['spellpierce'],
  asura_arm: ['keen'], behemoth_arm: ['pierce'], fenrir_arm: ['hunter'], wyvern_arm: ['keen'], scorpion_arm: ['pierce'], arachne_arm: ['keen'], basilisk_arm: ['hunter'], titan_arm: ['pierce'], hydra_arm: ['hunter'], vampire_arm: ['keen'], worldtree_head: ['quicken'], ifrit_heart: ['fireproof'], phoenix_heart: ['fireproof'], dragon_heart: ['fireproof'], lich_heart: ['coldblood'], specter_heart: ['coldblood'], shoggoth_heart: ['antidote'], hydra_heart: ['antidote'], basilisk_heart: ['antidote'], kraken_heart: ['clot'], behemoth_heart: ['steadfast'], titan_heart: ['steadfast'], worldtree_heart: ['antidote', 'clot'], gnoll_arm: ['keen'], kobold_arm: ['keen'] };
// 적 종족이 쓰는 신규 특성(적은 스킬 귀속이 없어 종족 특성으로 처리)
const RACE_TRAIT_ADD = { phoenix: ['ignite', 'arcane'], illithid: ['spellpierce'], specter: ['quicken'], succubus: ['arcane'], pixie: ['quicken'], asura: ['keen'], fenrir: ['hunter'], wyvern: ['keen'], scorpion: ['pierce'], arachne: ['keen'], basilisk: ['hunter'], dragon: ['spellpierce', 'fireproof'], titan: ['pierce', 'steadfast'], shoggoth: ['antidote'], hydra: ['antidote'], behemoth: ['pierce', 'steadfast'], lich: ['arcane', 'spellpierce', 'coldblood'], ifrit: ['ignite', 'fireproof'] };
// 몸 전체(장기 제외 모든 파츠)에 붙는 특성 — 몸이 완성되면 3중첩 이상이라 사실상 면역
const ALL_PART_TRAIT = { sahagin: 'coldblood', dragon: 'fireproof', wyvern: 'fireproof' };
const BONUS = {
  brute: [{ at: 2, atk: 1.1, text: '물리 피해 +10%' }, { at: 4, maxHp: 1.12, text: '최대 체력 +12%' }],
  tank: [{ at: 2, def: 1.12, text: '방어 +12%' }, { at: 4, maxHp: 1.12, mdef: 1.1, text: '최대 체력 +12%, 마방 +10%' }],
  fast: [{ at: 2, speed: 1.06, text: '속도 +6%' }, { at: 4, eva: 5, speed: 1.04, text: '회피 +5, 속도 +4%' }],
  mage: [{ at: 2, matk: 1.1, text: '마법 피해 +10%' }, { at: 4, matk: 1.1, mdef: 1.12, text: '마법 피해 +10%, 마방 +12%' }],
  regen: [{ at: 2, heal: 0.05, text: '전투 후 회복 +5%p' }, { at: 4, heal: 0.05, maxHp: 1.1, text: '전투 후 회복 +5%p, 최대 체력 +10%' }],
  wild: [{ at: 2, atk: 1.08, speed: 1.04, text: '물리 피해 +8%, 속도 +4%' }, { at: 4, atk: 1.08, eva: 4, text: '물리 피해 +8%, 회피 +4' }],
  mythic: [{ at: 2, atk: 1.12, matk: 1.12, text: '물리·마법 피해 +12%' }, { at: 4, def: 1.15, mdef: 1.15, maxHp: 1.15, text: '방어·마방·최대 체력 +15%' }],
};
// 스킬 표기: [이름, 'phys'|'magic', 쿨타임, 타수, (계수 f, 기본 0.3)]  power = f×cd/타수
const skill = (s, f0) => {
  const [name, type, cd, hits = 1, f = f0, barrier] = s; // barrier: 보호막 지속 시간(초). 있으면 피해가 아니라 보호막 스킬
  const power = Math.round(((f * cd * (type === 'magic' ? 1.2 : 1)) / hits) * 1000) / 1000; // 마법 스킬 계수 ×1.2(12/11)
  const o = { name, type, cd, power, base: type === 'magic' ? 'int' : 'str' };
  if (hits > 1) o.hits = hits;
  if (barrier) { o.barrier = barrier; return o; }
  const tot = power * hits;
  if (tot >= 1.9) o.acc = 70; else if (tot >= 1.4) o.acc = 80;
  // 위력이 큰 스킬은 쿨타임을 늘린다(12/11 규칙, config.cdScaleApplied)
  o.cd = Math.round(o.cd * (tot >= 2.0 ? 1.45 : tot >= 1.5 ? 1.3 : tot >= 1.0 ? 1.15 : 1) * 10) / 10;
  return o;
};

// ───────── 종족 표 ─────────
// t=몸통 {s:[가로,세로], w:가중치, k:소켓수}, h=머리, a=팔, l=다리, x=특수 슬롯(wing/swing/tail/stail), o=[심장 w, 뇌 w]
// tr=유닛 특성(일반), up={elite:[…],chief:[…],transcend:[…]} 등급별 추가 특성, nm=[일반,정예,우두머리,초월] 이름, b=종족 보너스
export const SPECS = [
  // ── D (6) ──
  { id: 'gnoll', name: '놀', rank: 'D', ramp: 'rust', b: 'wild', tr: ['agile'], up: { elite: ['execution'], chief: ['frenzy'], transcend: ['tenacity'] },
    nm: ['놀 사냥꾼', '놀 추격자', '놀 무리장', '하이에나 군주'], t: { s: [2, 2], w: 'vit3 str1' }, h: { w: 'str2 int1', sk: ['웃음소리', 'magic', 5.0, 1, 0.2], tr: ['stun'] }, a: { s: [1, 3], w: 'str3 agi1', sk: ['물어뜯기', 'phys', 2.0, 2], tr: ['bleed'] }, l: { s: [1, 3], w: 'agi3 vit1' }, o: ['vit1', 'int1'] },
  { id: 'sahagin', name: '사하긴', rank: 'D', ramp: 'teal', b: 'fast', tr: ['lifesteal'], up: { elite: ['agile'], chief: ['frenzy'], transcend: ['execution'] },
    nm: ['사하긴 창병', '사하긴 사냥꾼', '사하긴 사제', '심해의 왕'], t: { s: [2, 2], w: 'vit2 agi2' }, h: { w: 'str2 agi1', sk: ['날카로운 이빨', 'phys', 4.0, 1, 0.25], tr: ['bleed'] }, a: { s: [1, 3], w: 'str2 agi2', sk: ['삼지창 찌르기', 'phys', 2.4, 2] }, l: { s: [1, 2], w: 'agi2 vit1' }, x: { k: 'stail', n: '사하긴 지느러미 꼬리', w: 'agi2 vit1', sk: ['꼬리 후려치기', 'phys', 3.0, 1] }, o: ['vit1', 'agi1'] },
  { id: 'kobold', name: '코볼트', rank: 'D', ramp: 'rust', b: 'fast', tr: ['plunder'], up: { elite: ['agile'], chief: ['tenacity'], transcend: ['execution'] },
    nm: ['코볼트 광부', '코볼트 함정꾼', '코볼트 족장', '용의 사제'], t: { s: [2, 2], w: 'vit2 dur1' }, h: { w: 'int2 agi1', sk: ['함정 신호', 'magic', 5.0, 1, 0.2] }, a: { s: [1, 2], w: 'agi2 str1', sk: ['곡괭이질', 'phys', 2.2, 1] }, l: { s: [1, 2], w: 'agi2 vit1' }, o: ['vit1', 'int1'] },
  { id: 'pixie', name: '픽시', rank: 'D', ramp: 'violet', b: 'mage', tr: ['agile'], up: { elite: ['flight'], chief: ['venom'], transcend: ['tenacity'] },
    nm: ['픽시', '숲 픽시', '여왕 픽시', '달빛 요정왕'], t: { s: [2, 2], w: 'int2 agi1' }, h: { w: 'int2 spi1', sk: ['가루 뿌리기', 'magic', 4.0, 1, 0.25], tr: ['venom'] }, a: { s: [1, 2], w: 'int2 agi1', sk: ['요정 마법', 'magic', 2.2, 1] }, l: { s: [1, 2], w: 'agi2 int1' }, x: { k: 'swing', n: '픽시 날개', w: 'agi2 int1' }, o: ['int1', 'spi1'] },
  { id: 'ratman', name: '래트맨', rank: 'D', ramp: 'flesh', b: 'wild', tr: ['agile'], up: { elite: ['venom'], chief: ['tenacity'], transcend: ['regen'] },
    nm: ['래트맨 병사', '래트맨 역병사', '래트맨 군주', '역병의 왕'], t: { s: [2, 2], w: 'vit2 agi1' }, h: { w: 'str1 int2', sk: ['역병 숨결', 'magic', 5.0, 1, 0.22], tr: ['venom'] }, a: { s: [1, 3], w: 'agi2 str2', sk: ['갉아먹기', 'phys', 1.8, 2], tr: ['bleed'] }, l: { s: [1, 2], w: 'agi2 vit1' }, x: { k: 'stail', n: '래트맨 긴 꼬리', w: 'agi2 vit1', sk: ['꼬리 채찍', 'phys', 3.0, 1] }, o: ['vit1', 'int1'] },
  { id: 'merfolk', name: '인어', rank: 'D', ramp: 'teal', b: 'regen', tr: ['regen'], up: { elite: ['agile'], chief: ['lifesteal'], transcend: ['tenacity'] },
    nm: ['인어', '산호 인어', '해구의 노래꾼', '심해의 세이렌'], t: { s: [2, 3], w: 'vit2 spi2' }, h: { w: 'spi2 int2', sk: ['바다의 노래', 'magic', 5.0, 1, 0.24], tr: ['stun'] }, a: { s: [1, 3], w: 'int2 spi1', sk: ['물대포', 'magic', 2.6, 1] }, l: { s: [1, 3], w: 'agi2 vit1' }, o: ['vit1', 'spi1'], noLeg: true },
  // ── C (8) ──
  { id: 'abomination', name: '어보미네이션', rank: 'C', ramp: 'flesh', b: 'regen', tr: ['regen', 'spiked'], up: { elite: ['hardened'], chief: ['venom'], transcend: ['tenacity'] },
    nm: ['어보미네이션', '꿰맨 거인', '합성 실패작', '완성되지 못한 신'], t: { s: [3, 3], w: 'vit3 dur2', k: 2 }, h: { w: 'str2 vit1', sk: ['비명', 'magic', 5.5, 1, 0.22], tr: ['stun'] }, a: { s: [1, 4], w: 'str3 vit1', sk: ['뭉개기', 'phys', 3.0, 1] }, l: { s: [1, 3], w: 'vit2 dur1' }, o: ['vit1', 'int1'] },
  { id: 'wyvern', name: '와이번', rank: 'C', ramp: 'moss', b: 'wild', tr: ['venom', 'agile'], up: { elite: ['spiked'], chief: ['hardened'], transcend: ['frenzy'] },
    nm: ['어린 와이번', '와이번', '독침 와이번', '고룡의 후예'], t: { s: [2, 4], w: 'vit2 str1 agi1', k: 2 }, h: { w: 'str2 agi1', sk: ['물어뜯기', 'phys', 3.6, 1, 0.28], tr: ['bleed'] }, a: { wing: true, w: 'str2 agi2', sk: ['날개 발톱', 'phys', 2.2, 2] }, l: { s: [1, 3], w: 'agi2 vit1' }, x: { k: 'tail', n: '와이번 독침 꼬리', w: 'str2 vit1 agi1', sk: ['독침', 'phys', 3.0, 2], tr: ['venom'] }, o: ['vit1', 'agi1'] },
  { id: 'griffin', name: '그리핀', rank: 'C', ramp: 'rust', b: 'fast', tr: ['agile', 'frenzy'], up: { elite: ['flight'], chief: ['lifesteal'], transcend: ['tenacity'] },
    nm: ['어린 그리핀', '그리핀', '왕실 그리핀', '천공의 군주'], t: { s: [3, 2], w: 'vit2 agi1 str1', k: 2 }, h: { w: 'str2 agi1', sk: ['부리 찍기', 'phys', 3.4, 1, 0.28] }, a: { s: [1, 3], w: 'str2 agi2', sk: ['급강하 발톱', 'phys', 2.4, 2], tr: ['bleed'] }, l: { s: [1, 3], w: 'agi3 vit1' }, x: { k: 'wing', n: '그리핀 날개', w: 'agi3 vit1 str1' }, o: ['vit1', 'agi1'] },
  { id: 'treant', name: '트렌트', rank: 'C', ramp: 'moss', b: 'tank', tr: ['regen', 'hardened'], up: { elite: ['spiked'], chief: ['tenacity'], transcend: ['regen'] },
    nm: ['어린 트렌트', '트렌트', '고목 수호자', '숲의 대부'], t: { s: [3, 3], w: 'vit3 dur3', k: 2 }, h: { w: 'spi2 vit1', sk: ['잎새 폭풍', 'magic', 4.5, 1, 0.24] }, a: { s: [1, 4], w: 'str3 dur1', sk: ['가지 휘두르기', 'phys', 3.2, 1] }, l: { s: [1, 3], w: 'vit2 dur2' }, o: ['vit1', 'spi1'] },
  { id: 'cockatrice', name: '코카트리스', rank: 'C', ramp: 'bone', b: 'wild', tr: ['venom', 'agile'], up: { elite: ['frenzy'], chief: ['execution'], transcend: ['tenacity'] },
    nm: ['코카트리스 새끼', '코카트리스', '석화 수탉', '바실리스크의 알'], t: { s: [2, 3], w: 'vit2 agi1' }, h: { w: 'int2 spi1', sk: ['석화의 시선', 'magic', 4.0, 1, 0.26], tr: ['stun'] }, a: { s: [1, 3], w: 'int2 agi2', sk: ['석화 가루', 'magic', 2.4, 2] }, l: { s: [1, 3], w: 'agi2 vit1' }, x: { k: 'swing', n: '코카트리스 날개', w: 'agi2 vit1' }, o: ['vit1', 'int1'] },
  { id: 'succubus', name: '서큐버스', rank: 'C', ramp: 'crimson', b: 'mage', tr: ['lifesteal'], up: { elite: ['agile'], chief: ['venom'], transcend: ['tenacity'] },
    nm: ['서큐버스', '매혹의 서큐버스', '악몽의 여왕', '타락의 군주'], t: { s: [2, 3], w: 'int2 vit1 agi1' }, h: { w: 'int3 spi1', sk: ['매혹', 'magic', 5.0, 1, 0.24], tr: ['stun'] }, a: { s: [1, 3], w: 'int2 agi1', sk: ['생기 흡수', 'magic', 2.8, 1], tr: ['lifesteal'] }, l: { s: [1, 3], w: 'agi2 int1' }, x: { k: 'swing', n: '서큐버스 박쥐 날개', w: 'agi2 int2' }, o: ['int1', 'spi1'] },
  { id: 'specter', name: '스펙터', rank: 'C', ramp: 'slate', b: 'mage', tr: ['undead', 'agile'], up: { elite: ['venom'], chief: ['lifesteal'], transcend: ['tenacity'] },
    nm: ['스펙터', '원혼', '한 맺힌 망령', '저승의 사자'], t: { s: [2, 3], w: 'spi2 int2 vit1' }, h: { w: 'int3 spi2', sk: ['공포의 시선', 'magic', 5.0, 1, 0.24], tr: ['stun'] }, a: { s: [1, 3], w: 'int2 spi1', sk: ['냉기 손길', 'magic', 2.6, 1] }, l: { s: [1, 3], w: 'agi2 spi1' }, o: ['spi1', 'int1'] },
  { id: 'scorpion', name: '자이언트 스콜피온', rank: 'C', ramp: 'rust', b: 'tank', tr: ['venom', 'hardened'], up: { elite: ['spiked'], chief: ['execution'], transcend: ['tenacity'] },
    nm: ['사막 전갈', '거대 전갈', '독침 전갈왕', '모래의 폭군'], t: { s: [3, 2], w: 'vit2 dur2 str1', k: 2 }, h: { w: 'str2 dur1', sk: ['집게 물기', 'phys', 3.4, 1, 0.28] }, a: { s: [1, 3], w: 'str3 dur1', sk: ['집게 내리치기', 'phys', 3.0, 1] }, l: { s: [1, 3], w: 'agi2 vit1' }, x: { k: 'tail', n: '전갈 독침 꼬리', w: 'str2 dur1 vit1', sk: ['치명 독침', 'phys', 3.2, 2], tr: ['venom'] }, o: ['vit1', 'dur1'] },
  // ── B (4) ──
  { id: 'ifrit', name: '이프리트', rank: 'B', ramp: 'crimson', b: 'mage', tr: ['frenzy'], up: { elite: ['venom'], chief: ['execution'], transcend: ['tenacity'] },
    nm: ['이프리트', '불길의 이프리트', '화염 대공', '재의 술탄'], t: { s: [2, 3], w: 'int2 vit2 spi1' }, h: { w: 'int3 spi1', sk: ['화염 숨결', 'magic', 4.5, 1, 0.28] }, a: { s: [1, 4], w: 'int3 str1', sk: ['불꽃 채찍', 'magic', 2.6, 2], tr: ['ignite'] }, l: { s: [1, 3], w: 'agi2 int1' }, o: ['int1', 'spi1'] },
  { id: 'shoggoth', name: '쇼고스', rank: 'B', ramp: 'violet', b: 'regen', tr: ['regen', 'frenzy'], up: { elite: ['venom'], chief: ['spiked'], transcend: ['tenacity'] },
    nm: ['쇼고스', '굶주린 쇼고스', '심연의 덩어리', '고대의 노예주'], t: { s: [3, 3], w: 'vit3 str2 int1', k: 2 }, h: { w: 'int2 spi2', sk: ['정신 오염', 'magic', 5.0, 1, 0.26], tr: ['stun'] }, a: { s: [1, 4], w: 'str3 vit2', sk: ['촉수 후리기', 'phys', 2.6, 2] }, l: { s: [1, 3], w: 'vit3 str1' }, o: ['vit1', 'int1'] },
  { id: 'arachne', name: '아라크네', rank: 'B', ramp: 'violet', b: 'wild', tr: ['venom'], up: { elite: ['agile'], chief: ['lifesteal'], transcend: ['tenacity'] },
    nm: ['아라크네', '직조하는 아라크네', '독거미 여왕', '운명을 짜는 자'], t: { s: [2, 3], w: 'vit2 agi2 int1' }, h: { w: 'int2 agi1', sk: ['실 토하기', 'magic', 4.5, 1, 0.26], tr: ['stun'] }, a: { s: [1, 3], w: 'agi3 str2', sk: ['독 바늘', 'phys', 2.2, 2], tr: ['venom'] }, l: { s: [1, 3], w: 'agi3 vit1' }, o: ['vit1', 'int1'] },
  { id: 'basilisk', name: '바실리스크', rank: 'B', ramp: 'moss', b: 'tank', tr: ['venom', 'hardened'], up: { elite: ['execution'], chief: ['spiked'], transcend: ['tenacity'] },
    nm: ['바실리스크', '석화 바실리스크', '왕뱀', '죽음의 시선'], t: { s: [3, 2], w: 'vit2 dur2 str2', k: 2 }, h: { w: 'str2 int2', sk: ['석화 시선', 'magic', 5.0, 1, 0.3], tr: ['stun'] }, a: { s: [1, 3], w: 'str3 dur1', sk: ['독니 물기', 'phys', 3.0, 1], tr: ['venom'] }, l: { s: [1, 3], w: 'vit2 dur1' }, x: { k: 'tail', n: '바실리스크 꼬리', w: 'str2 dur1 vit1', sk: ['꼬리 후려치기', 'phys', 3.4, 1] }, o: ['vit1', 'dur1'] },
  // ── A (8) : 기획서상 종족 내부 등급 없음(1종 1유닛). 보스용 초월 유닛만 따로 둔다 ──
  { id: 'behemoth', name: '베히모스', rank: 'A', ramp: 'rust', b: 'mythic', tr: ['frenzy', 'hardened'], up: { transcend: ['tenacity'] }, nm: ['베히모스', null, null, '대지의 군주 베히모스'], t: { s: [3, 3], w: 'vit4 str3 dur2', k: 3 }, h: { size: [3, 3], w: 'str3 dur1', sk: ['뿔 들이받기', 'phys', 4.5, 1, 0.3] }, a: { s: [2, 3], w: 'str4 dur1', sk: ['대지 강타', 'phys', 3.4, 1], tr: ['stun'] }, l: { s: [1, 3], w: 'vit2 str1' }, o: ['vit1', 'str1'] },
  { id: 'leviathan', name: '레비아탄', rank: 'A', ramp: 'teal', b: 'mythic', tr: ['hardened', 'regen'], up: { transcend: ['tenacity'] }, nm: ['레비아탄', null, null, '심연의 지배자 레비아탄'], t: { s: [3, 3], w: 'vit4 dur3 int1', k: 3 }, h: { w: 'str3 vit1', sk: ['해일 포효', 'phys', 5.0, 1, 0.3], tr: ['stun'] }, a: { s: [1, 4], w: 'str3 int1', sk: ['해류 채찍', 'phys', 2.8, 2] }, l: { s: [1, 3], w: 'vit2 dur1' }, x: { k: 'tail', n: '레비아탄 꼬리', w: 'str3 vit2', sk: ['꼬리 쓸기', 'phys', 3.6, 1] }, o: ['vit1', 'dur1'] },
  { id: 'phoenix', name: '피닉스', rank: 'A', ramp: 'crimson', b: 'mythic', tr: ['regen', 'tenacity'], up: { transcend: ['frenzy'] }, nm: ['피닉스', null, null, '영원의 불꽃 피닉스'], t: { s: [2, 3], w: 'vit2 int2 agi1' }, h: { w: 'int3 spi1', sk: ['재의 숨결', 'magic', 4.5, 1, 0.3] }, a: { s: [1, 3], w: 'int3 agi1', sk: ['불꽃 깃털', 'magic', 2.4, 2], tr: ['bleed'] }, l: { s: [1, 3], w: 'agi2 vit1' }, x: { k: 'wing', n: '피닉스 불꽃 날개', w: 'agi3 int2' }, o: ['vit1', 'int1'] },
  { id: 'kraken', name: '크라켄', rank: 'A', ramp: 'violet', b: 'mythic', tr: ['regen', 'hardened'], up: { transcend: ['tenacity'] }, nm: ['크라켄', null, null, '난파선의 군주 크라켄'], t: { s: [3, 3], w: 'vit4 str2 dur2', k: 3 }, h: { w: 'str2 int2', sk: ['먹물 분사', 'magic', 5.0, 1, 0.28], tr: ['stun'] }, a: { s: [1, 4], w: 'str3 vit2', sk: ['촉수 조이기', 'phys', 2.8, 2], tr: ['bleed'] }, l: { s: [1, 3], w: 'vit2 str1' }, o: ['vit1', 'int1'] },
  { id: 'hydra', name: '히드라', rank: 'A', ramp: 'moss', b: 'mythic', tr: ['regen', 'venom'], up: { transcend: ['tenacity'] }, nm: ['히드라', null, null, '불사의 히드라'], t: { s: [3, 3], w: 'vit4 str3 dur1', k: 3 }, h: { w: 'str3 int1', sk: ['독 브레스', 'magic', 4.0, 1, 0.3], tr: ['venom'] }, a: { s: [1, 4], w: 'str3 agi1', sk: ['머리 물기', 'phys', 2.4, 2], tr: ['bleed'] }, l: { s: [1, 3], w: 'vit2 str1' }, x: { k: 'tail', n: '히드라 꼬리', w: 'str2 vit2', sk: ['꼬리 후려치기', 'phys', 3.4, 1] }, o: ['vit1', 'str1'] },
  { id: 'asura', name: '아수라', rank: 'A', ramp: 'crimson', b: 'mythic', tr: ['frenzy', 'execution'], up: { transcend: ['tenacity'] }, nm: ['아수라', null, null, '삼면육비 아수라'], t: { s: [3, 3], w: 'vit3 str3 agi2', k: 3 }, h: { w: 'str3 agi1', sk: ['분노의 일갈', 'phys', 5.0, 1, 0.28], tr: ['stun'] }, a: { s: [1, 4], w: 'str4 agi1', sk: ['육비 난타', 'phys', 2.0, 3] }, a2: { size: [3, 2], shape: ['X..', 'XXX'], attach: [2, 1, 'right'], w: 'str4 agi1', sk: ['수라의 일격', 'phys', 3.4, 1] }, l: { s: [1, 3], w: 'agi2 vit1' }, o: ['vit1', 'str1'] },
  { id: 'vampire', name: '뱀파이어', rank: 'A', ramp: 'crimson', b: 'mythic', tr: ['undead', 'lifesteal'], up: { transcend: ['tenacity'] }, nm: ['뱀파이어', null, null, '혈족의 시조 뱀파이어'], t: { s: [2, 3], w: 'int2 vit2 agi1' }, h: { w: 'int3 spi1', sk: ['피의 속삭임', 'magic', 4.5, 1, 0.3], tr: ['lifesteal'] }, a: { s: [1, 3], w: 'agi3 int1', sk: ['흡혈 손톱', 'phys', 2.2, 2], tr: ['lifesteal'] }, l: { s: [1, 3], w: 'agi2 vit1' }, x: { k: 'wing', n: '뱀파이어 박쥐 날개', w: 'agi3 int2' }, o: ['int1', 'vit1'] },
  { id: 'illithid', name: '일리시드', rank: 'A', ramp: 'violet', b: 'mythic', tr: ['tenacity', 'hardened'], up: { transcend: ['lifesteal'] }, nm: ['일리시드', null, null, '정신을 먹는 자 일리시드'], t: { s: [2, 3], w: 'int3 spi2 vit1' }, h: { w: 'int4 spi2', sk: ['정신 파쇄', 'magic', 4.5, 1, 0.3], tr: ['stun'] }, a: { s: [1, 4], w: 'int3 agi1', sk: ['촉수 두뇌 흡입', 'magic', 2.6, 2], tr: ['lifesteal'] }, l: { s: [1, 3], w: 'vit2 agi1' }, o: ['int1', 'spi1'] },
  // ── S (5) ──
  { id: 'dragon', name: '드래곤', rank: 'S', ramp: 'crimson', b: 'mythic', tr: ['hardened', 'spiked'], up: { transcend: ['tenacity'] }, nm: ['드래곤', null, null, '고대룡'], t: { s: [2, 4], w: 'vit3 str3 dur3', k: 4 }, h: { size: [2, 3], w: 'str2 int2', sk: ['용의 숨결', 'magic', 4.5, 1, 0.32], tr: ['bleed'] }, a: { s: [1, 3], w: 'str4 dur1', sk: ['용발톱', 'phys', 2.6, 2] }, l: { shape: ['XX', '.X', '.X'], size: [2, 3], attach: [0, 0, 'left'], w: 'vit2 dur1' }, x: { k: 'dwing', n: '드래곤 날개', w: 'agi2 str2 dur1' }, y: { n: '드래곤 꼬리', size: [2, 4], shape: ['X.', 'XX', '.X', '.X'], attach: [0, 0, 'up'], w: 'str2 agi1 dur1' }, o: ['vit1', 'str1'] },
  { id: 'titan', name: '타이탄', rank: 'S', ramp: 'bone', b: 'mythic', tr: ['regen', 'hardened'], up: { transcend: ['tenacity'] }, nm: ['타이탄', null, null, '신들의 적 타이탄'], t: { s: [4, 4], w: 'vit4 str3 dur3', k: 4 }, h: { size: [3, 3], w: 'str3 spi2', sk: ['거인의 일갈', 'magic', 5.0, 1, 0.3], tr: ['stun'] }, a: { s: [2, 4], w: 'str5 dur1', sk: ['거인의 주먹', 'phys', 3.4, 1] }, l: { s: [2, 4], w: 'vit2 str1' }, o: ['vit1', 'str1'] },
  { id: 'worldtree', name: '세계수 화신', rank: 'S', ramp: 'moss', b: 'mythic', tr: ['regen', 'hardened'], up: { transcend: ['tenacity'] }, nm: ['세계수 화신', null, null, '세계수의 의지'], t: { s: [4, 4], w: 'vit4 spi3 dur3', k: 4 }, h: { size: [3, 3], w: 'spi3 int2', sk: ['생명의 장막', 'magic', 9.0, 1, 0.2, 8] }, a: { s: [2, 4], w: 'spi3 str2', sk: ['뿌리 채찍', 'phys', 2.8, 2], tr: ['bleed'] }, l: { s: [2, 4], w: 'vit2 dur2' }, o: ['vit1', 'spi1'] },
  { id: 'lich', name: '리치', rank: 'S', ramp: 'slate', b: 'mythic', tr: ['undead', 'regen'], up: { transcend: ['lifesteal'] }, nm: ['리치', null, null, '영겁의 리치'], t: { s: [2, 3], w: 'int3 spi3 vit1' }, h: { w: 'int4 spi2', sk: ['죽음의 마법', 'magic', 4.5, 1, 0.32], tr: ['stun'] }, a: { s: [1, 4], w: 'int4 spi1', sk: ['뼈 창', 'magic', 2.4, 2], tr: ['venom'] }, l: { s: [1, 3], w: 'vit2 spi1' }, o: ['spi1', 'int1'] },
  { id: 'fenrir', name: '펜리르', rank: 'S', ramp: 'slate', b: 'mythic', tr: ['lifesteal', 'frenzy'], up: { transcend: ['tenacity'] }, nm: ['펜리르', null, null, '신을 삼키는 늑대'], t: { s: [3, 3], w: 'vit3 str3 agi2', k: 3 }, h: { w: 'str3 agi1', sk: ['신의 아귀', 'phys', 4.5, 1, 0.32], tr: ['bleed'] }, a: { s: [1, 4], w: 'str4 agi2', sk: ['사슬 끊는 발톱', 'phys', 2.2, 3], tr: ['bleed'] }, l: { s: [1, 3], w: 'agi3 vit1' }, o: ['vit1', 'agi1'] },
];

// ───────── 생성 ─────────
function build() {
  const parts = J('parts.json'), en = J('enemies.json'), cfg = J('config.json');
  // 이전에 만든 것 지우기
  for (const k of Object.keys(parts)) if (parts[k]?.gen) delete parts[k];
  for (const k of Object.keys(en.units)) if (en.units[k]?.gen) delete en.units[k];
  for (const k of Object.keys(en.races)) if (en.races[k]?.gen) delete en.races[k];
  en.bosses = en.bosses.filter((b) => en.units[b]);
  cfg.wingTop = [...new Set([...(cfg.wingTop || []), 'dragon', 'wyvern'])]; cfg.noStartArms = [...new Set([...(cfg.noStartArms || []), 'wyvern'])]; cfg.legSide = [...new Set([...(cfg.legSide || []), 'dragon'])];
  for (const k of cfg.genRaces || []) delete cfg.raceBonus[k];
  const report = [];
  for (const r of SPECS) {
    const rb = RB[r.rank], id = r.id, P = {};
    const mk = (key, slot, name, size, w, o = {}) => {
      const shape = o.shape, cells = cellsOf(size, shape), core = !!o.core;
      const total = cells + (core ? 1 : 0) + rb + (o.add || 0);
      const stats = dist(total, w, o.pen);
      const d = { name, race: id, slot, size, stats, traits: [...new Set([...(o.tr || []), ...(TRAIT_ADD[`${id}_${key}`] || [])])], grade: o.grade || 'normal', rank: r.rank, core };
      if (shape) { d.shape = shape; d.attach = o.attach; }
      if (o.sock) d.sockets = { type: o.sock[0], count: o.sock[1] };
      if (o.socket) d.socket = o.socket;
      if (o.skill) d.skill = o.skill;
      d.gen = true;
      parts[`${id}_${key}`] = d; P[key] = d;
      return d;
    };
    mk('torso', 'torso', `${r.name} 몸통`, r.t.s, r.t.w, { sock: ['torso', r.t.k || 1], tr: r.t.tr });
    mk('head', 'head', `${r.name} 머리`, r.h.size || [2, 2], r.h.w, { sock: ['head', 1], skill: skill(r.h.sk, 0.22), tr: r.h.tr });
    mk('arm', r.a.wing ? 'wing' : 'arm', r.a.wing ? `${r.name} 앞날개` : `${r.name} 팔`, r.a.wing ? SH.wing.size : r.a.s, r.a.w, { skill: skill(r.a.sk, 0.3), tr: r.a.tr, shape: r.a.wing ? SH.wing.shape : undefined, attach: r.a.wing ? SH.wing.attach : undefined }); // 와이번처럼 팔 대신 날개를 가진 종족
    if (r.a2) mk('arm2', 'arm', `${r.name} 윗팔`, r.a2.size, r.a2.w, { shape: r.a2.shape, attach: r.a2.attach, skill: skill(r.a2.sk, 0.3), tr: r.a2.tr }); // 팔이 두 쌍인 종족(아수라)
    mk('leg', 'leg', `${r.name} 다리`, r.l.shape ? r.l.size : r.l.s, r.l.w, { tr: r.l.tr, shape: r.l.shape, attach: r.l.attach });
    if (r.y) mk('tail', 'tail', r.y.n, r.y.size, r.y.w, { shape: r.y.shape, attach: r.y.attach });
    if (r.x) {
      const sh = SH[r.x.k], slot = r.x.k.includes('wing') ? 'wing' : 'tail';
      mk('sp', slot, r.x.n, sh.size, r.x.w, { shape: sh.shape, attach: sh.attach, core: true, grade: 'chief', skill: r.x.sk ? skill(r.x.sk, 0.25) : undefined, tr: r.x.tr });
    }
    mk('heart', 'organ', `${r.name} 심장`, [1, 1], r.o[0], { socket: 'torso', pen: false });
    mk('brain', 'organ', `${r.name} 뇌`, [1, 1], r.o[1], { socket: 'head', pen: false, core: true, grade: 'elite' });
    // 유닛
    const hasTiers = r.rank !== 'A' && r.rank !== 'S';
    const grades = hasTiers ? ['normal', 'elite', 'chief', 'transcend'] : ['normal'];
    const dropsFor = (g) => {
      const base = ['arm', 'leg', 'torso', 'heart', ...(r.a2 ? ['arm2'] : [])];
      if (g !== 'normal' || !hasTiers) base.push('head', 'brain');
      if ((g === 'chief' || g === 'transcend' || !hasTiers) && P.sp) base.push('sp');
      return base.map((k) => `${id}_${k}`);
    };
    const mkSkill = (part, cdMul, powMul) => {
      const s = P[part]?.skill; if (!s) return null;
      const o = { name: s.name, type: s.type, cd: Math.round(s.cd * cdMul * 10) / 10, power: Math.round(s.power * powMul * 1000) / 1000, base: s.base };
      if (s.hits) o.hits = s.hits;
      if (s.acc) o.acc = s.acc;
      if (s.barrier) o.barrier = s.barrier;
      for (const t of P[part].traits || []) if (EFF[t]) o.effects = [{ ...EFF[t] }];
      return o;
    };
    const GI = { normal: 0, elite: 1, chief: 2, transcend: 3 };
    const ids = {};
    const addUnit = (uid, name, g, boss) => {
      const gi = GI[g];
      const traits = [...r.tr, ...(RACE_TRAIT_ADD[id] || []), ...['elite', 'chief', 'transcend'].filter((x) => GI[x] <= gi).flatMap((x) => r.up[x] || [])];
      const cdMul = [1, 0.92, 0.85, 0.78][gi], powMul = [1, 1, 1.05, 1.1][gi];
      const skills = [mkSkill('arm', cdMul, powMul), ...(r.a2 ? [mkSkill('arm2', cdMul, powMul)] : [])];
      if (gi >= 1 || !hasTiers) skills.push(mkSkill('head', cdMul, powMul));
      if (P.sp?.skill && (gi >= 2 || !hasTiers)) skills.push(mkSkill('sp', cdMul, powMul));
      en.units[uid] = { name, race: id, tier: 'normal', stats: {}, traits: [...new Set(traits)], skills: skills.filter(Boolean), drops: dropsFor(g), grade: g, gen: true };
      if (boss) en.units[uid].bossOnly = true;
      return uid;
    };
    const race = { name: r.name, rank: r.rank, gen: true };
    if (hasTiers) {
      for (const g of grades) { const u = addUnit(`${id}_${g}`, r.nm[GI[g]], g); race[g] = [u]; if (g === 'transcend') en.bosses.push(u); }
    } else {
      race.normal = [addUnit(`${id}_normal`, r.nm[0], 'normal')];
      race.elite = []; race.chief = []; race.transcend = [];
      const b = addUnit(`${id}_boss`, r.nm[3], 'transcend', true);
      en.bosses.push(b);
    }
    en.races[id] = race;
    for (const d of Object.values(parts)) if (d.race === id && d.slot !== 'organ' && ALL_PART_TRAIT[id]) d.traits = [...new Set([...(d.traits || []), ALL_PART_TRAIT[id]])]; // 몸 전체 특성
    cfg.raceBonus[id] = (RACE_BONUS[id] || BONUS[r.b]).map((x) => ({ ...x }));
    report.push([r.name, r.rank, Object.keys(P).map((k) => `${k}${Object.values(P[k].stats).reduce((a, b) => a + b, 0)}`).join(' ')]);
  }
  // raceBonus 배열에는 gen 표시를 못 붙이므로 만든 종족 id 목록을 따로 둔다
  cfg.genRaces = SPECS.map((s) => s.id);
  cfg.meta.encounterRaces = [...new Set([...(cfg.meta.encounterRaces || []), ...SPECS.map((x) => x.id)])]; // 신규 종족은 적·전리품으로 등장(시작 종족은 meta.startRaces 4종만, 12/12 혈통 규칙)
  cfg.meta.raceCost = { D: 10, C: 20, B: 40, A: 70, S: 120 };
  for (const [id, tiers] of Object.entries(RACE_BONUS)) cfg.raceBonus[id] = tiers.map((x) => ({ ...x })); // 12/11: 전 종족 보너스 표 적용
  W('parts.json', parts); W('enemies.json', en); W('config.json', cfg);
  tuneAll(); // 12/11 정리 패스(층 구조·기절·특성 분산 등)
  return report;
}
if (process.argv[1] && process.argv[1].endsWith('genraces.mjs')) { const rep = build(); console.log(rep.map((x) => x.join(' | ')).join('\n')); }

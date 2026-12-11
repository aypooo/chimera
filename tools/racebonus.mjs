// 종족 보너스 표(12/11 전체 재조정). 같은 종족 파츠(장기 포함)가 작동 중인 개수가 at 이상이면 켜진다(인간만 3/6, 나머지 2/4).
// 키: atk/matk/def/mdef/maxHp/speed = 배수, eva = 더하기, heal = 전투 후 회복 %p.
// 예산(대략): D 8~10% → C 10~12% → B 12~14% → A 두 스탯 → S 두세 스탯 (1단계 / 2단계)
const NAME = { atk: '물리 피해', matk: '마법 피해', def: '방어', mdef: '마방', maxHp: '최대 체력', speed: '속도' };
const text = (o) => Object.entries(o).filter(([k]) => k !== 'at').map(([k, v]) => k === 'eva' ? `회피 +${v}` : k === 'heal' ? `전투 후 회복 +${Math.round(v * 100)}%p` : `${NAME[k]} +${Math.round((v - 1) * 100)}%`).join(', ');
const T = (at, o) => ({ at, ...o, text: text(o) });
const P = (a, b, at = [2, 4]) => [T(at[0], a), T(at[1], b)];
const RB = {
  human: P({ heal: 0.1 }, { def: 1.1, mdef: 1.1 }, [3, 6]),
  // D
  goblin: P({ eva: 5 }, { speed: 1.08, atk: 1.06 }),
  orc: P({ atk: 1.1 }, { maxHp: 1.15, def: 1.05 }),
  skeleton: P({ def: 1.12 }, { matk: 1.08, mdef: 1.12 }),
  harpy: P({ speed: 1.06, eva: 3 }, { eva: 4, atk: 1.06 }),
  lizard: P({ heal: 0.05 }, { def: 1.08, maxHp: 1.08 }),
  wolf: P({ atk: 1.08 }, { speed: 1.08, atk: 1.06 }),
  imp: P({ matk: 1.08 }, { matk: 1.06, speed: 1.08 }),
  dryad: P({ heal: 0.06 }, { mdef: 1.12, matk: 1.06 }),
  ghoul: P({ atk: 1.08 }, { heal: 0.06, maxHp: 1.08 }),
  mycoid: P({ heal: 0.04, mdef: 1.06 }, { matk: 1.1, maxHp: 1.08 }),
  gnoll: P({ atk: 1.08 }, { atk: 1.04, speed: 1.06 }),
  sahagin: P({ speed: 1.06 }, { eva: 5, atk: 1.06 }),
  kobold: P({ eva: 6 }, { eva: 3, speed: 1.08 }),
  pixie: P({ matk: 1.08, eva: 3 }, { matk: 1.08, mdef: 1.1 }),
  ratman: P({ speed: 1.06 }, { atk: 1.06, heal: 0.04 }),
  merfolk: P({ mdef: 1.1 }, { heal: 0.05, matk: 1.08 }),
  // C
  insect: P({ speed: 1.06, eva: 2 }, { atk: 1.1, eva: 3 }),
  golem: P({ def: 1.15 }, { maxHp: 1.15, mdef: 1.08 }),
  naga: P({ matk: 1.1 }, { mdef: 1.15, eva: 3 }),
  troll: P({ maxHp: 1.1 }, { heal: 0.08, atk: 1.06 }),
  gargoyle: P({ def: 1.12, mdef: 1.08 }, { def: 1.06, maxHp: 1.12 }),
  minotaur: P({ atk: 1.12 }, { def: 1.08, speed: 1.05 }),
  ogre: P({ atk: 1.1 }, { maxHp: 1.15, atk: 1.04 }),
  slime: P({ heal: 0.05 }, { mdef: 1.15, maxHp: 1.1 }),
  beholder: P({ matk: 1.12 }, { mdef: 1.15, eva: 4 }),
  abomination: P({ maxHp: 1.1 }, { atk: 1.1, heal: 0.05 }),
  wyvern: P({ atk: 1.08, speed: 1.04 }, { atk: 1.08, eva: 4 }),
  griffin: P({ speed: 1.08 }, { eva: 5, atk: 1.08 }),
  treant: P({ def: 1.12 }, { maxHp: 1.12, heal: 0.04 }),
  cockatrice: P({ matk: 1.08, eva: 2 }, { speed: 1.06, matk: 1.08 }),
  succubus: P({ matk: 1.1 }, { matk: 1.06, heal: 0.04, eva: 3 }),
  specter: P({ eva: 5 }, { matk: 1.1, mdef: 1.12 }),
  scorpion: P({ def: 1.1 }, { atk: 1.1, speed: 1.04 }),
  // B
  manticore: P({ atk: 1.06, matk: 1.06 }, { eva: 4, speed: 1.05 }),
  cyclops: P({ atk: 1.12 }, { maxHp: 1.1, def: 1.06 }),
  ifrit: P({ matk: 1.12 }, { matk: 1.06, speed: 1.06 }),
  shoggoth: P({ heal: 0.06 }, { maxHp: 1.15, mdef: 1.1 }),
  arachne: P({ speed: 1.06, atk: 1.06 }, { atk: 1.08, eva: 5 }),
  basilisk: P({ def: 1.12 }, { maxHp: 1.12, atk: 1.08 }),
  // A
  behemoth: P({ atk: 1.12, maxHp: 1.08 }, { def: 1.15, maxHp: 1.1 }),
  leviathan: P({ atk: 1.1, maxHp: 1.08 }, { def: 1.15, heal: 0.06 }),
  phoenix: P({ matk: 1.1, heal: 0.05 }, { speed: 1.08, eva: 5 }),
  kraken: P({ atk: 1.12, def: 1.06 }, { maxHp: 1.15, mdef: 1.1 }),
  hydra: P({ atk: 1.08, heal: 0.06 }, { maxHp: 1.15, atk: 1.06 }),
  asura: P({ atk: 1.14 }, { speed: 1.1, atk: 1.06 }),
  vampire: P({ atk: 1.08, heal: 0.06 }, { matk: 1.1, speed: 1.05, heal: 0.04 }),
  illithid: P({ matk: 1.14 }, { mdef: 1.15, speed: 1.08 }),
  // S
  dragon: P({ atk: 1.14, matk: 1.14 }, { def: 1.15, mdef: 1.15, maxHp: 1.15 }),
  titan: P({ atk: 1.16, maxHp: 1.1 }, { def: 1.18, maxHp: 1.12 }),
  worldtree: P({ heal: 0.08, maxHp: 1.12 }, { def: 1.12, mdef: 1.12, matk: 1.1 }),
  lich: P({ matk: 1.16, mdef: 1.1 }, { matk: 1.08, heal: 0.06, speed: 1.06 }),
  fenrir: P({ atk: 1.14, speed: 1.08 }, { speed: 1.08, atk: 1.1, eva: 5 }),
};
export default RB;

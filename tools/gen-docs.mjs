// 게임 데이터(data/*.json)와 계산 코드(src/combat.js)에서 참고 문서를 만든다. 손으로 고친 문서는 낡으므로 항상 이 스크립트로 다시 만든다.
// 사용: node tools/gen-docs.mjs [출력 폴더(기본 docs/)]   ·   번들(tools/bundle.mjs) 때 함께 실행된다.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { enemyUnit } from '../src/combat.js';
import { raceChances, envFeasible } from '../src/map.js';
import { partShape } from '../src/body.js';

const root = new URL('../', import.meta.url).pathname;
const out = process.argv[2] || `${root}docs/`;
mkdirSync(out, { recursive: true });
const load = (f) => { const j = JSON.parse(readFileSync(`${root}data/${f}.json`)); delete j._comment; return j; };
const D = Object.fromEntries(['config', 'body', 'parts', 'traits', 'enemies', 'environments'].map((f) => [f, load(f)]));
const sh = (c) => { try { return execSync(c, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const kst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
const dirty = sh('git status --porcelain -- src data') ? ' (+커밋 안 한 변경 포함)' : '';
const head = (title, note = '') => `# ${title}\n\n> 자동 생성 문서 — 직접 고치지 마세요. 생성: ${kst} KST · 커밋 ${sh('git rev-parse --short HEAD') || 'local'} (v${readFileSync(new URL('../VERSION', import.meta.url), 'utf8').trim()})${dirty}\n> 다시 만들기: \`node tools/gen-docs.mjs\`${note ? `\n> ${note}` : ''}\n\n`;
const readJson = (p) => { try { return JSON.parse(readFileSync(`${root}${p}`, 'utf8')); } catch { return null; } };
const write = (f, s) => writeFileSync(`${out}${f}`, s);
const tbl = (cols, rows) => `| ${cols.join(' | ')} |\n|${cols.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.map((c) => String(c ?? '').replace(/\|/g, '/')).join(' | ')} |`).join('\n')}\n`;
const pct = (x) => `${Math.round(x * 100)}%`;
const SLOT = { arm: '팔', leg: '다리', head: '머리', torso: '몸통', organ: '장기', wing: '날개', tail: '꼬리' };
const GRADE = D.config.grades.names;
const raceName = (id) => D.enemies.races[id]?.name || id;
const stats = (s) => Object.entries(s || {}).map(([k, v]) => `${{ str: '힘', agi: '민첩', vit: '건강', int: '지능', dur: '내구', spi: '정신' }[k] || k}${v > 0 ? '+' : ''}${v}`).join(' ');
const traitName = (t) => D.traits[t]?.name || t;
const traitDesc = (id) => { const t = D.traits[id]; if (!t) return ''; return String(t.desc || '').replace(/\{(\w+)\}/g, (_, k) => t[k] ?? `{${k}}`); };

const parts = Object.entries(D.parts).filter(([k]) => !k.startsWith('_'));
const skillText = (s) => s ? `${s.name} (${s.type === 'magic' ? '마법' : s.type === 'phys' ? '물리' : s.type}${s.base ? `·${{ str: '힘', int: '지능', agi: '민첩' }[s.base] || s.base}` : ''}) 쿨 ${s.cd}s · 위력 ${s.power}${s.hits > 1 ? `×${s.hits}` : ''}${s.acc ? ` · 명중 ${s.acc}` : ''}${s.sure ? ' · 필중' : ''}${s.desc ? ` — ${s.desc}` : ''}` : '';

// 1. 종족
{
  let s = head('종족 정보');
  const rows = Object.entries(D.enemies.races).map(([id, r]) => {
    const own = parts.filter(([, p]) => p.race === id);
    return [r.name, id, r.rank || '', [...(r.normal || []), ...(r.elite || [])].map((u) => D.enemies.units[u]?.name || u).join(', '), (r.chief || []).map((u) => D.enemies.units[u]?.name || u).join(', '), (r.transcend || []).map((u) => D.enemies.units[u]?.name || u).join(', '), own.length];
  });
  s += tbl(['종족', 'id', '랭크', '일반·정예', '영웅', '초월', '파츠 수'], rows);
  s += `\n## 종족 보너스 (작동 파츠+장기 수 단계)\n\n\`\`\`json\n${JSON.stringify(D.config.raceBonus, null, 1).slice(0, 6000)}\n\`\`\`\n`;
  write('races.md', s);
}
// 2. 파츠
{
  let s = head('파츠 목록', `총 ${parts.length}개. 칸 수 = 모양 크기.`);
  const byRace = {};
  for (const [id, p] of parts) (byRace[p.race || '-'] ??= []).push([id, p]);
  for (const [race, list] of Object.entries(byRace)) {
    s += `\n## ${raceName(race)} (${list.length})\n\n` + tbl(['id', '이름', '부위', '크기', '등급', '랭크', '핵심', '능력치', '특성', '스킬'],
      list.map(([id, p]) => [id, p.name, SLOT[p.slot] || p.slot, p.shape ? `${p.shape.join('').replace(/\./g, '').length}칸(꺾임 ${p.shape[0].length}×${p.shape.length})` : (p.size || []).join('×'), GRADE[p.grade] || p.grade, p.rank, p.core ? '●' : '', stats(p.stats), (p.traits || []).map(traitName).join(', '), skillText(p.skill)]));
  }
  write('parts.md', s);
}
// 3. 스킬(파츠·적 공통)
{
  let s = head('스킬 목록', '파츠 스킬은 파츠 기준 값(등급 위력 배수·레벨 보너스 적용 전).');
  const rows = parts.filter(([, p]) => p.skill).map(([id, p]) => ['파츠', p.name, raceName(p.race), p.skill.name, p.skill.type, p.skill.base || '', p.skill.cd, p.skill.power, p.skill.hits || 1, p.skill.acc ?? 100, p.skill.sure ? '필중' : '', p.skill.desc || '']);
  for (const [id, u] of Object.entries(D.enemies.units)) for (const k of u.skills || []) rows.push(['적', u.name, raceName(u.race), k.name, k.type, k.base || '', k.cd, k.power, k.hits || 1, k.acc ?? 100, k.sure ? '필중' : '', k.desc || '']);
  s += tbl(['출처', '이름', '종족', '스킬', '속성', '바탕', '쿨(초)', '위력', '타수', '명중', '', '설명'], rows);
  write('skills.md', s);
}
// 4. 특성
{
  let s = head('특성 목록');
  s += tbl(['id', '이름', '설명', '수치'], Object.entries(D.traits).filter(([k]) => !k.startsWith('_') && typeof D.traits[k] === 'object').map(([id, t]) => [id, t.name, traitDesc(id), Object.entries(t).filter(([k, v]) => typeof v === 'number').map(([k, v]) => `${k}=${v}`).join(' ')]));
  write('traits.md', s);
}
// 5. 적 (층별 실제 체력·공격)
{
  let s = head('적 유닛', '체력·공격은 enemyUnit()으로 계산한 실제값(해당 층 첫 전투 / 마지막 일반 전투 기준, 보스는 보스 보정 포함).');
  const rows = Object.entries(D.enemies.units).map(([id, u]) => {
    const f = (floor, fight, boss) => { try { const e = enemyUnit(D, id, { fight, floor, boss, diff: 1 }); return `${e.maxHp}/${Math.round(e.atk)}`; } catch { return '-'; } };
    return [u.name, raceName(u.race), GRADE[u.grade] || u.grade, stats(u.stats), (u.traits || []).map(traitName).join(', '), (u.skills || []).map((k) => k.name).join(', '), f(1, 0), f(1, 9), f(5, 44), f(9, 88), f(9, 98, true)];
  });
  s += tbl(['이름', '종족', '등급', '기본 능력치', '특성', '스킬', '1층 첫 전투 체력/공격', '1층 10전', '5층 중반', '9층 중반', '9층 보스'], rows);
  s += `\n## 보스 후보\n\n${(D.enemies.bosses || []).map((b) => D.enemies.units[b]?.name || b).join(', ')}\n\n층별 보스 랭크: ${JSON.stringify(D.enemies.bossRankByFloor)}\n`;
  write('enemies.md', s);
}
// 6. 환경: 방 설명문, 종족 출현 확률표
{
  const envs = Object.entries(D.environments).filter(([k]) => !k.startsWith('_'));
  let s = head('환경(갈림길 방)과 종족 출현', '문 3개의 환경은 환경 22종 중 그 층에 어울리는 것(후보 종족의 랭크가 층 랭크 가중치의 envMinRankMass% 이상)에서 뽑는다(같은 환경이 겹치지 않음). **지역마다 주된 체질(config.natures)의 종족이 약 70%, 나머지가 예외로 나온다.** 종족은 환경 배수와 층별 랭크 가중치로 정해진다.');
  s += '## 방 카드에 보이는 문구\n\n문 카드는 위에서부터 **환경 이름 → 효과 문구(효과가 있을 때만) → 적 정보 → 주된 체질 이름 ⓘ(카드 맨 아래, 누르면 설명)**를 보여 준다. 적 정보는 정찰 파츠가 없으면 `???`이고, 정예 이상이면 `위험한 기운이 느껴진다`가 붙는다. 전투 화면 위 줄에는 `환경 이름 · 효과 문구`가 보인다.\n\n';
  s += tbl(['id', '이름', '기분 문구', '효과 문구', '실제 효과 수치'], envs.map(([id, e]) => [id, e.name, `"${e.text}"`, e.effectText, JSON.stringify(e.mods || {})]));
  s += '\n## 환경별 종족 출현 확률\n\n층별(1·3·5·7·9층) 상위 종족과 확률. 배수는 `종족×배수`로 적었다.\n\n';
  const names = (id) => D.enemies.races[id]?.name || id;
  for (const [id, e] of envs) {
    s += `### ${e.name} (${id})\n\n편드는 종족: ${Object.entries(e.raceWeights || {}).map(([r, w]) => `${names(r)}×${w}`).join(', ') || '없음'}\n\n`;
    const floors = [1, 3, 5, 7, 9];
    const rows = floors.map((f) => [`${f}층`, raceChances(D, e, f).filter(([, p]) => p >= 0.02).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([r, p]) => `${names(r)} ${(p * 100).toFixed(0)}%`).join(', ')]);
    s += tbl(['층', '상위 종족(2% 이상, 최대 6개)'], rows) + '\n';
  }
  { const nm = (id) => D.enemies.races[id]?.name || id; const rk = (r) => D.enemies.races[r].rank;
    const rows = envs.map(([id, e]) => { const rs = Object.keys(e.raceWeights || {}); const c = {}; rs.forEach((r) => (c[rk(r)] = (c[rk(r)] || 0) + 1)); const feas = [1,2,3,4,5,6,7,8,9].filter((f) => envFeasible(D, e, f, Object.keys(D.enemies.races))); return [e.name, rs.length, ['D','C','B','A','S'].map((k) => `${k}${c[k] || 0}`).join(' '), feas.length === 9 ? '전 층' : feas.join(',') + '층', rs.length < 5 ? '⚠ 종족 적음(반복)' : '']; });
    s += '\n## 환경별 관련 종족 수 점검\n\n' + tbl(['환경', '관련 종족 수', '랭크별', '나오는 층', '비고'], rows) + '\n'; }
  s += '## 환경이 없을 때(기준) 층별 종족 분포\n\n';
  s += tbl(['층', '상위 종족'], [1, 3, 5, 7, 9].map((f) => [`${f}층`, raceChances(D, null, f).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([r, p]) => `${names(r)} ${(p * 100).toFixed(1)}%`).join(', ')]));
  write('environments.md', s);
}
// 7. 진행·확률·계산 규칙
{
  const C = D.config, G = C.grades, DF = C.difficulty;
  let s = head('층 구조·확률·계산 규칙');
  s += `## 층 구조\n\n- 층 수: ${C.floorCount}, 한 층 = 전투 ${C.floor.steps.filter((x) => x === 'fight').length}회 + 보스, 이벤트(성소·제물) ${C.floor.events.min}~${C.floor.events.max}회 (가중치 ${JSON.stringify(C.floor.events.kinds)})\n- 갈림길 문 수: ${C.floor.doorsPerStep}, 보상 선택지 ${C.rewardChoices}개, 리롤 살점 ${C.rerollCost}\n- 전투 후 회복 ${pct(C.postBattleHealPct)}, 물약 ${pct(C.potionHealPct)}, 건강당 회복 +${(C.healPerVit * 100).toFixed(1)}%p\n\n`;
  s += `## 살점\n\n- 보상 건너뛰기 시 살점 +${C.skipRewardFlesh} (확률, 층별): ${tbl(['층', ...C.skipFleshChanceByFloor.map((_, i) => i + 1)], [['확률', ...C.skipFleshChanceByFloor.map(pct)]])}\n- 제단 살점 ${C.altarFlesh}, 층 돌파 살점 ${C.floorClearFlesh}, 제물 제단 ${JSON.stringify(C.sacrifice)}\n\n`;
  s += `## 등급(일반·정예·영웅·초월) 출현 가중치와 랭크 확률\n\n${tbl(['층', '일반', '정예', '영웅', '초월'], G.floorWeights.map((w, i) => [i + 1, ...w]))}\n배수(적 능력치): 등급 ${JSON.stringify(G.enemyMult)} · 랭크 ${JSON.stringify(G.rankMult)}\n\n`;
  if (G.floorRankWeights) s += `층별 랭크 가중치(floorRankWeights):\n\n\`\`\`json\n${JSON.stringify(G.floorRankWeights)}\n\`\`\`\n\n`;
  s += `## 적 난이도 — 단일 조정점 config.difficulty\n\n적 능력치 = 종족 스탯 규칙 × 등급·랭크 배수 × 아래 층별 표. 난이도를 바꿀 때는 이 표(data/config.json difficulty)만 고친다.\n\n${tbl(['층', '체력 시작→끝', '공격 시작→끝', '방어 시작→끝', '보스 체력 상대배수'], DF.floors.map((f, i) => [i + 1, f.hp.join(' → '), f.atk.join(' → '), f.def.join(' → '), f.bossHpRel]))}\n- 초반 완화 early: ${JSON.stringify({ ...DF.early, _comment: undefined })}\n- 보스 보정 boss: ${JSON.stringify(DF.boss)}\n- 적 명중/회피 보너스: ${JSON.stringify(C.enemyBonus)}\n\n`;
  s += `## 피해 공식 (src/combat.js hit())\n\n\`피해 = 스탯(공격=힘×${C.derive.atkPerStr}, 마법=지능×${C.derive.matkPerInt}) × 스킬 위력 × (1+버프) × 전역 보정 ${C.globalDamageMult} × ${C.defConstant}/(${C.defConstant}+방어(내구×${C.derive.defPerDur} 등)) × 치명(${pct(C.critChance)}, ×${C.critMult})\` — 최소 1.\n\n`;
  s += `- 체력: 기본 ${C.derive.hpBase} + 건강×${C.derive.hpPerVit} (적은 건강×${C.derive.enemyHpPerVit})\n- 파츠 손상: ${JSON.stringify(C.partDamage)}\n- 등급별 스킬 위력 배수: ${JSON.stringify(C.gradeSkillPow)}\n- 기절 쿨타임 배수: ${C.stunCdMult}\n- 비대화·체형·크기 페널티는 불안정이 켜져 있으면(config.instability) 꺼진다. 12/26 재설계 뒤에는 config.noSizePenalty로 모두 꺼져 있다\n\n`;
  { // 12/25 현재 규칙(config에서 읽어 옴 — 값이 바뀌면 문서도 따라 바뀐다)
    const IN = C.instability, M = C.meta || {}, J = C.joint || {}, SD = C.specialDrop, DS = C.damageStack, CT = C.counter, TL = C.tail, PD = C.partDamage, OG = C.overgrowth, SB = C.smallBonus;
    const rn = (ids) => (ids || []).map((r) => raceName(r)).join(', ');
    s += `## 게임 범위\n\n- 층 수 ${C.floorCount}층(전체 설계는 ${C.floorCountFull ?? C.floorCount}층, 줄이기 전 난이도표는 difficulty.floorsFull 등에 보관).\n- 나오는 종족 ${(M.encounterRaces || []).length}종: ${rn(M.encounterRaces)}.\n- 숨긴 종족 ${(M.hiddenRaces || []).length}종(삭제가 아니라 꺼 둠, 되살리려면 meta.encounterRaces에 다시 넣는다): ${rn(M.hiddenRaces)}.\n\n`;
    if (C.noSizePenalty) s += `## 몸 크기의 벌 없음\n\n불안정(칸·팔 점수)은 12/26 재설계로 없앴고 비대화·구조적 결함·손꼬임·큰 파츠 벌도 쓰지 않는다. 팔이 많은 몸은 작은 팔(약한 스킬)로만 만들 수 있다는 점이 그 자리를 대신한다. 소형화·이동 불가 규칙은 그대로.\n\n`;
    if (C.armFormula) { const A = C.armFormula; s += `## 팔 스킬 세기\n\n초당 피해 지수(강화 1) = ${A.base} × 칸수/${A.cellsRef} × 랭크 ${JSON.stringify(A.rank)} × 등급 ${JSON.stringify(A.grade)}. 위력은 여기서 거꾸로 계산한다(tools/redesign.mjs): 위력 = 지수 × 쿨타임 ÷ (타수 + 지속 피해 환산 ${JSON.stringify(A.dotHits)}). 특수 팔은 같은 종족 일반 팔의 ×${A.specialMult}. 공개 21종의 팔에만 적용했고 머리·다리 스킬과 숨긴 종족은 아직 옛 값이다.\n\n`; }
    if (C.natures) { const N = C.natures; s += `## 적 체질(적에게만)과 지역\n\n지역(환경)마다 주된 체질이 있고 그 체질의 종족이 ${pct(N.mainShare)}, 나머지가 예외로 나온다. 세 문의 체질은 되도록 서로 다르다. 주된 체질 종족의 랭크 몫이 ${N.minRankMass}% 미만인 층에는 그 지역이 나오지 않는다(맞는 지역이 3개보다 적으면 모두 나온다).\n\n${tbl(['체질', '규칙(층별 값은 1·2·3·4층)', '종족', '지역'], Object.entries(N.types).map(([k, t]) => [t.name, t.rule.replace(/\{(\w+)\}/g, (_, x) => { const p = (v) => (['cut', 'cap', 'eva', 'speed'].includes(x) ? v : Math.round(v * 1000) / 10); return Array.isArray(t[x]) ? t[x].map(p).join('/') : p(t[x]); }), Object.keys(N.races).filter((r) => N.races[r] === k && r !== 'human').map(raceName).join(', '), Object.entries(D.environments).filter(([, e]) => e.nature === k).map(([, e]) => e.name).join(', ')]))}\n`; }
    if (C.layoutRule) { const L = C.layoutRule; s += `## 층별 배치 벌\n\n${L.fromFloor}층부터 층마다 하나가 무작위로 걸린다(직전 층과 같은 것은 안 나옴, 다음 층 벌은 미리 표시). 걸린 파츠의 스킬 위력(꼬리 추가타 포함) −${pct(L.powerLoss)}. 몸통·장기·확장 마디는 제외.\n\n${tbl(['벌', '걸리는 파츠', '판정'], Object.values(L.kinds).map((k) => [k.name, k.text, k.how]))}\n`; }
    s += `## 종족 본능(공개 21종)\n\n4파츠가 켜지면 2파츠 효과 대신 4파츠 효과를 쓴다. 켤 수 있는 종족 수 제한 없음. 장기도 센다.\n\n${tbl(['종족', '2파츠', '4파츠'], (M.encounterRaces || []).map((r) => [raceName(r), ...(C.raceBonus[r] || []).map((b) => b.text)]))}\n`;
    if (IN) s += `## 불안정(큰 몸의 대가)\n\n비대화·구조적 결함·손꼬임·큰 파츠 페널티는 꺼지고 **불안정 점수 하나**로 합쳐진다(소형화·이동 불가 규칙은 그대로).\n\n- 칸 점수: 장기를 뺀 장착 칸 합이 기준 칸(${OG.baseCells}칸, 드래곤·타이탄·세계수는 종족별 기준 ${JSON.stringify(OG.raceBaseCells || {})})을 넘으면 넘은 ${OG.cellsPerStack}칸마다 1점. (강화 레벨 3·5·7마다 파츠 계산 칸 −1은 그대로 적용)\n- 팔 점수: 팔이 ${IN.armFree}개를 넘으면 ${IN.armCumulative ? '넘은 팔마다 점수가 1·2·3…으로 늘어나 누적(4개 1점, 5개 3점, 6개 6점, 7개 10점)' : '넘은 팔 1개마다 1점'}.\n- 점수 1점마다: 주는 피해 +${pct(IN.damagePerPoint)}, 받는 피해 +${pct(IN.takenPerPoint)}${IN.evaPerPoint ? `, 회피 −${IN.evaPerPoint}%p(0 아래로는 내려가지 않음)` : ''}.\n- 적에게는 적용되지 않는다. 장비창 균형 칸에 점수 구성이 표시된다.\n\n`;
    s += `## 소형화\n\n장기를 뺀 칸 합이 ${SB.below}칸 미만이면 모자란 ${SB.stepCells}칸마다 1단계. 단계별 민첩·회피 증가: ${JSON.stringify(SB.stepTable)}, 4단계부터는 단계마다 ${JSON.stringify(SB.stepExtra)}를 더한다.\n\n`;
    s += `## 적 기본 체력\n\n적 체력 = 종족 스탯 체력 × 등급·랭크 배수 × 층별 표 × 보스 보정 **+ ${C.enemyHpFlat || 0}**(모든 배수를 곱한 뒤에 더한다).\n\n`;
    s += `## 확장 마디(중계 관절 대체)\n\n- 중계 관절 5종(relay_*)은 보상에서 나오지 않는다(데이터는 보관). 대신 1칸 부위 \`${(J.parts || []).join(', ')}\`: 몸통에 붙이면 그 칸 옆 세 변에 다른 파츠의 연결점을 하나 더 붙일 수 있다(한 단계만, 마디끼리는 이어지지 않음, 칸 수에 세지 않음).\n- 출현: 전투 보상 선택지 한 칸을 대체. 등급별 확률 ${JSON.stringify(J.chanceByGrade || J.chance)}(정예 이상만, 임시값).\n- 몸통 둘레를 1칸 파츠로 채운 시험에서 작동 파츠 +1이 최대(마디 위치가 몸통 좌우 가운데면 +0).\n\n`;
    if (SD) s += `## 특수 파츠\n\n종족마다 하나씩(인간·슬라임 제외) ${Object.keys(C.specialParts || {}).length}종. 그 전투에서 가장 높은 등급의 적 종족의 특수 파츠가 보상 선택지 한 칸을 확률로 대체한다: ${JSON.stringify(SD)}. 시작 몸·시작 장기에는 쓰이지 않는다.\n\n`;
    if (DS) s += `## 손상 스택 보너스\n\n- 파츠 손상은 3단계, 몸 전체 손상 단계 합이 스택. 스택마다 주는 피해 증가(증분 %, 누적): ${(DS.increments || []).join(', ')}.\n- 손상 발생: ${JSON.stringify(PD.thresholds)}(체력이 그 비율 아래로 내려갈 때 파츠 몇 개), 손상 1단계당 능력치 −${pct(PD.statLossPerStep)}, 스킬 −${pct(PD.skillLossPerStep)}.\n\n`;
    if (CT) s += `## 반격·반사\n\n- 반격: 스택 1개당 피격 시 확률 +${CT.chancePerStack}%(최대 ${CT.maxChance}%), 가장 쿨타임이 짧은 공격 스킬을 위력 스택당 ×${CT.powerPerStack}(최대 ×${CT.maxPower})로 즉시 사용. (임시값)\n- 반사(가시류): 피격 시 일부 피해를 돌려줌, 마법 피해도 반사한다.\n\n`;
    if (TL) s += `## 꼬리\n\n- 꼬리치기 추가타 위력 = 그 꼬리 능력치 합 × ${TL.statRatio}(음수 포함, 칸 수와 무관).\n- 꼬리자르기: 한 번에 최대 체력의 ${pct(TL.cutHpPct)} 이상 피해를 꼬리가 대신 받음.\n\n`;
    { const raw = (k) => C[k] === undefined ? '' : `- \`${k}\`: ${JSON.stringify(C[k], (kk, v) => (kk === '_comment' ? undefined : v)).slice(0, 700)}\n`;
      s += `## 그 밖의 규칙 설정값(원본 그대로)\n\n설명 문장 없이 config.json 값을 옮긴 것. 뜻은 코드 주석(data/config.json의 _comment)과 src/ 참고. 불안정이 켜져 있으면 \`overgrowth\`(비대화)·\`structFlaw\`(구조적 결함)·\`sizeBonus\`(큰 파츠)·\`bodyBalance\`의 페널티는 쓰이지 않는다.\n\n` + ['fleshUpgrade', 'fleshDecay', 'fleshDecayMin', 'fleshFloorMult', 'winFleshChance', 'normalWinFleshByFloor', 'skillGap', 'levelCellCut', 'levelFlatBonus', 'levelStatBonus', 'levelSkillBonus', 'levelSkillCd', 'maxPartLevel', 'evaSoft', 'accuracy', 'quality', 'startLayout', 'escortFreeFights', 'bloodlines', 'torsoRewardChance', 'rewardLevelBonus', 'rewardGradeWeight'].map(raw).join('') + '\n'; }
    s += `## 몸 체력\n\n플레이어 최대 체력 = ${C.derive.hpBase} + 건강 × ${C.derive.hpPerVit}.\n\n`;
  }
  s += `## 수동 항목(코드에서 읽어 오지 못함)\n\n- 파츠 레벨 보너스의 정확한 분배(파츠 uid 해시로 정해짐): src/body.js partStats\n- 환경·특성의 세부 처리 순서: src/combat.js\n- 아트·연출·튜토리얼 문구\n`;
  write('rules.md', s);
}

// 파츠 모양 기준(번호판): 부위별로 서로 다른 모양(회전 전 기본 방향)에 번호를 붙인다. ⬛ 파츠 칸, 🟧 접합부, ⬜ 빈 칸. 번호는 이 문서를 만들 때마다 새로 매기므로(부위 순서·칸 수 순서) 모양이 바뀌면 번호도 밀린다 — 기준 커밋을 꼭 같이 본다.
{
  const GROUPS = [['head', '머리'], ['torso', '몸통'], ['arm', '팔'], ['leg', '다리'], ['wing', '날개'], ['tail', '꼬리'], ['joint', '중계 관절']];
  const SH = readJson('data/shapes.json')?.shapes || [];
  const shapeById = Object.fromEntries(SH.map((x) => [x.id, x]));
  let s = head('파츠 모양 기준 (번호판)', '⬛ 파츠 칸 · 🟧 접합부(몸통에 닿아야 작동하는 칸, 몸통 제외) · ⬜ 빈 칸. 모양은 회전하기 전 기본 방향이에요. 접합부가 위쪽 끝이면 정(正), 아래쪽 끝이면 역(逆)이에요. 번호는 이 문서를 만들 때마다 부위 순서·칸 수 순서로 새로 매겨요(모양이 바뀌면 번호가 밀려요). 목록 번호(예: 5-2)는 data/shapes.json의 팔·다리·꼬리·날개 모양 목록 번호예요.');
  let no = 0, organs = 0;
  for (const [slot, label] of GROUPS) {
    const m = new Map();
    for (const [id, d] of Object.entries(D.parts)) {
      if (d.slot !== slot) continue;
      const sp = partShape(D, id, 0), cells = sp.cells.map((c) => c.join(',')), at = new Set((sp.attach || []).map((c) => c.join(',')));
      const rows = []; for (let y = 0; y < sp.h; y++) { let r = ''; for (let x = 0; x < sp.w; x++) r += !cells.includes(`${x},${y}`) ? '⬜' : at.has(`${x},${y}`) && slot !== 'head' ? '🟧' : '⬛'; rows.push(r); }
      const headRows = slot === 'head' ? rows.map((r, y) => (y === sp.h - 1 ? r.replace(/⬛/g, '🟧') : r)) : rows; // 머리는 아래 줄 전체가 접합부
      const key = headRows.join('/'), e = m.get(key) || { rows: headRows, n: sp.cells.length, w: sp.w, h: sp.h, ids: [], shapeId: new Set() };
      e.ids.push(id); if (d.shapeId) e.shapeId.add(d.shapeId); m.set(key, e);
    }
    if (!m.size) continue;
    s += `## ${label}\n\n`;
    for (const e of [...m.values()].sort((a, b) => a.n - b.n || a.w * a.h - b.w * b.h || a.rows.join('/').localeCompare(b.rows.join('/')))) {
      no++;
      const atTop = e.rows[0].includes('🟧'), atBottom = e.rows[e.rows.length - 1].includes('🟧') && !atTop;
      const dir = slot === 'head' || slot === 'torso' ? '' : atTop ? ' · 정' : atBottom ? ' · 역' : '';
      const list = [...e.shapeId].length ? ` · 목록 ${[...e.shapeId].join(', ')}` : '';
      s += `**No.${no} · ${e.n}칸 · ${e.w}×${e.h}${dir}${list} · ${e.ids.length}개**\n\n\`\`\`\n${e.rows.join('\n')}\n\`\`\`\n\n`;
      s += e.ids.length <= 6 ? `쓰는 파츠: ${e.ids.map((i) => D.parts[i].name).join(', ')}\n\n` : '';
    }
  }
  for (const d of Object.values(D.parts)) if (d.slot === 'organ') organs++;
  s += `## 장기\n\n장기는 ${organs}개 모두 1칸(⬛ 한 칸)이고 몸통·머리 안의 소켓에 들어가서 별도 번호를 두지 않아요.\n`;
  write('shapes.md', s);
}
write('README.md', head('키메라 참고 문서 (자동 생성)') + ['races', 'parts', 'shapes', 'skills', 'traits', 'enemies', 'environments', 'rules'].map((n) => `- [${n}.md](${n}.md)`).join('\n') + '\n\n게임 데이터(data/*.json)나 계산 코드를 바꾼 뒤에는 `node tools/gen-docs.mjs` (번들할 때 자동 실행).\n');
console.log('docs →', out);

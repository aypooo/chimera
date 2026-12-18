// 사람 플레이 기록 분석. 사용: 게임 메뉴의 '플레이 기록 복사'로 복사한 JSON을 파일로 저장한 뒤
//   node tools/analyze-runs.mjs runs.json
import { readFileSync } from 'node:fs';
// 입력: ① '플레이 기록 복사'로 받은 JSON 파일, 또는 ② 친구들이 보낸 'CHIMERA1:...' 코드가 줄마다 들어 있는 텍스트 파일(메신저 대화 내보내기·붙여넣기 모두 가능)
const raw = readFileSync(process.argv[2] || 'runs.json', 'utf8');
let runs;
if (raw.includes('CHIMERA1:')) {
  runs = [...raw.matchAll(/CHIMERA1:([A-Za-z0-9+/=]+)/g)].map((m) => JSON.parse(Buffer.from(m[1], 'base64').toString('utf8')));
} else { const j = JSON.parse(raw); runs = j.runs || j; }
runs = [...new Map(runs.map((r, i) => [r.id || i, r])).values()]; // 같은 판을 두 번 받아도 한 번만 센다
const n = runs.length;
if (!n) { console.log('기록이 없습니다.'); process.exit(0); }
const maxFloor = Math.max(...runs.map((r) => r.floor || 1));
console.log(`판 수 ${n} · 승리 ${runs.filter((r) => r.result === 'victory').length} · 평균 전투 승 ${(runs.reduce((a, r) => a + (r.fightsWon || 0), 0) / n).toFixed(1)}회 · 평균 ${(runs.reduce((a, r) => a + (r.minutes || 0), 0) / n).toFixed(1)}분`);
console.log('\n층별 도달률(그 층 첫 전투까지 살아서 도착한 판 / 전체)');
for (let f = 1; f <= maxFloor; f++) console.log(`  ${f}층: ${(runs.filter((r) => (r.floor || 1) >= f).length / n * 100).toFixed(0)}%`);
console.log('\n사망 전투 번호(전투 누적 번호별)');
const dd = {}; for (const r of runs) if (r.result === 'death') { const k = (r.fightsWon || 0) + 1; dd[k] = (dd[k] || 0) + 1; }
console.log('  ' + (Object.entries(dd).sort((a, b) => a[0] - b[0]).map(([k, v]) => `${k}전 ${v}`).join(', ') || '-'));
console.log('\n전투별 승률(등급/티어)');
const g = {}; for (const r of runs) for (const f of r.fights || []) { const k = `${f.tier || '?'}/${f.grade || '?'}`; (g[k] ||= [0, 0])[f.win ? 0 : 1]++; }
for (const [k, [w, l]] of Object.entries(g)) console.log(`  ${k}: ${w}승 ${l}패 (${(w / (w + l) * 100).toFixed(0)}%)`);
console.log('\n패배한 전투의 적(상위)');
const eN = {}; for (const r of runs) for (const f of r.fights || []) if (!f.win) for (const e of f.enemies || []) eN[e] = (eN[e] || 0) + 1;
console.log('  ' + Object.entries(eN).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ${v}`).join(', '));
console.log('\n빌드 성향(마지막 전투 기준): 마법 스킬 수 > 물리 스킬 수 비율 / 평균 체력');
const lasts = runs.map((r) => r.fights?.at(-1)?.build).filter(Boolean);
console.log(`  마법 중심 ${lasts.filter((b) => b.magicSk > b.physSk).length} / ${lasts.length} · 평균 체력 ${(lasts.reduce((a, b) => a + b.hp, 0) / (lasts.length || 1)).toFixed(0)}`);
console.log('\n시작 종족: ' + Object.entries(runs.reduce((a, r) => (a[r.race] = (a[r.race] || 0) + 1, a), {})).map(([k, v]) => `${k} ${v}`).join(', '));

// ---- 확장 기록(버전 2026-12-12 이후): 보상 선택·제단·살점 ----
const withEv = runs.filter((r) => r.ev);
console.log(`\n확장 기록이 있는 판: ${withEv.length} / ${n}`);
if (withEv.length) {
  const shown = {}, picked = {}, skipped = { count: 0, total: 0 }, rev = [0, 0], rr = [0, 0];
  const flIn = {}, flOut = {}, alt = {}, sacReq = {};
  for (const r of withEv) for (const e of r.ev) {
    if (e[0] === 'r') {
      const [, , opts, pick, reverts, rerolls] = e;
      skipped.total++; if (!pick) skipped.count++;
      rev[0] += reverts; rev[1]++; rr[0] += rerolls; rr[1]++;
      for (const o of new Set(opts)) shown[o.split(':')[0]] = (shown[o.split(':')[0]] || 0) + 1;
      if (pick) picked[pick] = (picked[pick] || 0) + 1;
    } else if (e[0] === 'f') { const [, , d, why] = e; const t = d > 0 ? flIn : flOut; t[why] = (t[why] || 0) + Math.abs(d); }
    else if (e[0] === 'a') { alt[e[2]] = (alt[e[2]] || 0) + 1; if (e[2] === 'sac') sacReq[e[3]] = (sacReq[e[3]] || 0) + 1; }
  }
  const top = (o, k = 8) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, k).map(([a, b]) => `${a} ${b}`).join(', ') || '-';
  console.log(`보상: ${skipped.total}회 중 안 고름 ${skipped.count}회(${(skipped.count / skipped.total * 100).toFixed(0)}%) · 되돌리기 평균 ${(rev[0] / rev[1]).toFixed(2)}회 · 다시 뽑기 평균 ${(rr[0] / rr[1]).toFixed(2)}회`);
  const rate = Object.entries(shown).filter(([, v]) => v >= 3).map(([k, v]) => [k, (picked[k] || 0) / v, v]).sort((a, b) => b[1] - a[1]);
  console.log('많이 고른 파츠(선택률, 나온 횟수 3+): ' + rate.slice(0, 8).map(([k, r, v]) => `${k} ${(r * 100).toFixed(0)}%(${v})`).join(', '));
  console.log('잘 안 고른 파츠: ' + rate.slice(-8).reverse().map(([k, r, v]) => `${k} ${(r * 100).toFixed(0)}%(${v})`).join(', '));
  console.log('살점 획득처: ' + top(flIn)); console.log('살점 사용처: ' + top(flOut));
  console.log('제단 행동: ' + top({ 봉합: alt.sut || 0, 단련: alt.lv || 0, 살점: alt.fl || 0, 제물: alt.sac || 0, 안바치고떠남: alt.leave || 0 }));
  console.log('제단 요구 크기별 바친 횟수: ' + top(sacReq));
}

// 12/17 파츠 모양 통일 문서 생성: node tools/gen-shape-doc.mjs <변경 전 parts.json> <출력 md>
import fs from 'node:fs';
const J = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const before = J(process.argv[2]), parts = J(new URL('../data/parts.json', import.meta.url).pathname), SH = J(new URL('../data/shapes.json', import.meta.url).pathname).shapes;
const outPath = process.argv[3];
const draw = (rows) => rows.map((r) => [...r].map((c) => (c === 'S' ? '★' : c === 'X' ? '■' : '□')).join('')).join('<br>');
const drawPart = (d) => { // 부위 데이터 → ■□★ (접합부 ★)
  const cells = d.shape ? d.shape.map((r) => [...r]) : Array.from({ length: d.size[1] }, () => Array(d.size[0]).fill('X'));
  const at = d.attach ? [d.attach[0], d.attach[1]] : d.shape ? (() => { let b = null; cells.forEach((r, y) => r.forEach((c, x) => { if (c === 'X' && !b) b = [x, y]; })); return b; })() : [Math.floor((d.size[0] - 1) / 2), 0];
  return cells.map((r, y) => r.map((c, x) => (c !== 'X' ? '□' : x === at[0] && y === at[1] ? '★' : '■')).join('')).join('<br>');
};
const n2 = (d) => (d.shape ? d.shape.join('').replace(/\./g, '').length : d.size[0] * d.size[1]);
const SLOT = { arm: '팔', leg: '다리', tail: '꼬리', wing: '날개' };
const isLine = (s) => s.rows.length === 1;
const users = {}; for (const [id, d] of Object.entries(parts)) if (d.shapeId) (users[d.shapeId] ||= []).push(id);
let md = `# 파츠 모양 통일 (12/17)\n\n팔·다리·꼬리·날개의 모양을 아래 목록으로 통일했습니다. 칸 수는 모두 그대로라서 크기 보너스·무게·비대화 계산과 능력치는 변하지 않습니다.\n\n`;
md += `## 표기와 번호\n\n- □ 빈칸, ■ 파츠 칸, ★ 접합부(몸통에 닿아야 작동하는 칸, 파츠 칸에 포함해서 셉니다)\n- 번호는 \`칸수-순번\`입니다(예: 5-2). 접합부가 위에 오는 모양이 **정**, 아래에 오는 모양이 **역**이고 역은 정을 상하로 뒤집은 모양입니다. 한 줄짜리 직선은 정/역 구분이 없습니다.\n- 게임에서는 파츠를 회전·좌우 반전으로 모든 방향에 놓을 수 있어서 정과 역은 같은 파츠입니다(따로 저장하지 않음). 데이터 파일: \`data/shapes.json\`(정 방향만 저장)\n\n`;
md += `## 모양 목록\n\n| 번호 | 칸 수 | 정 | 역 | 쓰는 파츠 수 |\n|---|---|---|---|---|\n`;
for (const s of SH) md += `| ${s.id} | ${s.cells} | ${draw(s.rows)} | ${isLine(s) ? '(없음)' : draw([...s.rows].reverse())} | ${(users[s.id] || []).length} |\n`;
md += `\n주의: **6-8**은 6칸 항목에 적어 주셨지만 칸을 세면 7칸입니다(□■■■ / ■■■□ / ★□□□ = 3+3+1). 오타인지 확인이 필요하고, 일단 적힌 그대로 7칸 모양으로 두어 7칸 파츠(드래곤 날개)에 썼습니다.\n\n`;
md += `## 번호별 쓰는 파츠\n\n`;
for (const s of SH) md += `- **${s.id}** (${(users[s.id] || []).length}개): ${(users[s.id] || []).map((id) => parts[id].name).join(', ') || '없음'}\n`;
const changed = [], same = [], none = [];
for (const [id, d] of Object.entries(parts)) {
  if (!SLOT[d.slot] || !d.size) continue;
  const b = before[id];
  if (!d.shapeId) { none.push(id); continue; }
  const sameShape = JSON.stringify(b.shape || b.size) === JSON.stringify(d.shape || d.size) && JSON.stringify(b.attach || null) === JSON.stringify(d.attach || null);
  (sameShape ? same : changed).push(id);
}
md += `\n## 결과 요약\n\n- 팔·다리·꼬리·날개 ${changed.length + same.length + none.length}개 중 이미 목록과 같던 것 ${same.length}개, 바꾼 것 ${changed.length}개, 목록에 없는 칸 수(2칸·8칸)라 그대로 둔 것 ${none.length}개\n`;
md += `- 머리·몸통·장기·관절은 대상이 아니라 그대로입니다(목록이 팔다리형이라 머리는 2×2, 3×3 같은 덩어리 모양이 맞다고 보고 건드리지 않았어요).\n\n`;
md += `## 바꾼 파츠 (이전 → 새 모양)\n\n같은 칸 수의 목록 모양 중, 접합부를 겹쳤을 때 겹치는 칸이 가장 많은 것으로 골랐고(같으면 차지하는 영역이 작은 것, 그래도 같으면 번호가 앞선 것) 방향은 이전과 비슷하게 맞췄습니다.\n\n| 부위 | 파츠 | 이전 | 새 번호 | 새 모양 |\n|---|---|---|---|---|\n`;
for (const id of changed) { const d = parts[id], b = before[id]; md += `| ${SLOT[d.slot]} | ${d.name} | ${drawPart(b)} | ${d.shapeId} | ${drawPart(d)} |\n`; }
md += `\n### 이전 모양별 묶음\n\n`;
const grp = {}; for (const id of changed) { const k = `${drawPart(before[id]).replace(/<br>/g, '/')} → ${parts[id].shapeId}`; (grp[k] ||= []).push(parts[id].name); }
for (const [k, v] of Object.entries(grp).sort((a, b) => b[1].length - a[1].length)) md += `- ${k} (${v.length}개): ${v.join(', ')}\n`;
const longer = Object.entries(parts).filter(([id, d]) => SLOT[d.slot] && d.size && before[id] && n2(before[id]) === 3 && n2(d) === 4);
if (longer.length) md += `\n## 랭크 B·A·S 3칸 팔·다리 → 4칸 (12/17 추가 요청)\n\n랭크 B·A·S 종족의 3칸 팔·다리 ${longer.length}개를 4칸 직선(4-1)으로 늘렸습니다. 능력치는 그대로이고, 4칸이 되면 크기 페널티(받는 피해 +3%)가 붙습니다.\n\n` + ['B', 'A', 'S'].map((rk) => `- ${rk} 랭크 (${longer.filter(([, d]) => d.rank === rk).length}개): ` + longer.filter(([, d]) => d.rank === rk).map(([, d]) => d.name).join(', ')).join('\n') + '\n';
md += `\n## 목록에 없어서 그대로 둔 파츠\n\n`;
const nb = {}; for (const id of none) (nb[n2(parts[id]) + '칸'] ||= []).push(parts[id].name);
for (const [k, v] of Object.entries(nb)) md += `- ${k} (${v.length}개): ${v.join(', ')}\n`;
md += `\n목록에는 2칸(한 줄 ■★)과 8칸 이상이 없어서 그대로입니다. 2칸 파츠는 한 줄 직선이라 목록의 직선(3-1)과 같은 계열로 볼 수도 있고, 8칸(티탄 팔·다리 2×4)은 6칸까지만 있는 목록과 맞지 않습니다. 추가할지 알려 주세요.\n`;
fs.writeFileSync(outPath, md);
console.log(`변경 ${changed.length} 동일 ${same.length} 없음 ${none.length}`);

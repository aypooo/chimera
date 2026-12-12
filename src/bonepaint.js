// 스켈레톤 전용: 뼈마디 하나하나를 직접 찍는다(살·근육 없음). 밝은 뼈 3(바탕)·4(빛 받는 쪽)·2(그늘 조금)만 쓰고
// 뼈 사이 빈 곳은 '.'(투명)이나 어두운 속 '1'로 둬서 "뼈가 떠 있는" 느낌을 낸다.
import { mpMk, mpSet, mpGet, mpLine, mpRows } from './musclepaint.js';

// 뼈 마디(끝이 둥글게 튀어나온 관절)
function bnKnob(c, x, y, r = 1.6) {
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
    const d = Math.hypot(i, j);
    if (d <= r) mpSet(c, x + i, y + j, i + j < -r * 0.6 ? '4' : (i + j > r * 0.8 ? '2' : '3'));
  }
}
// 굵기 w칸 뼈대(왼쪽 한 칸은 빛 받는 4, 나머지 3)
function bnShaft(c, x0, y0, x1, y1, w = 2) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    for (let k = 0; k < w; k++) mpSet(c, x + k - (w - 1) / 2, y, k === 0 ? '4' : '3');
  }
}
// 발톱·손가락뼈: 마디마다 점이 하나씩 굵어지는 가는 뼈 + 끝에 뾰족한 발톱
function bnDigit(c, x0, y0, x1, y1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
    mpSet(c, x, y, i % 3 === 2 ? '2' : '3');
  }
  mpSet(c, x1 + Math.sign(x1 - x0), y1 + 1, '4'); mpSet(c, x1 + Math.sign(x1 - x0), y1 + 2, '4');
}

function bnArm() {
  const c = mpMk(15, 45);
  bnKnob(c, 6, 3, 2.4);                       // 어깨 관절
  bnShaft(c, 6, 5, 7, 19, 2);                  // 위팔뼈
  bnKnob(c, 7.5, 21, 2.6);                     // 팔꿈치(튀어나온 뼈)
  mpSet(c, 10, 20, '4'); mpSet(c, 10, 21, '3'); mpSet(c, 10, 22, '3'); mpSet(c, 9, 23, '2'); // 팔꿈치머리(척골)
  bnShaft(c, 6, 24, 5, 36, 1);                 // 노뼈
  bnShaft(c, 9, 24, 9, 36, 1);                 // 자뼈(두 뼈 사이를 비워 뼈대가 보이게)
  bnKnob(c, 7, 37, 1.9);                       // 손목
  for (const [x0, x1] of [[4, 2], [6, 5], [8, 9], [10, 12]]) bnDigit(c, x0 + 0.5, 38, x1 + 0.5, 42); // 손가락뼈 + 발톱
  return mpRows(c);
}
function bnLeg() {
  const c = mpMk(15, 45);
  bnKnob(c, 8, 3, 2.6);                        // 고관절
  bnShaft(c, 8, 5, 7, 19, 2);                  // 넓적다리뼈
  bnKnob(c, 7, 21, 3.0);                       // 무릎
  mpSet(c, 7, 21, '4'); mpSet(c, 8, 22, '2');
  bnShaft(c, 6, 24, 6, 36, 2);                 // 정강이뼈(굵게)
  bnShaft(c, 10, 25, 10, 35, 1);               // 종아리뼈(가늘게, 떨어져 있음)
  bnKnob(c, 7.5, 37, 1.9);                     // 발목
  for (const [x0, x1] of [[5, 2], [7, 7], [9, 12]]) bnDigit(c, x0 + 0.5, 39, x1 + 0.5, 43); // 긴 발가락뼈 + 발톱
  return mpRows(c);
}
function bnTorso() {
  const W = 30, H = 45, cx = 14.5;
  const c = mpMk(W, H);
  // 빈 속(어두운 곳): 갈비 안쪽
  const wide = [5, 8, 10, 11, 11, 10, 8];
  const y0 = 8, step = 4;
  for (let i = 0; i < wide.length; i++) {
    const y = y0 + i * step, w = wide[i];
    for (let yy = y; yy < y + step; yy++) for (let x = Math.round(cx - w + 1); x <= Math.round(cx + w - 1); x++) mpSet(c, x, yy, '1');
  }
  // 쇄골(좌우로 뻗음) + 어깨뼈 끝
  mpLine(c, 14, 4, 5, 6, '4'); mpLine(c, 15, 4, 24, 6, '3'); mpLine(c, 14, 5, 6, 7, '3'); mpLine(c, 15, 5, 23, 7, '3');
  bnKnob(c, 4, 6, 1.6); bnKnob(c, 25, 6, 1.6);
  // 갈비: 척추에서 옆으로 부풀었다 가운데 가슴뼈로 모인다(좌우 약간 비대칭)
  for (let i = 0; i < wide.length; i++) {
    const y = y0 + i * step, w = wide[i], sq = i === 4 ? 1 : 0;
    for (const sg of [-1, 1]) {
      const wl = w + (sg < 0 ? 0 : (i % 3 === 1 ? -1 : 0));
      const pts = [[cx + sg * 1.5, y], [cx + sg * wl * 0.55, y - 1 + sq], [cx + sg * wl, y + 1], [cx + sg * wl * 0.9, y + 3], [cx + sg * 2, y + 5]];
      for (let k = 0; k < pts.length - 1; k++) mpLine(c, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1], sg < 0 ? '4' : '3');
      mpSet(c, cx + sg * wl, y + 1, sg < 0 ? '4' : '3'); // 갈비 끝 마디
    }
  }
  // 가슴뼈(복판)
  bnShaft(c, 14.5, 6, 14.5, 25, 2); mpSet(c, 14, 25, '4'); mpSet(c, 15, 25, '3');
  for (let y = 9; y < 25; y += 4) { mpSet(c, 13, y, '3'); mpSet(c, 16, y, '3'); }
  // 허리뼈(척추 마디가 위아래 이어짐)
  for (let y = 27; y <= 35; y += 3) { for (let x = 12; x <= 17; x++) mpSet(c, x, y, x === 12 ? '4' : '3'); for (let x = 12; x <= 17; x++) mpSet(c, x, y + 1, x === 12 ? '4' : '3'); mpSet(c, 17, y + 1, '2'); }
  // 골반: 양옆 날개뼈 + 가운데 구멍
  for (const sg of [-1, 1]) {
    const edge = [[5, 33], [4, 36], [5, 39], [7, 41], [10, 42], [12, 42]];
    for (let k = 0; k < edge.length - 1; k++) {
      const [ax, ay] = edge[k], [bx, by] = edge[k + 1];
      mpLine(c, cx + sg * (cx - ax) + (sg > 0 ? 0.5 : 0), ay, cx + sg * (cx - bx) + (sg > 0 ? 0.5 : 0), by, sg < 0 ? '4' : '3');
    }
    for (let y = 33; y <= 40; y++) { const x0 = Math.round(cx + sg * (cx - (y < 36 ? 5 : y < 39 ? 5.5 : 8))); mpLine(c, x0 + sg, y, cx + sg * 3, y, y % 2 ? '3' : '2'); }
  }
  for (let y = 34; y <= 40; y++) for (let x = 13; x <= 16; x++) if (y > 36) mpSet(c, x, y, '1'); // 골반 안쪽 구멍
  mpLine(c, 13, 41, 16, 41, '3');
  return mpRows(c);
}
export const BONES = { bone_arm: bnArm(), bone_leg: bnLeg(), bone_ribcage: bnTorso() };

// 상징 실루엣 파츠(시범): 디테일을 빼고 "이 종족이면 이 모양" 한 가지가 멀리서도 보이게.
// 음영은 3단(왼쪽 밝은 가장자리 4·바탕 3·오른쪽/아래 그늘 2)만. 속 모양은 1(어두운 속)과 g(빛)만 덧붙인다.
import { mpMk, mpSet, mpGet, mpLine, mpRows } from './musclepaint.js';

const syRect = (c, x0, y0, x1, y1) => { // 면 하나: 왼쪽·위 한 줄 4, 오른쪽·아래 한 줄 2, 나머지 3
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mpSet(c, x, y, (x === x0 || y === y0) ? '4' : (x === x1 || y === y1) ? '2' : '3');
};
const syFill = (c, x0, y0, x1, y1, ch) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mpSet(c, x, y, ch); };

function syGolemArm() {
  const c = mpMk(30, 45);
  syRect(c, 5, 2, 24, 10);                    // 어깨 바위(넓고 각짐)
  syRect(c, 11, 11, 18, 22);                  // 가는 위팔(주먹이 더 커 보이게)
  syRect(c, 2, 24, 27, 43);                   // 거대한 주먹 덩어리
  for (const x of [6, 12, 18, 23]) syRect(c, x, 21, x + 3, 25); // 주먹 위 손가락 마디 네 개(튀어나온 실루엣)
  for (const x of [9, 15, 21]) mpLine(c, x, 30, x, 42, '2'); // 손가락 사이 홈
  mpLine(c, 7, 12, 10, 18, '1');              // 금
  return mpRows(c);
}
function syGolemTorso() {
  const c = mpMk(60, 45);
  syRect(c, 1, 4, 14, 17); syRect(c, 45, 4, 58, 17);        // 양쪽 어깨 바위(크게 튀어나옴)
  syRect(c, 10, 6, 49, 36);                                  // 가슴 블록
  syRect(c, 18, 37, 41, 43);                                 // 허리 블록
  syFill(c, 26, 16, 33, 25, '1'); syFill(c, 28, 18, 31, 23, 'g'); mpSet(c, 29, 20, 'Z'); // 코어 구멍과 빛
  mpLine(c, 12, 8, 22, 18, '1'); mpLine(c, 22, 18, 20, 26, '1'); // 어깨에서 내려오는 금
  mpLine(c, 44, 28, 38, 34, '1');
  return mpRows(c);
}
function sySlimeTorso() {
  const c = mpMk(60, 60);
  const hw = (y) => 23 * Math.pow(Math.max(0, 1 - ((y - 38) / 32) ** 2), 0.7) * (1 + 0.14 * Math.sin(y / 5));
  for (let y = 7; y <= 50; y++) { const w = hw(y), sh = (y - 7) * 0.12; for (let x = Math.round(31 + sh - w); x < Math.round(29 + sh + w); x++) mpSet(c, x, y, '3'); }
  for (let y = 44; y <= 50; y++) for (let x = 3; x < 57; x++) if (mpGet(c, x, y) === '.' && Math.abs(x - 30) < 25 - (y - 44) * 0.5 && y > 46) mpSet(c, x, y, '3'); // 바닥에 퍼진 웅덩이
  // 아래로 흘러내린 방울 세 개(실루엣)
  for (const [x0, len] of [[11, 5], [28, 8], [42, 4]]) for (let y = 50; y < 50 + len; y++) for (let x = x0; x < x0 + 5; x++) mpSet(c, x, y, '3');
  // 3단 음영: 위왼쪽 밝게, 아래·오른쪽 어둡게
  for (let y = 0; y < 60; y++) for (let x = 0; x < 60; x++) {
    if (mpGet(c, x, y) !== '3') continue;
    const u = (x - 30) / 27 + (y - 36) / 32;
    if (u < -0.85) mpSet(c, x, y, '4'); else if (u > 0.55) mpSet(c, x, y, '2');
  }
  for (const [x, y, r] of [[18, 22, 3], [38, 30, 2], [26, 40, 2]]) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (Math.abs(Math.hypot(i, j) - r) < 0.8) mpSet(c, x + i, y + j, '4'); // 속 거품
  return mpRows(c);
}
function syDryadArm() {
  const c = mpMk(15, 45);
  const sh = (x0, y0, x1, y1, w) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n; for (let k = 0; k < w; k++) mpSet(c, x + k, y, k === 0 ? '4' : k === w - 1 && w > 2 ? '2' : '3'); } };
  sh(5, 2, 6, 14, 4); sh(6, 14, 7, 22, 3);        // 굵은 가지 줄기
  sh(7, 22, 3, 34, 2); sh(8, 22, 11, 36, 2);        // 두 갈래로 갈라짐(실루엣: Y자)
  sh(3, 34, 2, 40, 1); sh(11, 36, 12, 42, 1);
  for (const [x, y] of [[1, 38], [2, 41], [12, 40], [13, 43], [3, 31]]) { mpSet(c, x, y, 'm'); mpSet(c, x + 1, y, 'm'); mpSet(c, x, y - 1, 'l'); } // 잎
  return mpRows(c);
}
function syDryadTorso() {
  const c = mpMk(30, 45);
  // 휘어진 줄기: 가운데가 불룩하고 아래로 뿌리처럼 퍼진다(상자처럼 보이지 않게 좌우 폭을 굽이치게)
  for (let y = 6; y <= 43; y++) {
    const bulge = 7.5 + 2.2 * Math.sin(y / 6) + (y > 32 ? (y - 32) * 0.9 : 0), lean = 1.5 * Math.sin(y / 9);
    for (let x = Math.round(15 + lean - bulge); x <= Math.round(15 + lean + bulge); x++) mpSet(c, x, y, '3');
  }
  for (let y = 0; y < 45; y++) { let first = -1, last = -1; for (let x = 0; x < 30; x++) if (mpGet(c, x, y) !== '.') { if (first < 0) first = x; last = x; } if (first >= 0) { mpSet(c, first, y, '4'); mpSet(c, first + 1, y, '4'); mpSet(c, last, y, '2'); mpSet(c, last - 1, y, '2'); } }
  syRect(c, 2, 3, 7, 14); syRect(c, 22, 5, 27, 10);  // 어깨 쪽 가지 그루터기(비대칭)
  for (const y of [13, 22, 32]) mpLine(c, 11 + (y % 3), y, 11 + (y % 3), y + 5, '2'); // 껍질 갈라짐
  syFill(c, 13, 18, 17, 27, '1'); mpLine(c, 12, 17, 18, 17, '4'); mpSet(c, 12, 18, '4');  // 옹이 구멍
  for (const [x, y] of [[1, 2], [2, 1], [2, 3], [25, 4], [26, 3]]) { mpSet(c, x, y, 'm'); mpSet(c, x, y - 1, 'l'); } // 잎
  return mpRows(c);
}
export const SYMBOLS = {
  golem_arm: syGolemArm(), golem_torso: syGolemTorso(), slime_torso: sySlimeTorso(),
  dryad_arm: syDryadArm(), dryad_torso: syDryadTorso(),
};

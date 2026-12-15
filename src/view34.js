// 45도(3/4) 시점 인간 파츠 시범 그림. 정면 그림과 달리 오른쪽(적 쪽)을 보고 서 있다:
// 머리는 옆으로 돌아가 눈 하나가 크게 보이고, 몸통은 폭이 좁아지며 가슴이 앞으로 나오고,
// 팔은 몸 앞·뒤로 갈라지며(뒤쪽 팔은 어둡게), 발은 앞쪽을 향한다. 전투 연출 시범용(게임 본체에는 미적용).
import { mpMk, mpSet, mpGet, mpLine, mpBlob, mpRows } from './musclepaint.js';
import { gpTube, gpArm } from './gauntpaint.js';
import { gridSvg } from './sprites.js';
import { RAMPS } from './art.js';

function v34Head() {
  const c = mpMk(30, 30);
  mpBlob(c, 13, 13, 10.5, 11, {});                 // 두개골(뒤통수)
  mpBlob(c, 20, 18.5, 7.5, 6.5, { tone: -1 });      // 얼굴 아래·턱(앞으로 튀어나옴)
  for (const [x, y] of [[26, 15], [27, 16], [27, 17], [26, 17]]) mpSet(c, x, y, '3'); // 코
  mpLine(c, 17, 9, 25, 10, 'k');                    // 눈썹(무거운 이마)
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j <= 5) mpSet(c, 21 + i, 12 + j, 'w'); // 가까운 눈
  for (let j = -1; j <= 1; j++) for (let i = 0; i <= 2; i++) mpSet(c, 21 + i, 12 + j, 'r');
  mpSet(c, 23, 12, 'k'); mpSet(c, 20, 11, 'Z');
  mpSet(c, 27, 11, 'w'); mpSet(c, 27, 12, 'r');   // 먼 쪽 눈(코 너머 조금)
  mpLine(c, 20, 22, 27, 22, 'k'); for (const x of [21, 23, 25]) mpSet(c, x, 23, 'w'); // 입과 이빨
  mpBlob(c, 9, 15, 2.3, 3, { tone: -1 }); mpSet(c, 9, 15, '1');                   // 귀
  mpLine(c, 5, 5, 13, 3, 'k'); for (const x of [6, 8, 10, 12]) { mpSet(c, x, 4, 'R'); mpSet(c, x, 5, 'k'); } // 이마의 꿰맨 자국
  for (let y = 24; y < 29; y++) for (let x = 10; x < 17; x++) mpSet(c, x, y, x < 12 ? '4' : x > 14 ? '2' : '3'); // 목
  return mpRows(c);
}
function v34Torso() {
  const c = mpMk(30, 45);
  mpBlob(c, 17, 13, 8.5, 8, {});                  // 가슴(앞으로 불룩)
  mpBlob(c, 11, 14, 6.5, 9, { tone: -1 });         // 등
  mpBlob(c, 15, 27, 6.5, 8.5, {});                // 배
  mpBlob(c, 13.5, 38, 7.5, 5.5, { tone: -1 });      // 골반
  mpBlob(c, 10, 6, 4.5, 3.5, {});                  // 가까운 어깨
  for (let y = 2; y < 6; y++) for (let x = 11; x < 18; x++) if (mpGet(c, x, y) === '.') mpSet(c, x, y, x < 13 ? '4' : '3'); // 목 자리
  mpLine(c, 21, 10, 17, 17, 'k'); mpLine(c, 17, 17, 17, 24, 'k'); mpLine(c, 17, 17, 13, 14, 'k'); // Y자 봉합
  for (const [x, y] of [[20, 11], [19, 13], [18, 15], [17, 19], [17, 22]]) mpSet(c, x, y, 'w');
  for (const y of [28, 31]) mpLine(c, 12, y, 19, y + 1, '2'); // 복근 주름
  mpLine(c, 6, 40, 20, 41, 'O'); mpLine(c, 6, 41, 20, 42, 'o');                    // 허리 천
  return mpRows(c);
}
function v34Arm() { return mpRows(gpArm(45, { thick: 0.95, sway: 1.4, finger: 4.5, clawLen: 1 })); } // 팔꿈치가 앞으로 굽은 팔
function v34Leg() {
  const c = mpMk(15, 45);
  gpTube(c, [[7, 4], [6.4, 12], [6, 19.5], [7, 28], [7.4, 35]], [4.4, 3.3, 2.9, 2.2, 1.7]);
  mpBlob(c, 6.2, 19.5, 3.2, 3, {});                 // 무릎
  for (let x = 4; x < 10; x++) { mpSet(c, x, 2, 'R'); mpSet(c, x, 3, x > 5 && x < 8 ? 'b' : 'R'); }
  mpBlob(c, 7.2, 37.5, 2.6, 2.6, {});               // 발목·뒤꿈치
  mpBlob(c, 9.2, 40.4, 4.4, 2, {});                 // 앞으로 향한 발(발끝이 오른쪽)
  for (const y of [39, 41]) { mpSet(c, 13, y, '3'); mpSet(c, 14, y, 'w'); }   // 발가락 끝 발톱
  return mpRows(c);
}
export function view34Sprites() {
  const ramp = RAMPS.flesh, uri = (rows) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(gridSvg(rows, ramp));
  return { head: { url: uri(v34Head()), w: 30, h: 30 }, torso: { url: uri(v34Torso()), w: 30, h: 45 }, arm: { url: uri(v34Arm()), w: 15, h: 45 }, leg: { url: uri(v34Leg()), w: 15, h: 45 } };
}

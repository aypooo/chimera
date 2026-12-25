// 파츠 그림. 아트가 나오기 전까지 코드로 그린 SVG 실루엣을 쓴다.
// - 파츠 id별 그림은 ART에 모여 있다. 없는 id는 부위(slot)별 기본 그림으로 그린다.
// - 나중에 PNG로 바꾸려면 ART_IMAGES에 { 파츠id: '이미지 경로' }만 넣으면 된다(회전 전 기준 방향으로 그린 그림).
// - 좌표계: 칸 하나 = 100. 팔·다리는 붙는 쪽(어깨·엉덩이)이 위, 끝(손·발)이 아래인 세로 방향이 기준.
//   꺾인 모양 파츠는 root 칸에서 시작해 칸 중심을 따라 이어지는 관절 사슬로 그린다.
import { partShape, mainTorso, partSize } from './body.js';
import { organSprite, uiIcon, EMOJI_ICON } from './sprites.js';
import { partPixelSvg } from './pixelparts.js';
import { handSprite } from './handparts.js';
import { HUMAN_PART_IMAGES } from './humanparts.js';
const HUMAN_DOT_ON = false;
export { uiIcon, EMOJI_ICON }; // main.js가 art.js에서 가져다 쓰도록 다시 내보냄

// 값은 이미지 경로 문자열이거나 { src, box:[x,y,w,h](칸 100 단위, 칸 밖으로 나가도 됨), byRot:{회전(0~3):{src,box}} }.
export const ART_IMAGES = {
  ...(HUMAN_DOT_ON ? HUMAN_PART_IMAGES : {}), // 인간 도트 파츠: 12/24 사용자 요청으로 끔(코드는 보관, HUMAN_DOT_ON을 true로 하면 다시 켜짐)
};
// 같은 그림을 양쪽에 쓰는 파츠(mirrorRight)는 몸통 가운데보다 오른쪽에 놓였을 때 좌우 반전 비트(4)를 더한다. 저장된 판에도 적용되도록 그릴 때 정한다.
export function sideMirror(D, body, p, rot) {
  const e = ART_IMAGES[p.id];
  if (!e || typeof e === 'string' || !e.mirrorRight || !body) return rot;
  const tor = mainTorso(D, body);
  if (!tor || !body.parts.includes(p)) return rot;
  const [tw] = partSize(D, tor), [pw] = partSize(D, p);
  return p.x + pw / 2 > tor.x + tw / 2 ? rot ^ 4 : rot;
}
function imageFor(id, r, W, H) {
  const e = ART_IMAGES[id];
  if (!e) return null;
  if (typeof e === 'string') return { src: e, box: [0, 0, W, H] };
  const v = (e.byRot && e.byRot[r]) || e;
  return { src: v.src, box: v.box || [0, 0, W, H] };
}

const INK = 'rgba(0,0,0,.55)';
const SHADE = 'rgba(0,0,0,.18)';
const LIGHT = 'rgba(255,255,255,.28)';
const BODY = 'var(--rc)';
const BONE = '#e9e3cf';

const g = (inner, extra = 'stroke-width="4"') => `<g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round" ${extra}>${inner}</g>`;

// ---------- 공통: 잘린 단면과 꿰맨 자국 ----------
const WOUND = '#4a1414', GORE = '#7a2020', STITCH = '#120a0a';
// 붙는 쪽 끝의 잘린 단면(붉은 살 + 뼈 단면) 과 가로로 꿰맨 실밥
function stump(cx, y, w) {
  let s = `<ellipse cx="${cx}" cy="${y}" rx="${w / 2}" ry="9" fill="${WOUND}"/><ellipse cx="${cx}" cy="${y}" rx="${w * 0.16}" ry="5" fill="${BONE}" stroke="none"/>`;
  s += stitches(cx - w / 2 + 4, y + 14, cx + w / 2 - 4, y + 14);
  return s;
}
// 두 점 사이 실밥(X자 꿰맴)
function stitches(x1, y1, x2, y2, n = 0) {
  const len = Math.hypot(x2 - x1, y2 - y1), k = n || Math.max(2, Math.round(len / 16));
  let s = `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${GORE}" stroke-width="3"/>`;
  for (let i = 0; i <= k; i++) {
    const t = i / k, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
    s += `<path d="M${x - 4} ${y - 6} L${x + 4} ${y + 6} M${x + 4} ${y - 6} L${x - 4} ${y + 6}" stroke="${STITCH}" stroke-width="2.5"/>`;
  }
  return s;
}
// 힘줄·핏줄 선
const vein = (d) => `<path d="${d}" fill="none" stroke="${SHADE}" stroke-width="3"/>`;

// ---------- 팔 ----------
// 위(어깨) → 아래(손). 잘린 어깨, 근육이 붙은 위팔, 튀어나온 팔꿈치 뼈, 마른 아래팔, 길고 앙상한 손가락
function arm(W, H, o = {}) {
  const cx = W / 2, t = o.thick ?? 0.42, lw = W * Math.min(0.9, t * 1.35);
  const handR = o.handR ?? 30;
  const elbow = H * (o.elbowAt ?? 0.46), wrist = H - handR * 2 - 4;
  let s = '';
  // 위팔: 어깨에서 불룩했다가 팔꿈치로 좁아짐
  s += `<path d="M${cx - lw / 2} 14 C ${cx - lw * 0.62} ${elbow * 0.45}, ${cx - lw * 0.42} ${elbow * 0.8}, ${cx - lw * 0.3} ${elbow} L ${cx + lw * 0.3} ${elbow} C ${cx + lw * 0.5} ${elbow * 0.7}, ${cx + lw * 0.56} ${elbow * 0.35}, ${cx + lw / 2} 14 Z" fill="${BODY}"/>`;
  // 아래팔: 가늘고 길게
  s += `<path d="M${cx - lw * 0.3} ${elbow - 4} C ${cx - lw * 0.36} ${(elbow + wrist) / 2}, ${cx - lw * 0.2} ${wrist - 10}, ${cx - lw * 0.18} ${wrist} L ${cx + lw * 0.18} ${wrist} C ${cx + lw * 0.24} ${wrist - 10}, ${cx + lw * 0.36} ${(elbow + wrist) / 2}, ${cx + lw * 0.3} ${elbow - 4} Z" fill="${BODY}"/>`;
  s += `<circle cx="${cx + lw * 0.12}" cy="${elbow}" r="${lw * 0.2}" fill="${BONE}"/>`; // 팔꿈치 뼈
  s += vein(`M${cx - lw * 0.15} ${elbow * 0.25} q ${lw * 0.2} ${elbow * 0.3} 0 ${elbow * 0.6}`);
  s += vein(`M${cx + lw * 0.05} ${elbow + 14} q ${-lw * 0.12} ${(wrist - elbow) * 0.45} ${lw * 0.04} ${wrist - elbow - 22}`);
  if (o.bracer) s += `<rect x="${cx - lw * 0.32}" y="${wrist - 46}" width="${lw * 0.64}" height="22" rx="3" fill="#3a2a1c"/>` + [0.15, 0.5, 0.85].map((f) => `<path d="M${cx - lw * 0.32 + lw * 0.64 * f - 5} ${wrist - 46} l5 -14 l5 14z" fill="#8a8f96"/>`).join('');
  s += hand(cx, wrist, handR, o.claw);
  if (o.axe) s += `<rect x="${cx - 4}" y="${H - 110}" width="8" height="104" fill="#2a1a10"/><path d="M${cx + 4} ${H - 104} C ${cx + 52} ${H - 120}, ${cx + 56} ${H - 40}, ${cx + 4} ${H - 56} Z" fill="#6a6e74"/><path d="M${cx + 30} ${H - 98} l10 30" stroke="${GORE}" stroke-width="4"/>`;
  s += stump(cx, 16, lw);
  return g(s);
}
// 손: 손바닥 + 아래로 늘어진 앙상한 손가락(관절 마디), claw면 검은 발톱
function hand(cx, y, r, claw) {
  let s = `<path d="M${cx - r * 0.55} ${y} L ${cx + r * 0.55} ${y} L ${cx + r * 0.6} ${y + r * 0.7} L ${cx - r * 0.6} ${y + r * 0.7} Z" fill="${BODY}"/>`;
  [-0.45, -0.15, 0.15, 0.45].forEach((f, i) => {
    const x = cx + f * r * 1.2, len = r * (i === 0 || i === 3 ? 0.9 : 1.15);
    s += `<path d="M${x} ${y + r * 0.6} l ${f * 6} ${len * 0.5} l ${f * 4} ${len * 0.5}" fill="none" stroke="${INK}" stroke-width="10"/><path d="M${x} ${y + r * 0.6} l ${f * 6} ${len * 0.5} l ${f * 4} ${len * 0.5}" fill="none" stroke="${BODY}" stroke-width="6"/>`;
    if (claw) s += `<path d="M${x + f * 10 - 4} ${y + r * 0.6 + len - 2} l4 16 l4 -16z" fill="#1a1414"/>`;
  });
  return s;
}
function clawHand(W, H) {
  const cx = W / 2, r = W * 0.34;
  let s = `<path d="M${cx - r * 0.5} 10 L ${cx + r * 0.5} 10 L ${cx + r * 0.55} ${H * 0.4} L ${cx - r * 0.55} ${H * 0.4} Z" fill="${BODY}"/>`;
  s += hand(cx, H * 0.38, r, true);
  s += stump(cx, 12, r);
  return g(s);
}
function boneLimb(W, H, foot) {
  const cx = W / 2, k = W * 0.16;
  const knob = (y) => `<circle cx="${cx - k * 0.7}" cy="${y}" r="${k}" fill="${BONE}"/><circle cx="${cx + k * 0.7}" cy="${y}" r="${k}" fill="${BONE}"/>`;
  let s = `<path d="M${cx - k * 0.5} 18 L ${cx - k * 0.35} ${H - 50} L ${cx + k * 0.35} ${H - 50} L ${cx + k * 0.5} 18 Z" fill="${BONE}"/>`;
  s += `<path d="M${cx - 2} 40 l6 30 l-4 26" fill="none" stroke="${SHADE}" stroke-width="3"/>`; // 금
  s += knob(22) + knob(H - 46);
  s += foot
    ? `<path d="M${cx - 16} ${H - 34} h40 l6 14 h-50z" fill="${BONE}"/>`
    : [-1, 0, 1].map((f) => `<path d="M${cx + f * 8} ${H - 36} l${f * 6} 14 l${f * 2} 14" fill="none" stroke="${BONE}" stroke-width="6"/>`).join('');
  s += `<path d="M${cx - 12} 24 q 4 -14 16 -4" fill="none" stroke="${GORE}" stroke-width="5"/>`; // 말라붙은 살점
  return g(s);
}

// ---------- 다리 ----------
// 위(엉덩이) → 아래(발). 잘린 허벅지, 무릎뼈, 마른 정강이, 뼈가 드러난 발
function leg(W, H, o = {}) {
  const cx = W / 2, lw = W * Math.min(0.9, (o.thick ?? 0.46) * 1.35);
  const knee = H * (o.kneeAt ?? 0.48), ankle = H - 34;
  let s = '';
  s += `<path d="M${cx - lw / 2} 12 C ${cx - lw * 0.58} ${knee * 0.5}, ${cx - lw * 0.4} ${knee * 0.85}, ${cx - lw * 0.28} ${knee} L ${cx + lw * 0.28} ${knee} C ${cx + lw * 0.4} ${knee * 0.85}, ${cx + lw * 0.56} ${knee * 0.5}, ${cx + lw / 2} 12 Z" fill="${BODY}"/>`;
  s += `<path d="M${cx - lw * 0.28} ${knee - 4} C ${cx - lw * 0.34} ${(knee + ankle) / 2}, ${cx - lw * 0.18} ${ankle - 12}, ${cx - lw * 0.15} ${ankle} L ${cx + lw * 0.15} ${ankle} C ${cx + lw * 0.2} ${ankle - 12}, ${cx + lw * 0.3} ${(knee + ankle) / 2}, ${cx + lw * 0.28} ${knee - 4} Z" fill="${BODY}"/>`;
  s += `<ellipse cx="${cx}" cy="${knee}" rx="${lw * 0.22}" ry="${lw * 0.18}" fill="${BONE}"/>`; // 무릎뼈
  s += `<line x1="${cx + lw * 0.06}" y1="${knee + 16}" x2="${cx + lw * 0.04}" y2="${ankle - 8}" stroke="${BONE}" stroke-width="3" opacity=".7"/>`; // 정강이뼈 능선
  s += vein(`M${cx - lw * 0.18} ${knee * 0.2} q ${lw * 0.22} ${knee * 0.35} ${-lw * 0.04} ${knee * 0.7}`);
  const fl = o.footLen ?? 22;
  s += `<path d="M${cx - lw * 0.2} ${ankle - 4} L ${cx + lw * 0.2} ${ankle - 4} L ${cx + lw * 0.2 + fl} ${H - 12} L ${cx - lw * 0.24} ${H - 12} Z" fill="${BODY}"/>`;
  s += [0, 1, 2].map((i) => `<path d="M${cx + lw * 0.1 + fl - 4 + i * -9} ${H - 14} l6 8" stroke="${INK}" stroke-width="5"/>`).join('');
  s += stump(cx, 14, lw);
  return g(s);
}

// ---------- 머리 ----------
// 도트로 줄였을 때도 읽히도록 큼직하게: 넓은 턱, 깊은 눈구멍에 빛나는 눈동자(2픽셀 이상), 이빨이 늘어선 큰 입.
// 옵션: ears 뾰족귀, skull 맨해골, eyes 'many' 여러 눈 / 'cyclops' 외눈, brow 눈썹뼈, tusks 엄니, fangs 송곳니,
//       grin 찢어진 입, maw 턱이 벌어진 아가리, horns 뿔, crown 왕관, eyeColor 눈빛
function head(W, H, o = {}) {
  const cx = W / 2, cy = H * 0.45, m = Math.min(W, H), rx = m * 0.34, ry = m * 0.34;
  const fill = o.skull ? BONE : BODY, DARKC = '#0b0608';
  const glow = o.eyeColor ?? (o.skull ? '#94e4e0' : '#f2668e');
  let s = '';
  if (o.horns) s += [-1, 1].map((sg) => `<path d="M${cx + sg * rx * 0.55} ${cy - ry * 0.7} C ${cx + sg * rx * 1.2} ${cy - ry * 1.1}, ${cx + sg * rx * 1.5} ${cy - ry * 0.6}, ${cx + sg * rx * 1.45} ${cy - ry * 1.35} C ${cx + sg * rx * 1.15} ${cy - ry * 0.95}, ${cx + sg * rx * 0.95} ${cy - ry * 0.95}, ${cx + sg * rx * 0.3} ${cy - ry * 0.5} Z" fill="${BONE}"/>`).join('');
  if (o.ears) s += [-1, 1].map((sg) => `<path d="M${cx + sg * rx * 0.8} ${cy - ry * 0.35} L${cx + sg * rx * 1.75} ${cy - ry * 1.05} L${cx + sg * rx * 1.25} ${cy - ry * 0.1} L${cx + sg * rx * 0.85} ${cy + ry * 0.15}Z" fill="${fill}"/><path d="M${cx + sg * rx * 1.0} ${cy - ry * 0.3} L${cx + sg * rx * 1.5} ${cy - ry * 0.8}" stroke="${WOUND}" stroke-width="8"/>`).join('');
  // 두개골: 위는 둥글고 턱이 넓게 벌어진 짐승 같은 윤곽
  const jw = o.maw ? 1.15 : 0.95;
  s += `<path d="M${cx} ${cy - ry} C ${cx + rx * 1.1} ${cy - ry}, ${cx + rx * 1.05} ${cy - ry * 0.1}, ${cx + rx * jw} ${cy + ry * 0.45} Q ${cx + rx * jw} ${cy + ry * 1.0} ${cx + rx * 0.4} ${cy + ry * 1.05} L ${cx - rx * 0.4} ${cy + ry * 1.05} Q ${cx - rx * jw} ${cy + ry * 1.0} ${cx - rx * jw} ${cy + ry * 0.45} C ${cx - rx * 1.05} ${cy - ry * 0.1}, ${cx - rx * 1.1} ${cy - ry}, ${cx} ${cy - ry} Z" fill="${fill}"/>`;
  // 눈썹 그늘 띠
  s += `<path d="M${cx - rx * 0.9} ${cy - ry * 0.3} Q ${cx} ${cy - ry * 0.05} ${cx + rx * 0.9} ${cy - ry * 0.3} L ${cx + rx * 0.85} ${cy + ry * 0.05} Q ${cx} ${cy + ry * 0.2} ${cx - rx * 0.85} ${cy + ry * 0.05} Z" fill="rgba(0,0,0,.32)" stroke="none"/>`;
  const ey = cy - ry * 0.08;
  if (o.eyes === 'many') s += [[-0.6, -0.42], [0.6, -0.42], [-0.28, -0.12], [0.28, -0.12], [-0.72, 0.08], [0.72, 0.08], [0, -0.55]].map(([a, b]) => `<circle cx="${cx + a * rx}" cy="${cy + b * ry}" r="13" fill="${DARKC}" stroke="none"/><circle cx="${cx + a * rx}" cy="${cy + b * ry}" r="8" fill="${glow}" stroke="none"/>`).join('');
  else if (o.eyes === 'cyclops') s += `<ellipse cx="${cx}" cy="${ey}" rx="${rx * 0.5}" ry="${ry * 0.36}" fill="${DARKC}"/><circle cx="${cx}" cy="${ey}" r="${rx * 0.36}" fill="#f4e9cf" stroke="none"/><circle cx="${cx + 4}" cy="${ey + 2}" r="${rx * 0.18}" fill="${glow}" stroke="none"/><circle cx="${cx + 4}" cy="${ey + 2}" r="7" fill="${DARKC}" stroke="none"/>`;
  else s += [-1, 1].map((sg) => `<path d="M${cx + sg * rx * 0.72} ${ey - ry * 0.18} L${cx + sg * rx * 0.12} ${ey - ry * 0.02} L${cx + sg * rx * 0.2} ${ey + ry * 0.2} L${cx + sg * rx * 0.66} ${ey + ry * 0.16} Z" fill="${DARKC}" stroke="none"/><circle cx="${cx + sg * rx * 0.4}" cy="${ey + ry * 0.06}" r="10" fill="${glow}" stroke="none"/>`).join('');
  if (o.brow) s += `<path d="M${cx - rx * 0.95} ${ey - ry * 0.3} L${cx - rx * 0.05} ${ey - ry * 0.04} M${cx + rx * 0.95} ${ey - ry * 0.3} L${cx + rx * 0.05} ${ey - ry * 0.04}" stroke="${DARKC}" stroke-width="12"/>`;
  if (o.skull) s += `<path d="M${cx - 9} ${cy + ry * 0.2} L${cx} ${cy + ry * 0.42} L${cx + 9} ${cy + ry * 0.2} Z" fill="${DARKC}" stroke="none"/>`; // 비강
  // 입: 큰 검은 아가리에 위아래로 엇갈린 이빨
  const mw = rx * (o.maw ? 0.95 : o.grin ? 0.85 : 0.6), my = cy + ry * (o.maw ? 0.5 : 0.6), mh = o.maw ? 40 : o.grin ? 22 : 16;
  s += `<path d="M${cx - mw} ${my} Q ${cx} ${my - 8} ${cx + mw} ${my} Q ${cx + mw * 0.7} ${my + mh} ${cx} ${my + mh} Q ${cx - mw * 0.7} ${my + mh} ${cx - mw} ${my} Z" fill="${DARKC}"/>`;
  const nT = Math.max(3, Math.round((mw * 2) / 22)), tw = 10, th = o.maw ? 16 : 10;
  for (let i = 0; i < nT; i++) {
    const x = cx - mw * 0.78 + (mw * 1.56 * i) / (nT - 1);
    s += `<path d="M${x - tw / 2} ${my - 3} L${x + tw / 2} ${my - 3} L${x} ${my + th}Z" fill="${BONE}" stroke="none"/>`;
    if (o.maw || o.grin) { const x2 = x + (mw * 0.78) / (nT - 1); if (i < nT - 1) s += `<path d="M${x2 - tw / 2} ${my + mh - 2} L${x2 + tw / 2} ${my + mh - 2} L${x2} ${my + mh - th}Z" fill="${BONE}" stroke="none"/>`; }
  }
  if (o.tusks) s += `<path d="M${cx - mw - 2} ${my + mh * 0.5} C ${cx - mw - 12} ${my - 10}, ${cx - mw} ${my - 30}, ${cx - mw + 6} ${my - 40} L ${cx - mw + 14} ${my + 2} Z M${cx + mw + 2} ${my + mh * 0.5} C ${cx + mw + 12} ${my - 10}, ${cx + mw} ${my - 30}, ${cx + mw - 6} ${my - 40} L ${cx + mw - 14} ${my + 2} Z" fill="${BONE}"/>`;
  if (o.fangs) s += `<path d="M${cx - mw * 0.45 - 7} ${my - 2} L${cx - mw * 0.45 + 7} ${my - 2} L${cx - mw * 0.45} ${my + 26}Z M${cx + mw * 0.45 - 7} ${my - 2} L${cx + mw * 0.45 + 7} ${my - 2} L${cx + mw * 0.45} ${my + 26}Z" fill="${BONE}"/>`;
  if (o.cap) { // 버섯 갓: 머리를 덮는 진홍 갓, 뼈색 반점과 청록 결정
    s += `<path d="M${cx - rx * 1.55} ${cy - ry * 0.25} C ${cx - rx * 1.5} ${cy - ry * 1.55}, ${cx + rx * 1.5} ${cy - ry * 1.55}, ${cx + rx * 1.55} ${cy - ry * 0.25} Q ${cx} ${cy - ry * 0.5} ${cx - rx * 1.55} ${cy - ry * 0.25} Z" fill="#bc2a58"/>`;
    s += [[-0.9, -0.6, 12], [-0.2, -0.95, 15], [0.6, -0.7, 11], [1.1, -0.42, 8]].map(([a, b, r]) => `<circle cx="${cx + a * rx}" cy="${cy + b * ry}" r="${r}" fill="#f4e9cf" stroke="none"/>`).join('');
    s += `<path d="M${cx + rx * 0.1} ${cy - ry * 1.05} l8 -26 l10 24 z M${cx - rx * 0.6} ${cy - ry * 0.95} l4 -18 l9 16 z" fill="#32a2b6"/>`;
    s += [-0.9, -0.45, 0, 0.45, 0.9].map((a) => `<path d="M${cx + a * rx * 1.3} ${cy - ry * 0.36} l0 10" stroke="#7e5f56" stroke-width="5"/>`).join(''); // 갓 아래 주름
  }
  if (o.snout) { // 황소 주둥이와 코뚜레
    s += `<ellipse cx="${cx}" cy="${cy + ry * 0.55}" rx="${rx * 0.62}" ry="${ry * 0.36}" fill="${BODY}"/><circle cx="${cx - rx * 0.25}" cy="${cy + ry * 0.5}" r="7" fill="${DARKC}" stroke="none"/><circle cx="${cx + rx * 0.25}" cy="${cy + ry * 0.5}" r="7" fill="${DARKC}" stroke="none"/>`;
    s += `<path d="M${cx - rx * 0.22} ${cy + ry * 0.62} Q ${cx} ${cy + ry * 1.0} ${cx + rx * 0.22} ${cy + ry * 0.62}" fill="none" stroke="#e2a266" stroke-width="7"/>`;
  }
  if (o.crown) s += `<path d="M${cx - rx * 0.85} ${cy - ry * 0.72} l0 -34 l${rx * 0.42} 20 l${rx * 0.43} -36 l${rx * 0.43} 36 l${rx * 0.42} -20 l0 34z" fill="#aa5a38"/><path d="M${cx - rx * 0.85} ${cy - ry * 0.74} h${rx * 1.7}" stroke="${GORE}" stroke-width="8"/>`;
  if (!o.skull && !o.crown && !o.horns) s += `<path d="M${cx - rx * 0.55} ${cy - ry * 0.85} L${cx + rx * 0.15} ${cy - ry * 0.5}" stroke="${GORE}" stroke-width="7"/>` + [0, 1, 2].map((i) => { const t = (i + 0.5) / 3, x = cx - rx * 0.55 + rx * 0.7 * t, y = cy - ry * 0.85 + ry * 0.35 * t; return `<path d="M${x - 6} ${y + 7} L${x + 6} ${y - 7}" stroke="${DARKC}" stroke-width="5"/>`; }).join(''); // 이마 봉합
  s += `<rect x="${cx - rx * 0.32}" y="${cy + ry * 1.0}" width="${rx * 0.64}" height="${H - (cy + ry) - 4}" fill="${fill}"/>` + `<ellipse cx="${cx}" cy="${H - 8}" rx="${rx * 0.34}" ry="8" fill="${WOUND}"/>`;
  return g(s, 'stroke-width="6"');
}

// ---------- 부정형(슬라임) ----------
// 윤곽이 일정하지 않은 반투명 덩어리. 안쪽에 핵과 거품, 아래로 흘러내리는 방울.
function blob(W, H, o = {}) {
  const cx = W / 2, cy = H * (o.cy ?? 0.55), rx = W * (o.rx ?? 0.42), ry = H * (o.ry ?? 0.38), n = 11, seed = o.seed ?? 1;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, w = 1 + 0.16 * Math.sin(a * 3 + seed) + 0.1 * Math.cos(a * 5 + seed * 2);
    pts.push([cx + Math.cos(a) * rx * w, cy + Math.sin(a) * ry * w * (Math.sin(a) > 0 ? 1.05 : 0.95)]);
  }
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  let d = `M${mid(pts[n - 1], pts[0]).join(' ')}`;
  for (let i = 0; i < n; i++) d += ` Q ${pts[i].join(' ')} ${mid(pts[i], pts[(i + 1) % n]).join(' ')}`;
  d += ' Z';
  let s = '';
  if (o.drips) for (const [fx, len] of o.drips) s += `<path d="M${cx + rx * fx - 10} ${cy + ry * 0.7} Q ${cx + rx * fx} ${cy + ry * 0.7 + len * 1.3} ${cx + rx * fx + 10} ${cy + ry * 0.7} Z" fill="${BODY}"/><circle cx="${cx + rx * fx}" cy="${cy + ry * 0.7 + len * 1.05}" r="8" fill="${BODY}"/>`;
  s += `<path d="${d}" fill="${BODY}"/>`;
  s += `<path d="M${cx - rx * 0.62} ${cy - ry * 0.3} Q ${cx - rx * 0.4} ${cy - ry * 0.75} ${cx + rx * 0.05} ${cy - ry * 0.72}" fill="none" stroke="${LIGHT}" stroke-width="9"/>`; // 윗면 빛
  s += `<path d="M${cx + rx * 0.2} ${cy + ry * 0.62} Q ${cx + rx * 0.7} ${cy + ry * 0.5} ${cx + rx * 0.86} ${cy + ry * 0.05}" fill="none" stroke="${SHADE}" stroke-width="10"/>`;
  if (o.bubbles !== false) s += [[-0.3, 0.22, 9], [0.32, 0.38, 6], [0.05, -0.1, 5], [0.45, -0.15, 7]].map(([a, b, r]) => `<circle cx="${cx + a * rx}" cy="${cy + b * ry}" r="${r}" fill="${LIGHT}" stroke="none"/>`).join('');
  if (o.nucleus) s += `<ellipse cx="${cx + rx * 0.05}" cy="${cy + ry * 0.12}" rx="${Math.min(rx, ry) * 0.3}" ry="${Math.min(rx, ry) * 0.26}" fill="${SHADE}"/><circle cx="${cx + rx * 0.0}" cy="${cy + ry * 0.05}" r="${Math.min(rx, ry) * 0.11}" fill="${LIGHT}" stroke="none"/>`;
  if (o.eyes) s += [-0.32, 0.3].map((a) => `<ellipse cx="${cx + a * rx}" cy="${cy - ry * 0.12}" rx="9" ry="13" fill="#0b0608"/><circle cx="${cx + a * rx - 3}" cy="${cy - ry * 0.12 - 5}" r="3.5" fill="#fff" stroke="none"/>`).join('') + `<path d="M${cx - rx * 0.22} ${cy + ry * 0.28} Q ${cx} ${cy + ry * 0.45} ${cx + rx * 0.22} ${cy + ry * 0.28}" fill="none" stroke="#0b0608" stroke-width="5"/>`;
  return g(s, 'stroke-width="5"');
}
// 구불거리는 촉수: 위(붙는 쪽)에서 아래로 갈수록 가늘어지고 끝이 말린다. 아래쪽에 빨판.
function tentacle(W, H, o = {}) {
  const cx = W / 2, amp = W * (o.amp ?? 0.26), waves = o.waves ?? 1.6, w0 = W * (o.thick ?? 0.34), top = 14, bot = H - 14, N = 28;
  const pt = (t) => [cx + amp * Math.sin(t * Math.PI * 2 * waves + (o.phase ?? 0)) * (0.55 + 0.45 * t), top + (bot - top) * t];
  let s = `<ellipse cx="${cx}" cy="${top - 2}" rx="${w0 * 0.62}" ry="8" fill="${WOUND}"/>`;
  for (let i = 0; i < N; i++) {
    const [x1, y1] = pt(i / N), [x2, y2] = pt((i + 1) / N), w = w0 * (1 - 0.82 * (i / N));
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${INK}" stroke-width="${w + 6}" stroke-linecap="round"/>`;
  }
  for (let i = 0; i < N; i++) {
    const [x1, y1] = pt(i / N), [x2, y2] = pt((i + 1) / N), w = w0 * (1 - 0.82 * (i / N));
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${BODY}" stroke-width="${w}" stroke-linecap="round"/>`;
  }
  for (let i = 0; i < N; i += 2) {
    const [x1, y1] = pt(i / N), [x2, y2] = pt((i + 1) / N), w = w0 * (1 - 0.82 * (i / N));
    s += `<line x1="${x1 - w * 0.12}" y1="${y1 - w * 0.12}" x2="${x2 - w * 0.12}" y2="${y2 - w * 0.12}" stroke="${LIGHT}" stroke-width="${Math.max(2, w * 0.18)}" stroke-linecap="round"/>`;
  }
  for (let i = 6; i < N - 2; i += 3) { const [x, y] = pt(i / N), w = w0 * (1 - 0.82 * (i / N)); s += `<circle cx="${x + w * 0.2}" cy="${y}" r="${Math.max(2.5, w * 0.14)}" fill="${BONE}" stroke="none"/>`; }
  return `<g stroke-linejoin="round" stroke-linecap="round">${s}</g>`;
}

// 비홀더 머리: 하나의 큰 눈과 이빨 난 입, 위로 뻗은 작은 눈 촉수
function beholderHead(W, H) {
  const cx = W / 2, cy = H * 0.56, rx = W * 0.4, ry = H * 0.36, DARKC = '#0b0608';
  let s = '';
  s += [[-0.62, -1.0, -0.78, -1.34], [-0.28, -1.0, -0.32, -1.46], [0.12, -1.0, 0.16, -1.5], [0.46, -1.0, 0.52, -1.38], [0.74, -0.78, 0.9, -1.1]].map(([x1, y1, x2, y2]) => `<path d="M${cx + rx * x1} ${cy + ry * y1 * 0.8} Q ${cx + rx * (x1 + x2) / 2 + 12} ${cy + ry * (y1 + y2) / 2} ${cx + rx * x2} ${cy + ry * y2}" fill="none" stroke="${BODY}" stroke-width="12"/><circle cx="${cx + rx * x2}" cy="${cy + ry * y2}" r="13" fill="#d8ccb0"/><circle cx="${cx + rx * x2}" cy="${cy + ry * y2}" r="6" fill="${DARKC}" stroke="none"/>`).join('');
  s += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${BODY}"/>`;
  s += `<path d="M${cx - rx * 0.7} ${cy - ry * 0.45} Q ${cx - rx * 0.4} ${cy - ry * 0.85} ${cx} ${cy - ry * 0.88}" fill="none" stroke="${LIGHT}" stroke-width="10"/>`;
  s += `<ellipse cx="${cx}" cy="${cy - ry * 0.18}" rx="${rx * 0.5}" ry="${ry * 0.46}" fill="${DARKC}"/><ellipse cx="${cx}" cy="${cy - ry * 0.18}" rx="${rx * 0.42}" ry="${ry * 0.38}" fill="#e8dcb8" stroke="none"/>`;
  s += `<circle cx="${cx}" cy="${cy - ry * 0.18}" r="${ry * 0.24}" fill="#c0306a" stroke="none"/><circle cx="${cx}" cy="${cy - ry * 0.18}" r="${ry * 0.12}" fill="${DARKC}" stroke="none"/><circle cx="${cx - ry * 0.08}" cy="${cy - ry * 0.28}" r="${ry * 0.05}" fill="#fff" stroke="none"/>`;
  s += `<path d="M${cx - rx * 0.36} ${cy - ry * 0.18} l-14 -6 M${cx + rx * 0.36} ${cy - ry * 0.18} l14 -6 M${cx - rx * 0.2} ${cy + ry * 0.12} l-8 8 M${cx + rx * 0.2} ${cy + ry * 0.12} l8 8" fill="none" stroke="#a02020" stroke-width="2.5"/>`;
  const my = cy + ry * 0.52, mw = rx * 0.7;
  s += `<path d="M${cx - mw} ${my} Q ${cx} ${my - 10} ${cx + mw} ${my} Q ${cx + mw * 0.75} ${my + ry * 0.4} ${cx} ${my + ry * 0.42} Q ${cx - mw * 0.75} ${my + ry * 0.4} ${cx - mw} ${my} Z" fill="${DARKC}"/>`;
  for (let i = 0; i < 7; i++) { const x = cx - mw * 0.82 + (mw * 1.64 * i) / 6; s += `<path d="M${x - 6} ${my - 2} L${x + 6} ${my - 2} L${x} ${my + 16}Z" fill="${BONE}" stroke="none"/>`; }
  return g(s, 'stroke-width="6"');
}

// ---------- 몸통 ----------
// 어깨 단면과 Y자 부검 봉합, 피부 아래 비치는 갈비뼈
function torso(W, H, o = {}) {
  const cx = W / 2;
  let s = '';
  if (o.ribs) {
    s += `<rect x="${cx - 9}" y="12" width="18" height="${H - 26}" rx="4" fill="${BONE}"/>`;
    for (let i = 0; i < 6; i++) {
      const y = 36 + i * ((H - 90) / 5), w = W * (0.44 - i * 0.03);
      s += `<path d="M${cx - 6} ${y} C ${cx - w} ${y - 14}, ${cx - w} ${y + 30}, ${cx - 14} ${y + 26}" fill="none" stroke="${BONE}" stroke-width="10"/>`;
      s += `<path d="M${cx + 6} ${y} C ${cx + w} ${y - 14}, ${cx + w} ${y + 30}, ${cx + 14} ${y + 26}" fill="none" stroke="${BONE}" stroke-width="10"/>`;
      if (i % 2) s += `<path d="M${cx + w * 0.6} ${y + 8} l6 10" stroke="${GORE}" stroke-width="4"/>`;
    }
    s += `<path d="M${cx - W * 0.3} ${H - 28} q ${W * 0.3} -30 ${W * 0.6} 0" fill="none" stroke="${BONE}" stroke-width="12"/>`;
    return g(s);
  }
  const sh = W * (o.bulk ? 0.49 : 0.45), wa = W * (o.bulk ? 0.38 : 0.3), DK = '#0b0608';
  // 굽은 등에 불룩 솟은 승모근, 가슴, 처진 배
  s += `<path d="M${cx - sh} 34 Q ${cx - sh * 0.75} 6 ${cx - sh * 0.3} 16 Q ${cx} 24 ${cx + sh * 0.3} 16 Q ${cx + sh * 0.75} 6 ${cx + sh} 34 L ${cx + sh * 0.96} ${H * 0.45} Q ${cx + wa * 1.3} ${H * 0.72} ${cx + wa} ${H - 16} L ${cx - wa} ${H - 16} Q ${cx - wa * 1.3} ${H * 0.72} ${cx - sh * 0.96} ${H * 0.45} Z" fill="${BODY}"/>`;
  // 가슴 아래 그늘과 갈비뼈 굵은 결
  s += `<path d="M${cx - sh * 0.8} ${H * 0.34} Q ${cx - sh * 0.4} ${H * 0.42} ${cx - 8} ${H * 0.36} M${cx + sh * 0.8} ${H * 0.34} Q ${cx + sh * 0.4} ${H * 0.42} ${cx + 8} ${H * 0.36}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="10"/>`;
  for (let i = 0; i < 3; i++) { const y = H * (0.47 + i * 0.08), w = sh * (0.8 - i * 0.08); s += `<path d="M${cx + 14} ${y} q ${w * 0.6} -6 ${w} ${H * 0.04}" fill="none" stroke="rgba(0,0,0,.28)" stroke-width="7"/>`; }
  // 옆구리의 벌어진 상처: 살이 갈라져 갈비뼈가 보인다
  const wx = cx - sh * 0.48, wy = H * 0.58, wr = W * 0.14;
  if (!o.noSeam) {
  s += `<ellipse cx="${wx}" cy="${wy}" rx="${wr + 6}" ry="${wr * 0.85 + 6}" fill="${GORE}"/><ellipse cx="${wx}" cy="${wy}" rx="${wr}" ry="${wr * 0.85}" fill="${DK}"/>`;
  s += [-0.45, 0.05, 0.55].map((f) => `<path d="M${wx - wr} ${wy + f * wr * 0.8} Q ${wx} ${wy + f * wr * 0.8 - 8} ${wx + wr} ${wy + f * wr * 0.8}" fill="none" stroke="${BONE}" stroke-width="8" stroke-linecap="butt"/>`).join('');
  }
  // 어깨 단면
  s += [-1, 1].map((sg) => `<ellipse cx="${cx + sg * (sh - 12)}" cy="38" rx="16" ry="20" fill="${WOUND}"/><circle cx="${cx + sg * (sh - 12)}" cy="38" r="6" fill="${BONE}" stroke="none"/>`).join('');
  // Y자 부검 봉합: 굵은 상처선 + 검은 실
  const seam = (x1, y1, x2, y2, n) => {
    let t = `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="${GORE}" stroke-width="8"/>`;
    const ang = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2, ux = Math.cos(ang) * 10, uy = Math.sin(ang) * 10;
    for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, x = x1 + (x2 - x1) * f, y = y1 + (y2 - y1) * f; t += `<path d="M${x - ux} ${y - uy} L${x + ux} ${y + uy}" stroke="${DK}" stroke-width="5"/>`; }
    return t;
  };
  if (!o.noSeam) s += seam(cx - sh * 0.62, 44, cx, H * 0.4, 3) + seam(cx + sh * 0.62, 44, cx, H * 0.4, 3) + seam(cx, H * 0.4, cx, H - 30, 4);
  if (o.scars) s += `<path d="M${cx + sh * 0.25} ${H * 0.62} l${sh * 0.5} -${H * 0.1} M${cx + sh * 0.3} ${H * 0.72} l${sh * 0.4} -${H * 0.06}" stroke="${GORE}" stroke-width="9"/>`;
  if (o.bulk) s += [-1, 1].map((sg) => `<path d="M${cx + sg * sh * 0.55} 14 l${sg * 6} -22 l${sg * 12} 20 Z M${cx + sg * sh * 0.8} 22 l${sg * 8} -18 l${sg * 8} 20 Z" fill="${BONE}"/>`).join(''); // 어깨 뼈가시
  s += `<ellipse cx="${cx}" cy="${H - 16}" rx="${wa}" ry="10" fill="${WOUND}"/>`; // 허리 단면
  return g(s, 'stroke-width="5"');
}

function spiderTorso(W, H) {
  const cx = W / 2;
  let s = `<ellipse cx="${cx}" cy="${H * 0.24}" rx="${W * 0.28}" ry="${H * 0.17}" fill="${BODY}"/>`;
  s += `<path d="M${cx - W * 0.42} ${H * 0.62} C ${cx - W * 0.44} ${H * 0.3}, ${cx + W * 0.44} ${H * 0.3}, ${cx + W * 0.42} ${H * 0.62} C ${cx + W * 0.4} ${H * 0.95}, ${cx - W * 0.4} ${H * 0.95}, ${cx - W * 0.42} ${H * 0.62} Z" fill="${BODY}"/>`;
  s += `<path d="M${cx} ${H * 0.45} l-14 18 l14 18 l14 -18z M${cx} ${H * 0.68} l-10 12 l10 12 l10 -12z" fill="#6a1018" stroke="none"/>`; // 등의 무늬
  for (let i = 0; i < 4; i++) s += `<path d="M${cx - W * 0.36} ${H * (0.5 + i * 0.09)} q ${W * 0.36} 14 ${W * 0.72} 0" fill="none" stroke="${SHADE}" stroke-width="4"/>`;
  s += [-1, 1].map((sg) => `<path d="M${cx + sg * W * 0.12} ${H * 0.36} q ${sg * 6} 20 ${sg * 2} 34" stroke="#0c0808" stroke-width="7" fill="none"/>`).join(''); // 협각
  s += [[-0.1, 0.16], [0.1, 0.16], [-0.05, 0.12], [0.05, 0.12]].map(([a, b]) => `<circle cx="${cx + a * W}" cy="${H * b}" r="6" fill="#0a0a0a"/><circle cx="${cx + a * W}" cy="${H * b}" r="2" fill="#d02030" stroke="none"/>`).join('');
  return g(s);
}

// ---------- 날개 ----------
// 기준 모양 XXX / XX. , 뿌리(어깨)는 왼쪽 위 칸. 박쥐 같은 막날개: 위쪽 뼈대에서 손가락뼈가 뻗고 막은 찢겨 있다.
function wing(W, H) {
  const top = [[10, 36], [W * 0.45, 14], [W - 10, 30]];
  const tips = [[W * 0.2, H - 14], [W * 0.42, H - 8], [W * 0.62, H * 0.62], [W * 0.86, H * 0.48]];
  // 막: 뼈대와 손가락 끝을 잇고, 아래 가장자리는 들쭉날쭉 찢김
  let edge = `M${top[0][0]} ${top[0][1]} Q ${top[1][0]} ${top[1][1] - 10} ${top[2][0]} ${top[2][1]}`;
  edge += ` L ${tips[3][0]} ${tips[3][1]} L ${W * 0.76} ${H * 0.52} L ${tips[2][0]} ${tips[2][1]} L ${W * 0.54} ${H * 0.62} L ${W * 0.5} ${H * 0.72} L ${tips[1][0]} ${tips[1][1]} L ${W * 0.34} ${H - 26} L ${W * 0.3} ${H - 16} L ${tips[0][0]} ${tips[0][1]} L 16 ${H * 0.55} Z`;
  let s = `<path d="${edge}" fill="${BODY}" opacity=".88"/>`;
  s += `<path d="${edge}" fill="${SHADE}" stroke="none" opacity=".5"/>`;
  s += `<path d="M${W * 0.5} ${H * 0.66} l-8 -10 l6 -6" fill="none" stroke="#0c0808" stroke-width="4"/>`; // 찢긴 구멍
  // 뼈대
  s += `<path d="M${top[0][0]} ${top[0][1]} Q ${top[1][0]} ${top[1][1] - 10} ${top[2][0]} ${top[2][1]}" fill="none" stroke="${INK}" stroke-width="16"/><path d="M${top[0][0]} ${top[0][1]} Q ${top[1][0]} ${top[1][1] - 10} ${top[2][0]} ${top[2][1]}" fill="none" stroke="${BONE}" stroke-width="9"/>`;
  const root = [W * 0.32, 22];
  for (const [x, y] of tips) s += `<path d="M${root[0]} ${root[1]} L ${x} ${y}" stroke="${INK}" stroke-width="9"/><path d="M${root[0]} ${root[1]} L ${x} ${y}" stroke="${BONE}" stroke-width="4"/>`;
  s += `<path d="M${top[2][0]} ${top[2][1]} l12 -10" stroke="${BONE}" stroke-width="6"/>`; // 날개 발톱
  s += `<ellipse cx="14" cy="38" rx="14" ry="16" fill="${WOUND}"/>`; // 뿌리 단면
  return g(s);
}
function beakHead(W, H) {
  // 털 빠진 독수리 머리: 앙상한 목, 갈고리 부리, 붉은 눈
  const cx = W * 0.45, cy = H * 0.45, r = Math.min(W, H) * 0.26;
  let s = `<rect x="${cx - r * 0.35}" y="${cy + r * 0.6}" width="${r * 0.7}" height="${H - cy - r * 0.6 - 8}" fill="${BODY}"/>`;
  s += `<path d="M${cx - r * 0.5} ${cy + r * 0.8} q ${r * 0.5} -${r * 0.3} ${r} 0" fill="none" stroke="${SHADE}" stroke-width="10"/>`; // 목 주름
  s += `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.85}" fill="${BODY}"/>`;
  s += `<path d="M${cx + r * 0.6} ${cy - r * 0.35} C ${cx + r * 1.9} ${cy - r * 0.4}, ${cx + r * 2} ${cy + r * 0.5}, ${cx + r * 1.45} ${cy + r * 0.75} L ${cx + r * 1.4} ${cy + r * 0.3} L ${cx + r * 0.6} ${cy + r * 0.3} Z" fill="#3a3430"/>`; // 갈고리 부리
  s += `<circle cx="${cx + r * 0.25}" cy="${cy - r * 0.2}" r="${r * 0.2}" fill="#0c0808"/><circle cx="${cx + r * 0.25}" cy="${cy - r * 0.2}" r="${r * 0.08}" fill="#d02030" stroke="none"/>`;
  s += [0, 1, 2].map((i) => `<path d="M${cx - r * 0.8 + i * 10} ${cy - r * 0.7} l-4 -14" stroke="${INK}" stroke-width="4"/>`).join(''); // 뻗친 깃털 몇 가닥
  s += stump(cx, H - 10, r * 0.7);
  return g(s);
}
function snoutHead(W, H) {
  // 길쭉한 짐승 두개골: 주둥이, 비늘 능선, 이빨이 늘어선 입
  const cx = W * 0.42, cy = H * 0.48, r = Math.min(W, H) * 0.28;
  let s = `<rect x="${cx - r * 0.4}" y="${cy + r * 0.5}" width="${r * 0.8}" height="${H - cy - r * 0.5 - 8}" fill="${BODY}"/>`;
  s += `<path d="M${cx - r} ${cy - r * 0.3} Q ${cx - r * 0.6} ${cy - r * 1.1} ${cx + r * 0.4} ${cy - r * 0.8} L ${cx + r * 1.9} ${cy - r * 0.1} L ${cx + r * 1.95} ${cy + r * 0.3} L ${cx + r * 0.2} ${cy + r * 0.75} Q ${cx - r * 0.9} ${cy + r * 0.7} ${cx - r} ${cy - r * 0.3} Z" fill="${BODY}"/>`;
  s += `<path d="M${cx - r * 0.1} ${cy + r * 0.2} L ${cx + r * 1.9} ${cy + r * 0.12}" stroke="#140a0a" stroke-width="5"/>`;
  s += Array.from({ length: 6 }, (_, i) => `<path d="M${cx + r * (0.1 + i * 0.3)} ${cy + r * 0.13} l3 9 l3 -9" fill="${BONE}" stroke="none"/>`).join('');
  s += `<ellipse cx="${cx + r * 0.1}" cy="${cy - r * 0.35}" rx="${r * 0.22}" ry="${r * 0.14}" fill="#0c0808"/><ellipse cx="${cx + r * 0.1}" cy="${cy - r * 0.35}" rx="${r * 0.04}" ry="${r * 0.11}" fill="#c8b040" stroke="none"/>`;
  s += [0, 1, 2, 3].map((i) => `<path d="M${cx - r * 0.7 + i * 14} ${cy - r * 0.62 - (i < 2 ? i * 4 : 8 - (i - 2) * 4)} l7 -8 l7 8" fill="none" stroke="${SHADE}" stroke-width="4"/>`).join('');
  s += stump(cx, H - 10, r * 0.8);
  return g(s);
}

// ---------- 장기 ----------
// 해부학적 심장: 울퉁불퉁한 덩어리, 위로 솟은 대동맥, 핏줄
function heart(W, H, tint) {
  const cx = W / 2, cy = H / 2 + 6, c = tint ?? '#7a1a22';
  let s = `<path d="M${cx - 8} ${cy - 26} v-14 h10 v12 M${cx + 6} ${cy - 24} q 4 -16 14 -14 l0 8 q -6 0 -6 10" fill="${c}" stroke-width="3"/>`;
  s += `<path d="M${cx - 4} ${cy - 26} C ${cx - 36} ${cy - 30}, ${cx - 40} ${cy + 6}, ${cx - 8} ${cy + 30} C ${cx + 10} ${cy + 36}, ${cx + 36} ${cy + 10}, ${cx + 28} ${cy - 12} C ${cx + 22} ${cy - 28}, ${cx + 8} ${cy - 30}, ${cx - 4} ${cy - 26} Z" fill="${c}"/>`;
  s += `<path d="M${cx - 6} ${cy - 18} q 12 14 4 34 M${cx + 14} ${cy - 10} q -4 10 4 20" fill="none" stroke="#2a0808" stroke-width="3"/>`;
  return g(s);
}
function brain(W, H, tint) {
  const cx = W / 2, cy = H / 2, c = tint ?? '#b0707a';
  let s = `<path d="M${cx - 34} ${cy + 4} C ${cx - 38} ${cy - 22}, ${cx - 10} ${cy - 30}, ${cx} ${cy - 22} C ${cx + 12} ${cy - 32}, ${cx + 40} ${cy - 20}, ${cx + 34} ${cy + 6} C ${cx + 30} ${cy + 22}, ${cx - 28} ${cy + 24}, ${cx - 34} ${cy + 4} Z" fill="${c}"/>`;
  s += `<path d="M${cx} ${cy - 22} q -4 20 2 38 M${cx - 24} ${cy - 10} q 8 4 4 12 q -6 4 2 10 M${cx + 22} ${cy - 12} q -8 6 -2 12 q 6 6 -2 10 M${cx - 14} ${cy - 18} q 4 8 -2 12" fill="none" stroke="#3a1418" stroke-width="3"/>`;
  s += `<path d="M${cx + 6} ${cy + 18} q 2 12 -4 18" stroke="${c}" stroke-width="8" fill="none"/>`; // 뇌간
  return g(s);
}
function eye(W, H) {
  const cx = W / 2 - 6, cy = H / 2;
  let s = `<path d="M${cx + 26} ${cy} q 14 4 22 18" fill="none" stroke="#6a1a1a" stroke-width="7"/>`; // 시신경
  s += `<circle cx="${cx}" cy="${cy}" r="28" fill="#d8ccb0"/>`;
  s += `<path d="M${cx - 26} ${cy - 6} l12 4 l6 -6 M${cx - 20} ${cy + 16} l10 -8 M${cx + 20} ${cy - 16} l-10 8" fill="none" stroke="#a02020" stroke-width="2.5"/>`; // 실핏줄
  s += `<circle cx="${cx - 4}" cy="${cy}" r="12" fill="#8a6a20"/><circle cx="${cx - 4}" cy="${cy}" r="6" fill="#050505"/>`;
  return g(s);
}
function marrow(W, H) {
  const cx = W / 2, cy = H / 2;
  return g(`<path d="M${cx - 30} ${cy - 10} l12 -4 l36 4 l12 -6 l0 26 l-12 -4 l-36 4 l-12 -4z" fill="${BONE}"/><path d="M${cx - 16} ${cy - 4} h32 v8 h-32z" fill="#6a1a20" stroke="none"/><path d="M${cx + 30} ${cy - 10} l6 -8 M${cx - 30} ${cy + 8} l-6 8" stroke="${BONE}" stroke-width="4"/>`);
}
function gland(W, H) {
  const cx = W / 2, cy = H / 2;
  let s = `<path d="M${cx} ${cy - 32} C ${cx + 30} ${cy - 4}, ${cx + 26} ${cy + 30}, ${cx} ${cy + 30} C ${cx - 26} ${cy + 30}, ${cx - 30} ${cy - 4}, ${cx} ${cy - 32} Z" fill="#5a6a2a"/>`;
  s += `<path d="M${cx - 10} ${cy - 10} q 10 10 0 24 M${cx + 8} ${cy - 4} q -6 10 2 18" fill="none" stroke="#2a3010" stroke-width="3"/><path d="M${cx} ${cy - 32} q 6 -8 2 -12" stroke="#6a1a1a" stroke-width="5" fill="none"/>`;
  return g(s);
}

// ---------- 꺾인 관절 사슬 (곤충) ----------
function chain(D, id, o = {}) {
  const sh = partShape(D, id, 0);
  const cells = sh.cells.map(([x, y]) => [x, y]);
  const key = (c) => c.join(',');
  const set = new Set(cells.map(key));
  const nb = (c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [c[0] + dx, c[1] + dy]).filter((n) => set.has(key(n)));
  let cur = o.root ?? cells.find((c) => nb(c).length === 1) ?? cells[0];
  const path = [cur], seen = new Set([key(cur)]);
  for (;;) {
    const n = nb(cur).find((c) => !seen.has(key(c)));
    if (!n) break;
    path.push(n); seen.add(key(n)); cur = n;
  }
  const pts = path.map(([x, y]) => [x * 100 + 50, y * 100 + 50]);
  // 시작점은 칸 가장자리(붙는 쪽)까지 늘린다
  const [p0, p1] = pts;
  if (p1) pts[0] = [p0[0] - (p1[0] - p0[0]) * 0.4, p0[1] - (p1[1] - p0[1]) * 0.4];
  if (o.pts) { pts.length = 0; pts.push(...o.pts.map(([x, y]) => [x, y])); } // 칸 모양에 맞춘 직접 중심선(칸당 100)
  const wid = o.width ?? 34, n = pts.length - 1;
  // 마디별 굵기: 뿌리는 굵고 끝으로 갈수록 가늘게
  const wAt = (k) => wid * (o.tail ? 1.7 - 1.3 * (k / n) : k === 0 ? 1.3 : 0.8 - 0.25 * (k / n)); // 관절(마디 끝) 굵기
  const belly = (i) => wid * (o.tail ? 0 : (o.chitin ? 0.95 : 1.1) - 0.35 * (i / n)); // 마디 가운데 근육 배의 반폭
  const P = (a, u, nn, t, side) => [a[0] + u[0] * t + nn[0] * side, a[1] + u[1] * t + nn[1] * side];
  let s = '', over = '';
  for (let i = 0; i < n; i++) {
    const A = pts[i], B = pts[i + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    const u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], nn = [-u[1], u[0]];
    const wa = wAt(i) / 2, wb = wAt(i + 1) / 2;
    // 근육 배: 바깥쪽(nn 방향)이 크게 불룩, 안쪽은 살짝. 곤충은 껍질이라 덜 불룩, 꼬리는 매끈하게
    // Q 곡선은 조절점 거리의 절반쯤까지 나오므로 원하는 배 폭의 2배에서 양끝 평균을 뺀다
    const hb = belly(i), mid = (wa + wb) / 2;
    const c1 = P(A, u, nn, L * 0.4, o.tail ? mid : 2 * hb - mid), c2 = P(A, u, nn, L * 0.5, -(o.tail ? mid : 2 * hb * 0.75 - mid));
    const bulO = hb / (wa || 1);
    const seg = `M${P(A, u, nn, 0, wa)} Q${c1} ${P(B, u, nn, 0, wb)} L${P(B, u, nn, 0, -wb)} Q${c2} ${P(A, u, nn, 0, -wa)} Z`;
    s += `<path d="${seg}" fill="${BODY}"/>`;
    if (!o.tail) {
      // 근육 결: 불룩한 쪽의 밝은 면과 안쪽 힘줄
      over += `<path d="M${P(A, u, nn, L * 0.2, -wa * 0.5)} L${P(A, u, nn, L * 0.85, -wb * 0.55)}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="5"/>`;
      if (!o.chitin) over += `<path d="M${P(A, u, nn, L * 0.18, hb * 0.15)} Q${P(A, u, nn, L * 0.42, hb * 0.9)} ${P(A, u, nn, L * 0.72, wb * 0.2)}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="7"/>`; // 근육 두 갈래 사이 골
      else over += [0.38, 0.66].map((t) => `<path d="M${P(A, u, nn, L * t, hb * 0.95)} L${P(A, u, nn, L * t + 8, -hb * 0.7)}" stroke="rgba(0,0,0,.45)" stroke-width="7"/>`).join(''); // 껍질 마디
    } else {
      over += [0.25, 0.55, 0.85].map((t) => `<path d="M${P(A, u, nn, L * t, wa * 0.9)} Q${P(A, u, nn, L * t + 10, 0)} ${P(A, u, nn, L * t, -wa * 0.9)}" fill="none" stroke="rgba(0,0,0,.3)" stroke-width="5"/>`).join(''); // 비늘 띠
    }
  }
  // 관절: 둥근 마디와 바깥으로 튀어나온 뼈
  for (let k = 1; k < n; k++) {
    const [x, y] = pts[k], r = wAt(k) / 2;
    s += `<circle cx="${x}" cy="${y}" r="${r * 1.15}" fill="${BODY}"/>`;
    if (!o.tail) { const A = pts[k - 1], B = pts[k + 1], vx = (x - A[0]) - (B[0] - x), vy = (y - A[1]) - (B[1] - y), l = Math.hypot(vx, vy) || 1; over += `<circle cx="${x + (vx / l) * r * 0.6}" cy="${y + (vy / l) * r * 0.6}" r="${r * 0.42}" fill="${BONE}" stroke="none"/>`; }
  }
  s += over;
  s += `<circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="${wAt(0) * 0.5}" fill="${WOUND}"/><circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="${wAt(0) * 0.18}" fill="${BONE}" stroke="none"/>`; // 붙는 쪽 단면
  const [ex, ey] = pts.at(-1), [px, py] = pts.at(-2) ?? [ex, ey - 1];
  const ang = (Math.atan2(ey - py, ex - px) * 180) / Math.PI;
  const capX = o.sting ? `<path d="M-6 -${wAt(n) / 2} C 40 -${wAt(n) * 1.6}, 74 -${wAt(n) * 1.1}, 84 -${wAt(n) * 0.2} C 70 -${wAt(n) * 0.5}, 40 -4, -6 ${wAt(n) / 2}Z" fill="${BODY}" transform="translate(${ex} ${ey}) rotate(${ang})"/><path d="M70 -${wAt(n) * 0.7} L100 -${wAt(n) * 0.1} L72 -${wAt(n) * 0.25}Z" fill="#dfe6c8" transform="translate(${ex} ${ey}) rotate(${ang})"/>` : o.fin ? `<path d="M-4 -${wAt(n) / 2} C 40 -70, 70 -60, 80 -48 C 58 -26, 66 -10, 80 0 C 66 10, 58 26, 80 48 C 70 60, 40 70, -4 ${wAt(n) / 2}Z" fill="#32a2b6" transform="translate(${ex} ${ey}) rotate(${ang})"/>` : '';
  s += capX || (o.blade
    ? `<path d="M0 -14 C 30 -40, 70 -30, 62 10 C 50 -8, 26 -6, 0 14 Z" fill="#dfe6c8" transform="translate(${ex} ${ey}) rotate(${ang})"/>`
    : o.tail ? `<path d="M-2 -${wAt(n) / 2} Q 30 -4 44 0 Q 30 4 -2 ${wAt(n) / 2} Z" fill="${BODY}" transform="translate(${ex} ${ey}) rotate(${ang})"/>`
    : `<path d="M-4 -${wAt(n) / 2} Q 26 -${wAt(n) / 2} 40 -16 L 30 2 L 46 8 L 18 ${wAt(n) / 2} L -4 ${wAt(n) / 2} Z" fill="#1a1414" transform="translate(${ex} ${ey}) rotate(${ang})"/>`);
  return g(s);
}

// 파츠 id → 그리기 함수 (W, H는 회전 전 기준 크기, 칸당 100)
// 중계 관절: 살점이 이어진 힘줄 덩어리. 몸체는 곧은 막대가 아니라 구불구불 휘고 혹이 불거진다.
// 접합부는 뼈 마디가 튀어나온 절단면, 포트는 이빨 몇 개가 삐뚤게 난 벌어진 구멍(포트의 세 변은 규칙이고 그림은 꼭 세 방향일 필요 없다)
function relayJoint(pts, W, H) {
  const a = pts[0], e = pts[pts.length - 1];
  // 경로를 잘게 나누고 수직 방향으로 출렁이게: 시작·끝은 제자리에 둬서 접합부·포트 위치는 안 움직인다
  const path = []; let acc = 0;
  for (let s = 0; s < pts.length - 1; s++) {
    const [x, y] = pts[s], [x2, y2] = pts[s + 1], len = Math.hypot(x2 - x, y2 - y), n = Math.max(4, Math.round(len / 14));
    const nx = -(y2 - y) / len, ny = (x2 - x) / len;
    for (let m = s ? 1 : 0; m <= n; m++) {
      const t = m / n, edge = Math.min(1, Math.min(t * len, (1 - t) * len) / 40), w = 15 * edge * Math.sin((acc + t * len) / 38) + 7 * edge * Math.sin((acc + t * len) / 15 + 1);
      path.push([x + (x2 - x) * t + nx * w, y + (y2 - y) * t + ny * w]);
    }
    acc += len;
  }
  const line = path.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  // 살점 덩어리: 굵기가 들쭉날쭉한 혹
  const lumps = path.filter((_, m) => m % 3 === 1).map(([x, y], m) => `<circle cx="${(x + (m % 2 ? 8 : -8)).toFixed(1)}" cy="${y.toFixed(1)}" r="${12 + ((m * 7) % 5) * 2}" fill="${m % 3 ? '#a04a52' : '#b8606a'}" stroke="#4a1a22" stroke-width="4"/>`).join('');
  const fibres = `<polyline points="${line}" fill="none" stroke="#6b2430" stroke-width="3" stroke-dasharray="14 9" stroke-linecap="round" transform="translate(-6 0)"/>`
    + `<polyline points="${line}" fill="none" stroke="#5a3a7a" stroke-width="3" stroke-dasharray="22 11" stroke-linecap="round" transform="translate(7 2)"/>`;
  const stitches = path.filter((_, m) => m % 7 === 4).map(([x, y]) => `<g stroke="#e8d8b8" stroke-width="3"><line x1="${(x - 11).toFixed(1)}" y1="${(y - 4).toFixed(1)}" x2="${(x + 11).toFixed(1)}" y2="${(y + 4).toFixed(1)}"/><line x1="${(x - 11).toFixed(1)}" y1="${(y + 4).toFixed(1)}" x2="${(x + 11).toFixed(1)}" y2="${(y - 4).toFixed(1)}"/></g>`).join('');
  // 포트: 이빨은 일부만, 각도를 비틀어서 삐뚤게
  const teeth = [[0.5, 1], [2.1, 0.8], [3.9, 1.1]].map(([ang, sc]) => { const dx = Math.cos(ang), dy = Math.sin(ang), px = -dy, py = dx; return `<polygon points="${[[dx * 25 - px * 8, dy * 25 - py * 8], [dx * 25 + px * 8, dy * 25 + py * 8], [dx * (25 + 17 * sc), dy * (25 + 17 * sc)]].map(([qx, qy]) => `${(e[0] + qx).toFixed(1)},${(e[1] + qy).toFixed(1)}`).join(' ')}" fill="#e8dcc0" stroke="#5a4a38" stroke-width="3"/>`; }).join('');
  return `<polyline points="${line}" fill="none" stroke="#4a1a22" stroke-width="40" stroke-linecap="round" stroke-linejoin="round"/>`
    + `<polyline points="${line}" fill="none" stroke="#8a3a44" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>${lumps}${fibres}${stitches}`
    + `<circle cx="${a[0]}" cy="${a[1]}" r="24" fill="#6b2430" stroke="#4a1a22" stroke-width="6"/><circle cx="${a[0]}" cy="${a[1]}" r="12" fill="#e8dcc0" stroke="#5a4a38" stroke-width="4"/>`
    + `<circle cx="${e[0]}" cy="${e[1]}" r="30" fill="#b8606a" stroke="#4a1a22" stroke-width="6"/><circle cx="${e[0]}" cy="${e[1]}" r="19" fill="#2a0c12" stroke="#7a2a36" stroke-width="5"/>${teeth}`;
}
export const ART = {
  relay_dot: (W, H) => relayJoint([[50, 28], [50, 72]], W, H),
  body_node: (W, H) => relayJoint([[50, 28], [50, 72]], W, H), // 12/25 확장 마디(임시 그림: 1칸 관절 그림 재사용)
  relay_two: (W, H) => relayJoint([[50, 36], [50, 164]], W, H),
  relay_bar: (W, H) => relayJoint([[50, 40], [50, 250]], W, H),
  relay_bend: (W, H) => relayJoint([[50, 40], [50, 150], [150, 150]], W, H),
  relay_zig: (W, H) => relayJoint([[150, 40], [150, 150], [50, 150], [50, 250]], W, H),
  human_head: (W, H) => head(W, H),
  human_arm: (W, H) => arm(W, H),
  human_torso: (W, H) => torso(W, H),
  human_leg: (W, H) => leg(W, H),
  human_heart: (W, H) => heart(W, H),
  human_brain: (W, H) => brain(W, H),
  goblin_hand: (W, H) => clawHand(W, H),
  goblin_head: (W, H) => head(W, H, { ears: true, eyeColor: '#e2a266', grin: true }),
  goblin_eye: (W, H) => eye(W, H),
  goblin_leg: (W, H) => leg(W, H, { thick: 0.34, footLen: 32 }),
  goblin_heart: (W, H) => heart(W, H, '#6aa84f'),
  goblin_crown: (W, H) => head(W, H, { ears: true, eyeColor: '#e2a266', grin: true, crown: true }),
  orc_arm: (W, H) => arm(W, H, { thick: 0.54, handR: 34, bracer: true }),
  warlord_arm: (W, H) => arm(W, H, { thick: 0.56, handR: 32, bracer: true, axe: true }),
  orc_head: (W, H) => head(W, H, { tusks: true, brow: true }),
  orc_torso: (W, H) => torso(W, H, { bulk: true, scars: true }),
  orc_leg: (W, H) => leg(W, H, { thick: 0.56 }),
  orc_heart: (W, H) => heart(W, H, '#8a2a1e'),
  bone_arm: (W, H) => boneLimb(W, H, false),
  skull_head: (W, H) => head(W, H, { skull: true }),
  bone_ribcage: (W, H) => torso(W, H, { ribs: true }),
  bone_leg: (W, H) => boneLimb(W, H, true),
  bone_marrow: (W, H) => marrow(W, H),
  lich_brain: (W, H) => brain(W, H, '#a98bd0'),
  spider_leg: (W, H, D) => chain(D, 'spider_leg', { width: 26, chitin: true }),
  matriarch_leg: (W, H, D) => chain(D, 'matriarch_leg', { width: 30, chitin: true }),
  spider_head: (W, H) => head(W, H, { eyes: 'many', fangs: true }),
  spider_gland: (W, H) => gland(W, H),
  web_gland: (W, H) => gland(W, H),
  spider_torso: (W, H) => spiderTorso(W, H),
  harpy_wing: (W, H) => wing(W, H),
  harpy_talon: (W, H, D) => chain(D, 'harpy_talon', { width: 28 }),
  harpy_head: (W, H) => beakHead(W, H),
  harpy_heart: (W, H) => heart(W, H, '#d86fa0'),
  lizard_tail: (W, H, D) => chain(D, 'lizard_tail', { width: 34, tail: true }),
  lizard_arm: (W, H) => arm(W, H, { thick: 0.44, claw: true }),
  lizard_head: (W, H) => snoutHead(W, H),
  lizard_heart: (W, H) => heart(W, H, '#2f8f6f'),
  wolf_claw: (W, H) => arm(W, H, { thick: 0.4, claw: true }),
  wolf_leg: (W, H, D) => chain(D, 'wolf_leg', { width: 34 }),
  wolf_head: (W, H) => snoutHead(W, H),
  wolf_heart: (W, H) => heart(W, H, '#7a1f2a'),
  golem_arm: (W, H) => arm(W, H, { thick: 0.62, handR: 40 }),
  golem_torso: (W, H) => torso(W, H, { bulk: true, scars: true }),
  golem_leg: (W, H) => leg(W, H, { thick: 0.7, footLen: 30 }),
  golem_head: (W, H) => head(W, H, { brow: true }),
  manticore_arm: (W, H) => arm(W, H, { thick: 0.5, claw: true }),
  manticore_leg: (W, H) => leg(W, H, { thick: 0.5 }),
  dryad_sap: (W, H) => heart(W, H, '#6aa84f'),
  golem_core: (W, H) => gland(W, H),
  manticore_tail: (W, H, D) => chain(D, 'manticore_tail', { width: 32, blade: true, tail: true }),
  manticore_wing: (W, H) => wing(W, H),
  manticore_head: (W, H) => head(W, H, { ears: true, maw: true, brow: true }),
  manticore_heart: (W, H) => heart(W, H, '#b0302a'),
  orc_brain: (W, H) => brain(W, H, '#c98a6a'),
  spider_eyes: (W, H) => eye(W, H),
  harpy_eye: (W, H) => eye(W, H),
  lizard_brain: (W, H) => brain(W, H, '#7fc4a0'),
  wolf_nose: (W, H) => eye(W, H),
  golem_rune: (W, H) => gland(W, H),
  manticore_brain: (W, H) => brain(W, H, '#e08a70'),
  skull_ember: (W, H) => gland(W, H),
  imp_arm: (W, H) => arm(W, H, { thick: 0.36, claw: true, handR: 22 }),
  imp_head: (W, H) => head(W, H, { horns: true, eyes: 'cyclops', grin: true }),
  spider_shortleg: (W, H) => leg(W, H, { thick: 0.5, footLen: 24 }),
  lizard_leg: (W, H) => leg(W, H, { thick: 0.5, footLen: 26 }),
  imp_leg: (W, H) => leg(W, H, { thick: 0.55, footLen: 26 }),
  gargoyle_leg: (W, H) => leg(W, H, { thick: 0.6, footLen: 28 }),
  imp_wing: (W, H) => wing(W, H),
  imp_heart: (W, H) => heart(W, H, '#e0602a'),
  imp_ember: (W, H) => gland(W, H),
  dryad_arm: (W, H) => arm(W, H, { thick: 0.34 }),
  dryad_head: (W, H) => head(W, H, { eyes: 'many', eyeColor: '#b6c47c', horns: true }),
  dryad_torso: (W, H) => torso(W, H, { scars: true }),
  dryad_leg: (W, H) => leg(W, H, { thick: 0.4 }),
  dryad_seed: (W, H) => gland(W, H),
  naga_tail: (W, H, D) => chain(D, 'naga_tail', { width: 56, tail: true }), // 12/17 모양 통일로 칸 배치가 바뀌어 직접 중심선(pts)은 뺌 // X./XX/XX/.X 칸을 S자로 꽉 채움
  naga_arm: (W, H) => arm(W, H, { thick: 0.38 }),
  naga_head: (W, H) => snoutHead(W, H),
  naga_heart: (W, H) => heart(W, H, '#2a5fa0'),
  naga_pearl: (W, H) => eye(W, H),
  goblin_torso: (W, H) => torso(W, H, {}),
  harpy_torso: (W, H) => torso(W, H, {}),
  lizard_torso: (W, H) => torso(W, H, { scars: true }),
  wolf_torso: (W, H) => torso(W, H, { bulk: true }),
  manticore_torso: (W, H) => spiderTorso(W, H),
  imp_torso: (W, H) => torso(W, H, {}),
  naga_torso: (W, H) => torso(W, H, {}),
  ghoul_claw: (W, H) => arm(W, H, { thick: 0.34, claw: true }),
  ghoul_leg: (W, H) => leg(W, H, { thick: 0.38 }),
  ghoul_head: (W, H) => head(W, H, { maw: true, eyeColor: '#cdb595' }),
  ghoul_torso: (W, H) => torso(W, H, { ribs: true }),
  ghoul_heart: (W, H) => heart(W, H, '#5a6a3a'),
  ghoul_brain: (W, H) => brain(W, H, '#9aa07a'),
  troll_arm: (W, H) => arm(W, H, { thick: 0.6, handR: 38 }),
  troll_leg: (W, H) => leg(W, H, { thick: 0.66, footLen: 30 }),
  troll_head: (W, H) => head(W, H, { tusks: true, brow: true, ears: true, maw: true }),
  troll_torso: (W, H) => torso(W, H, { bulk: true, scars: true }),
  troll_heart: (W, H) => heart(W, H, '#4a7a3a'),
  troll_brain: (W, H) => brain(W, H, '#8ab07a'),
  mycoid_arm: (W, H) => arm(W, H, { thick: 0.4, handR: 24 }),
  mycoid_leg: (W, H) => leg(W, H, { thick: 0.44, footLen: 16 }),
  mycoid_head: (W, H) => head(W, H, { cap: true, eyeColor: '#94e4e0', grin: true }),
  mycoid_torso: (W, H) => torso(W, H, { scars: true }),
  mycoid_heart: (W, H) => heart(W, H, '#8a4a5a'),
  mycoid_spore: (W, H) => gland(W, H),
  cyclops_arm: (W, H) => arm(W, H, { thick: 0.6, handR: 40 }),
  cyclops_leg: (W, H) => leg(W, H, { thick: 0.66, footLen: 32 }),
  cyclops_head: (W, H) => head(W, H, { eyes: 'cyclops', brow: true, maw: true, tusks: true }),
  cyclops_torso: (W, H) => torso(W, H, { bulk: true, scars: true }),
  cyclops_heart: (W, H) => heart(W, H),
  cyclops_eye: (W, H) => eye(W, H),
  ogre_arm: (W, H) => arm(W, H, { thick: 0.62, handR: 38 }),
  ogre_leg: (W, H) => leg(W, H, { thick: 0.66, footLen: 30 }),
  ogre_head: (W, H) => head(W, H, { brow: true, maw: true, tusks: true }),
  ogre_torso: (W, H) => torso(W, H, { bulk: true, scars: true }),
  ogre_heart: (W, H) => heart(W, H),
  ogre_gut: (W, H) => gland(W, H),
  slime_acid: (W, H) => blob(W, H, { rx: 0.3, ry: 0.28, cy: 0.5, seed: 5, nucleus: true }),
  slime_tooth: (W, H) => blob(W, H, { rx: 0.3, ry: 0.28, cy: 0.5, seed: 6, eyes: true }),
  slime_mucus: (W, H) => blob(W, H, { rx: 0.32, ry: 0.3, cy: 0.52, seed: 7 }),
  slime_torso: (W, H) => blob(W, H, { rx: 0.44, ry: 0.4, cy: 0.52, seed: 3, nucleus: true, drips: [[-0.5, 30], [0.35, 38], [0.7, 18]] }),
  beholder_head: (W, H) => beholderHead(W, H),
  beholder_torso: (W, H) => torso(W, H, {}),
  beholder_arm: (W, H) => tentacle(W, H, { phase: 0 }),
  beholder_leg: (W, H) => tentacle(W, H, { phase: Math.PI, waves: 1.3 }),
  beholder_eye: (W, H) => eye(W, H),
  beholder_brain: (W, H) => gland(W, H),
  minotaur_axe_arm: (W, H) => arm(W, H, { thick: 0.52, handR: 32, bracer: true, axe: true }),
  minotaur_leg: (W, H) => leg(W, H, { thick: 0.5, footLen: 6 }),
  minotaur_head: (W, H) => head(W, H, { horns: true, snout: true, ears: true, brow: true }),
  minotaur_torso: (W, H) => torso(W, H, { bulk: true, scars: true }),
  minotaur_heart: (W, H) => heart(W, H),
  minotaur_brain: (W, H) => brain(W, H),
  gargoyle_wing: (W, H) => wing(W, H),
  gargoyle_arm: (W, H) => arm(W, H, { thick: 0.42, claw: true }),
  gargoyle_head: (W, H) => head(W, H, { horns: true, fangs: true, brow: true, maw: true }),
  gargoyle_torso: (W, H) => torso(W, H, { bulk: true }),
  gargoyle_core: (W, H) => gland(W, H),
  gargoyle_eye: (W, H) => eye(W, H),
};

// ---------- 신규 종족 그림 (기획서 52종 확장) ----------
// 기존 종족이 정면 얼굴·같은 팔다리 골격을 같이 써서 비슷해 보였다. 새 종족은 옆모습 짐승 머리, 부리, 갈기, 비늘, 깃털,
// 껍질, 나무껍질, 촉수 같은 종족 고유 실루엣으로 따로 그린다. 색은 종족 램프(--rc)를 따르고 장식만 뼈색·피색을 쓴다.
const DK = '#0b0608';
const eyeDot = (x, y, r, c) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.85}" fill="${DK}"/><circle cx="${x}" cy="${y}" r="${r * 0.55}" fill="${c}" stroke="none"/>`;
const spikes = (pts, h, fill) => pts.map(([x, y, a = -90]) => { const r = (a * Math.PI) / 180; return `<path d="M${x - Math.sin(r) * 7} ${y + Math.cos(r) * 7} L${x + Math.cos(r) * h} ${y + Math.sin(r) * h} L${x + Math.sin(r) * 7} ${y - Math.cos(r) * 7}Z" fill="${fill}"/>`; }).join('');

// 옆모습 머리: 주둥이가 오른쪽. 용·와이번·바실리스크·그리핀·수탉뱀·불사조·놀·래트맨·펜리르·베히모스·물고기 등이 옵션만 달리 쓴다.
function profileHead(W, H, o = {}) {
  const cx = W * 0.4, cy = H * 0.47, r = Math.min(W, H) * 0.27, sl = r * (o.snout ?? 1.7), sh = r * (o.snoutH ?? 0.5), jo = o.jaw ?? 8;
  const eyeC = o.eyeColor ?? '#f2a63a', toothC = o.beak ? '#e0b050' : BONE;
  let s = '';
  s += `<path d="M${cx - r * 0.5} ${cy + r * 0.5} L${cx - r * 0.4} ${H - 8} L${cx + r * 0.6} ${H - 8} L${cx + r * 0.45} ${cy + r * 0.6}Z" fill="${BODY}"/><ellipse cx="${cx + r * 0.1}" cy="${H - 8}" rx="${r * 0.5}" ry="8" fill="${WOUND}"/>`;
  if (o.mane) s += spikes(Array.from({ length: 9 }, (_, i) => [cx - r * 0.6 + i * r * 0.28, cy - r * 0.95 + Math.abs(i - 4) * 5, -100 - i * 4]), r * 0.7, '#3b3260');
  if (o.frill) s += `<path d="M${cx - r * 0.4} ${cy - r * 0.7} L${cx - r * 1.5} ${cy - r * 1.25} L${cx - r * 1.2} ${cy - r * 0.45} L${cx - r * 1.75} ${cy - r * 0.2} L${cx - r * 1.1} ${cy + r * 0.2} L${cx - r * 0.5} ${cy + r * 0.3}Z" fill="${o.frillColor ?? '#bc2a58'}"/><path d="M${cx - r * 0.5} ${cy - r * 0.5} L${cx - r * 1.45} ${cy - r * 1.2} M${cx - r * 0.5} ${cy - r * 0.2} L${cx - r * 1.65} ${cy - r * 0.2}" stroke="${BONE}" stroke-width="4"/>`;
  for (let i = 0; i < (o.horn ?? 0); i++) s += `<path d="M${cx - r * (0.1 + i * 0.35)} ${cy - r * 0.8} C ${cx - r * (0.7 + i * 0.4)} ${cy - r * (1.3 + i * 0.2)}, ${cx - r * (1.3 + i * 0.4)} ${cy - r * (1.1 + i * 0.15)}, ${cx - r * (1.6 + i * 0.4)} ${cy - r * (1.7 + i * 0.1)} C ${cx - r * (1.1 + i * 0.4)} ${cy - r * 1.0}, ${cx - r * (0.6 + i * 0.3)} ${cy - r * 0.9}, ${cx + r * (0.05 - i * 0.2)} ${cy - r * 0.55}Z" fill="${BONE}"/>`;
  if (o.fHorn) s += `<path d="M${cx + r * 0.1} ${cy - r * 0.8} C ${cx + r * 0.7} ${cy - r * 1.9}, ${cx + r * 1.6} ${cy - r * 1.7}, ${cx + r * 1.8} ${cy - r * 1.2} C ${cx + r * 1.4} ${cy - r * 1.4}, ${cx + r * 0.8} ${cy - r * 1.3}, ${cx + r * 0.5} ${cy - r * 0.6}Z" fill="${BONE}"/>`;
  if (o.comb) s += [0, 1, 2].map((i) => `<circle cx="${cx - r * 0.2 + i * r * 0.38}" cy="${cy - r * (0.98 + (i === 1 ? 0.2 : 0))}" r="${r * 0.24}" fill="#d02030"/>`).join('');
  if (o.flame) s += [-0.6, -0.2, 0.2, 0.6].map((a, i) => `<path d="M${cx + a * r} ${cy - r * 0.7} C ${cx + a * r - 14} ${cy - r * 1.3}, ${cx + a * r + 12} ${cy - r * (1.5 + (i % 2) * 0.4)}, ${cx + a * r + 4} ${cy - r * (2 + (i % 2) * 0.4)} C ${cx + a * r + 22} ${cy - r * 1.4}, ${cx + a * r + 18} ${cy - r * 0.9}, ${cx + a * r + 12} ${cy - r * 0.7}Z" fill="${i % 2 ? '#f2668e' : '#e2a266'}"/>`).join('');
  if (o.ear === 'tuft') s += [0, 1].map((i) => `<path d="M${cx - r * 0.2 - i * r * 0.4} ${cy - r * 0.75} l-${r * 0.2} -${r * 0.85} l${r * 0.55} ${r * 0.6}Z" fill="${BODY}"/>`).join('');
  if (o.ear === 'round') s += `<circle cx="${cx - r * 0.35}" cy="${cy - r * 0.95}" r="${r * 0.48}" fill="${BODY}"/><circle cx="${cx - r * 0.35}" cy="${cy - r * 0.95}" r="${r * 0.28}" fill="#c29888" stroke="none"/><circle cx="${cx + r * 0.35}" cy="${cy - r * 1.0}" r="${r * 0.4}" fill="${BODY}"/>`;
  if (o.ear === 'point') s += `<path d="M${cx - r * 0.7} ${cy - r * 0.5} L${cx - r * 0.55} ${cy - r * 1.7} L${cx + r * 0.1} ${cy - r * 0.8}Z M${cx - r * 0.1} ${cy - r * 0.75} L${cx + r * 0.25} ${cy - r * 1.6} L${cx + r * 0.6} ${cy - r * 0.6}Z" fill="${BODY}"/>`;
  s += `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.9}" fill="${BODY}"/>`;
  const x0 = cx + r * 0.55, ex = x0 + sl;
  if (o.beak) { // 갈고리 부리
    s += `<path d="M${cx + r * 0.3} ${cy - r * 0.5} C ${cx + r * 1.2} ${cy - r * 0.75}, ${ex} ${cy - r * 0.3}, ${ex + 6} ${cy + sh * 1.6} C ${ex - r * 0.3} ${cy + sh * 0.6}, ${ex - r * 0.6} ${cy + sh * 0.3}, ${cx + r * 0.3} ${cy + r * 0.12}Z" fill="${toothC}"/>`;
    s += `<path d="M${cx + r * 0.3} ${cy + r * 0.12} L${ex - r * 0.5} ${cy + sh * 0.4 + jo} L${ex - r * 0.7} ${cy + sh * 0.75 + jo} L${cx + r * 0.2} ${cy + r * 0.55}Z" fill="${toothC}"/>`;
    s += `<path d="M${cx + r * 0.3} ${cy + r * 0.12} L${ex - r * 0.5} ${cy + sh * 0.4}" stroke="${DK}" stroke-width="4"/>`;
    if (o.wattle) s += `<path d="M${cx + r * 0.9} ${cy + r * 0.5} q ${r * 0.1} ${r * 0.9} ${r * 0.45} ${r * 0.8} q ${r * 0.1} -${r * 0.4} -${r * 0.1} -${r * 0.8}Z" fill="#d02030"/>`;
  } else {
    s += `<path d="M${cx + r * 0.3} ${cy - r * 0.6} Q ${x0 + sl * 0.5} ${cy - r * 0.62 - sh * 0.4} ${ex} ${cy - sh * 0.25} L ${ex} ${cy + sh * 0.15} L ${cx + r * 0.2} ${cy + r * 0.15}Z" fill="${BODY}"/>`;
    s += `<path d="M${cx + r * 0.15} ${cy + r * 0.2} L ${ex - r * 0.1} ${cy + sh * 0.2 + jo} Q ${ex - r * 0.2} ${cy + sh * 0.65 + jo} ${cx + r * 0.9} ${cy + r * 0.75} L ${cx + r * 0.2} ${cy + r * 0.78}Z" fill="${BODY}"/>`;
    s += `<path d="M${cx + r * 0.2} ${cy + r * 0.15} L ${ex - r * 0.05} ${cy + sh * 0.18} L ${ex - r * 0.1} ${cy + sh * 0.2 + jo - 2} L ${cx + r * 0.2} ${cy + r * 0.3}Z" fill="${DK}"/>`;
    const nT = Math.max(3, Math.round(sl / 18));
    for (let i = 0; i < nT; i++) { const t = (i + 0.5) / nT, x = cx + r * 0.4 + (ex - cx - r * 0.55) * t; s += `<path d="M${x - 5} ${cy + r * 0.16 + (sh * 0.04) * t} l5 ${o.big ? 17 : 11} l5 -${o.big ? 17 : 11}Z" fill="${BONE}" stroke="none"/><path d="M${x - 5} ${cy + sh * 0.2 + jo * t - 2} l5 -${o.big ? 14 : 9} l5 ${o.big ? 14 : 9}Z" fill="${BONE}" stroke="none"/>`; }
    if (o.buck) s += `<rect x="${ex - 16}" y="${cy + sh * 0.12}" width="12" height="18" fill="${BONE}"/>`;
    if (o.tusk) s += `<path d="M${ex - r * 0.5} ${cy + sh * 0.2} C ${ex - r * 0.2} ${cy - r * 0.3}, ${ex + r * 0.3} ${cy - r * 0.6}, ${ex + r * 0.1} ${cy - r * 1.1} L ${ex - r * 0.1} ${cy - r * 0.2}Z" fill="${BONE}"/>`;
    if (o.whisk) s += [-1, 0, 1].map((k) => `<path d="M${ex - r * 0.5} ${cy + sh * 0.05 + k * 5} q ${r * 0.6} ${k * 14 - 6} ${r * 1.1} ${k * 22}" fill="none" stroke="${BONE}" stroke-width="3"/>`).join('');
    s += `<ellipse cx="${ex - 8}" cy="${cy - sh * 0.1}" rx="6" ry="5" fill="${DK}"/>`;
  }
  s += eyeDot(cx + r * 0.38, cy - r * 0.32, r * 0.22, eyeC) + `<path d="M${cx + r * 0.1} ${cy - r * 0.55} L${cx + r * 0.7} ${cy - r * 0.35}" stroke="${DK}" stroke-width="6"/>`;
  if (o.fin) s += spikes(Array.from({ length: 5 }, (_, i) => [cx - r * 0.5 + i * r * 0.32, cy - r * 0.86 + (i % 2) * 4, -95]), r * 0.55, '#32a2b6');
  if (o.gill) s += [0, 1, 2].map((i) => `<path d="M${cx - r * 0.3 + i * 12} ${cy + r * 0.1} q -4 20 4 36" fill="none" stroke="${DK}" stroke-width="4"/>`).join('');
  if (o.scar) s += `<path d="M${cx - r * 0.1} ${cy - r * 0.6} l${r * 0.5} ${r * 0.9}" stroke="${GORE}" stroke-width="6"/>`;
  if (o.spots) s += [[-0.5, -0.1, 7], [-0.2, 0.35, 5], [0.1, -0.5, 6]].map(([a, b, rr]) => `<circle cx="${cx + a * r}" cy="${cy + b * r}" r="${rr}" fill="rgba(0,0,0,.35)" stroke="none"/>`).join('');
  return g(s, 'stroke-width="5"');
}

// 정면 얼굴 변형: 후드·머리카락·촉수 수염·곤충 겹눈·나무 얼굴·요정 큰 눈 등
function faceHead(W, H, kind, o = {}) {
  const cx = W / 2, cy = H * 0.45, r = Math.min(W, H) * 0.33;
  let s = '';
  const neck = () => `<rect x="${cx - r * 0.3}" y="${cy + r * 0.9}" width="${r * 0.6}" height="${H - (cy + r) - 4}" fill="${BODY}"/><ellipse cx="${cx}" cy="${H - 8}" rx="${r * 0.32}" ry="8" fill="${WOUND}"/>`;
  if (kind === 'hood') { // 후드를 쓴 망령: 얼굴은 어둠, 눈만 빛난다
    s += `<path d="M${cx - r * 1.25} ${H - 6} C ${cx - r * 1.5} ${cy - r * 0.2}, ${cx - r * 0.9} ${cy - r * 1.3}, ${cx} ${cy - r * 1.35} C ${cx + r * 0.9} ${cy - r * 1.3}, ${cx + r * 1.5} ${cy - r * 0.2}, ${cx + r * 1.25} ${H - 6} L ${cx + r * 0.6} ${H - 16} L ${cx + r * 0.2} ${H - 4} L ${cx - r * 0.3} ${H - 18} L ${cx - r * 0.8} ${H - 6}Z" fill="${BODY}"/>`;
    s += `<ellipse cx="${cx}" cy="${cy}" rx="${r * 0.72}" ry="${r * 0.85}" fill="${DK}"/>`;
    s += eyeDot(cx - r * 0.3, cy - r * 0.1, r * 0.17, o.eyeColor ?? '#94e4e0') + eyeDot(cx + r * 0.3, cy - r * 0.1, r * 0.17, o.eyeColor ?? '#94e4e0');
    if (o.skull) s += `<path d="M${cx - r * 0.35} ${cy + r * 0.35} h${r * 0.7} M${cx - r * 0.2} ${cy + r * 0.25} v${r * 0.25} M${cx} ${cy + r * 0.25} v${r * 0.25} M${cx + r * 0.2} ${cy + r * 0.25} v${r * 0.25}" stroke="${BONE}" stroke-width="5"/>`;
    if (o.crown) s += `<path d="M${cx - r * 0.7} ${cy - r * 1.0} l0 -${r * 0.55} l${r * 0.35} ${r * 0.3} l${r * 0.35} -${r * 0.6} l${r * 0.35} ${r * 0.6} l${r * 0.35} -${r * 0.3} l0 ${r * 0.55}z" fill="#e2a266"/>`;
    return g(s, 'stroke-width="5"');
  }
  if (kind === 'tent') { // 일리시드: 둥근 보라 머리, 큰 눈, 입 주변 촉수
    s += neck();
    s += `<path d="M${cx - r * 0.95} ${cy + r * 0.1} C ${cx - r * 1.1} ${cy - r * 1.3}, ${cx + r * 1.1} ${cy - r * 1.3}, ${cx + r * 0.95} ${cy + r * 0.1} Q ${cx + r * 0.7} ${cy + r * 0.8} ${cx} ${cy + r * 0.7} Q ${cx - r * 0.7} ${cy + r * 0.8} ${cx - r * 0.95} ${cy + r * 0.1}Z" fill="${BODY}"/>`;
    s += `<path d="M${cx - r * 0.6} ${cy - r * 0.9} q ${r * 0.6} -${r * 0.3} ${r * 1.2} 0" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="8"/>`;
    s += [-1, 1].map((sg) => `<ellipse cx="${cx + sg * r * 0.42}" cy="${cy - r * 0.1}" rx="${r * 0.27}" ry="${r * 0.2}" fill="#f4e9cf"/><circle cx="${cx + sg * r * 0.42}" cy="${cy - r * 0.1}" r="${r * 0.1}" fill="#d02030" stroke="none"/>`).join('');
    s += [-0.5, -0.17, 0.17, 0.5].map((a, i) => `<path d="M${cx + a * r} ${cy + r * 0.4} q ${a * r * 0.6 + (i % 2 ? 8 : -8)} ${r * 0.5} ${a * r * 0.9} ${r * 0.9 + (i % 2) * 10}" fill="none" stroke="${BODY}" stroke-width="${r * 0.2}"/><path d="M${cx + a * r} ${cy + r * 0.4} q ${a * r * 0.6 + (i % 2 ? 8 : -8)} ${r * 0.5} ${a * r * 0.9} ${r * 0.9 + (i % 2) * 10}" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="3"/>`).join('');
    return g(s, 'stroke-width="5"');
  }
  if (kind === 'tree') { // 나무 얼굴: 껍질 결, 옹이 눈, 머리 위 가지와 잎
    s += `<rect x="${cx - r * 0.5}" y="${cy + r * 0.6}" width="${r}" height="${H - cy - r * 0.6 - 4}" fill="${BODY}"/><ellipse cx="${cx}" cy="${H - 8}" rx="${r * 0.5}" ry="8" fill="${WOUND}"/>`;
    s += [[-0.7, -1.0, -1.5, -1.9], [-0.2, -1.1, -0.35, -2.0], [0.4, -1.1, 0.8, -1.95], [0.8, -0.7, 1.5, -1.3]].map(([a, b, c, d]) => `<path d="M${cx + a * r} ${cy + b * r * 0.7} Q ${cx + (a + c) * r * 0.5} ${cy + b * r} ${cx + c * r} ${cy + d * r * 0.55}" fill="none" stroke="${BODY}" stroke-width="12"/><path d="M${cx + c * r} ${cy + d * r * 0.55} l-10 -8 l16 -4 l0 14z" fill="#668a52"/>`).join('');
    s += `<path d="M${cx - r * 0.95} ${cy + r * 0.8} L${cx - r} ${cy - r * 0.6} Q ${cx} ${cy - r * 1.15} ${cx + r} ${cy - r * 0.6} L${cx + r * 0.95} ${cy + r * 0.8}Z" fill="${BODY}"/>`;
    s += [-0.5, -0.1, 0.4, 0.7].map((a) => `<path d="M${cx + a * r} ${cy - r * 0.9} q -6 ${r} 4 ${r * 1.6}" fill="none" stroke="rgba(0,0,0,.3)" stroke-width="5"/>`).join('');
    s += [-1, 1].map((sg) => `<ellipse cx="${cx + sg * r * 0.42}" cy="${cy - r * 0.1}" rx="${r * 0.2}" ry="${r * 0.14}" fill="${DK}"/><circle cx="${cx + sg * r * 0.42}" cy="${cy - r * 0.1}" r="${r * 0.07}" fill="${o.eyeColor ?? '#e2a266'}" stroke="none"/>`).join('');
    s += `<path d="M${cx - r * 0.3} ${cy + r * 0.4} q ${r * 0.3} ${r * 0.25} ${r * 0.6} 0" fill="none" stroke="${DK}" stroke-width="8"/>`;
    return g(s, 'stroke-width="5"');
  }
  if (kind === 'fish') { // 인어: 얼굴 옆 지느러미 귀, 이마 지느러미, 큰 눈
    s += neck();
    s += [-1, 1].map((sg) => `<path d="M${cx + sg * r * 0.8} ${cy - r * 0.1} L${cx + sg * r * 1.7} ${cy - r * 0.9} L${cx + sg * r * 1.45} ${cy} L${cx + sg * r * 1.75} ${cy + r * 0.6} L${cx + sg * r * 0.85} ${cy + r * 0.45}Z" fill="#32a2b6"/>`).join('');
    s += `<ellipse cx="${cx}" cy="${cy}" rx="${r * 0.88}" ry="${r}" fill="${BODY}"/>`;
    s += spikes([[cx - r * 0.45, cy - r * 0.9, -100], [cx - r * 0.15, cy - r * 1.0, -95], [cx + r * 0.15, cy - r * 1.02, -90], [cx + r * 0.45, cy - r * 0.92, -80]], r * 0.7, '#32a2b6');
    s += [-1, 1].map((sg) => eyeDot(cx + sg * r * 0.42, cy - r * 0.1, r * 0.26, '#f4e9cf')).join('') + [-1, 1].map((sg) => `<circle cx="${cx + sg * r * 0.42}" cy="${cy - r * 0.1}" r="${r * 0.1}" fill="${DK}" stroke="none"/>`).join('');
    s += `<path d="M${cx - r * 0.3} ${cy + r * 0.5} q ${r * 0.3} ${r * 0.15} ${r * 0.6} 0" fill="none" stroke="${DK}" stroke-width="6"/>` + [-1, 1].map((sg) => [0, 1, 2].map((i) => `<path d="M${cx + sg * (r * 0.78 - i * 6)} ${cy + r * 0.2} l0 ${r * 0.3}" stroke="rgba(0,0,0,.4)" stroke-width="3"/>`).join('')).join('');
    return g(s, 'stroke-width="5"');
  }
  if (kind === 'hair') { // 아라크네: 긴 머리카락, 이마의 거미 눈 넷, 날카로운 송곳니
    s += `<path d="M${cx - r * 1.25} ${H - 10} C ${cx - r * 1.5} ${cy - r * 0.4}, ${cx - r} ${cy - r * 1.4}, ${cx} ${cy - r * 1.3} C ${cx + r} ${cy - r * 1.4}, ${cx + r * 1.5} ${cy - r * 0.4}, ${cx + r * 1.25} ${H - 10} L ${cx + r * 0.6} ${cy + r * 0.2} L ${cx - r * 0.6} ${cy + r * 0.2}Z" fill="#20132f"/>`;
    s += neck() + `<ellipse cx="${cx}" cy="${cy}" rx="${r * 0.78}" ry="${r * 0.92}" fill="${BODY}"/>`;
    s += `<path d="M${cx - r * 0.78} ${cy - r * 0.2} Q ${cx - r * 0.2} ${cy - r * 1.05} ${cx} ${cy - r * 0.55} Q ${cx + r * 0.2} ${cy - r * 1.05} ${cx + r * 0.78} ${cy - r * 0.2} L ${cx + r * 0.78} ${cy - r * 0.9} Q ${cx} ${cy - r * 1.45} ${cx - r * 0.78} ${cy - r * 0.9}Z" fill="#20132f"/>`;
    s += [[-0.4, -0.05, 0.14], [0.4, -0.05, 0.14], [-0.2, -0.42, 0.1], [0.2, -0.42, 0.1]].map(([a, b, rr]) => eyeDot(cx + a * r, cy + b * r, r * rr * 1.5, '#d02030')).join('');
    s += `<path d="M${cx - r * 0.3} ${cy + r * 0.45} q ${r * 0.3} ${r * 0.12} ${r * 0.6} 0" fill="none" stroke="${DK}" stroke-width="6"/><path d="M${cx - r * 0.22} ${cy + r * 0.45} l3 ${r * 0.32} l5 -${r * 0.3} M${cx + r * 0.22} ${cy + r * 0.45} l-3 ${r * 0.32} l-5 -${r * 0.3}" fill="${BONE}" stroke="none"/>`;
    return g(s, 'stroke-width="5"');
  }
  if (kind === 'pixie') { // 픽시: 작은 머리, 큰 눈, 더듬이, 잎사귀 머리
    s += `<rect x="${cx - r * 0.2}" y="${cy + r * 0.7}" width="${r * 0.4}" height="${H - cy - r * 0.7 - 4}" fill="${BODY}"/><ellipse cx="${cx}" cy="${H - 8}" rx="${r * 0.22}" ry="6" fill="${WOUND}"/>`;
    s += [-1, 1].map((sg) => `<path d="M${cx + sg * r * 0.3} ${cy - r * 0.8} Q ${cx + sg * r * 0.8} ${cy - r * 1.7} ${cx + sg * r * 1.2} ${cy - r * 1.45}" fill="none" stroke="${BODY}" stroke-width="6"/><circle cx="${cx + sg * r * 1.2}" cy="${cy - r * 1.45}" r="9" fill="#f2668e"/>`).join('');
    s += [-1, 0, 1].map((a) => `<path d="M${cx + a * r * 0.5} ${cy - r * 0.7} Q ${cx + a * r * 0.9} ${cy - r * 1.6} ${cx + a * r * 0.3} ${cy - r * 1.7} Q ${cx + a * r * 0.1} ${cy - r * 1.1} ${cx + a * r * 0.5} ${cy - r * 0.7}Z" fill="#668a52"/>`).join('');
    s += `<ellipse cx="${cx}" cy="${cy}" rx="${r * 0.85}" ry="${r * 0.8}" fill="${BODY}"/>`;
    s += [-1, 1].map((sg) => `<ellipse cx="${cx + sg * r * 0.38}" cy="${cy}" rx="${r * 0.3}" ry="${r * 0.36}" fill="${DK}"/><ellipse cx="${cx + sg * r * 0.38}" cy="${cy - 3}" rx="${r * 0.2}" ry="${r * 0.26}" fill="#94e4e0" stroke="none"/><circle cx="${cx + sg * r * 0.3}" cy="${cy - r * 0.12}" r="5" fill="#fff" stroke="none"/>`).join('');
    s += `<path d="M${cx - 8} ${cy + r * 0.5} q 8 6 16 0" fill="none" stroke="${DK}" stroke-width="4"/>`;
    return g(s, 'stroke-width="5"');
  }
  if (kind === 'carapace') { // 전갈: 단단한 갑각 머리, 여러 눈, 큰 큰턱
    s += `<ellipse cx="${cx}" cy="${cy + r * 0.2}" rx="${r * 1.05}" ry="${r * 0.9}" fill="${BODY}"/>`;
    s += [-0.5, 0, 0.5].map((a) => `<path d="M${cx + a * r} ${cy - r * 0.6} l0 ${r * 1.5}" stroke="rgba(0,0,0,.3)" stroke-width="5"/>`).join('');
    s += [[-0.5, -0.1], [0.5, -0.1], [-0.25, -0.4], [0.25, -0.4]].map(([a, b], i) => eyeDot(cx + a * r, cy + b * r, r * (i < 2 ? 0.2 : 0.12), '#d02030')).join('');
    s += [-1, 1].map((sg) => `<path d="M${cx + sg * r * 0.3} ${cy + r * 0.5} C ${cx + sg * r * 0.9} ${cy + r * 0.5}, ${cx + sg * r * 1.2} ${cy + r * 1.1}, ${cx + sg * r * 0.8} ${cy + r * 1.35} C ${cx + sg * r * 0.8} ${cy + r * 1.0}, ${cx + sg * r * 0.5} ${cy + r * 0.85}, ${cx + sg * r * 0.15} ${cy + r * 0.8}Z" fill="#cdb595"/>`).join('');
    s += `<rect x="${cx - r * 0.2}" y="${cy + r * 1.05}" width="${r * 0.4}" height="${H - (cy + r * 1.05) - 4}" fill="${BODY}"/>`;
    return g(s, 'stroke-width="5"');
  }
  if (kind === 'brute') { // 거인(타이탄)·어보미네이션: 정면 큰 얼굴, 수염/비대칭 눈
    s += neck() + `<path d="M${cx - r * 1.0} ${cy - r * 0.2} Q ${cx - r * 1.1} ${cy - r * 1.1} ${cx} ${cy - r * 1.1} Q ${cx + r * 1.1} ${cy - r * 1.1} ${cx + r} ${cy - r * 0.2} L ${cx + r * 0.85} ${cy + r * 0.95} Q ${cx} ${cy + r * 1.1} ${cx - r * 0.85} ${cy + r * 0.95}Z" fill="${BODY}"/>`;
    if (o.abom) {
      s += eyeDot(cx - r * 0.45, cy - r * 0.35, r * 0.3, '#d8ccb0') + eyeDot(cx + r * 0.3, cy - r * 0.05, r * 0.12, '#d02030') + eyeDot(cx + r * 0.55, cy - r * 0.55, r * 0.09, '#d02030');
      s += `<path d="M${cx - r * 0.7} ${cy + r * 0.35} Q ${cx} ${cy + r * 0.2} ${cx + r * 0.8} ${cy + r * 0.55} L ${cx + r * 0.6} ${cy + r * 0.85} Q ${cx} ${cy + r * 0.7} ${cx - r * 0.7} ${cy + r * 0.75}Z" fill="${DK}"/>` + Array.from({ length: 6 }, (_, i) => `<path d="M${cx - r * 0.6 + i * r * 0.22} ${cy + r * 0.38 + i * 3} l4 14 l5 -14z" fill="${BONE}" stroke="none"/>`).join('');
      s += `<path d="M${cx - r * 0.2} ${cy - r * 1.0} l${r * 0.4} ${r * 0.7} M${cx + r * 0.7} ${cy - r * 0.3} l-${r * 0.5} ${r * 0.5}" stroke="${GORE}" stroke-width="7"/>` + stitches(cx - r * 0.2, cy - r * 1.0, cx + r * 0.2, cy - r * 0.3, 4);
      return g(s, 'stroke-width="6"');
    }
    s += `<path d="M${cx - r * 0.95} ${cy - r * 0.55} h${r * 1.9} v${r * 0.3} h-${r * 1.9}Z" fill="${DK}" opacity=".35" stroke="none"/>`;
    s += [-1, 1].map((sg) => eyeDot(cx + sg * r * 0.4, cy - r * 0.18, r * 0.18, o.eyeColor ?? '#94e4e0')).join('');
    s += `<path d="M${cx - r * 0.9} ${cy + r * 0.1} Q ${cx - r * 0.9} ${cy + r * 1.7} ${cx} ${cy + r * 1.75} Q ${cx + r * 0.9} ${cy + r * 1.7} ${cx + r * 0.9} ${cy + r * 0.1} Q ${cx + r * 0.5} ${cy + r * 0.45} ${cx} ${cy + r * 0.35} Q ${cx - r * 0.5} ${cy + r * 0.45} ${cx - r * 0.9} ${cy + r * 0.1}Z" fill="#cdb595"/>`;
    s += `<path d="M${cx - r * 0.95} ${cy - r * 0.8} l${r * 0.2} -${r * 0.5} l${r * 0.3} ${r * 0.35} l${r * 0.25} -${r * 0.55} l${r * 0.25} ${r * 0.55} l${r * 0.3} -${r * 0.35} l${r * 0.2} ${r * 0.5}Z" fill="#a4abd2"/>`; // 돌 왕관
    return g(s, 'stroke-width="5"');
  }
  return head(W, H, o);
}

// ---------- 몸통 장식 ----------
const torsoShape = (W, H, o) => torso(W, H, o);
function deco(kind, W, H) {
  const cx = W / 2;
  let s = '';
  const sh = W * 0.42;
  if (kind === 'fur') {
    s += Array.from({ length: 11 }, (_, i) => { const y = 40 + i * ((H - 90) / 10); return `<path d="M${cx - sh} ${y} l-${14 + (i % 2) * 8} 12 l${14 + (i % 2) * 8} 6Z M${cx + sh} ${y + 6} l${14 + (i % 3) * 7} 10 l-${14 + (i % 3) * 7} 6Z" fill="${BODY}"/>`; }).join('');
    s += Array.from({ length: 7 }, (_, i) => `<path d="M${cx - sh * 0.5 + i * sh * 0.17} ${H * 0.3 + (i % 2) * 8} l4 18 M${cx - sh * 0.45 + i * sh * 0.17} ${H * 0.55 + (i % 2) * 9} l4 16" stroke="rgba(0,0,0,.35)" stroke-width="6"/>`).join('');
  } else if (kind === 'scales') {
    for (let y = 0; y < 7; y++) for (let x = 0; x < 6; x++) s += `<path d="M${cx - sh * 0.8 + x * sh * 0.32 + (y % 2) * sh * 0.16} ${H * 0.2 + y * H * 0.1} q ${sh * 0.16} ${H * 0.07} ${sh * 0.32} 0" fill="none" stroke="rgba(0,0,0,.62)" stroke-width="6"/>`;
    s += spikes(Array.from({ length: 5 }, (_, i) => [cx - sh * 0.5 + i * sh * 0.25, 22 + Math.abs(i - 2) * 6, -90]), 22, BONE);
  } else if (kind === 'bark') {
    s += Array.from({ length: 6 }, (_, i) => `<path d="M${cx - sh * 0.8 + i * sh * 0.32} 30 q ${i % 2 ? 10 : -10} ${H * 0.35} 0 ${H * 0.62}" fill="none" stroke="rgba(0,0,0,.62)" stroke-width="6"/>`).join('');
    s += `<circle cx="${cx - sh * 0.3}" cy="${H * 0.4}" r="${sh * 0.2}" fill="rgba(0,0,0,.45)"/><circle cx="${cx + sh * 0.35}" cy="${H * 0.62}" r="${sh * 0.14}" fill="rgba(0,0,0,.45)"/>`;
    s += [[-0.8, 0.25], [0.8, 0.45], [-0.7, 0.7]].map(([a, b]) => `<path d="M${cx + a * sh} ${H * b} q ${a * 30} -22 ${a * 52} -2 q ${-a * 22} 24 ${-a * 52} 2Z" fill="#668a52"/>`).join('');
  } else if (kind === 'shell') {
    for (let y = 0; y < 4; y++) s += `<path d="M${cx - sh * 0.95} ${H * (0.18 + y * 0.2)} q ${sh * 0.95} ${H * 0.12} ${sh * 1.9} 0 l0 ${H * 0.06} q -${sh * 0.95} ${H * 0.12} -${sh * 1.9} 0Z" fill="rgba(0,0,0,.25)" stroke="${INK}"/>`;
    s += spikes([[cx - sh * 0.7, 24, -120], [cx + sh * 0.7, 24, -60], [cx, 14, -90]], 26, '#cdb595');
  } else if (kind === 'feather') {
    for (let y = 0; y < 6; y++) for (let x = 0; x < 5; x++) s += `<path d="M${cx - sh * 0.8 + x * sh * 0.4 + (y % 2) * sh * 0.2} ${H * 0.2 + y * H * 0.11} q ${sh * 0.2} ${H * 0.1} ${sh * 0.4} 0 q -${sh * 0.2} ${H * 0.03} -${sh * 0.4} 0Z" fill="rgba(255,255,255,.3)" stroke="rgba(0,0,0,.62)" stroke-width="3"/>`;
  } else if (kind === 'flame') {
    s += [-1, 0, 1].map((a, i) => `<path d="M${cx + a * sh * 0.7} 30 C ${cx + a * sh * 0.7 - 16} -8, ${cx + a * sh * 0.7 + 14} -4, ${cx + a * sh * 0.7 + 4} -${44 + i * 6} C ${cx + a * sh * 0.7 + 26} -8, ${cx + a * sh * 0.7 + 22} 20, ${cx + a * sh * 0.7 + 14} 30Z" fill="${i % 2 ? '#f2668e' : '#e2a266'}"/>`).join('');
    s += `<path d="M${cx - sh * 0.5} ${H * 0.5} q ${sh * 0.5} -30 ${sh} 0 M${cx - sh * 0.4} ${H * 0.65} q ${sh * 0.4} -24 ${sh * 0.8} 0" fill="none" stroke="#e2a266" stroke-width="5"/>`;
  } else if (kind === 'stone') {
    s += `<path d="M${cx - sh * 0.3} 30 l12 ${H * 0.2} l-14 ${H * 0.16} l10 ${H * 0.2} M${cx + sh * 0.5} ${H * 0.2} l-10 ${H * 0.2} l12 ${H * 0.18}" fill="none" stroke="rgba(0,0,0,.5)" stroke-width="6"/>`;
    s += `<circle cx="${cx}" cy="${H * 0.42}" r="${sh * 0.2}" fill="#94e4e0" opacity=".8"/>`;
  } else if (kind === 'tent') {
    s += [-0.6, -0.2, 0.2, 0.6].map((a, i) => `<path d="M${cx + a * sh} ${H - 20} q ${a * 20 + (i % 2 ? 14 : -14)} 26 ${a * 30} 52" fill="none" stroke="${BODY}" stroke-width="16"/>`).join('');
  } else if (kind === 'ribsglow') {
    s += `<path d="M${cx - sh * 0.4} ${H * 0.35} q ${sh * 0.4} 16 ${sh * 0.8} 0 M${cx - sh * 0.45} ${H * 0.5} q ${sh * 0.45} 18 ${sh * 0.9} 0 M${cx - sh * 0.4} ${H * 0.65} q ${sh * 0.4} 16 ${sh * 0.8} 0" fill="none" stroke="#94e4e0" stroke-width="5"/>`;
  } else if (kind === 'eyes') {
    s += [[-0.4, 0.3], [0.3, 0.45], [-0.1, 0.65], [0.45, 0.25], [-0.5, 0.58]].map(([a, b], i) => eyeDot(cx + a * sh, H * b, 9 + (i % 2) * 4, '#f2668e')).join('');
  }
  return `<g stroke="${INK}" stroke-linejoin="round" stroke-linecap="round" stroke-width="3">${s}</g>`;
}
const rtorso = (W, H, o, d) => torso(W, H, { ...o, noSeam: !o.stitch }) + (o.stitch ? '' : `<g stroke="none"><ellipse cx="${W / 2}" cy="${H * 0.52}" rx="${W * 0.2}" ry="${H * 0.3}" fill="rgba(255,255,255,.2)"/><path d="M${W * 0.18} ${H * 0.2} Q ${W * 0.5} ${H * 0.1} ${W * 0.82} ${H * 0.2}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="8"/></g>`) + (d ? deco(d, W, H) : '');
// 유령 몸통: 속이 빈 너덜너덜한 수의, 아래가 찢겨 흩어진다
function ghostTorso(W, H) {
  const cx = W / 2;
  let s = `<path d="M${cx - W * 0.4} 30 Q ${cx} 4 ${cx + W * 0.4} 30 L ${cx + W * 0.46} ${H - 40} L ${cx + W * 0.34} ${H - 14} L ${cx + W * 0.24} ${H - 38} L ${cx + W * 0.12} ${H - 8} L ${cx} ${H - 34} L ${cx - W * 0.12} ${H - 10} L ${cx - W * 0.24} ${H - 38} L ${cx - W * 0.35} ${H - 12} L ${cx - W * 0.46} ${H - 40}Z" fill="${BODY}" opacity=".85"/>`;
  s += `<path d="M${cx - W * 0.2} ${H * 0.3} q ${W * 0.2} 26 ${W * 0.4} 0 M${cx - W * 0.22} ${H * 0.45} q ${W * 0.22} 30 ${W * 0.44} 0 M${cx - W * 0.2} ${H * 0.6} q ${W * 0.2} 26 ${W * 0.4} 0" fill="none" stroke="#94e4e0" stroke-width="5" opacity=".9"/>`;
  s += `<circle cx="${cx}" cy="${H * 0.45}" r="12" fill="#94e4e0" stroke="none"/>`;
  return g(s);
}

// ---------- 종족별 몸통 윤곽 ----------
// 폭 프로파일 [높이 비율, 반폭 비율]로 윤곽을 그리고, 털 톱니·등/어깨 가시·배판·아가미 같은 장식을 얹는다.
const PROF = {
  beast: [[0, 0.42], [0.08, 0.92], [0.3, 1.0], [0.55, 0.84], [0.8, 0.7], [1, 0.62]],
  reptile: [[0, 0.4], [0.1, 0.8], [0.35, 0.86], [0.6, 0.8], [0.85, 0.72], [1, 0.62]],
  bird: [[0, 0.34], [0.12, 0.74], [0.4, 0.98], [0.7, 0.86], [0.92, 0.56], [1, 0.42]],
  fish: [[0, 0.4], [0.1, 0.72], [0.4, 0.82], [0.75, 0.66], [1, 0.52]],
  tree: [[0, 0.5], [0.12, 0.86], [0.5, 0.68], [0.8, 0.8], [0.94, 1.0], [1, 1.0]],
  demon: [[0, 0.34], [0.1, 0.72], [0.4, 0.55], [0.6, 0.46], [0.85, 0.72], [1, 0.64]],
  giant: [[0, 0.6], [0.08, 1.0], [0.5, 0.96], [1, 0.84]],
  mantle: [[0, 0.3], [0.15, 0.76], [0.5, 0.96], [0.8, 0.8], [0.92, 0.58]],
  segment: [[0, 0.5], [0.1, 0.92], [0.3, 0.8], [0.36, 0.92], [0.6, 0.8], [0.66, 0.9], [1, 0.7]],
  flame: [[0, 0.5], [0.1, 1.0], [0.5, 0.74], [1, 0.52]],
  slim: [[0, 0.3], [0.1, 0.56], [0.5, 0.46], [0.8, 0.7], [1, 0.62]],
};
function silTorso(W, H, kind, o = {}) {
  const cx = W / 2, hw = W * 0.5 - 8, top = 16, span = H - 30;
  const prof = PROF[kind];
  const Lp = prof.map(([t, w]) => [cx - w * hw, top + t * span]), Rp = prof.map(([t, w]) => [cx + w * hw, top + t * span]);
  let pts = [...Lp, ...Rp.slice().reverse()];
  if (o.jag) { // 털·갈기 톱니
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      out.push(a);
      const side = a[0] < cx - 1 && b[0] < cx - 1 ? -1 : a[0] > cx + 1 && b[0] > cx + 1 ? 1 : 0;
      if (side) { const n = Math.max(2, Math.round(Math.abs(b[1] - a[1]) / 18)); for (let k = 1; k <= n; k++) { const t = k / (n + 1); out.push([a[0] + (b[0] - a[0]) * t + side * (k % 2 ? 11 : 0), a[1] + (b[1] - a[1]) * t]); } }
    }
    pts = out;
  }
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  const n = pts.length;
  let d = `M${mid(pts[n - 1], pts[0]).join(' ')}`;
  for (let i = 0; i < n; i++) d += o.jag ? ` L ${pts[i].join(' ')}` : ` Q ${pts[i].join(' ')} ${mid(pts[i], pts[(i + 1) % n]).join(' ')}`;
  d += ' Z';
  let s = '';
  if (o.spikes) s += spikes([...Lp.slice(1, 4).map(([x, y]) => [x + 4, y, 180 + 40]), ...Rp.slice(1, 4).map(([x, y]) => [x - 4, y, -40])], o.spikeLen ?? 26, o.spikeColor ?? BONE);
  s += `<path d="${d}" fill="${BODY}"/>`;
  s += `<path d="M${cx - hw * 0.5} ${top + span * 0.1} Q ${cx} ${top - 4} ${cx + hw * 0.5} ${top + span * 0.1}" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="8"/>`; // 어깨 하이라이트
  s += `<path d="${d}" fill="rgba(0,0,0,.18)" stroke="none" transform="translate(${W * 0.05} 0)" clip-path="none" opacity=".0"/>`;
  if (o.belly) { // 배판: 밝은 가로 띠
    const y0 = top + span * 0.22, y1 = top + span * 0.92, k = o.belly;
    s += `<path d="M${cx - hw * 0.28} ${y0} Q ${cx} ${y0 - 8} ${cx + hw * 0.28} ${y0} L ${cx + hw * 0.4} ${y1} Q ${cx} ${y1 + 8} ${cx - hw * 0.4} ${y1}Z" fill="${o.bellyColor ?? '#cdb595'}" opacity=".78"/>`;
    for (let i = 1; i < k; i++) s += `<path d="M${cx - hw * 0.34} ${y0 + ((y1 - y0) * i) / k} Q ${cx} ${y0 + ((y1 - y0) * i) / k + 8} ${cx + hw * 0.34} ${y0 + ((y1 - y0) * i) / k}" fill="none" stroke="rgba(0,0,0,.5)" stroke-width="5"/>`;
  }
  if (o.gill) s += [-1, 1].map((sg) => [0, 1, 2].map((i) => `<path d="M${cx + sg * hw * (0.55 - i * 0.07)} ${top + span * (0.3 + i * 0.08)} l${sg * 4} ${span * 0.12}" stroke="rgba(0,0,0,.55)" stroke-width="5"/>`).join('')).join('');
  if (o.collar) s += `<path d="M${cx - hw * 0.5} ${top - 2} L${cx - hw * 0.15} ${top + span * 0.3} L${cx} ${top + span * 0.12} L${cx + hw * 0.15} ${top + span * 0.3} L${cx + hw * 0.5} ${top - 2} L${cx + hw * 0.62} ${top + span * 0.5} Q ${cx} ${top + span * 0.35} ${cx - hw * 0.62} ${top + span * 0.5}Z" fill="#2e0d24"/><path d="M${cx - hw * 0.15} ${top + span * 0.3} L${cx} ${top + span * 0.12} L${cx + hw * 0.15} ${top + span * 0.3}" fill="none" stroke="#bc2a58" stroke-width="6"/>`;
  if (o.arms) s += [-1, 1].map((sg) => `<path d="M${cx + sg * hw * 0.8} ${top + span * 0.3} q ${sg * 26} ${span * 0.1} ${sg * 14} ${span * 0.3}" fill="none" stroke="${BODY}" stroke-width="14"/><path d="M${cx + sg * hw * 0.8} ${top + span * 0.3} q ${sg * 26} ${span * 0.1} ${sg * 14} ${span * 0.3}" fill="none" stroke="${INK}" stroke-width="2"/>`).join('');
  // 절단면(목·어깨·허리)
  s += `<ellipse cx="${cx}" cy="${top + 2}" rx="${hw * 0.2}" ry="8" fill="${WOUND}"/><ellipse cx="${cx}" cy="${H - 14}" rx="${hw * (prof[prof.length - 1][1] * 0.9)}" ry="9" fill="${WOUND}"/>`;
  s += [-1, 1].map((sg) => `<ellipse cx="${cx + sg * hw * prof[1][1] * 0.9}" cy="${top + span * prof[1][0] + 8}" rx="14" ry="18" fill="${WOUND}"/><circle cx="${cx + sg * hw * prof[1][1] * 0.9}" cy="${top + span * prof[1][0] + 8}" r="5" fill="${BONE}" stroke="none"/>`).join('');
  return g(s, 'stroke-width="5"') + (o.deco ? deco(o.deco, W, H) : '');
}

// ---------- 팔·다리 ----------
const tufts = (cx, H, w, n = 6) => Array.from({ length: n }, (_, i) => { const y = 30 + i * ((H - 80) / n); return `<path d="M${cx - w / 2} ${y} l-10 8 l10 6Z M${cx + w / 2} ${y + 6} l10 8 l-10 6Z" fill="${BODY}"/>`; }).join('');
const bigClaws = (cx, H, n = 3, len = 30) => Array.from({ length: n }, (_, i) => `<path d="M${cx - (n - 1) * 9 + i * 18 - 5} ${H - 22} q 3 ${len * 0.7} ${i - (n - 1) / 2 > 0 ? 8 : -8} ${len} q 8 -${len * 0.6} 8 -${len}Z" fill="${BONE}"/>`).join('');
function rarm(W, H, o = {}, d) {
  const cx = W / 2;
  let s = arm(W, H, o);
  if (d === 'fur') s += `<g stroke="${INK}" stroke-width="3">${tufts(cx, H, W * (o.thick ?? 0.42) * 1.2)}</g>`;
  if (d === 'scale') s += `<g fill="none" stroke="rgba(0,0,0,.4)" stroke-width="4">${Array.from({ length: 6 }, (_, i) => `<path d="M${cx - W * 0.16} ${40 + i * (H * 0.11)} q ${W * 0.16} 12 ${W * 0.32} 0"/>`).join('')}</g>`;
  if (o.bigClaw) s += `<g stroke="${INK}" stroke-width="3">${bigClaws(cx, H, 3, 34)}</g>`;
  return s;
}
function rleg(W, H, o = {}, d) {
  const cx = W / 2;
  let s = leg(W, H, o);
  if (d === 'fur') s += `<g stroke="${INK}" stroke-width="3">${tufts(cx, H, W * (o.thick ?? 0.46) * 1.2, 5)}</g>`;
  if (d === 'scale') s += `<g fill="none" stroke="rgba(0,0,0,.4)" stroke-width="4">${Array.from({ length: 5 }, (_, i) => `<path d="M${cx - W * 0.16} ${34 + i * (H * 0.13)} q ${W * 0.16} 12 ${W * 0.32} 0"/>`).join('')}</g>`;
  if (o.bigClaw) s += `<g stroke="${INK}" stroke-width="3">${bigClaws(cx + 12, H + 8, 3, 22)}</g>`;
  return s;
}
// 집게팔(전갈), 뱀 목(히드라), 나뭇가지팔, 지느러미팔
function pincerArm(W, H) {
  const cx = W / 2;
  let s = `<path d="M${cx - W * 0.2} 14 C ${cx - W * 0.26} ${H * 0.3}, ${cx - W * 0.18} ${H * 0.5}, ${cx - W * 0.12} ${H * 0.58} L ${cx + W * 0.12} ${H * 0.58} C ${cx + W * 0.18} ${H * 0.5}, ${cx + W * 0.26} ${H * 0.3}, ${cx + W * 0.2} 14Z" fill="${BODY}"/>`;
  s += `<path d="M${cx - W * 0.34} ${H * 0.58} C ${cx - W * 0.5} ${H * 0.8}, ${cx - W * 0.3} ${H - 8}, ${cx - W * 0.06} ${H - 6} C ${cx - W * 0.1} ${H * 0.82}, ${cx - W * 0.06} ${H * 0.72}, ${cx} ${H * 0.62}Z" fill="${BODY}"/>`;
  s += `<path d="M${cx + W * 0.34} ${H * 0.58} C ${cx + W * 0.5} ${H * 0.8}, ${cx + W * 0.3} ${H - 8}, ${cx + W * 0.06} ${H - 6} C ${cx + W * 0.1} ${H * 0.8}, ${cx + W * 0.14} ${H * 0.68}, ${cx} ${H * 0.62}Z" fill="${BODY}"/>`;
  s += `<path d="M${cx - W * 0.3} ${H * 0.74} l-8 8 M${cx + W * 0.3} ${H * 0.74} l8 8" stroke="${BONE}" stroke-width="5"/>` + stump(cx, 16, W * 0.4);
  return g(s);
}
function snakeArm(W, H) {
  const cx = W / 2, pts = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [cx + W * 0.22 * Math.sin(t * 5 + 0.5), 20 + t * (H - 70)]; });
  let s = '';
  for (let i = 0; i < 8; i++) s += `<line x1="${pts[i][0]}" y1="${pts[i][1]}" x2="${pts[i + 1][0]}" y2="${pts[i + 1][1]}" stroke="${INK}" stroke-width="${30 - i * 2 + 6}" stroke-linecap="round"/>`;
  for (let i = 0; i < 8; i++) s += `<line x1="${pts[i][0]}" y1="${pts[i][1]}" x2="${pts[i + 1][0]}" y2="${pts[i + 1][1]}" stroke="${BODY}" stroke-width="${30 - i * 2}" stroke-linecap="round"/>`;
  const [hx, hy] = pts[8];
  s += `<path d="M${hx - 20} ${hy - 4} Q ${hx} ${hy - 22} ${hx + 20} ${hy - 4} L ${hx + 12} ${H - 8} L ${hx} ${H - 22} L ${hx - 12} ${H - 8}Z" fill="${BODY}"/>` + eyeDot(hx - 8, hy + 6, 5, '#d8c840') + eyeDot(hx + 8, hy + 6, 5, '#d8c840') + `<path d="M${hx - 6} ${H - 14} l-2 10 M${hx + 6} ${H - 14} l2 10" stroke="${BONE}" stroke-width="4"/>`;
  return g(s) + stump(cx, 16, 34);
}
function branchArm(W, H) {
  const cx = W / 2;
  let s = `<path d="M${cx - W * 0.2} 14 C ${cx - W * 0.3} ${H * 0.4}, ${cx - W * 0.1} ${H * 0.6}, ${cx - W * 0.12} ${H - 10} L ${cx + W * 0.1} ${H - 10} C ${cx + W * 0.1} ${H * 0.6}, ${cx + W * 0.3} ${H * 0.4}, ${cx + W * 0.2} 14Z" fill="${BODY}"/>`;
  s += [0.3, 0.5, 0.7].map((t, i) => `<path d="M${cx + (i % 2 ? 1 : -1) * W * 0.12} ${H * t} l${(i % 2 ? 1 : -1) * 36} -22 l${(i % 2 ? 1 : -1) * 6} 14" fill="none" stroke="${BODY}" stroke-width="10"/><path d="M${cx + (i % 2 ? 1 : -1) * (W * 0.12 + 36)} ${H * t - 22} l${(i % 2 ? 1 : -1) * 14} -14 l-2 18z" fill="#668a52"/>`).join('');
  s += `<path d="M${cx - 6} ${H - 10} l-14 18 M${cx} ${H - 10} l0 20 M${cx + 6} ${H - 10} l14 18" stroke="${BODY}" stroke-width="9"/>`;
  s += [-0.1, 0.05].map((a) => `<path d="M${cx + a * W} 30 q 8 ${H * 0.3} 0 ${H * 0.5}" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="5"/>`).join('') + stump(cx, 16, W * 0.4);
  return g(s);
}
function finArm(W, H) {
  const cx = W / 2;
  let s = arm(W, H, { thick: 0.3, handR: 18 });
  s += `<path d="M${cx + W * 0.1} ${H * 0.3} Q ${cx + W * 0.55} ${H * 0.45} ${cx + W * 0.4} ${H * 0.85} L ${cx + W * 0.08} ${H * 0.7}Z" fill="#32a2b6" opacity=".9"/><path d="M${cx + W * 0.12} ${H * 0.36} l${W * 0.3} ${H * 0.3} M${cx + W * 0.1} ${H * 0.5} l${W * 0.25} ${H * 0.2}" stroke="${BONE}" stroke-width="3"/>`;
  return s;
}
function fishLeg(W, H) { // 인어·물고기 꼬리: 아래로 갈수록 가늘어지다 꼬리지느러미로 퍼진다
  const cx = W / 2;
  let s = `<path d="M${cx - W * 0.36} 12 C ${cx - W * 0.4} ${H * 0.35}, ${cx - W * 0.2} ${H * 0.6}, ${cx - W * 0.1} ${H * 0.72} L ${cx + W * 0.1} ${H * 0.72} C ${cx + W * 0.2} ${H * 0.6}, ${cx + W * 0.4} ${H * 0.35}, ${cx + W * 0.36} 12Z" fill="${BODY}"/>`;
  s += `<path d="M${cx - W * 0.08} ${H * 0.7} C ${cx - W * 0.5} ${H * 0.78}, ${cx - W * 0.6} ${H * 0.95}, ${cx - W * 0.45} ${H - 4} C ${cx - W * 0.25} ${H * 0.92}, ${cx - W * 0.1} ${H * 0.9}, ${cx} ${H * 0.86} C ${cx + W * 0.1} ${H * 0.9}, ${cx + W * 0.25} ${H * 0.92}, ${cx + W * 0.45} ${H - 4} C ${cx + W * 0.6} ${H * 0.95}, ${cx + W * 0.5} ${H * 0.78}, ${cx + W * 0.08} ${H * 0.7}Z" fill="#32a2b6"/>`;
  s += Array.from({ length: 5 }, (_, i) => `<path d="M${cx - W * 0.25 + i * W * 0.12} ${H * 0.18 + (i % 2) * 8} q 8 14 0 28" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="4"/>`).join('');
  return g(s) + stump(cx, 14, W * 0.7);
}

// ---------- 날개 ----------
function featherWing(W, H, c1 = '#cdb595', c2 = '#a4abd2') {
  let s = '';
  for (let i = 0; i < 6; i++) { const a = -0.15 + i * 0.22, L = H * (0.9 - i * 0.05), x = 18 + i * 8; s += `<path d="M${x} 30 Q ${x + W * 0.35} ${24 + i * 22} ${W * (0.55 + i * 0.07)} ${H * (0.2 + i * 0.13) + 24} Q ${x + W * 0.1} ${40 + i * 18 + L * 0.2} ${x} 44Z" fill="${i % 2 ? c1 : c2}"/>`; }
  s += `<path d="M14 30 Q ${W * 0.5} 4 ${W - 10} ${H * 0.42}" fill="none" stroke="${INK}" stroke-width="14"/><path d="M14 30 Q ${W * 0.5} 4 ${W - 10} ${H * 0.42}" fill="none" stroke="${BODY}" stroke-width="8"/>`;
  s += `<ellipse cx="14" cy="38" rx="14" ry="16" fill="${WOUND}"/>`;
  return g(s);
}
function insectWing(W, H) {
  let s = `<path d="M16 36 C ${W * 0.3} -6, ${W * 0.95} 4, ${W - 6} ${H * 0.4} C ${W * 0.7} ${H * 0.55}, ${W * 0.35} ${H * 0.5}, 16 40Z" fill="rgba(200,230,255,.5)"/><path d="M16 40 C ${W * 0.3} ${H * 0.55}, ${W * 0.6} ${H * 0.95}, ${W * 0.5} ${H - 6} C ${W * 0.25} ${H * 0.9}, ${W * 0.1} ${H * 0.7}, 16 44Z" fill="rgba(200,230,255,.45)"/>`;
  s += `<path d="M16 38 L ${W * 0.85} ${H * 0.28} M16 40 L ${W * 0.6} ${H * 0.45} M16 42 L ${W * 0.4} ${H * 0.82}" stroke="${BODY}" stroke-width="3" fill="none"/>`;
  return g(s, 'stroke-width="3"');
}
function fireWing(W, H) {
  let s = '';
  for (let i = 0; i < 7; i++) { const x = 20 + i * (W - 60) / 6; s += `<path d="M${x} ${36} C ${x - 10} ${H * 0.4}, ${x + 24} ${H * 0.6}, ${x + 6} ${H * (0.55 + (i % 3) * 0.15)} C ${x + 36} ${H * 0.5}, ${x + 30} ${H * 0.25}, ${x + 14} 36Z" fill="${i % 2 ? '#f2668e' : '#e2a266'}"/>`; }
  s += `<path d="M14 34 Q ${W * 0.5} 6 ${W - 10} 30" fill="none" stroke="#6e1638" stroke-width="10"/><ellipse cx="14" cy="38" rx="14" ry="16" fill="${WOUND}"/>`;
  return g(s);
}
// 드래곤 날개: 접합 1칸(어깨) + 뒤쪽 2×3 막. 기준 모양 .XXX / XXXX, 어깨는 왼쪽 아래 칸(몸통 첫 줄에 붙고 막은 위로 올라간다). 위팔뼈가 손목까지 뻗고 손가락뼈 4대가 막을 펼친다.
function dragonWing(W, H) {
  // 칸: 윗줄 1~3열, 아랫줄 0~3열(왼쪽 위 칸은 비어 있다). 어깨는 왼쪽 아래 칸 가운데.
  const u = W / 4, root = [u * 0.5, u * 1.5], wrist = [u * 1.55, u * 0.42];
  const tips = [[W - 8, u * 0.16], [W - 6, u * 0.92], [u * 2.75, H - 8], [u * 1.15, H - 8]];
  let edge = `M${root[0] - 6} ${root[1] + 6} L ${u * 0.98} ${u * 1.2} Q ${u * 1.1} ${u * 0.5} ${wrist[0]} ${wrist[1] - 6} Q ${u * 2.4} ${u * 0.04} ${tips[0][0]} ${tips[0][1]}`;
  edge += ` Q ${W - u * 0.55} ${u * 0.62} ${tips[1][0]} ${tips[1][1]} Q ${W - u * 0.8} ${u * 1.3} ${tips[2][0]} ${tips[2][1]}`;
  edge += ` Q ${u * 2.1} ${H * 0.82} ${tips[3][0]} ${tips[3][1]} Q ${u * 0.7} ${H * 0.9} ${root[0] - 6} ${root[1] + 6} Z`;
  let s = `<path d="${edge}" fill="${BODY}" opacity=".92"/><path d="${edge}" fill="${SHADE}" stroke="none" opacity=".5"/>`;
  for (const [x, y] of tips) s += `<path d="M${wrist[0]} ${wrist[1]} L ${x} ${y}" stroke="${INK}" stroke-width="9"/><path d="M${wrist[0]} ${wrist[1]} L ${x} ${y}" stroke="${BONE}" stroke-width="4"/>`;
  s += `<path d="M${root[0]} ${root[1]} L ${wrist[0]} ${wrist[1]}" fill="none" stroke="${INK}" stroke-width="17"/><path d="M${root[0]} ${root[1]} L ${wrist[0]} ${wrist[1]}" fill="none" stroke="${BONE}" stroke-width="9"/>`;
  s += `<path d="M${wrist[0]} ${wrist[1]} l-4 -16" stroke="${BONE}" stroke-width="7"/>`; // 손목 발톱
  s += `<ellipse cx="${root[0]}" cy="${root[1]}" rx="${u * 0.3}" ry="${u * 0.3}" fill="${WOUND}"/><ellipse cx="${root[0]}" cy="${root[1]}" rx="${u * 0.12}" ry="${u * 0.12}" fill="${BONE}"/>`; // 어깨 접합부
  return g(s);
}

// 드래곤 다리: 한 번 꺾인 4칸(XX / .X / .X). 허벅지가 몸통 옆에서 바깥으로 나가고 무릎에서 아래로 꺾여 발톱 발로 끝난다.
function dragonLeg(W, H) {
  const u = W / 2, v = H / 3, t = Math.min(u, v) * 0.62;
  const P = `M8 ${v * 0.5} L ${u * 1.5} ${v * 0.5} L ${u * 1.5} ${H - v * 0.45}`;
  let s = `<path d="${P}" fill="none" stroke="${INK}" stroke-width="${t + 10}" stroke-linejoin="round"/><path d="${P}" fill="none" stroke="${BODY}" stroke-width="${t}" stroke-linejoin="round"/>`;
  s += `<path d="M24 ${v * 0.5 - t * 0.2} L ${u * 1.5 - t * 0.2} ${v * 0.5 - t * 0.2} L ${u * 1.5 - t * 0.2} ${v * 1.3}" stroke="${LIGHT}" stroke-width="5" fill="none"/>`;
  s += `<path d="M${u * 1.5 + t * 0.22} ${v * 0.9} L ${u * 1.5 + t * 0.22} ${H - v * 0.8}" stroke="${SHADE}" stroke-width="8" fill="none"/>`;
  s += `<ellipse cx="${u * 1.5}" cy="${v * 0.5}" rx="${t * 0.26}" ry="${t * 0.3}" fill="${BONE}"/>`; // 무릎 뼈
  s += `<path d="M${u * 1.5 - t * 0.85} ${H - v * 0.45} L ${u * 1.5 + t * 0.85} ${H - v * 0.45} L ${u * 1.5 + t * 1.1} ${H - 12} L ${u * 1.5 - t * 1.1} ${H - 12} Z" fill="${BODY}"/>`; // 발
  s += `<g stroke="${INK}" stroke-width="3">${bigClaws(u * 1.5, H + 6, 3, 22)}</g>`;
  s += `<ellipse cx="10" cy="${v * 0.5}" rx="9" ry="${t * 0.5}" fill="${WOUND}"/><path d="M16 ${v * 0.5 - t * 0.3} L16 ${v * 0.5 + t * 0.3}" stroke="${STITCH}" stroke-width="3"/>`; // 몸통 쪽 잘린 단면
  return g(s);
}

// 리치 몸통: 흑막 같은 후드 로브. 어깨까지 덮는 두꺼운 망토, 앞이 갈라진 검은 로브, 가슴팍 틈으로 살짝 보이는 뼈, 바닥에 끌리는 너덜한 자락.
function lichRobe(W, H) {
  const cx = W / 2, hw = W * 0.5 - 4, ROBE = '#2a1f3d', ROBE_L = '#43325f', ROBE_D = '#0f0918', TRIM = '#7e58ac';
  const hem = H - 10, sh = H * 0.2;
  const jag = Array.from({ length: 9 }, (_, i) => { const x = cx + hw * (1 - (i / 8) * 2); return `L ${x} ${hem + (i % 2 ? -18 : 2)}`; }).join(' ');
  // 망토: 어깨가 넓고 각진 실루엣에서 발치까지 곧게 떨어진다
  const body = `M${cx - hw * 0.5} 14 L ${cx + hw * 0.5} 14 L ${cx + hw * 0.98} ${sh} L ${cx + hw * 0.88} ${H * 0.55} L ${cx + hw} ${hem} ${jag} L ${cx - hw} ${hem} L ${cx - hw * 0.88} ${H * 0.55} L ${cx - hw * 0.98} ${sh} Z`;
  let s = `<path d="${body}" fill="${ROBE}"/>`;
  s += `<path d="M${cx - hw * 0.98} ${sh} L ${cx - hw * 0.5} 14 L ${cx - hw * 0.1} 14 L ${cx - hw * 0.5} ${H * 0.6} L ${cx - hw * 0.88} ${H * 0.55} Z" fill="${ROBE_L}" stroke="none" opacity=".7"/>`; // 왼쪽 빛
  s += [-0.7, -0.4, 0.4, 0.7].map((k) => `<path d="M${cx + hw * k * 0.7} ${H * 0.45} L ${cx + hw * k * 1.0} ${hem - 8}" stroke="${ROBE_D}" stroke-width="6" fill="none"/>`).join(''); // 깊은 주름
  // 앞이 갈라진 로브: 가운데가 어둡게 벌어지고 속옷·뼈가 살짝 보인다
  s += `<path d="M${cx - hw * 0.3} 20 L ${cx + hw * 0.3} 20 L ${cx + hw * 0.34} ${H * 0.55} L ${cx + hw * 0.5} ${hem - 6} L ${cx - hw * 0.5} ${hem - 6} L ${cx - hw * 0.34} ${H * 0.55} Z" fill="${ROBE_D}"/>`;
  s += `<path d="M${cx - hw * 0.26} 24 Q ${cx} 34 ${cx + hw * 0.26} 24" fill="none" stroke="#e6dcc0" stroke-width="5"/>`; // 쇄골
  s += [0, 1, 2, 3].map((i) => `<path d="M${cx - hw * (0.24 - i * 0.025)} ${H * 0.17 + i * 11} Q ${cx} ${H * 0.17 + i * 11 + 7} ${cx + hw * (0.24 - i * 0.025)} ${H * 0.17 + i * 11}" fill="none" stroke="#e6dcc0" stroke-width="5" opacity="${0.95 - i * 0.18}"/>`).join(''); // 갈비뼈가 벌어진 가슴팍 틈으로 살짝
  s += `<path d="M${cx} 30 L ${cx} ${H * 0.34}" stroke="#e6dcc0" stroke-width="4" opacity=".7"/>`; // 흉골
  // 후드: 어깨 위로 높게 솟은 깃, 안쪽은 칠흑
  s += `<path d="M${cx - hw * 0.62} 18 Q ${cx - hw * 0.4} 4 ${cx} 8 Q ${cx + hw * 0.4} 4 ${cx + hw * 0.62} 18 L ${cx + hw * 0.3} ${H * 0.2} L ${cx} ${H * 0.13} L ${cx - hw * 0.3} ${H * 0.2} Z" fill="${ROBE_L}"/>`;
  s += `<path d="M${cx - hw * 0.62} 18 Q ${cx - hw * 0.4} 4 ${cx} 8 Q ${cx + hw * 0.4} 4 ${cx + hw * 0.62} 18" fill="none" stroke="${TRIM}" stroke-width="4"/>`; // 깃 보랏빛 테
  // 가는 보랏빛 룬 자수와 사슬 걸쇠, 너덜한 가장자리
  s += `<path d="M${cx - hw * 0.34} ${H * 0.55} L ${cx - hw * 0.5} ${hem - 6} M${cx + hw * 0.34} ${H * 0.55} L ${cx + hw * 0.5} ${hem - 6}" stroke="${TRIM}" stroke-width="3" opacity=".8"/>`;
  s += `<path d="M${cx - hw * 0.36} ${H * 0.3} L ${cx + hw * 0.36} ${H * 0.3}" stroke="#5a5a64" stroke-width="3" stroke-dasharray="6 5"/><circle cx="${cx}" cy="${H * 0.3}" r="7" fill="#7a6a9a"/>`;
  s += [-1, 1].map((sg) => `<ellipse cx="${cx + sg * hw * 0.92}" cy="${sh + 6}" rx="10" ry="16" fill="${WOUND}"/>`).join(''); // 어깨 절단면(팔이 붙는 자리)
  return g(s, 'stroke-width="5"');
}

// 아수라 윗팔: 어깨에서 바깥으로 근육 팔뚝이 뻗고 팔꿈치에서 위로 꺾여 주먹을 치켜든다(ㄴ자). 기준 모양 X.. / XXX, 어깨는 오른쪽 아래 칸.
function asuraUpperArm(W, H) {
  const u = W / 3, t = u * 0.5, sx = W - 6, y = H - u * 0.5, ex = u * 0.5;
  let s = '';
  const P = `M${sx} ${y} L ${ex} ${y} L ${ex} ${u * 0.62}`;
  s += `<path d="${P}" fill="none" stroke="${INK}" stroke-width="${t + 14}" stroke-linejoin="round" stroke-linecap="round"/>`;
  // 윗팔 근육: 어깨 쪽이 굵고 팔꿈치로 좁아진다
  s += `<path d="M${sx} ${y - t * 0.8} C ${u * 2} ${y - t * 0.95}, ${u * 1.1} ${y - t * 0.55}, ${ex + t * 0.45} ${y - t * 0.5} L ${ex + t * 0.45} ${y + t * 0.5} C ${u * 1.2} ${y + t * 0.6}, ${u * 2} ${y + t * 0.9}, ${sx} ${y + t * 0.8} Z" fill="${BODY}"/>`;
  // 아래팔: 위로 뻗는다
  s += `<path d="M${ex - t * 0.45} ${y + t * 0.5} L ${ex - t * 0.38} ${u * 0.7} L ${ex + t * 0.38} ${u * 0.7} L ${ex + t * 0.45} ${y - t * 0.5} Z" fill="${BODY}"/>`;
  s += `<circle cx="${ex}" cy="${y}" r="${t * 0.55}" fill="${BODY}"/><path d="M${ex - t * 0.3} ${y + t * 0.1} l ${t * 0.6} ${-t * 0.4}" stroke="${BONE}" stroke-width="6"/>`; // 팔꿈치 뼈 돌기
  s += `<path d="M${u * 2.3} ${y - t * 0.55} Q ${u * 1.6} ${y - t * 0.1} ${u * 1.1} ${y - t * 0.3}" fill="none" stroke="${LIGHT}" stroke-width="6"/><path d="M${u * 2.4} ${y + t * 0.3} Q ${u * 1.7} ${y + t * 0.5} ${u * 1.1} ${y + t * 0.3}" fill="none" stroke="${SHADE}" stroke-width="7"/>`; // 근육 명암
  s += vein(`M${u * 1.9} ${y - t * 0.2} q ${-u * 0.4} ${-t * 0.2} ${-u * 0.7} ${t * 0.05}`);
  // 주먹과 발톱
  s += `<circle cx="${ex}" cy="${u * 0.5}" r="${t * 0.7}" fill="${BODY}"/>`;
  s += `<g stroke="${INK}" stroke-width="3">${[-1, 0, 1].map((k) => `<path d="M${ex + k * t * 0.35} ${u * 0.18} l ${k * 3} -16 l 6 12 Z" fill="${BONE}"/>`).join('')}</g>`;
  s += `<ellipse cx="${sx}" cy="${y}" rx="8" ry="${t * 0.85}" fill="${WOUND}"/>`; // 어깨 절단면
  return g(s);
}

// ---------- 종족별 그림표 ----------
const T = (D, id, o) => chain(D, id, o);
const PH = (o) => (W, H) => profileHead(W, H, o), FH = (k, o) => (W, H) => faceHead(W, H, k, o);
const RH = (o) => (W, H) => head(W, H, o);
const RACE_ART = {
  gnoll: { head: PH({ snout: 1.3, ear: 'round', mane: true, spots: true, jaw: 14, eyeColor: '#e2a266' }), arm: (W, H) => rarm(W, H, { thick: 0.4, claw: true }, 'fur'), leg: (W, H) => rleg(W, H, { thick: 0.42, footLen: 28 }, 'fur'), torso: (W, H) => silTorso(W, H, 'beast', { jag: true, deco: 'fur' }) },
  sahagin: { head: PH({ snout: 1.0, fin: true, gill: true, jaw: 12, eyeColor: '#f4e9cf', big: true }), arm: (W, H) => rarm(W, H, { thick: 0.4, claw: true }, 'scale'), leg: (W, H) => rleg(W, H, { thick: 0.44, footLen: 34 }, 'scale'), torso: (W, H) => silTorso(W, H, 'fish', { gill: true, belly: 3, bellyColor: '#94e4e0', deco: 'scales' }) },
  kobold: { head: PH({ snout: 1.2, horn: 2, ear: 'point', eyeColor: '#d8c840', jaw: 6 }), arm: (W, H) => rarm(W, H, { thick: 0.32, handR: 20, claw: true }, 'scale'), leg: (W, H) => rleg(W, H, { thick: 0.36, footLen: 26 }, 'scale'), torso: (W, H) => silTorso(W, H, 'reptile', { belly: 3, deco: 'scales' }) },
  pixie: { head: FH('pixie'), arm: (W, H) => arm(W, H, { thick: 0.26, handR: 16 }), leg: (W, H) => leg(W, H, { thick: 0.3, footLen: 14 }), torso: (W, H) => silTorso(W, H, 'slim', { belly: 2, bellyColor: '#f2668e' }), wing: insectWing },
  ratman: { head: PH({ snout: 1.5, snoutH: 0.36, ear: 'round', buck: true, whisk: true, eyeColor: '#d02030', jaw: 8 }), arm: (W, H) => rarm(W, H, { thick: 0.3, claw: true }, 'fur'), leg: (W, H) => rleg(W, H, { thick: 0.34, footLen: 30 }, 'fur'), torso: (W, H) => silTorso(W, H, 'beast', { jag: true, deco: 'fur' }), tail: { width: 14, tail: true } },
  merfolk: { head: FH('fish'), arm: finArm, leg: fishLeg, torso: (W, H) => silTorso(W, H, 'fish', { gill: true, belly: 3, bellyColor: '#94e4e0', deco: 'scales' }) },
  abomination: { head: FH('brute', { abom: true }), arm: (W, H) => rarm(W, H, { thick: 0.6, handR: 38, bigClaw: true }), leg: (W, H) => rleg(W, H, { thick: 0.6, footLen: 30 }), torso: (W, H) => rtorso(W, H, { bulk: true, scars: true, stitch: true }, 'eyes') },
  wyvern: { head: PH({ snout: 1.6, horn: 1, frill: true, frillColor: '#668a52', big: true, eyeColor: '#d8d040', jaw: 12 }), arm: (W, H) => rarm(W, H, { thick: 0.4, claw: true, bigClaw: true }, 'scale'), leg: (W, H) => rleg(W, H, { thick: 0.46, footLen: 30, bigClaw: true }, 'scale'), torso: (W, H) => silTorso(W, H, 'reptile', { spikes: true, belly: 4, deco: 'scales' }), wing: dragonWing, tail: { width: 30, tail: true, blade: true } },
  griffin: { head: PH({ snout: 1.2, snoutH: 0.7, beak: true, ear: 'tuft', eyeColor: '#f2a63a', jaw: 8 }), arm: (W, H) => rarm(W, H, { thick: 0.42, claw: true, bigClaw: true }, 'fur'), leg: (W, H) => rleg(W, H, { thick: 0.42, footLen: 30, bigClaw: true }, 'fur'), torso: (W, H) => silTorso(W, H, 'bird', { deco: 'feather' }), wing: (W, H) => featherWing(W, H) },
  treant: { head: FH('tree'), arm: branchArm, leg: (W, H) => rleg(W, H, { thick: 0.62, footLen: 24 }, 'scale'), torso: (W, H) => silTorso(W, H, 'tree', { deco: 'bark' }) },
  cockatrice: { head: PH({ snout: 1.0, snoutH: 0.5, beak: true, comb: true, wattle: true, eyeColor: '#d02030', jaw: 8 }), arm: (W, H) => rarm(W, H, { thick: 0.34, claw: true, bigClaw: true }, 'scale'), leg: (W, H) => rleg(W, H, { thick: 0.34, footLen: 32, bigClaw: true }, 'scale'), torso: (W, H) => silTorso(W, H, 'bird', { deco: 'feather' }), wing: (W, H) => featherWing(W, H, '#d02030', '#cdb595') },
  succubus: { head: RH({ horns: true, fangs: true, ears: true, eyeColor: '#f2668e' }), arm: (W, H) => arm(W, H, { thick: 0.32, claw: true }), leg: (W, H) => leg(W, H, { thick: 0.36 }), torso: (W, H) => silTorso(W, H, 'demon', { collar: true }), wing: (W, H) => wing(W, H) },
  specter: { head: FH('hood'), arm: (W, H) => boneLimb(W, H, false), leg: (W, H) => boneLimb(W, H, true), torso: ghostTorso },
  scorpion: { head: FH('carapace'), arm: pincerArm, leg: (W, H) => rleg(W, H, { thick: 0.34, footLen: 24 }, 'scale'), torso: (W, H) => silTorso(W, H, 'segment', { spikes: true, spikeColor: '#cdb595', deco: 'shell' }), tail: { width: 34, tail: true, sting: true } },
  ifrit: { head: RH({ horns: true, brow: true, maw: true, eyeColor: '#e2a266' }), arm: (W, H) => rarm(W, H, { thick: 0.5, claw: true }), leg: (W, H) => leg(W, H, { thick: 0.5 }), torso: (W, H) => silTorso(W, H, 'flame', { deco: 'flame' }) },
  shoggoth: { head: (W, H) => blob(W, H, { rx: 0.4, ry: 0.36, cy: 0.5, seed: 9, eyes: true, nucleus: true }), arm: (W, H) => tentacle(W, H, { phase: 1, thick: 0.4 }), leg: (W, H) => tentacle(W, H, { phase: 2, waves: 1.2, thick: 0.45 }), torso: (W, H) => blob(W, H, { rx: 0.44, ry: 0.42, cy: 0.52, seed: 11, eyes: true, nucleus: true, drips: [[-0.5, 30], [0.4, 40], [0.7, 20]] }) },
  arachne: { head: FH('hair'), arm: (W, H, D) => rarm(W, H, { thick: 0.3, claw: true }), leg: (W, H, D) => chain(D, 'arachne_leg', { width: 24, chitin: true }), torso: (W, H) => spiderTorso(W, H) },
  basilisk: { head: PH({ snout: 1.5, horn: 1, fin: true, big: true, eyeColor: '#7ae870', jaw: 14 }), arm: (W, H) => rarm(W, H, { thick: 0.44, claw: true }, 'scale'), leg: (W, H) => rleg(W, H, { thick: 0.46, footLen: 30 }, 'scale'), torso: (W, H) => silTorso(W, H, 'reptile', { belly: 4, bellyColor: '#b6c47c', deco: 'scales' }), tail: { width: 34, tail: true } },
  behemoth: { head: PH({ snout: 0.9, snoutH: 0.8, fHorn: true, horn: 1, tusk: true, jaw: 6, eyeColor: '#e2a266', scar: true }), arm: (W, H) => rarm(W, H, { thick: 0.64, handR: 42, bigClaw: true }, 'fur'), leg: (W, H) => rleg(W, H, { thick: 0.7, footLen: 28 }, 'fur'), torso: (W, H) => silTorso(W, H, 'giant', { jag: true, spikes: true, deco: 'fur' }) },
  leviathan: { head: PH({ snout: 1.8, big: true, fin: true, gill: true, jaw: 16, eyeColor: '#94e4e0' }), arm: finArm, leg: fishLeg, torso: (W, H) => silTorso(W, H, 'fish', { gill: true, belly: 5, bellyColor: '#94e4e0', spikes: true, spikeColor: '#32a2b6' }), tail: { width: 40, tail: true, fin: true } },
  phoenix: { head: PH({ snout: 1.1, snoutH: 0.6, beak: true, flame: true, eyeColor: '#f4e9cf', jaw: 6 }), arm: (W, H) => rarm(W, H, { thick: 0.3, claw: true, bigClaw: true }, 'scale'), leg: (W, H) => rleg(W, H, { thick: 0.32, footLen: 30, bigClaw: true }, 'scale'), torso: (W, H) => silTorso(W, H, 'bird', { deco: 'flame' }), wing: fireWing },
  kraken: { head: FH('tent', { }), arm: (W, H) => tentacle(W, H, { phase: 0.5, thick: 0.46 }), leg: (W, H) => tentacle(W, H, { phase: 2.5, waves: 1.4, thick: 0.5 }), torso: (W, H) => silTorso(W, H, 'mantle', { deco: 'tent' }) },
  hydra: { head: PH({ snout: 1.4, frill: true, frillColor: '#668a52', fin: true, big: true, eyeColor: '#d8d040', jaw: 14 }), arm: snakeArm, leg: (W, H) => rleg(W, H, { thick: 0.58, footLen: 28 }, 'scale'), torso: (W, H) => silTorso(W, H, 'reptile', { spikes: true, belly: 4, bellyColor: '#b6c47c' }), tail: { width: 36, tail: true } },
  asura: { arm2: asuraUpperArm, head: RH({ horns: true, tusks: true, brow: true, eyes: 'many', eyeColor: '#f2668e', maw: true }), arm: (W, H) => rarm(W, H, { thick: 0.46, claw: true, bigClaw: true }), leg: (W, H) => leg(W, H, { thick: 0.5 }), torso: (W, H) => silTorso(W, H, 'giant', { arms: true, deco: 'flame' }) },
  vampire: { head: RH({ fangs: true, ears: true, eyeColor: '#d02030', brow: true }), arm: (W, H) => arm(W, H, { thick: 0.3, claw: true, handR: 20 }), leg: (W, H) => leg(W, H, { thick: 0.34 }), torso: (W, H) => silTorso(W, H, 'demon', { collar: true, deco: 'ribsglow' }), wing: (W, H) => wing(W, H) },
  illithid: { head: FH('tent'), arm: (W, H) => arm(W, H, { thick: 0.3, handR: 18 }), leg: (W, H) => leg(W, H, { thick: 0.36 }), torso: (W, H) => silTorso(W, H, 'demon', { deco: 'tent' }) },
  dragon: { head: PH({ snout: 2.0, snoutH: 0.55, horn: 2, frill: true, big: true, eyeColor: '#f2a63a', jaw: 18, scar: true }), arm: (W, H) => rarm(W, H, { thick: 0.52, claw: true, bigClaw: true }, 'scale'), leg: dragonLeg, tail: { width: 40, tail: true }, torso: (W, H) => silTorso(W, H, 'reptile', { spikes: true, spikeLen: 34, belly: 5, bellyColor: '#e2a266' }), wing: dragonWing },
  titan: { head: FH('brute'), arm: (W, H) => rarm(W, H, { thick: 0.66, handR: 46 }), leg: (W, H) => rleg(W, H, { thick: 0.7, footLen: 30 }), torso: (W, H) => silTorso(W, H, 'giant', { deco: 'stone' }) },
  worldtree: { head: FH('tree', { eyeColor: '#94e4e0' }), arm: branchArm, leg: (W, H) => rleg(W, H, { thick: 0.62, footLen: 24 }, 'scale'), torso: (W, H) => silTorso(W, H, 'tree', { spikes: true, spikeColor: '#668a52', deco: 'bark' }) },
  lich: { head: FH('hood', { skull: true, crown: true, eyeColor: '#c89ce2' }), arm: (W, H) => boneLimb(W, H, false), leg: (W, H) => boneLimb(W, H, true), torso: lichRobe },
  fenrir: { head: PH({ snout: 1.9, ear: 'point', mane: true, big: true, jaw: 16, eyeColor: '#d02030', scar: true }), arm: (W, H) => rarm(W, H, { thick: 0.46, claw: true, bigClaw: true }, 'fur'), leg: (W, H) => rleg(W, H, { thick: 0.5, footLen: 30, bigClaw: true }, 'fur'), torso: (W, H) => silTorso(W, H, 'beast', { jag: true, spikes: true, spikeColor: '#a4abd2', deco: 'fur' }) },
};
// 신규 종족 파츠 id → 그림. 파츠 id = `${race}_${key}`
const SLOT_KEY = { head: 'head', arm: 'arm', leg: 'leg', torso: 'torso' };
function raceArt(D, id, W, H) {
  const d = D.parts[id], ra = RACE_ART[d.race];
  if (!ra) return null;
  const key = id.slice(d.race.length + 1);
  if (key === 'head') return ra.head(W, H);
  if (key === 'arm') return d.slot === 'wing' ? (ra.wing || wing)(W, H) : ra.arm(W, H, D);
  if (key === 'arm2') return (ra.arm2 || ((W2, H2) => chain(D, id, { width: 34 })))(W, H);
  if (key === 'leg') return ra.leg(W, H, D);
  if (key === 'torso') return ra.torso(W, H);
  if (key === 'sp') {
    if (d.slot === 'wing') return (ra.wing || wing)(W, H);
    return chain(D, id, ra.tail || { width: 30, tail: true });
  }
  if (key === 'tail') return chain(D, id, ra.tail || { width: 30, tail: true });
  if (key === 'heart') return heart(W, H, RACE_TINT[d.race]);
  if (key === 'brain') return d.socket === 'head' ? brain(W, H, RACE_TINT[d.race]) : gland(W, H);
  return null;
}
const RACE_TINT = { gnoll: '#a0602a', sahagin: '#2f8f8f', kobold: '#a8683a', pixie: '#c07ad8', ratman: '#8a5a5a', merfolk: '#4aa0c8', abomination: '#a86a70', wyvern: '#5a8a4a', griffin: '#c8a050', treant: '#5a7a3a', cockatrice: '#d02030', succubus: '#d04a8a', specter: '#8a9ac8', scorpion: '#b8723a', ifrit: '#e0602a', shoggoth: '#7a4aa8', arachne: '#9a5ac0', basilisk: '#6a9a3a', behemoth: '#a8602a', leviathan: '#2a7ab0', phoenix: '#f08030', kraken: '#6a3a98', hydra: '#4a8a5a', asura: '#c03a3a', vampire: '#a0204a', illithid: '#8a50b8', dragon: '#d03a2a', titan: '#b8a070', worldtree: '#4a9a4a', lich: '#7a8ad0', fenrir: '#9aa0b8' };

// 부위별 기본 그림 (ART에 없는 새 파츠용)
function fallback(D, id, W, H) {
  const d = D.parts[id];
  const ra = raceArt(D, id, W, H);
  if (ra) return ra;
  if (d.shape) return chain(D, id);
  if (d.slot === 'wing') return wing(W, H);
  if (d.slot === 'arm') return W * H <= 10000 ? clawHand(W, H) : arm(W, H);
  if (d.slot === 'leg') return leg(W, H);
  if (d.slot === 'head') return head(W, H);
  if (d.slot === 'torso') return torso(W, H);
  if (d.socket === 'head') return brain(W, H);
  return heart(W, H);
}

// ---------- 도트(픽셀아트) 굽기 ----------
// 위의 벡터 그림을 시작할 때 한 번 칸당 PIXEL_PER_CELL 픽셀로 줄여 그린 뒤, 반투명은 잘라내고 색 단계를 줄이고
// 1픽셀 외곽선을 둘러 도트 그림으로 만든다. 화면에는 image-rendering: pixelated로 흐림 없이 키워서 보인다.
// 손으로 찍은 도트 PNG가 생기면 ART_IMAGES에 넣으면 그게 먼저 쓰인다.
export const PIXEL_PER_CELL = 12;
const PAD = 0.12; // 몸통처럼 칸 밖으로 조금 나가는 그림을 위한 여백(비율)
export const PIXEL = {};
// 도트 팔레트: 색마다 어두움→밝음 4단 램프. 그늘은 보라·남색 쪽으로, 빛은 따뜻한 쪽으로 색상이 꺾인다(hue shift).
// 구운 픽셀은 가장 가까운 램프로 붙고, 밝기로 단을 고른 뒤 위·왼쪽 가장자리는 한 단 밝게, 아래·오른쪽은 한 단 어둡게.
export const RAMPS = {
  slate: ['#1f1730', '#3b3260', '#666897', '#a4abd2'],
  crimson: ['#2e0d24', '#6e1638', '#bc2a58', '#f2668e'],
  bone: ['#3a2530', '#7e5f56', '#cdb595', '#f4e9cf'],
  teal: ['#0e2236', '#185a72', '#32a2b6', '#94e4e0'],
  moss: ['#1a1f26', '#30503f', '#668a52', '#b6c47c'],
  rust: ['#2a1420', '#66302c', '#aa5a38', '#e2a266'],
  flesh: ['#33202e', '#7a5058', '#c29888', '#eed2b8'],
  violet: ['#20132f', '#47296a', '#8256aa', '#c89ce2'],
};
export const OUTLINE = '#120b17';
// 종족 몸 색 = 해당 램프의 셋째 단(그러면 그 램프로 붙는다)
export const RACE_RAMP = {
  human: 'flesh', goblin: 'moss', orc: 'rust', skeleton: 'bone', insect: 'violet', harpy: 'crimson', lizard: 'teal',
  wolf: 'slate', golem: 'slate', manticore: 'crimson', imp: 'crimson', dryad: 'moss', naga: 'teal', ghoul: 'bone',
  troll: 'moss', gargoyle: 'slate', beast: 'slate', mycoid: 'flesh', cyclops: 'bone', minotaur: 'rust', ogre: 'moss', slime: 'teal', beholder: 'violet', gnoll: 'rust', sahagin: 'teal', kobold: 'rust', pixie: 'violet', ratman: 'flesh', merfolk: 'teal', abomination: 'flesh', wyvern: 'moss', griffin: 'rust', treant: 'moss', cockatrice: 'bone', succubus: 'crimson', specter: 'slate', scorpion: 'rust', ifrit: 'crimson', shoggoth: 'violet', arachne: 'violet', basilisk: 'moss', behemoth: 'rust', leviathan: 'teal', phoenix: 'crimson', kraken: 'violet', hydra: 'moss', asura: 'crimson', vampire: 'crimson', illithid: 'violet', dragon: 'crimson', titan: 'bone', worldtree: 'moss', lich: 'slate', fenrir: 'slate',
};
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function oklab([r, g, b]) {
  const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  r = f(r); g = f(g); b = f(b);
  const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
}
const RAMP_LIST = Object.entries(RAMPS).map(([k, tones]) => ({ k, rgb: tones.map(hex), lab: tones.map((t) => oklab(hex(t))) }));
function pickRamp(lab) {
  let best = null, bd = 1e9;
  for (const R of RAMP_LIST) for (const t of R.lab) {
    const d = (lab[1] - t[1]) ** 2 + (lab[2] - t[2]) ** 2 + 0.08 * (lab[0] - t[0]) ** 2;
    if (d < bd) { bd = d; best = R; }
  }
  return best;
}
// ㄱ자 3칸 팔·다리(목록 3-2): 곧은 팔다리 그림을 칸에 늘리지 않고, 접합부 칸(몸통에 붙는 끝단)에서 시작해 반대쪽 끝으로 이어지는 관절 사슬로 그린다.
// 뿌리(몸통 쪽)가 굵은 잘린 단면이고 끝으로 갈수록 가늘어져 발톱·발이 된다. 곤충·전갈은 껍질 마디.
function lShapeLimb(D, id) {
  const d = D.parts[id];
  if (!d || !(d.shapeId === '3-2' || (d.race === 'insect' && d.shape)) || !['arm', 'leg'].includes(d.slot)) return null; // 3-2 ㄱ자 3칸과 거미 다리(ㄴ자 4칸·계단 5칸)
  const sh = partShape(D, id, 0);
  const a = sh.attach?.[0] ?? sh.cells[0]; // partShape의 attach는 칸 목록([[x,y]])
  return chain(D, id, { root: [a[0], a[1]], width: 30, chitin: d.race === 'insect' || d.race === 'scorpion' });
}
function vectorInner(D, id, W, H) {
  const inner = lShapeLimb(D, id) ?? (ART[id] ? ART[id](W, H, D) : fallback(D, id, W, H));
  const slot = D.parts[id].slot;
  return slot === 'head' ? `<g transform="translate(${W * 0.03} ${H * 0.04}) scale(0.94)">${inner}</g>`
    : inner;
}
export async function bakePixelArt(D, raceColor, px = PIXEL_PER_CELL) {
  const jobs = Object.keys(D.parts).filter((id) => !id.startsWith('_') && !ART_IMAGES[id]).map(async (id) => {
    // 손 도트(장기)와 도트 해상도로 바로 찍은 팔·다리·몸통·날개·꼬리는 굽지 않고 그대로 쓴다(config.handPixel=false면 예전 자동 도트)
    const rp = RAMPS[RACE_RAMP[D.parts[id].race] || 'flesh'];
    // 직접 찍은 도트(handparts) → 장기 도트 → (config.procPixel=true일 때만) 절차 그리기 → 자동 도트 순
    const hand = handSprite(id, rp) || organSprite(D, id, rp) || (D.config.procPixel === true ? partPixelSvg(D, id, rp) : null);
    if (hand) { PIXEL[id] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(hand); return; }
    const base = partShape(D, id, 0);
    const W = base.w * 100, H = base.h * 100;
    const pw = Math.round(base.w * px * (1 + 2 * PAD)), ph = Math.round(base.h * px * (1 + 2 * PAD));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}" viewBox="${-W * PAD} ${-H * PAD} ${W * (1 + 2 * PAD)} ${H * (1 + 2 * PAD)}">${vectorInner(D, id, W, H)}</svg>`
      .replaceAll('var(--rc)', RACE_RAMP[D.parts[id].race] ? RAMPS[RACE_RAMP[D.parts[id].race]][2] : raceColor(D.parts[id].race));
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, pw, ph);
    const im = cx.getImageData(0, 0, pw, ph), d = im.data;
    const solid = new Uint8Array(pw * ph);
    for (let i = 0; i < pw * ph; i++) if (d[i * 4 + 3] >= 110) solid[i] = 1;
    const S = (x, y) => x >= 0 && y >= 0 && x < pw && y < ph && solid[y * pw + x];
    const out = new Uint8ClampedArray(d.length);
    const ramp = new Array(pw * ph), tone = new Int8Array(pw * ph);
    for (let i = 0; i < pw * ph; i++) {
      if (!solid[i]) continue;
      const lab = oklab([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]), R = pickRamp(lab);
      let t = 0, bd = 9;
      R.lab.forEach((c, j) => { const dd = Math.abs(c[0] - lab[0]); if (dd < bd) { bd = dd; t = j; } });
      ramp[i] = R; tone[i] = t;
    }
    // 가로로 이어진 같은 램프 덩어리 안에서의 위치(0=왼쪽 끝, 1=오른쪽 끝). 5픽셀 미만은 0
    const runFrac = new Float32Array(pw * ph);
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw;) {
      const i = y * pw + x;
      if (!solid[i]) { x++; continue; }
      let e = x; while (e + 1 < pw && solid[i + e + 1 - x] && ramp[i + e + 1 - x] === ramp[i]) e++;
      const len = e - x + 1;
      if (len >= 5) for (let k = x; k <= e; k++) runFrac[y * pw + k] = (k - x) / (len - 1);
      x = e + 1;
    }
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      const i = y * pw + x;
      if (!solid[i]) continue;
      let t = tone[i];
      const R = ramp[i];
      // 위·왼쪽이 비었거나 다른 덩어리면 빛, 아래·오른쪽이면 그늘
      const lit = !S(x, y - 1) || !S(x - 1, y), shade = !S(x, y + 1) || !S(x + 1, y);
      if (lit && !shade) t += 1;
      else if (shade && !lit) t -= 1;
      else if (t >= 2 && runFrac[i] > 0.66) t -= 1; // 덩어리 오른쪽 1/3은 그늘(원통 음영)
      else if (y > ph * 0.78 && t > 1) t -= 1; // 발치는 한 단 어둡게
      // 서로 다른 램프가 맞닿는 곳은 어두운 쪽을 가장 어두운 단으로(안쪽 외곽선)
      const nb = [i - 1, i + 1, i - pw, i + pw].filter((j) => j >= 0 && j < pw * ph && solid[j] && ramp[j] !== R);
      if (nb.some((j) => tone[j] > tone[i] + 1)) t = Math.min(t, 0);
      t = Math.max(0, Math.min(3, t));
      const c = R.rgb[t];
      out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = 255;
    }
    const oc = hex(OUTLINE);
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { // 바깥 1픽셀 외곽선
      const i = y * pw + x;
      if (solid[i]) continue;
      if (S(x - 1, y) || S(x + 1, y) || S(x, y - 1) || S(x, y + 1)) { out[i * 4] = oc[0]; out[i * 4 + 1] = oc[1]; out[i * 4 + 2] = oc[2]; out[i * 4 + 3] = 255; }
    }
    d.set(out);
    cx.putImageData(im, 0, 0);
    PIXEL[id] = cv.toDataURL('image/png');
  });
  await Promise.allSettled(jobs);
}

// rot(0~3 시계 방향 90°, +4면 먼저 좌우 반전)만큼 돌린 SVG 문자열. 회전 후 크기에 맞춰 늘어난다.
export function artSvg(D, id, rot = 0, cls = 'art', fit = 'none') {
  const base = partShape(D, id, 0);
  const W = base.w * 100, H = base.h * 100;
  const flip = rot & 4, r = rot & 3;
  const [VW, VH] = r % 2 ? [H, W] : [W, H];
  const tf = ['', `translate(${H} 0) rotate(90)`, `translate(${W} ${H}) rotate(180)`, `translate(0 ${W}) rotate(270)`][r];
  // 머리는 칸보다 작게(아래쪽 목에 붙게), 몸통은 칸보다 조금 크게 그린다(vectorInner·도트 그림에 이미 반영)
  const im = imageFor(id, r, W, H);
  const sized = im
    ? `<image href="${im.src}" x="${im.box[0]}" y="${im.box[1]}" width="${im.box[2]}" height="${im.box[3]}" preserveAspectRatio="none" style="image-rendering:pixelated"/>`
    : PIXEL[id] && D.config.pixelArt !== false
      ? `<image href="${PIXEL[id]}" x="${-W * PAD}" y="${-H * PAD}" width="${W * (1 + 2 * PAD)}" height="${H * (1 + 2 * PAD)}" preserveAspectRatio="none" image-rendering="optimizeSpeed" style="image-rendering:pixelated"/>`
      : vectorInner(D, id, W, H);
  const body = flip ? `<g transform="translate(${W} 0) scale(-1 1)">${sized}</g>` : sized;
  return `<svg class="${cls}" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="${fit}" aria-hidden="true" style="overflow:visible"><g transform="${tf}">${body}</g></svg>`;
}


// ── 환경 문양: 24×24 코드 SVG(모양이 환경마다 다르고 색은 보조). 나중에 ENV_IMAGES[id]에 PNG 경로를 넣으면 교체된다.
export const ENV_IMAGES = {};
const ENV_ICONS = {
  cramped: '<path d="M2 3 L11 12 L2 21Z M22 3 L13 12 L22 21Z"/>',
  mud: '<path d="M2 15 Q6 11 10 15 T18 15 T22 15 V20 H2Z"/><circle cx="8" cy="7" r="2.4"/><circle cx="15" cy="5" r="1.7"/><circle cx="17" cy="10" r="1.3"/>',
  plague: '<path d="M12 2 C6 2 3 6 3 10 C3 13 5 14.500 6 15.500 V19 H9 V17 H11 V19 H13 V17 H15 V19 H18 V15.500 C19 14.500 21 13 21 10 C21 6 18 2 12 2Z M8 8 a2 2 0 1 0 .01 0Z M16 8 a2 2 0 1 0 .01 0Z" fill-rule="evenodd"/>',
  nest: '<path d="M21.70 16.02 L16.02 21.70 L7.98 21.70 L2.30 16.02 L2.30 7.98 L7.98 2.30 L16.02 2.30 L21.70 7.98Z M18.93 14.87 L14.87 18.93 L9.13 18.93 L5.07 14.87 L5.07 9.13 L9.13 5.07 L14.87 5.07 L18.93 9.13Z M16.80 13.99 L13.99 16.80 L10.01 16.80 L7.20 13.99 L7.20 10.01 L10.01 7.20 L13.99 7.20 L16.80 10.01Z M14.40 12.99 L12.99 14.40 L11.01 14.40 L9.60 12.99 L9.60 11.01 L11.01 9.60 L12.99 9.60 L14.40 11.01Z" fill-rule="evenodd"/><path d="M11 2 H13 V22 H11Z M2 11 H22 V13 H2Z"/>',
  cliff: '<path d="M2 21 V14 H6 V10 H10 V5 H14 V9 H18 V14 H22 V21Z"/>',
  swamp: '<path d="M11 21 V8 H13 V21Z"/><rect x="9.500" y="2.500" width="5" height="9" rx="2.500"/><path d="M4 21 Q5 13 8 11 Q7 16 8 21Z M20 21 Q19 13 16 11 Q17 16 16 21Z"/>',
  bloody: '<path d="M12 2 C12 2 5 10 5 15 A7 7 0 0 0 19 15 C19 10 12 2 12 2Z"/>',
  dark: '<path d="M12 2 a10 10 0 1 0 .01 0Z M12 6 a6 6 0 1 1 -.01 0Z" fill-rule="evenodd"/><circle cx="12" cy="12" r="2.800"/>',
  moonforest: '<path d="M16 3 A9.500 9.500 0 1 0 21 17 A8 8 0 0 1 16 3Z"/>',
  quarry: '<rect x="2" y="3" width="9" height="5"/><rect x="13" y="3" width="9" height="5"/><rect x="2" y="10" width="5" height="5"/><rect x="9" y="10" width="9" height="5"/><rect x="2" y="17" width="9" height="4"/><rect x="13" y="17" width="9" height="4"/>',
  wasteland: '<path d="M11 22 V12 L5 6 V3 H7 V5 L11 9 V2 H13 V11 L17 7 V4 H19 V8 L13 14 V22Z"/>',
  volcano: '<path d="M2 21 L9 8 L11 10 L12 5 L13 10 L15 8 L22 21Z"/><path d="M12 1 C14 3 14 4.500 12.500 5.500 C11 4.500 11 3 12 1Z" />',
  oldgrove: '<path d="M12 2 L18 10 H15 L20 16 H4 L9 10 H6Z"/><rect x="10.500" y="16" width="3" height="6"/>',
  sunkentemple: '<path d="M12 2 L22 8 H2Z"/><rect x="4" y="10" width="3.500" height="8"/><rect x="10.200" y="10" width="3.500" height="8"/><rect x="16.500" y="10" width="3.500" height="8"/><path d="M2 20 Q5 18 8 20 T14 20 T20 20 T24 20 V22 H2Z"/>',
  crypt: '<path d="M5 22 V10 A7 7 0 0 1 19 10 V22Z M11 8 V11 H8 V13 H11 V18 H13 V13 H16 V11 H13 V8Z" fill-rule="evenodd"/>',
  bridge: '<path d="M2 8 H22 V11 H19 V20 H15 V15.500 Q12 11.500 9 15.500 V20 H5 V11 H2Z"/><path d="M4 4 H5.500 V8 H4Z M18.500 4 H20 V8 H18.500Z"/>',
  cathedral: '<path d="M4 22 V10 Q4 4 12 1 Q20 4 20 10 V22Z M12 7 Q9 9 9 12 V22 H15 V12 Q15 9 12 7Z" fill-rule="evenodd"/>',
  sporecave: '<path d="M2 12 C2 6 7 3 12 3 C17 3 22 6 22 12Z"/><path d="M9.500 12 H14.500 V21 H9.500Z"/><circle cx="8" cy="8.500" r="1.200" fill="#000" fill-opacity=".35"/><circle cx="14" cy="7" r="1.600" fill="#000" fill-opacity=".35"/>',
  giantsteps: '<ellipse cx="12" cy="16" rx="5.500" ry="6"/><circle cx="5.500" cy="9" r="2"/><circle cx="9.500" cy="5.500" r="2"/><circle cx="14.500" cy="5" r="2"/><circle cx="18.500" cy="7.500" r="2"/>',
  labyrinth: '<path d="M3 3 H21 V21 H7 V8 H17 V17 H11 V12 H13 V15 H15 V10 H9 V19 H19 V5 H5 V21 H3Z" fill-rule="evenodd"/>',
  ogrecamp: '<path d="M12 3 L22 21 H2Z M12 11 L8.500 21 H15.500Z" fill-rule="evenodd"/><path d="M12 1 V3" stroke-width="2"/>',
  slimepit: '<path d="M3 20 C3 12 6 5 12 5 C18 5 21 12 21 20Z"/><circle cx="9" cy="14" r="1.700" fill="#000" fill-opacity=".45"/><circle cx="15" cy="14" r="1.700" fill="#000" fill-opacity=".45"/>',
};
// 환경 문양 HTML: 색 바탕 + 흰 윤곽 모양(색만으로 구분하지 않도록 모양이 다름)
export function envIcon(D, envId, size = 36) {
  const env = D.environments[envId]; if (!env) return '';
  const col = env.color || '#aaa';
  const img = ENV_IMAGES[envId];
  const inner = img ? `<img src="${img}" width="${size}" height="${size}" alt="">` : `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="${col}" stroke="#120b17" stroke-width="1" stroke-linejoin="round" aria-hidden="true">${ENV_ICONS[envId] || '<circle cx="12" cy="12" r="8"/>'}</svg>`;
  return `<span class="envicon" style="--ec:${col};width:${size + 8}px;height:${size + 8}px" title="${env.name}">${inner}</span>`;
}

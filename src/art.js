// 파츠 그림. 아트가 나오기 전까지 코드로 그린 SVG 실루엣을 쓴다.
// - 파츠 id별 그림은 ART에 모여 있다. 없는 id는 부위(slot)별 기본 그림으로 그린다.
// - 나중에 PNG로 바꾸려면 ART_IMAGES에 { 파츠id: '이미지 경로' }만 넣으면 된다(회전 전 기준 방향으로 그린 그림).
// - 좌표계: 칸 하나 = 100. 팔·다리는 붙는 쪽(어깨·엉덩이)이 위, 끝(손·발)이 아래인 세로 방향이 기준.
//   꺾인 모양 파츠는 root 칸에서 시작해 칸 중심을 따라 이어지는 관절 사슬로 그린다.
import { partShape } from './body.js';

export const ART_IMAGES = {
  // 예: human_arm: 'art/human_arm.png',
};

const INK = 'rgba(0,0,0,.55)';
const SHADE = 'rgba(0,0,0,.18)';
const LIGHT = 'rgba(255,255,255,.28)';
const BODY = 'var(--rc)';
const BONE = '#e9e3cf';

const g = (inner, extra = '') => `<g stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" ${extra}>${inner}</g>`;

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
  const cx = W / 2, t = o.thick ?? 0.42, lw = W * t;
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
  const cx = W / 2, lw = W * (o.thick ?? 0.46);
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
// 갸름하고 퀭한 얼굴: 광대뼈, 꺼진 눈구멍과 작게 빛나는 눈, 콧구멍, 이를 드러낸 입, 목의 잘린 단면
function head(W, H, o = {}) {
  const cx = W / 2, cy = H * 0.5, rx = Math.min(W, H) * 0.27, ry = Math.min(W, H) * 0.36;
  let s = '';
  if (o.ears) s += `<path d="M${cx - rx * 0.8} ${cy - ry * 0.2} L${cx - rx * 1.9} ${cy - ry * 0.9} L${cx - rx * 0.9} ${cy + ry * 0.15}Z" fill="${BODY}"/><path d="M${cx + rx * 0.8} ${cy - ry * 0.2} L${cx + rx * 1.9} ${cy - ry * 0.9} L${cx + rx * 0.9} ${cy + ry * 0.15}Z" fill="${BODY}"/>`;
  const fill = o.skull ? BONE : BODY;
  // 두개골 윤곽: 위가 넓고 턱으로 좁아짐
  s += `<path d="M${cx} ${cy - ry} C ${cx + rx * 1.15} ${cy - ry}, ${cx + rx * 1.1} ${cy + ry * 0.2}, ${cx + rx * 0.62} ${cy + ry * 0.7} L ${cx + rx * 0.3} ${cy + ry} L ${cx - rx * 0.3} ${cy + ry} L ${cx - rx * 0.62} ${cy + ry * 0.7} C ${cx - rx * 1.1} ${cy + ry * 0.2}, ${cx - rx * 1.15} ${cy - ry}, ${cx} ${cy - ry} Z" fill="${fill}"/>`;
  if (!o.skull) s += `<path d="M${cx - rx * 0.85} ${cy + ry * 0.05} q ${rx * 0.3} ${ry * 0.3} ${rx * 0.45} ${ry * 0.2} M${cx + rx * 0.85} ${cy + ry * 0.05} q ${-rx * 0.3} ${ry * 0.3} ${-rx * 0.45} ${ry * 0.2}" fill="none" stroke="${SHADE}" stroke-width="4"/>`; // 광대 그늘
  const ey = cy - ry * 0.12, ex = rx * 0.42;
  if (o.eyes === 'many') s += [[-0.55, -0.35], [0.55, -0.35], [-0.22, -0.12], [0.22, -0.12], [-0.7, 0], [0.7, 0], [0, -0.45]].map(([a, b]) => `<circle cx="${cx + a * rx}" cy="${cy + b * ry}" r="${rx * 0.11}" fill="#0a0a0a"/><circle cx="${cx + a * rx}" cy="${cy + b * ry}" r="${rx * 0.04}" fill="#d02030" stroke="none"/>`).join('');
  else {
    const glow = o.eyeColor ?? (o.skull ? '#7fd0ff' : '#c8b878');
    s += [-1, 1].map((sg) => `<ellipse cx="${cx + sg * ex}" cy="${ey}" rx="${rx * 0.26}" ry="${ry * 0.15}" fill="#0c0808"/><circle cx="${cx + sg * ex}" cy="${ey + 1}" r="${rx * 0.07}" fill="${glow}" stroke="none"/>`).join('');
  }
  if (o.brow) s += `<path d="M${cx - rx * 0.85} ${ey - ry * 0.22} L${cx - rx * 0.1} ${ey - ry * 0.08} M${cx + rx * 0.85} ${ey - ry * 0.22} L${cx + rx * 0.1} ${ey - ry * 0.08}" stroke-width="8"/>`;
  s += `<path d="M${cx - 4} ${cy + ry * 0.15} l4 ${ry * 0.18} l4 ${-ry * 0.18}" fill="#0c0808" stroke="none"/>`; // 콧구멍
  // 입: 이가 드러난 일자 입(grin이면 귀까지 찢어짐)
  const mw = rx * (o.grin ? 0.95 : 0.55), my = cy + ry * 0.55;
  s += `<path d="M${cx - mw} ${my} Q ${cx} ${my + (o.grin ? 12 : 4)} ${cx + mw} ${my}" fill="#140a0a" stroke-width="3"/>`;
  const nT = o.grin ? 7 : 4;
  s += Array.from({ length: nT }, (_, i) => { const x = cx - mw * 0.8 + (mw * 1.6 * i) / (nT - 1); return `<line x1="${x}" y1="${my - 1}" x2="${x}" y2="${my + 5}" stroke="${BONE}" stroke-width="3"/>`; }).join('');
  if (o.tusks) s += `<path d="M${cx - rx * 0.45} ${my + 2} l-2 -24 l10 22z M${cx + rx * 0.35} ${my + 2} l2 -24 l8 22z" fill="${BONE}"/>`;
  if (o.fangs) s += `<path d="M${cx - rx * 0.25} ${my} l3 16 l4 -16z M${cx + rx * 0.18} ${my} l3 16 l4 -16z" fill="${BONE}"/>`;
  if (o.crown) s += `<path d="M${cx - rx * 0.9} ${cy - ry * 0.72} l2 -26 l${rx * 0.3} 18 l${rx * 0.3} -28 l${rx * 0.3} 28 l${rx * 0.3} -18 l${rx * 0.3} 26z" fill="#6a5520"/><path d="M${cx - rx * 0.9} ${cy - ry * 0.72} h${rx * 1.8}" stroke="${GORE}" stroke-width="4"/>`;
  if (!o.skull) s += stitches(cx - rx * 0.6, cy - ry * 0.75, cx + rx * 0.2, cy - ry * 0.45, 3); // 이마 봉합
  s += `<rect x="${cx - rx * 0.3}" y="${cy + ry}" width="${rx * 0.6}" height="${H - (cy + ry) - 6}" fill="${fill}"/>` + stump(cx, H - 10, rx * 0.6);
  return g(s);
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
  const sh = W * (o.bulk ? 0.48 : 0.44), wa = W * (o.bulk ? 0.36 : 0.28);
  s += `<path d="M${cx - sh} 26 Q ${cx - sh * 0.4} 10 ${cx} 14 Q ${cx + sh * 0.4} 10 ${cx + sh} 26 L ${cx + sh * 0.92} ${H * 0.42} Q ${cx + wa * 1.15} ${H * 0.7} ${cx + wa} ${H - 18} L ${cx - wa} ${H - 18} Q ${cx - wa * 1.15} ${H * 0.7} ${cx - sh * 0.92} ${H * 0.42} Z" fill="${BODY}"/>`;
  // 피부 아래 갈비뼈 결
  for (let i = 0; i < 4; i++) { const y = H * (0.3 + i * 0.08), w = sh * (0.75 - i * 0.06); s += `<path d="M${cx - 10} ${y} q ${-w * 0.6} -4 ${-w} ${H * 0.05} M${cx + 10} ${y} q ${w * 0.6} -4 ${w} ${H * 0.05}" fill="none" stroke="${SHADE}" stroke-width="4"/>`; }
  // 어깨 단면
  s += `<ellipse cx="${cx - sh + 10}" cy="30" rx="12" ry="16" fill="${WOUND}"/><ellipse cx="${cx + sh - 10}" cy="30" rx="12" ry="16" fill="${WOUND}"/>`;
  // Y자 부검 봉합
  s += stitches(cx - sh * 0.7, 34, cx, H * 0.36, 4) + stitches(cx + sh * 0.7, 34, cx, H * 0.36, 4) + stitches(cx, H * 0.36, cx, H - 30, 5);
  if (o.scars) s += `<path d="M${cx - sh * 0.7} ${H * 0.55} l${sh * 0.5} ${H * 0.12} M${cx + sh * 0.2} ${H * 0.7} l${sh * 0.4} -${H * 0.1}" stroke="${GORE}" stroke-width="6"/>`;
  s += `<ellipse cx="${cx}" cy="${H - 18}" rx="${wa}" ry="9" fill="${WOUND}"/>`; // 허리 단면
  return g(s);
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
  const d = 'M' + pts.map((p) => p.join(' ')).join(' L');
  const wid = o.width ?? 34;
  let s = `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${wid + 8}"/><path d="${d}" fill="none" stroke="${BODY}" stroke-width="${wid}"/>`;
  s += `<path d="${d}" fill="none" stroke="${LIGHT}" stroke-width="${wid * 0.25}" transform="translate(-6 -6)"/>`;
  for (const [x, y] of pts.slice(1, -1)) s += `<circle cx="${x}" cy="${y}" r="${wid * 0.58}" fill="${BODY}"/><circle cx="${x}" cy="${y}" r="${wid * 0.3}" fill="${BONE}" stroke="none" opacity=".8"/>`; // 드러난 관절
  // 마디 사이 껍질 띠
  for (let i = 0; i + 1 < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1]; for (const t of [0.35, 0.65]) { const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, nx = -(by - ay), ny = bx - ax, l = Math.hypot(nx, ny) || 1; s += `<line x1="${x - (nx / l) * wid * 0.45}" y1="${y - (ny / l) * wid * 0.45}" x2="${x + (nx / l) * wid * 0.45}" y2="${y + (ny / l) * wid * 0.45}" stroke="${SHADE}" stroke-width="4"/>`; } }
  s += `<circle cx="${pts[0][0]}" cy="${pts[0][1]}" r="${wid * 0.5}" fill="${WOUND}"/>`; // 붙는 쪽 단면
  const [ex, ey] = pts.at(-1), [px, py] = pts.at(-2) ?? [ex, ey - 1];
  const ang = (Math.atan2(ey - py, ex - px) * 180) / Math.PI;
  s += o.blade
    ? `<path d="M0 -14 C 30 -40, 70 -30, 62 10 C 50 -8, 26 -6, 0 14 Z" fill="#dfe6c8" transform="translate(${ex} ${ey}) rotate(${ang})"/>`
    : `<path d="M-4 -10 L 44 0 L -4 10 Z" fill="#1a1414" transform="translate(${ex} ${ey}) rotate(${ang})"/>`;
  return g(s);
}

// 파츠 id → 그리기 함수 (W, H는 회전 전 기준 크기, 칸당 100)
export const ART = {
  human_head: (W, H) => head(W, H),
  human_arm: (W, H) => arm(W, H),
  human_torso: (W, H) => torso(W, H),
  human_leg: (W, H) => leg(W, H),
  human_heart: (W, H) => heart(W, H),
  human_brain: (W, H) => brain(W, H),
  goblin_hand: (W, H) => clawHand(W, H),
  goblin_head: (W, H) => head(W, H, { ears: true, eyeColor: '#e8d33a', grin: true }),
  goblin_eye: (W, H) => eye(W, H),
  goblin_leg: (W, H) => leg(W, H, { thick: 0.34, footLen: 32 }),
  goblin_heart: (W, H) => heart(W, H, '#6aa84f'),
  goblin_crown: (W, H) => head(W, H, { ears: true, eyeColor: '#e8d33a', grin: true, crown: true }),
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
  mantis_scythe: (W, H, D) => chain(D, 'mantis_scythe', { root: [0, 2], blade: true, width: 32 }),
  mantis_leg: (W, H, D) => chain(D, 'mantis_leg', { width: 26 }),
  spider_leg: (W, H, D) => chain(D, 'spider_leg', { width: 22 }),
  matriarch_leg: (W, H, D) => chain(D, 'matriarch_leg', { width: 28 }),
  spider_head: (W, H) => head(W, H, { eyes: 'many', fangs: true }),
  spider_gland: (W, H) => gland(W, H),
  spider_torso: (W, H) => spiderTorso(W, H),
  harpy_wing: (W, H) => wing(W, H),
  harpy_talon: (W, H, D) => chain(D, 'harpy_talon', { width: 22 }),
  harpy_head: (W, H) => beakHead(W, H),
  harpy_heart: (W, H) => heart(W, H, '#d86fa0'),
  lizard_tail: (W, H, D) => chain(D, 'lizard_tail', { width: 34 }),
  lizard_arm: (W, H) => arm(W, H, { thick: 0.44, claw: true }),
  lizard_head: (W, H) => snoutHead(W, H),
  lizard_heart: (W, H) => heart(W, H, '#2f8f6f'),
  wolf_claw: (W, H) => arm(W, H, { thick: 0.4, claw: true }),
  wolf_leg: (W, H, D) => chain(D, 'wolf_leg', { width: 28 }),
  wolf_head: (W, H) => snoutHead(W, H),
  wolf_heart: (W, H) => heart(W, H, '#7a1f2a'),
  golem_arm: (W, H) => arm(W, H, { thick: 0.62, handR: 40 }),
  golem_torso: (W, H) => torso(W, H, { bulk: true, scars: true }),
  golem_leg: (W, H) => leg(W, H, { thick: 0.7, footLen: 30 }),
  golem_core: (W, H) => gland(W, H),
  manticore_tail: (W, H, D) => chain(D, 'manticore_tail', { width: 30, blade: true }),
  manticore_wing: (W, H) => wing(W, H),
  manticore_head: (W, H) => head(W, H, { ears: true, fangs: true, brow: true }),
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
  imp_head: (W, H) => head(W, H, { ears: true, grin: true }),
  imp_wing: (W, H) => wing(W, H),
  imp_heart: (W, H) => heart(W, H, '#e0602a'),
  imp_ember: (W, H) => gland(W, H),
  dryad_arm: (W, H) => arm(W, H, { thick: 0.34 }),
  dryad_head: (W, H) => head(W, H, { eyeColor: '#d8f070' }),
  dryad_torso: (W, H) => torso(W, H, { scars: true }),
  dryad_leg: (W, H) => leg(W, H, { thick: 0.4 }),
  dryad_seed: (W, H) => gland(W, H),
  naga_tail: (W, H, D) => chain(D, 'naga_tail', { width: 34 }),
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
  ghoul_head: (W, H) => head(W, H, { fangs: true, grin: true }),
  ghoul_torso: (W, H) => torso(W, H, { ribs: true }),
  ghoul_heart: (W, H) => heart(W, H, '#5a6a3a'),
  ghoul_brain: (W, H) => brain(W, H, '#9aa07a'),
  troll_arm: (W, H) => arm(W, H, { thick: 0.6, handR: 38 }),
  troll_leg: (W, H) => leg(W, H, { thick: 0.66, footLen: 30 }),
  troll_head: (W, H) => head(W, H, { tusks: true, brow: true, ears: true }),
  troll_torso: (W, H) => torso(W, H, { bulk: true, scars: true }),
  troll_heart: (W, H) => heart(W, H, '#4a7a3a'),
  troll_brain: (W, H) => brain(W, H, '#8ab07a'),
  gargoyle_wing: (W, H) => wing(W, H),
  gargoyle_arm: (W, H) => arm(W, H, { thick: 0.42, claw: true }),
  gargoyle_head: (W, H) => head(W, H, { ears: true, fangs: true, brow: true }),
  gargoyle_torso: (W, H) => torso(W, H, { bulk: true }),
  gargoyle_core: (W, H) => gland(W, H),
  gargoyle_eye: (W, H) => eye(W, H),
};

// 부위별 기본 그림 (ART에 없는 새 파츠용)
function fallback(D, id, W, H) {
  const d = D.parts[id];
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
// 도트 색 보정: sat 채도(1=원래), bright 밝기 배수, tint 더할 색(차갑고 탁하게)
export const DARK = { sat: 0.7, bright: 0.8, tint: [-6, -4, 2] };
function vectorInner(D, id, W, H) {
  const inner = ART[id] ? ART[id](W, H, D) : fallback(D, id, W, H);
  const slot = D.parts[id].slot;
  return slot === 'head' ? `<g transform="translate(${W * 0.09} ${H * 0.14}) scale(0.82)">${inner}</g>`
    : slot === 'torso' ? `<g transform="translate(${-W * 0.07} ${-H * 0.06}) scale(1.14 1.12)">${inner}</g>` : inner;
}
export async function bakePixelArt(D, raceColor, px = PIXEL_PER_CELL) {
  const jobs = Object.keys(D.parts).filter((id) => !id.startsWith('_') && !ART_IMAGES[id]).map(async (id) => {
    const base = partShape(D, id, 0);
    const W = base.w * 100, H = base.h * 100;
    const pw = Math.round(base.w * px * (1 + 2 * PAD)), ph = Math.round(base.h * px * (1 + 2 * PAD));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}" viewBox="${-W * PAD} ${-H * PAD} ${W * (1 + 2 * PAD)} ${H * (1 + 2 * PAD)}">${vectorInner(D, id, W, H)}</svg>`
      .replaceAll('var(--rc)', raceColor(D.parts[id].race));
    const img = new Image();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph;
    const cx = cv.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, pw, ph);
    const im = cx.getImageData(0, 0, pw, ph), d = im.data;
    const step = 20;
    const solid = new Uint8Array(pw * ph);
    for (let i = 0; i < pw * ph; i++) {
      if (d[i * 4 + 3] < 110) { d[i * 4 + 3] = 0; continue; }
      solid[i] = 1; d[i * 4 + 3] = 255;
    }
    // 어두운 분위기: 채도를 빼고 어둡게, 위는 밝고 아래·오른쪽은 그늘, 가장자리 안쪽 음영, 때와 마른 핏자국
    const G = DARK, hash = (x, y) => { let h = (x * 374761393 + y * 668265263 + id.length * 2246822519) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
      const i = y * pw + x;
      if (!solid[i]) continue;
      let r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
      const l = 0.3 * r + 0.59 * g + 0.11 * b;
      r = l + (r - l) * G.sat; g = l + (g - l) * G.sat; b = l + (b - l) * G.sat; // 채도 낮춤
      let k = G.bright * (1.08 - 0.38 * (y / ph)) * (1.04 - 0.14 * (x / pw)); // 위·왼쪽에서 빛
      const edge = (x > 0 && !solid[i - 1]) || (x < pw - 1 && !solid[i + 1]) || (y > 0 && !solid[i - pw]) || (y < ph - 1 && !solid[i + pw]);
      if (edge) k *= 0.72; // 가장자리 안쪽 음영
      const n = hash(x >> 1, y >> 1); // 2×2 덩어리로 얼룩지게
      if (n < 0.07) k *= 0.85; // 때
      r = r * k + G.tint[0]; g = g * k + G.tint[1]; b = b * k + G.tint[2];
      if (hash(x, y) > 0.994 && !edge) { r = 96; g = 26; b = 22; } // 마른 핏자국(드물게)
      d[i * 4] = Math.max(0, Math.min(255, Math.round(r / step) * step));
      d[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(g / step) * step));
      d[i * 4 + 2] = Math.max(0, Math.min(255, Math.round(b / step) * step));
    }
    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { // 바깥 1픽셀 외곽선
      const i = y * pw + x;
      if (solid[i]) continue;
      if ((x > 0 && solid[i - 1]) || (x < pw - 1 && solid[i + 1]) || (y > 0 && solid[i - pw]) || (y < ph - 1 && solid[i + pw])) {
        d[i * 4] = 10; d[i * 4 + 1] = 8; d[i * 4 + 2] = 10; d[i * 4 + 3] = 255;
      }
    }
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
  const sized = ART_IMAGES[id]
    ? `<image href="${ART_IMAGES[id]}" width="${W}" height="${H}" preserveAspectRatio="none" style="image-rendering:pixelated"/>`
    : PIXEL[id] && D.config.pixelArt !== false
      ? `<image href="${PIXEL[id]}" x="${-W * PAD}" y="${-H * PAD}" width="${W * (1 + 2 * PAD)}" height="${H * (1 + 2 * PAD)}" preserveAspectRatio="none" image-rendering="optimizeSpeed" style="image-rendering:pixelated"/>`
      : vectorInner(D, id, W, H);
  const body = flip ? `<g transform="translate(${W} 0) scale(-1 1)">${sized}</g>` : sized;
  return `<svg class="${cls}" viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="${fit}" aria-hidden="true" style="overflow:visible"><g transform="${tf}">${body}</g></svg>`;
}

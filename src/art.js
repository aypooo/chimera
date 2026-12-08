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

// ---------- 팔 ----------
function arm(W, H, o = {}) {
  const cx = W / 2, t = o.thick ?? 0.42, lw = W * t;
  const end = H - (o.handR ?? 30) - 6;
  const elbow = H * (o.elbowAt ?? 0.48);
  let s = '';
  s += `<rect x="${cx - lw / 2}" y="8" width="${lw}" height="${elbow - 8}" rx="${lw / 2}" fill="${BODY}"/>`;
  s += `<rect x="${cx - lw * 0.42}" y="${elbow - 10}" width="${lw * 0.84}" height="${end - elbow + 10}" rx="${lw * 0.42}" fill="${BODY}"/>`;
  s += `<circle cx="${cx}" cy="${elbow}" r="${lw * 0.36}" fill="${SHADE}" stroke="none"/>`;
  s += `<rect x="${cx - lw * 0.25}" y="16" width="${lw * 0.18}" height="${elbow - 30}" rx="6" fill="${LIGHT}" stroke="none"/>`;
  if (o.bracer) s += `<rect x="${cx - lw * 0.5}" y="${end - 48}" width="${lw}" height="26" rx="6" fill="#6b4a2a"/>` + [0.2, 0.5, 0.8].map((f) => `<path d="M${cx - lw * 0.5 + lw * f - 6} ${end - 48} l6 -14 l6 14z" fill="#ccc"/>`).join('');
  if (o.axe) s += `<path d="M${cx} ${H - 70} C ${cx + 46} ${H - 92}, ${cx + 48} ${H - 12}, ${cx} ${H - 26} Z" fill="#b8bcc4"/><rect x="${cx - 4}" y="${H - 96}" width="8" height="90" fill="#5a3a1e"/>`;
  s += fist(cx, H - (o.handR ?? 30) - 4, o.handR ?? 30, o.claw);
  return g(s);
}
function fist(cx, cy, r, claw) {
  let s = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${BODY}"/>`;
  s += [-0.5, 0, 0.5].map((f) => `<line x1="${cx + f * r}" y1="${cy + r * 0.2}" x2="${cx + f * r}" y2="${cy + r * 0.85}" stroke-width="3"/>`).join('');
  if (claw) s += [-0.6, 0, 0.6].map((f) => `<path d="M${cx + f * r - 6} ${cy + r * 0.8} L${cx + f * r} ${cy + r * 1.35} L${cx + f * r + 6} ${cy + r * 0.8}Z" fill="${BONE}"/>`).join('');
  return s;
}
function clawHand(W, H) {
  const cx = W / 2, cy = H * 0.42, r = W * 0.26;
  let s = `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 1.05}" fill="${BODY}"/>`;
  s += [-0.75, -0.25, 0.25, 0.75].map((f) => `<path d="M${cx + f * r} ${cy + r * 0.6} q ${f * 10} 26 ${f * 6} 40" fill="none" stroke="${INK}" stroke-width="9"/><path d="M${cx + f * r} ${cy + r * 0.6} q ${f * 10} 26 ${f * 6} 40" fill="none" stroke="${BODY}" stroke-width="5"/>`).join('');
  s += `<path d="M${cx - r * 0.4} ${cy - r * 0.2} q ${r * 0.4} -12 ${r * 0.8} 0" fill="none" stroke="${SHADE}"/>`;
  return g(s);
}
function boneLimb(W, H, foot) {
  const cx = W / 2, k = W * 0.17;
  const knob = (y) => `<circle cx="${cx - k * 0.8}" cy="${y}" r="${k}" fill="${BONE}"/><circle cx="${cx + k * 0.8}" cy="${y}" r="${k}" fill="${BONE}"/>`;
  let s = `<rect x="${cx - k * 0.6}" y="18" width="${k * 1.2}" height="${H - 60}" fill="${BONE}"/>`;
  s += knob(22) + knob(H - 44);
  s += foot
    ? `<path d="M${cx - 18} ${H - 30} h46 v14 h-46z" fill="${BONE}"/>`
    : [-1, 0, 1].map((f) => `<line x1="${cx + f * 10}" y1="${H - 34}" x2="${cx + f * 14}" y2="${H - 8}" stroke="${BONE}" stroke-width="6"/>`).join('');
  return g(s);
}

// ---------- 다리 ----------
function leg(W, H, o = {}) {
  const cx = W / 2, lw = W * (o.thick ?? 0.46);
  const knee = H * (o.kneeAt ?? 0.5);
  const footY = H - 26;
  let s = '';
  s += `<path d="M${cx - lw / 2} 10 h${lw} l${-lw * 0.12} ${knee - 10} h${-lw * 0.76} z" fill="${BODY}"/>`;
  s += `<path d="M${cx - lw * 0.38} ${knee - 4} h${lw * 0.76} l${-lw * 0.08} ${footY - knee} h${-lw * 0.6} z" fill="${BODY}"/>`;
  s += `<circle cx="${cx}" cy="${knee}" r="${lw * 0.34}" fill="${SHADE}" stroke="none"/>`;
  s += `<path d="M${cx - lw * 0.32} ${footY - 6} h${lw * 0.6 + (o.footLen ?? 22)} q 10 0 10 12 v6 h${-(lw * 0.6 + (o.footLen ?? 22) + 10)} z" fill="${BODY}"/>`;
  s += `<rect x="${cx - lw * 0.3}" y="18" width="${lw * 0.16}" height="${knee - 34}" rx="5" fill="${LIGHT}" stroke="none"/>`;
  return g(s);
}

// ---------- 머리 ----------
function head(W, H, o = {}) {
  const cx = W / 2, cy = H * 0.54, r = Math.min(W, H) * 0.34;
  let s = '';
  if (o.ears) s += `<path d="M${cx - r * 0.7} ${cy - r * 0.2} L${cx - r * 1.45} ${cy - r * 0.75} L${cx - r * 0.85} ${cy + r * 0.25}Z" fill="${BODY}"/><path d="M${cx + r * 0.7} ${cy - r * 0.2} L${cx + r * 1.45} ${cy - r * 0.75} L${cx + r * 0.85} ${cy + r * 0.25}Z" fill="${BODY}"/>`;
  s += o.skull
    ? `<path d="M${cx - r} ${cy} a${r} ${r} 0 1 1 ${2 * r} 0 v${r * 0.35} h${-r * 0.35} v${r * 0.4} h${-r * 1.3} v${-r * 0.4} h${-r * 0.35} z" fill="${BONE}"/>`
    : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${BODY}"/>`;
  const ey = cy - r * 0.12, ex = r * 0.4;
  if (o.eyes === 'many') s += [[-0.5, -0.3], [0.5, -0.3], [-0.22, -0.05], [0.22, -0.05], [-0.62, 0.05], [0.62, 0.05]].map(([a, b]) => `<circle cx="${cx + a * r}" cy="${cy + b * r}" r="${r * 0.1}" fill="#c0283a" stroke="none"/>`).join('');
  else if (o.skull) s += `<circle cx="${cx - ex}" cy="${ey}" r="${r * 0.22}" fill="#222"/><circle cx="${cx + ex}" cy="${ey}" r="${r * 0.22}" fill="#222"/><path d="M${cx} ${cy + r * 0.1} l-6 14 h12z" fill="#222"/>`;
  else s += `<circle cx="${cx - ex}" cy="${ey}" r="${r * 0.12}" fill="${o.eyeColor ?? '#222'}" stroke="none"/><circle cx="${cx + ex}" cy="${ey}" r="${r * 0.12}" fill="${o.eyeColor ?? '#222'}" stroke="none"/>`;
  if (o.brow) s += `<path d="M${cx - r * 0.7} ${ey - r * 0.3} L${cx - r * 0.1} ${ey - r * 0.12} M${cx + r * 0.7} ${ey - r * 0.3} L${cx + r * 0.1} ${ey - r * 0.12}" stroke-width="6"/>`;
  if (o.tusks) s += `<path d="M${cx - r * 0.42} ${cy + r * 0.45} l4 -22 l8 22z M${cx + r * 0.3} ${cy + r * 0.45} l4 -22 l8 22z" fill="${BONE}"/>`;
  if (o.fangs) s += `<path d="M${cx - r * 0.25} ${cy + r * 0.5} q -4 22 8 26 M${cx + r * 0.25} ${cy + r * 0.5} q 4 22 -8 26" fill="none" stroke-width="6"/>`;
  if (!o.skull && !o.fangs && o.eyes !== 'many') s += `<path d="M${cx - r * 0.3} ${cy + r * 0.45} q ${r * 0.3} ${o.grin ? 10 : 4} ${r * 0.6} 0" fill="none"/>`;
  if (o.crown) s += `<path d="M${cx - r * 0.8} ${cy - r * 0.75} l0 -26 l${r * 0.4} 16 l${r * 0.4} -24 l${r * 0.4} 24 l${r * 0.4} -16 l0 26z" fill="#e2b33c"/>`;
  return g(s);
}

// ---------- 몸통 ----------
function torso(W, H, o = {}) {
  const cx = W / 2;
  let s = '';
  if (o.ribs) {
    s += `<rect x="${cx - 8}" y="12" width="16" height="${H - 24}" rx="6" fill="${BONE}"/>`;
    for (let i = 0; i < 6; i++) {
      const y = 40 + i * ((H - 90) / 5), w = W * (0.42 - i * 0.03);
      s += `<path d="M${cx - 6} ${y} C ${cx - w} ${y - 10}, ${cx - w} ${y + 26}, ${cx - 10} ${y + 24}" fill="none" stroke="${BONE}" stroke-width="9"/>`;
      s += `<path d="M${cx + 6} ${y} C ${cx + w} ${y - 10}, ${cx + w} ${y + 26}, ${cx + 10} ${y + 24}" fill="none" stroke="${BONE}" stroke-width="9"/>`;
    }
    s += `<path d="M${cx - W * 0.3} ${H - 30} q ${W * 0.3} -28 ${W * 0.6} 0" fill="none" stroke="${BONE}" stroke-width="10"/>`;
    return g(s);
  }
  const sh = W * (o.bulk ? 0.47 : 0.43), wa = W * (o.bulk ? 0.38 : 0.3);
  s += `<path d="M${cx - sh} 24 Q ${cx} 4 ${cx + sh} 24 L ${cx + wa} ${H - 20} Q ${cx} ${H - 6} ${cx - wa} ${H - 20} Z" fill="${BODY}"/>`;
  s += `<path d="M${cx - sh * 0.75} ${H * 0.3} q ${sh * 0.375} ${H * 0.08} ${sh * 0.75} 0 q ${sh * 0.375} ${H * 0.08} ${sh * 0.75} 0" fill="none" stroke="${SHADE}" stroke-width="5"/>`;
  s += `<line x1="${cx}" y1="${H * 0.36}" x2="${cx}" y2="${H * 0.82}" stroke="${SHADE}" stroke-width="4"/>`;
  for (let i = 0; i < 3; i++) s += `<line x1="${cx - wa * 0.6}" y1="${H * (0.48 + i * 0.11)}" x2="${cx + wa * 0.6}" y2="${H * (0.48 + i * 0.11)}" stroke="${SHADE}" stroke-width="3"/>`;
  s += `<path d="M${cx - sh * 0.8} 34 q ${sh * 0.3} -12 ${sh * 0.6} -6" fill="none" stroke="${LIGHT}" stroke-width="6"/>`;
  if (o.scars) s += `<path d="M${cx - 30} ${H * 0.4} l60 40 M${cx + 20} ${H * 0.55} l-34 30" stroke="#5a1f1f" stroke-width="5"/>`;
  return g(s);
}

function spiderTorso(W, H) {
  const cx = W / 2;
  let s = `<ellipse cx="${cx}" cy="${H * 0.24}" rx="${W * 0.3}" ry="${H * 0.17}" fill="${BODY}"/>`;
  s += `<ellipse cx="${cx}" cy="${H * 0.64}" rx="${W * 0.42}" ry="${H * 0.31}" fill="${BODY}"/>`;
  s += `<path d="M${cx - 18} ${H * 0.5} h36 l-8 22 h-20z M${cx - 14} ${H * 0.66} h28 l-6 18 h-16z" fill="#c0283a" stroke="none" opacity=".85"/>`;
  s += `<path d="M${cx - W * 0.3} ${H * 0.58} q ${W * 0.3} 20 ${W * 0.6} 0 M${cx - W * 0.33} ${H * 0.74} q ${W * 0.33} 20 ${W * 0.66} 0" fill="none" stroke="${SHADE}" stroke-width="5"/>`;
  s += `<ellipse cx="${cx - W * 0.12}" cy="${H * 0.18}" rx="${W * 0.08}" ry="${H * 0.04}" fill="${LIGHT}" stroke="none"/>`;
  return g(s);
}

// ---------- 날개 ----------
// 기준 모양 XXX / XX. , 뿌리(어깨)는 왼쪽 위 칸. 위쪽 뼈대에서 깃털이 아래로 늘어진다.
function wing(W, H) {
  let s = `<path d="M8 40 Q ${W * 0.5} 6 ${W - 12} 34" fill="none" stroke="${INK}" stroke-width="22"/><path d="M8 40 Q ${W * 0.5} 6 ${W - 12} 34" fill="none" stroke="${BODY}" stroke-width="14"/>`;
  const fx = [30, 80, 130, 175, 220, 262];
  fx.forEach((x, i) => {
    const len = i < 4 ? H - 40 - i * 4 : 70 - (i - 4) * 14;
    s += `<path d="M${x} 34 q 14 ${len * 0.5} ${-4} ${len}" fill="none" stroke="${INK}" stroke-width="26"/><path d="M${x} 34 q 14 ${len * 0.5} ${-4} ${len}" fill="none" stroke="${BODY}" stroke-width="18"/><path d="M${x + 2} 40 q 10 ${len * 0.45} -2 ${len - 10}" fill="none" stroke="${SHADE}" stroke-width="3"/>`;
  });
  s += `<circle cx="14" cy="40" r="14" fill="${BODY}"/>`;
  return g(s);
}
function beakHead(W, H) {
  const cx = W / 2, cy = H * 0.54, r = Math.min(W, H) * 0.32;
  let s = `<path d="M${cx - r * 0.6} ${cy - r * 0.8} l-10 -22 l16 12 l6 -20 l8 22z" fill="${BODY}"/>`;
  s += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${BODY}"/>`;
  s += `<path d="M${cx - 8} ${cy + 2} L${cx + r + 14} ${cy + 10} L${cx - 4} ${cy + 18} Z" fill="#e2b33c"/>`;
  s += `<circle cx="${cx - r * 0.3}" cy="${cy - r * 0.25}" r="${r * 0.13}" fill="#222" stroke="none"/>`;
  return g(s);
}
function snoutHead(W, H) {
  const cx = W / 2, cy = H * 0.55, r = Math.min(W, H) * 0.3;
  let s = `<path d="M${cx - r} ${cy - r * 0.6} Q ${cx} ${cy - r * 1.3} ${cx + r} ${cy - r * 0.4} L ${cx + r * 1.5} ${cy + r * 0.1} Q ${cx + r * 1.2} ${cy + r * 0.7} ${cx} ${cy + r * 0.7} Q ${cx - r * 1.1} ${cy + r * 0.6} ${cx - r} ${cy - r * 0.6} Z" fill="${BODY}"/>`;
  s += `<circle cx="${cx + r * 0.15}" cy="${cy - r * 0.35}" r="${r * 0.14}" fill="#e8d33a"/><path d="M${cx + r * 0.15} ${cy - r * 0.48} v${r * 0.26}" stroke="#111" stroke-width="3"/>`;
  s += `<path d="M${cx - r * 0.2} ${cy + r * 0.35} L ${cx + r * 1.3} ${cy + r * 0.15}" fill="none" stroke-width="3"/>`;
  s += [0, 1, 2].map((i) => `<path d="M${cx - r * 0.7 + i * 12} ${cy - r * 0.1} l6 -6 l6 6" fill="none" stroke="${SHADE}" stroke-width="3"/>`).join('');
  return g(s);
}

// ---------- 장기 ----------
function heart(W, H, tint) {
  const cx = W / 2, cy = H / 2;
  return g(`<path d="M${cx} ${cy + 30} C ${cx - 50} ${cy}, ${cx - 30} ${cy - 40}, ${cx} ${cy - 16} C ${cx + 30} ${cy - 40}, ${cx + 50} ${cy}, ${cx} ${cy + 30} Z" fill="${tint ?? '#c2304a'}"/><path d="M${cx - 18} ${cy - 18} q -10 8 -6 18" fill="none" stroke="${LIGHT}" stroke-width="5"/>`);
}
function brain(W, H, tint) {
  const cx = W / 2, cy = H / 2;
  return g(`<ellipse cx="${cx}" cy="${cy}" rx="34" ry="26" fill="${tint ?? '#e7a1b0'}"/><path d="M${cx} ${cy - 24} v48 M${cx - 22} ${cy - 10} q 8 6 0 14 M${cx + 22} ${cy - 10} q -8 6 0 14 M${cx - 12} ${cy + 12} q 6 -6 12 0" fill="none" stroke-width="3"/>`);
}
function eye(W, H) {
  const cx = W / 2, cy = H / 2;
  return g(`<ellipse cx="${cx}" cy="${cy}" rx="34" ry="24" fill="#f3ecd6"/><circle cx="${cx}" cy="${cy}" r="13" fill="#d9a441"/><circle cx="${cx}" cy="${cy}" r="6" fill="#111"/>`);
}
function marrow(W, H) {
  const cx = W / 2, cy = H / 2;
  return g(`<rect x="${cx - 26}" y="${cy - 9}" width="52" height="18" fill="${BONE}"/><circle cx="${cx - 28}" cy="${cy - 9}" r="10" fill="${BONE}"/><circle cx="${cx - 28}" cy="${cy + 9}" r="10" fill="${BONE}"/><circle cx="${cx + 28}" cy="${cy - 9}" r="10" fill="${BONE}"/><circle cx="${cx + 28}" cy="${cy + 9}" r="10" fill="${BONE}"/><rect x="${cx - 16}" y="${cy - 4}" width="32" height="8" fill="#b0303e" stroke="none"/>`);
}
function gland(W, H) {
  const cx = W / 2, cy = H / 2;
  return g(`<path d="M${cx} ${cy - 34} C ${cx + 30} ${cy}, ${cx + 26} ${cy + 30}, ${cx} ${cy + 30} C ${cx - 26} ${cy + 30}, ${cx - 30} ${cy}, ${cx} ${cy - 34} Z" fill="#7fbf3f"/><circle cx="${cx - 8}" cy="${cy + 8}" r="6" fill="${LIGHT}" stroke="none"/>`);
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
  for (const [x, y] of pts.slice(1, -1)) s += `<circle cx="${x}" cy="${y}" r="${wid * 0.62}" fill="${BODY}"/><circle cx="${x}" cy="${y}" r="${wid * 0.28}" fill="${SHADE}" stroke="none"/>`;
  const [ex, ey] = pts.at(-1), [px, py] = pts.at(-2) ?? [ex, ey - 1];
  const ang = (Math.atan2(ey - py, ex - px) * 180) / Math.PI;
  s += o.blade
    ? `<path d="M0 -14 C 30 -40, 70 -30, 62 10 C 50 -8, 26 -6, 0 14 Z" fill="#dfe6c8" transform="translate(${ex} ${ey}) rotate(${ang})"/>`
    : `<path d="M-4 -12 L 40 0 L -4 12 Z" fill="${BODY}" transform="translate(${ex} ${ey}) rotate(${ang})"/>`;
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
  wolf_head: (W, H) => snoutHead(W, H) + head(W, H, { ears: true, fangs: true }).replace(/<circle[^>]*\/>/, ''),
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
  return slot === 'head' ? `<g transform="translate(${W * 0.17} ${H * 0.28}) scale(0.66)">${inner}</g>`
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

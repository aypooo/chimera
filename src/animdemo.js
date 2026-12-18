// 전투 연출 시범 페이지(게임 본체와 별개). 게임의 파츠 그림·배치·스킬 데이터를 그대로 불러와
// 파츠를 노드처럼 따로 움직인다: 파츠마다 연결점을 회전축으로 삼고, 종류별 프리셋(휘두르기·내려찍기·박치기·주문·강화)과
// 피격(몸 흔들림·번쩍임·몸통에서 먼 파츠일수록 늦게 흔들리는 스프링)을 코드로 만든다. 고닷으로 옮길 때 같은 구조로 쓸 수 있다.
import { loadData } from './data.js';
import { createBody, partShape, mainTorso } from './body.js';
import { artSvg, bakePixelArt } from './art.js';

const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const E = { lin: (u) => u, out: (u) => 1 - (1 - u) ** 3, in: (u) => u * u, io: (u) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2), back: (u) => 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2 };
// 키프레임 [[시각0~1, 값, 이징]] 사이를 보간
function track(keys) {
  return (u) => {
    if (u <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (u <= keys[i][0]) { const [t0, v0] = keys[i - 1], [t1, v1, ez] = keys[i]; return v0 + (v1 - v0) * (E[ez || 'lin']((u - t0) / (t1 - t0 || 1))); }
    }
    return keys.at(-1)[1];
  };
}

const S = { T: 0, speed: 1, fps: 12, snap: true, auto: true, events: [], bodies: [], cell: 28, last: 0, shown: -1 };
const KIND_NAME = { flap: '날갯짓 돌풍', whip: '꼬리치기', swing: '휘두르기', stomp: '내려찍기', bite: '박치기·물기', cast: '주문', buff: '강화', bump: '몸통 박치기' };

// 키메라 두 마리: 몸통에 팔·다리·머리·날개·꼬리를 여러 개씩 단 배치(게임 신체 그리드와 같은 [파츠, x, y, 회전])
const LAYOUT_A = [['human_torso', 0, 0, 0], ['orc_head', 0, -2, 0], ['manticore_wing', -3, -1, 0], ['manticore_wing', 2, -1, 4],
  ['orc_arm', -3, 1, 1], ['lizard_arm', -2, 2, 1], ['manticore_arm', 2, 1, 3], ['scorpion_arm', 2, 2, 3],
  ['orc_leg', 0, 3, 0], ['manticore_leg', 1, 3, 0], ['kraken_leg', -1, 3, 0], ['lizard_tail', 2, 3, 0]];
const LAYOUT_B = [['bone_ribcage', 0, 0, 0], ['skull_head', 0, -2, 0], ['imp_wing', -2, -1, 0], ['imp_wing', 2, -1, 4],
  ['bone_arm', -3, 1, 1], ['dryad_arm', -3, 2, 1], ['bone_arm', 2, 1, 3], ['ifrit_arm', 2, 2, 3],
  ['bone_leg', 0, 3, 0], ['bone_leg', 1, 3, 0], ['ghoul_leg', -1, 3, 0], ['scorpion_sp', 2, 3, 0]];

function pickKind(D, p) {
  const d = D.parts[p.id], slot = d.slot, ty = d.skill?.type;
  if (ty === 'magic') return 'cast';
  if (ty === 'buff') return 'buff';
  return { arm: 'swing', leg: 'stomp', head: 'bite', torso: 'bump', wing: 'flap', tail: 'whip' }[slot] || 'buff';
}

function buildBody(D, side, layout) {
  const mapped = layout.map(([id, x, y, rot]) => ({ id, x, y, rot, organs: [] }));
  const D2 = { ...D, body: { ...D.body, startingParts: mapped } };
  const body = createBody(D2);
  const tor = mainTorso(D2, body);
  const tcells = new Set(partShapeAbs(D, tor).map(([x, y]) => `${x},${y}`));
  const items = body.parts.map((p) => ({ p, cells: partShapeAbs(D, p) }));
  const xs = items.flatMap((i) => i.cells.map((c) => c[0])), ys = items.flatMap((i) => i.cells.map((c) => c[1]));
  const minx = Math.min(...xs), miny = Math.min(...ys), maxx = Math.max(...xs), maxy = Math.max(...ys);
  const C = S.cell;
  const box = document.createElement('div');
  box.className = 'bodybox';
  box.style.width = (maxx - minx + 1) * C + 'px'; box.style.height = (maxy - miny + 1) * C + 'px';
  const inner = document.createElement('div'); inner.className = 'bodyin'; box.append(inner);
  const tmx0 = [...tcells].reduce((a, k) => a + +k.split(',')[0] + 0.5, 0) / tcells.size, tmy0 = [...tcells].reduce((a, k) => a + +k.split(',')[1] + 0.5, 0) / tcells.size;
  const tcx = [...tcells].map((k) => +k.split(',')[0]), tcy = [...tcells].map((k) => +k.split(',')[1]);
  const tmx = (Math.min(...tcx) + Math.max(...tcx) + 1) / 2, tmy = (Math.min(...tcy) + Math.max(...tcy) + 1) / 2;
  const B = { side, D, body, box, inner, parts: [], clips: [], hp: 100, maxhp: 100 };
  for (const { p, cells } of items) {
    const sh = partShape(D, p.id, p.rot & 7);
    const el = document.createElement('div'); el.className = 'part'; el.dataset.slot = D.parts[p.id].slot;
    const px = (Math.min(...cells.map((c) => c[0])) - minx) * C, py = (Math.min(...cells.map((c) => c[1])) - miny) * C;
    el.style.cssText = `left:${px}px;top:${py}px;width:${sh.w * C}px;height:${sh.h * C}px`;
    el.innerHTML = artSvg(D, p.id, p.rot & 7, 'pa', 'none');
    // 회전축: 이 파츠 칸과 몸통 칸이 맞닿는 변의 가운데(없으면 위쪽 가운데)
    let pivot = [sh.w * C / 2, 0], dist = 0, found = false;
    outer: for (const [cx, cy] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (tcells.has(`${cx + dx},${cy + dy}`) && p !== tor) { found = true; pivot = [(cx + (dx > 0 ? 1 : dx < 0 ? 0 : 0.5) - Math.min(...cells.map((c) => c[0]))) * C, (cy + (dy > 0 ? 1 : dy < 0 ? 0 : 0.5) - Math.min(...cells.map((c) => c[1]))) * C]; break outer; }
    }
    if (!found) { // 몸통에 직접 닿지 않으면(꼬리 등) 몸통 중심에 가장 가까운 칸의 그쪽 변을 축으로
      let bc = cells[0], bd = 1e9; for (const c of cells) { const d = Math.hypot(c[0] + 0.5 - tmx0, c[1] + 0.5 - tmy0); if (d < bd) { bd = d; bc = c; } }
      const ddx = tmx0 - (bc[0] + 0.5), ddy = tmy0 - (bc[1] + 0.5), ax = Math.abs(ddx) > Math.abs(ddy);
      pivot = [(bc[0] + (ax ? (ddx > 0 ? 1 : 0) : 0.5) - Math.min(...cells.map((c) => c[0]))) * C, (bc[1] + (ax ? 0.5 : (ddy > 0 ? 1 : 0)) - Math.min(...cells.map((c) => c[1]))) * C];
    }
    const center = [cells.reduce((a, c) => a + c[0] + 0.5, 0) / cells.length, cells.reduce((a, c) => a + c[1] + 0.5, 0) / cells.length];
    dist = Math.hypot(center[0] - tmx, center[1] - tmy);
    el.style.transformOrigin = `${pivot[0]}px ${pivot[1]}px`;
    inner.append(el);
    const part = { p, el, pivot, dist, center: [(center[0] - minx) * C, (center[1] - miny) * C], right: center[0] > tmx, slot: D.parts[p.id].slot, clips: [], sp: { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }, rest: 0, off: 0, kind: pickKind(D, p), skill: D.parts[p.id].skill };
    el.addEventListener('pointerdown', () => fire(B, part));
    B.parts.push(part);
  }
  // 기본 자세: 팔은 줄마다 더 많이 벌려 부채꼴로, 다리는 바깥쪽일수록 더 벌리고, 날개는 위로 들고, 머리는 살짝 기울인다(10° 단위)
  const topRow = Math.min(...[...tcells].map((k) => +k.split(',')[1]));
  for (const q of B.parts) {
    const sg = q.right ? 1 : -1, row = Math.round((q.center[1] / C + miny) - topRow - 0.5);
    q.rest = q.slot === 'arm' ? (10 + 20 * clamp(row, 0, 3)) * sg : q.slot === 'leg' ? -10 * Math.round((q.center[0] / C + minx) - tmx0) : q.slot === 'wing' ? -20 * sg : q.slot === 'head' ? 0 : 0;
    q.ph = Math.random() * 6;
  }
  B.tor = B.parts.find((x) => x.p === tor);
  return B;
}
function partShapeAbs(D, p) { return partShape(D, p.id, p.rot & 7).cells.map(([dx, dy]) => [p.x + dx, p.y + dy]); }

// ── 재생 ──
const at = (t, fn) => S.events.push({ t: S.T + t, fn });
const clip = (list, dur, fn, delay = 0) => list.push({ t0: S.T + delay, dur, fn });

function fire(B, part) {
  if (part.busy || part.kind === 'none') return;
  const foe = S.bodies.find((b) => b !== B), D = B.D, k = part.kind, dir = 1;
  part.busy = true; at(1.2, () => { part.busy = false; });
  const s = part.right ? 1 : -1, glowC = part.skill?.type === 'magic' ? '#b070ff' : '#ffd070';
  const dmg = Math.round((part.skill?.power || 0.6) * 20 + 4);
  const label = part.skill?.name || KIND_NAME[k];
  note(`${B.side === 'L' ? '내' : '적'} ${D.parts[part.p.id].name} · ${label} → ${KIND_NAME[k]}`);
  if (k === 'swing') {
    const rot = B.v34 ? track([[0, 0], [0.26, 50, 'out'], [0.38, -105, 'in'], [0.52, -95, 'out'], [1, 0, 'io']]) : track([[0, 0], [0.26, -100 * s, 'out'], [0.38, 35 * s, 'in'], [0.52, 28 * s, 'out'], [1, 0, 'io']]);
    clip(part.clips, 0.9, (u) => ({ rot: rot(u), sx: 1 + 0.06 * Math.sin(u * 3.1) }));
    const lunge = track([[0, 0], [0.26, -8, 'out'], [0.38, 46, 'in'], [0.55, 40], [1, 0, 'io']]);
    clip(B.clips, 0.9, (u) => ({ dx: lunge(u) }));
    at(0.9 * 0.38, () => impact(B, foe, dmg, part, 0.9, { rotKick: true }));
  } else if (k === 'stomp') {
    const lift = track([[0, 0], [0.3, -16, 'out'], [0.42, 6, 'in'], [0.55, 2], [1, 0, 'io']]);
    const rot = B.v34 ? track([[0, 0], [0.3, -45, 'out'], [0.42, 6, 'in'], [1, 0, 'io']]) : track([[0, 0], [0.3, -30 * s, 'out'], [0.42, 14 * s, 'in'], [1, 0, 'io']]);
    clip(part.clips, 0.9, (u) => ({ dy: lift(u), rot: rot(u), sy: 1 - 0.1 * (u > 0.4 && u < 0.6 ? 1 : 0) }));
    const bob = track([[0, 0], [0.3, -5, 'out'], [0.42, 6, 'in'], [1, 0, 'io']]);
    clip(B.clips, 0.9, (u) => ({ dy: bob(u), dx: 12 * Math.sin(u * 3) }));
    at(0.9 * 0.42, () => { dust(B, part); impact(B, foe, dmg, part, 1.1, { ground: true }); });
  } else if (k === 'bite') {
    const back = track([[0, 0], [0.28, -12, 'out'], [0.4, 30, 'in'], [0.5, 26], [1, 0, 'io']]);
    const sq = track([[0, 1], [0.28, 0.9, 'out'], [0.4, 1.18, 'in'], [0.5, 0.86], [0.62, 1.05], [1, 1, 'io']]);
    const rot = track([[0, 0], [0.28, B.v34 ? -10 : -12 * s, 'out'], [0.4, B.v34 ? 14 : 10 * s, 'in'], [1, 0, 'io']]);
    clip(part.clips, 0.85, (u) => ({ dx: back(u), sx: sq(u), sy: 2 - sq(u), rot: rot(u) }));
    clip(B.clips, 0.85, (u) => ({ dx: back(u) * 0.5 }));
    at(0.85 * 0.4, () => impact(B, foe, dmg, part, 1, {}));
  } else if (k === 'cast') {
    const rise = track([[0, 0], [0.35, -8, 'out'], [0.7, -8], [1, 0, 'io']]);
    clip(part.clips, 1.1, (u) => ({ dy: rise(u), glow: u < 0.65 ? clamp(u / 0.35, 0, 1) : clamp((1 - u) / 0.35, 0, 1), glowC, rot: 6 * s * Math.sin(u * 6) }));
    clip(B.clips, 1.1, (u) => ({ dy: rise(u) * 0.5 }));
    at(0.4, () => orb(B, foe, part, glowC, () => impact(B, foe, dmg, part, 0.9, { magic: glowC })));
  } else if (k === 'flap') {
    const rot = track([[0, 0], [0.22, -55 * s, 'out'], [0.42, 30 * s, 'in'], [0.62, -45 * s, 'out'], [0.82, 20 * s, 'in'], [1, 0, 'io']]);
    clip(part.clips, 1.0, (u) => ({ rot: rot(u), sy: 1 + 0.1 * Math.sin(u * 12) }));
    clip(B.clips, 1.0, (u) => ({ dy: -10 * Math.sin(u * Math.PI) }));
    at(0.35, () => orb(B, foe, part, '#bfe6ff', () => impact(B, foe, Math.round(dmg * 0.8), part, 0.8, { magic: '#bfe6ff' })));
  } else if (k === 'whip') {
    const rot = track([[0, 0], [0.28, 40 * s, 'out'], [0.44, -75 * s, 'in'], [0.6, -60 * s, 'out'], [1, 0, 'io']]);
    clip(part.clips, 0.85, (u) => ({ rot: rot(u) }));
    clip(B.clips, 0.85, (u) => ({ dx: 18 * Math.sin(u * Math.PI) }));
    at(0.85 * 0.44, () => impact(B, foe, dmg, part, 1, { rotKick: true }));
  } else {
    clip(part.clips, 0.7, (u) => ({ sx: 1 + 0.16 * Math.sin(u * Math.PI), sy: 1 + 0.16 * Math.sin(u * Math.PI), glow: Math.sin(u * Math.PI), glowC: '#7dffb0' }));
    clip(B.clips, 0.7, (u) => ({ dy: -4 * Math.sin(u * Math.PI) }));
    ring(B, part, '#7dffb0');
  }
}

function impact(B, foe, dmg, srcPart, power, o) {
  const cand = foe.parts.filter((p) => p.slot !== 'torso' || Math.random() < 0.5);
  const target = cand[(Math.random() * cand.length) | 0] || foe.tor;
  hit(foe, target, dmg, power, o);
}
// 피격: 몸 흔들림·번쩍임·몸통에서 먼 파츠일수록 늦게 흔들리는 스프링, 맞은 파츠는 따로 찌그러짐
function hit(F, target, dmg, power = 1, o = {}) {
  const away = 1; // 피격 쪽 로컬 좌표에서 +x가 앞(적을 향함)이므로 뒤로 밀리면 -x
  clip(F.clips, 0.45, (u) => ({ dx: -16 * power * E.out(1 - u) * (u < 0.15 ? u / 0.15 : 1) + Math.sin(u * 46) * 6 * power * (1 - u) ** 2, dy: Math.cos(u * 38) * 2 * power * (1 - u) }));
  for (const p of F.parts) {
    clip(p.clips, 0.14, (u) => ({ white: 1 - u }));
    const d = p.dist * 0.035;
    at(d, () => { p.sp.vx += -140 * power * (1 + p.dist * 0.15); p.sp.vy += (Math.random() - 0.5) * 60; p.sp.vr += (p.right ? -1 : 1) * 260 * power * (0.4 + p.dist * 0.2); });
  }
  clip(target.clips, 0.35, (u) => ({ sx: 1 - 0.2 * Math.sin(u * Math.PI), sy: 1 + 0.12 * Math.sin(u * Math.PI), white: u < 0.2 ? 1 - u / 0.2 : 0 }));
  spark(F, target, o.magic);
  floatNum(F, target, dmg);
  F.hp = Math.max(0, F.hp - dmg * 0.5); if (F.hp <= 0) at(0.6, () => { F.hp = F.maxhp; });
  updateBars();
}
function breakPart(F, target) {
  if (!target || target.broken) return;
  target.broken = true;
  const vx = -60 - Math.random() * 40, vy = -140;
  clip(target.clips, 1.3, (u) => ({ dx: vx * u, dy: vy * u + 420 * u * u, rot: 360 * u * (target.right ? 1 : -1), op: 1 - clamp((u - 0.55) / 0.45, 0, 1) }));
  at(1.5, () => { target.broken = false; });
  spark(F, target); floatNum(F, target, '파손!');
}

// ── 이펙트(DOM + Web Animations) ──
const stage = () => $('#stage');
function abs(B, part) { const r = part.el.getBoundingClientRect(), s = stage().getBoundingClientRect(); return [r.left - s.left + r.width / 2, r.top - s.top + r.height / 2]; }
function fx(cls, x, y, css = '', html = '') { const e = document.createElement('div'); e.className = 'fx ' + cls; e.style.cssText = `left:${x}px;top:${y}px;${css}`; e.innerHTML = html; stage().append(e); return e; }
function spark(F, part, color) {
  const [x, y] = abs(F, part);
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2, d = 18 + Math.random() * 22, e = fx('spark', x, y, `background:${color || '#fff3b0'}`);
    e.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d - 3}px,${Math.sin(a) * d - 3}px) scale(.2)`, opacity: 0 }], { duration: 320 / S.speed, easing: 'ease-out' }).onfinish = () => e.remove();
  }
  const f = fx('flash', x, y); f.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0.95 }, { transform: 'translate(-50%,-50%) scale(1.7)', opacity: 0 }], { duration: 200 / S.speed }).onfinish = () => f.remove();
}
function floatNum(F, part, v) {
  const [x, y] = abs(F, part), e = fx('num', x, y - 10, '', String(v));
  e.animate([{ transform: 'translate(-50%,0)', opacity: 1 }, { transform: 'translate(-50%,-34px)', opacity: 0 }], { duration: 800 / S.speed, easing: 'ease-out' }).onfinish = () => e.remove();
}
function dust(B, part) {
  const [x, y] = abs(B, part);
  for (let i = 0; i < 6; i++) { const s = i < 3 ? -1 : 1, e = fx('dust', x + s * 6, y + 40); e.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 0.7 }, { transform: `translate(${s * (14 + i * 6)}px,-${6 + i * 2}px) scale(1.4)`, opacity: 0 }], { duration: 480 / S.speed }).onfinish = () => e.remove(); }
}
function ring(B, part, color) {
  const [x, y] = abs(B, part), e = fx('ring', x, y, `border-color:${color}`);
  e.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0.9 }, { transform: 'translate(-50%,-50%) scale(2.2)', opacity: 0 }], { duration: 600 / S.speed }).onfinish = () => e.remove();
}
function orb(B, foe, part, color, done) {
  const [x0, y0] = abs(B, part), [x1, y1] = abs(foe, foe.tor), dur = 0.4 / S.speed, e = fx('orb', x0, y0, `background:${color};box-shadow:0 0 12px ${color}`);
  e.animate([{ transform: 'translate(-50%,-50%) scale(.5)' }, { transform: `translate(${x1 - x0 - 8}px,${y1 - y0 - 8}px) scale(1.2)` }], { duration: dur * 1000, easing: 'ease-in' }).onfinish = () => e.remove();
  at(0.4, done);
}
const note = (t) => { $('#note').textContent = t; };
function updateBars() { for (const B of S.bodies) $(`#hp${B.side}`).style.width = B.hp + '%'; }

// ── 프레임 갱신 ──
function evalClips(list, T) {
  const o = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, white: 0, glow: 0, glowC: '#fff', op: 1 };
  for (let i = list.length - 1; i >= 0; i--) {
    const c = list[i], u = (T - c.t0) / c.dur;
    if (u < 0) continue;
    if (u >= 1) { list.splice(i, 1); continue; }
    const r = c.fn(u);
    for (const k in r) { if (k === 'sx' || k === 'sy' || k === 'op') o[k] *= r[k]; else if (k === 'glowC') o.glowC = r[k]; else if (k === 'white' || k === 'glow') o[k] = Math.max(o[k], r[k]); else o[k] += r[k]; }
  }
  return o;
}
function step(dt) {
  S.T += dt;
  for (let i = S.events.length - 1; i >= 0; i--) if (S.events[i].t <= S.T) { const e = S.events.splice(i, 1)[0]; e.fn(); }
  const show = !S.fps || Math.floor(S.T * S.fps) !== S.shown;
  const stepped = S.fps ? Math.floor(S.T * S.fps) / S.fps : S.T;
  for (const B of S.bodies) {
    for (const p of B.parts) { // 스프링(감쇠 진동)은 항상 실시간으로 적분
      const sp = p.sp, k = 90, c = 9;
      sp.vx += (-k * sp.x - c * sp.vx) * dt; sp.x += sp.vx * dt;
      sp.vy += (-k * sp.y - c * sp.vy) * dt; sp.y += sp.vy * dt;
      sp.vr += (-k * 1.4 * sp.r - c * 0.7 * sp.vr) * dt; sp.r += sp.vr * dt;
    }
    if (!show) continue;
    const bo = evalClips(B.clips, stepped);
    B.inner.style.transform = `translate(${bo.dx.toFixed(1)}px,${bo.dy.toFixed(1)}px) rotate(${(S.snap ? 4 : 4 + Math.sin(S.T * 2) * 0.6) + (bo.rot || 0)}deg)`;
    for (const p of B.parts) {
      const o = evalClips(p.clips, stepped);
      let rot = o.rot + p.sp.r; if (S.snap) rot = Math.round(rot / 10) * 10; rot += p.rest;
      const idle = Math.sin(S.T * 2.2 + p.ph) * 1.2; if (!S.snap) rot += idle * 1.5;
      if (p.slot === 'wing') rot += Math.round(Math.sin(S.T * 3 + p.ph) * 8 / 5) * 5 * (p.right ? 1 : -1);
      if (p.slot === 'tail') rot += Math.round(Math.sin(S.T * 2 + p.ph) * 12 / 5) * 5;
      p.el.style.transform = `translate(${(o.dx + p.sp.x).toFixed(1)}px,${(o.dy + p.sp.y + (S.fps ? Math.round(idle) : idle)).toFixed(1)}px) rotate(${rot}deg) scale(${o.sx.toFixed(3)},${o.sy.toFixed(3)})`;
      const f = [];
      if (o.white > 0.01) f.push(`brightness(${1 + 2.4 * o.white}) saturate(${1 - o.white})`);
      if (o.glow > 0.01) f.push(`brightness(${1 + 0.6 * o.glow}) drop-shadow(0 0 ${6 * o.glow}px ${o.glowC})`);
      p.el.style.filter = f.join(' ');
      p.el.style.opacity = o.op;
    }
  }
  if (show) S.shown = S.fps ? Math.floor(S.T * S.fps) : -1;
}
let prev = 0;
function loop(ts) {
  const dt = Math.min(0.05, (ts - prev) / 1000 || 0) * S.speed; prev = ts;
  step(dt);
  requestAnimationFrame(loop);
}

// ── 자동 전투 ──
function comboFire(B) { // 달린 파츠가 차례로 연달아 공격
  const order = B.parts.filter((p) => p.kind !== 'none' && p.slot !== 'torso').sort((a, b) => a.center[1] - b.center[1] || a.center[0] - b.center[0]);
  order.forEach((p, i) => at(i * 0.2, () => fire(B, p)));
}
let autoT = 0;
function autoTick() {
  if (!S.auto) return;
  const B = S.bodies[Math.random() < 0.5 ? 0 : 1];
  const ready = B.parts.filter((p) => !p.busy && !p.broken && p.slot !== 'torso');
  const n = 1 + (Math.random() < 0.4 ? 1 : 0) + (Math.random() < 0.15 ? 1 : 0);
  for (let i = 0; i < n && ready.length; i++) { const p = ready.splice((Math.random() * ready.length) | 0, 1)[0]; at(i * 0.22, () => fire(B, p)); }
}

async function main() {
  const D = await loadData();
  try { await bakePixelArt(D, () => '#999'); } catch { /* 벡터로 */ }
  const resize = () => { S.cell = clamp(Math.floor((Math.min(innerWidth, 900) - 40) / 2 / 8.4), 14, 28); };
  resize();
  const L = buildBody(D, 'L', LAYOUT_A), R = buildBody(D, 'R', LAYOUT_B);
  S.bodies = [L, R]; $('#slotL').append(L.box); $('#slotR').append(R.box); R.box.classList.add('mirror');
  window.__demo = { S, fire, hit, L, R };
  // 컨트롤
  $('#fps').onchange = (e) => { S.fps = +e.target.value; };
  $('#spd').onchange = (e) => { S.speed = +e.target.value; };
  $('#snap').onchange = (e) => { S.snap = e.target.checked; };
  $('#auto').onchange = (e) => { S.auto = e.target.checked; };
  $('#bHit').onclick = () => { const F = S.bodies[1]; hit(F, F.parts[(Math.random() * F.parts.length) | 0], 12, 1, {}); };
  $('#bBreak').onclick = () => { const F = S.bodies[1], c = F.parts.filter((p) => p.slot !== 'torso'); const t = c[(Math.random() * c.length) | 0]; hit(F, t, 30, 1.4, {}); breakPart(F, t); };
  setInterval(autoTick, 1100);
  requestAnimationFrame((t) => { prev = t; loop(t); });
  $('#bCombo').onclick = () => comboFire(S.bodies[0]);
  setTimeout(() => comboFire(L), 700);
}
main();

// 전투 연출 시범 페이지(게임 본체와 별개). 게임의 파츠 그림·배치·스킬 데이터를 그대로 불러와
// 파츠를 노드처럼 따로 움직인다: 파츠마다 연결점을 회전축으로 삼고, 종류별 프리셋(휘두르기·내려찍기·박치기·주문·강화)과
// 피격(몸 흔들림·번쩍임·몸통에서 먼 파츠일수록 늦게 흔들리는 스프링)을 코드로 만든다. 고닷으로 옮길 때 같은 구조로 쓸 수 있다.
import { loadData } from './data.js';
import { createBody, partShape, mainTorso } from './body.js';
import { artSvg, bakePixelArt } from './art.js';
import { view34Sprites } from './view34.js';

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
const KIND_NAME = { swing: '휘두르기', stomp: '내려찍기', bite: '박치기·물기', cast: '주문', buff: '강화', bump: '몸통 박치기' };

function pickKind(D, p) {
  const d = D.parts[p.id], slot = d.slot, ty = d.skill?.type;
  if (ty === 'magic') return 'cast';
  if (ty === 'buff') return 'buff';
  return { arm: 'swing', leg: 'stomp', head: 'bite', torso: 'bump' }[slot] || 'buff';
}

function buildBody(D, side, ids) {
  const mapped = D.body.startingParts.map((s) => ({ ...s, id: ids ? ids[D.parts[s.id].slot] : s.id, organs: [] }));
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
  const tcx = [...tcells].map((k) => +k.split(',')[0]), tcy = [...tcells].map((k) => +k.split(',')[1]);
  const tmx = (Math.min(...tcx) + Math.max(...tcx) + 1) / 2, tmy = (Math.min(...tcy) + Math.max(...tcy) + 1) / 2;
  const B = { side, D, body, box, inner, parts: [], clips: [], hp: 100, maxhp: 100, ids };
  for (const { p, cells } of items) {
    const sh = partShape(D, p.id, p.rot & 7);
    const el = document.createElement('div'); el.className = 'part'; el.dataset.slot = D.parts[p.id].slot;
    const px = (Math.min(...cells.map((c) => c[0])) - minx) * C, py = (Math.min(...cells.map((c) => c[1])) - miny) * C;
    el.style.cssText = `left:${px}px;top:${py}px;width:${sh.w * C}px;height:${sh.h * C}px`;
    el.innerHTML = artSvg(D, p.id, p.rot & 7, 'pa', 'none');
    // 회전축: 이 파츠 칸과 몸통 칸이 맞닿는 변의 가운데(없으면 위쪽 가운데)
    let pivot = [sh.w * C / 2, 0], dist = 0;
    outer: for (const [cx, cy] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (tcells.has(`${cx + dx},${cy + dy}`) && p !== tor) { pivot = [(cx + (dx > 0 ? 1 : dx < 0 ? 0 : 0.5) - Math.min(...cells.map((c) => c[0]))) * C, (cy + (dy > 0 ? 1 : dy < 0 ? 0 : 0.5) - Math.min(...cells.map((c) => c[1]))) * C]; break outer; }
    }
    const center = [cells.reduce((a, c) => a + c[0] + 0.5, 0) / cells.length, cells.reduce((a, c) => a + c[1] + 0.5, 0) / cells.length];
    dist = Math.hypot(center[0] - tmx, center[1] - tmy);
    el.style.transformOrigin = `${pivot[0]}px ${pivot[1]}px`;
    inner.append(el);
    const part = { p, el, pivot, dist, center: [(center[0] - minx) * C, (center[1] - miny) * C], right: center[0] > tmx, slot: D.parts[p.id].slot, clips: [], sp: { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }, rest: 0, off: 0, kind: pickKind(D, p), skill: D.parts[p.id].skill };
    el.addEventListener('pointerdown', () => fire(B, part));
    B.parts.push(part);
  }
  // 대각선 기본 자세: 팔은 어깨에서 아래 바깥으로 내리고, 다리는 고관절에서 벌리고, 머리는 살짝 기울인다(10° 단위)
  for (const q of B.parts) { const sg = q.right ? 1 : -1; q.rest = q.slot === 'arm' ? 50 * sg : q.slot === 'leg' ? -10 * sg : q.slot === 'head' ? 10 : 0; q.ph = Math.random() * 6; }
  B.tor = B.parts.find((x) => x.p === tor);
  return B;
}
// 45도 시점 몸: 칸 배치 대신 그리기 순서와 어깨·고관절 회전축을 직접 정한다(먼 쪽 팔다리는 뒤에서 어둡게)
function buildBody34(D, side) {
  const K = S.cell / 15 * 1.15, sp = (S.sp34 ||= view34Sprites());
  const lay = [ // [이름, 슬롯, 스프라이트, x, y(스프라이트 픽셀), 회전축(스프라이트 픽셀), z, 어둡게, 휴식각]
    ['far_arm', 'arm', 'arm', 26, 31, [8, 4], 1, 0.7, 6], ['far_leg', 'leg', 'leg', 25, 64, [7, 4], 2, 0.7, -4],
    ['torso', 'torso', 'torso', 15, 26, [15, 20], 3, 1, 0], ['near_leg', 'leg', 'leg', 18, 64, [7, 4], 4, 1, 6],
    ['head', 'head', 'head', 17, -2, [14, 26], 6, 1, 0], ['near_arm', 'arm', 'arm', 19, 32, [8, 4], 5, 1, 8],
  ];
  const box = document.createElement('div'); box.className = 'bodybox';
  box.style.width = 62 * K + 'px'; box.style.height = 108 * K + 'px';
  const inner = document.createElement('div'); inner.className = 'bodyin'; box.append(inner);
  const B = { side, D, box, inner, parts: [], clips: [], hp: 100, maxhp: 100, v34: true };
  const tc = [15 + 15, 26 + 22];
  for (const [name, slot, spr, x, y, pv, z, dark, rest] of lay) {
    const im = sp[spr], el = document.createElement('div'); el.className = 'part'; el.style.cssText = `left:${x * K}px;top:${y * K}px;width:${im.w * K}px;height:${im.h * K}px;z-index:${z}`;
    el.innerHTML = `<img class="pa" src="${im.url}" style="image-rendering:pixelated;${dark < 1 ? 'filter:brightness(' + dark + ')' : ''}">`;
    el.style.transformOrigin = `${pv[0] * K}px ${pv[1] * K}px`; el.dataset.dark = dark;
    const hd = { arm: 'human_arm', leg: 'human_leg', head: 'human_head', torso: 'human_torso' }[slot];
    const cx = x + im.w / 2, cy = y + im.h / 2, part = { p: { id: hd }, name, el, pivot: pv, dist: Math.hypot(cx - tc[0], cy - tc[1]) / 22, center: [cx * K, cy * K], right: false, slot, clips: [], sp: { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }, rest, ph: Math.random() * 6, dark, kind: pickKind(D, { id: hd }), skill: D.parts[hd].skill };
    if (name.startsWith('far')) part.kind = 'none';
    el.addEventListener('pointerdown', () => fire(B, part));
    inner.append(el); B.parts.push(part);
  }
  B.tor = B.parts.find((q) => q.name === 'torso');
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
let autoT = 0;
function autoTick() {
  if (!S.auto) return;
  const B = S.bodies[Math.random() < 0.5 ? 0 : 1];
  const ready = B.parts.filter((p) => !p.busy && !p.broken && p.slot !== 'torso' && p.slot !== 'leg' || (p.slot === 'leg' && Math.random() < 0.3));
  if (ready.length) fire(B, ready[(Math.random() * ready.length) | 0]);
}

async function main() {
  const D = await loadData();
  try { await bakePixelArt(D, () => '#999'); } catch { /* 벡터로 */ }
  const resize = () => { S.cell = clamp(Math.floor((Math.min(innerWidth, 900) - 40) / 2 / 8), 16, 30); };
  resize();
  const setup = () => {
    for (const b of S.bodies) b.box.remove();
    S.events.length = 0; document.querySelectorAll('.fx').forEach((e) => e.remove());
    const v34 = $('#view').value === '34';
    const L = v34 ? buildBody34(D, 'L') : buildBody(D, 'L', null);
    const R = v34 ? buildBody34(D, 'R') : buildBody(D, 'R', { head: 'skull_head', torso: 'bone_ribcage', arm: 'bone_arm', leg: 'bone_leg' });
    S.bodies = [L, R]; $('#slotL').append(L.box); $('#slotR').append(R.box); R.box.classList.add('mirror');
    if (v34) R.box.style.filter = 'hue-rotate(200deg) saturate(.6) brightness(1.1)';
    window.__demo = { S, fire, hit, L, R };
    return L;
  };
  S.bodies = []; let L = setup();
  $('#view').onchange = () => { L = setup(); };
  // 컨트롤
  $('#fps').onchange = (e) => { S.fps = +e.target.value; };
  $('#spd').onchange = (e) => { S.speed = +e.target.value; };
  $('#snap').onchange = (e) => { S.snap = e.target.checked; };
  $('#auto').onchange = (e) => { S.auto = e.target.checked; };
  $('#bHit').onclick = () => { const F = S.bodies[1]; hit(F, F.parts[(Math.random() * F.parts.length) | 0], 12, 1, {}); };
  $('#bBreak').onclick = () => { const F = S.bodies[1], c = F.parts.filter((p) => p.slot !== 'torso'); const t = c[(Math.random() * c.length) | 0]; hit(F, t, 30, 1.4, {}); breakPart(F, t); };
  setInterval(autoTick, 1100);
  requestAnimationFrame((t) => { prev = t; loop(t); });
  setTimeout(() => fire(L, L.parts.find((p) => p.kind === 'swing')), 600);
}
main();

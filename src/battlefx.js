// 전투 연출: 몸에 붙은 파츠가 공격·피격 때 따로 움직이고(내 몸과 적 몸이 마주 봄), 환경별 배경을 깐다.
// 전투 계산(combat.js)은 건드리지 않고 skill·float 이벤트와 쿨타임 진행도만 읽는다. 연출 시간은 전투 시계(b.time)로 돌아서
// 일시정지·배속(×1/×2/×4)에 그대로 따라간다. 연출 설계 근거와 시범은 tools/build-anim-demo.mjs(전투 연출 시범 페이지) 참고.
import { partShape, rotOf, mainTorso, connectedSet, isBroken } from './body.js';
import { artSvg } from './art.js';
import { raceBodyOf } from './combat.js';

const fxClamp = (v, a, b) => Math.max(a, Math.min(b, v));
const FX_E = { lin: (u) => u, out: (u) => 1 - (1 - u) ** 3, in: (u) => u * u, io: (u) => (u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2) };
function fxTrack(keys) { // [[시각0~1, 값, 이징]] 사이를 보간
  return (u) => {
    if (u <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (u <= keys[i][0]) { const [t0, v0] = keys[i - 1], [t1, v1, ez] = keys[i]; return v0 + (v1 - v0) * FX_E[ez || 'lin']((u - t0) / (t1 - t0 || 1)); }
    return keys.at(-1)[1];
  };
}
const FX = { views: [], T: 0, ev: [], fps: 12, cell: 24 };
const FX_WU = 0.3; // 쿨타임이 끝나기 이 시간 전부터 준비 동작(전투 시계 기준 초)
const FX_HIT_D = 0.1; // 스킬 발동 뒤 타격 프레임까지의 시간(피해 반응을 이만큼 늦춰 맞춘다)
const fxAt = (t, fn) => FX.ev.push({ t: FX.T + t, fn });
const fxClip = (list, dur, fn, delay = 0) => list.push({ t0: FX.T + delay, dur, fn });

// ── 파츠 종류 → 연출 ──
function fxKind(D, p) {
  const d = D.parts[p.id], ty = d.skill?.type;
  if (ty === 'magic') return 'cast';
  if (ty === 'buff') return 'buff';
  return { arm: 'swing', leg: 'stomp', head: 'bite', wing: 'flap', tail: 'whip' }[d.slot] || (d.skill ? 'buff' : 'none');
}
// 준비 동작(쿨타임 끝 직전)의 자세: u 0→1
const FX_PRE = {
  swing: (u, s) => ({ rot: -100 * s * FX_E.out(u), bdx: -8 * FX_E.out(u) }),
  stomp: (u, s) => ({ dy: -16 * FX_E.out(u), rot: -30 * s * FX_E.out(u), bdy: -4 * FX_E.out(u) }),
  bite: (u, s) => ({ dx: -12 * FX_E.out(u), rot: -12 * s * FX_E.out(u) }),
  cast: (u) => ({ dy: -6 * FX_E.out(u), glow: u }),
  flap: (u, s) => ({ rot: -55 * s * FX_E.out(u), bdy: -4 * FX_E.out(u) }),
  whip: (u, s) => ({ rot: 40 * s * FX_E.out(u) }),
  buff: (u) => ({ sx: 1 + 0.08 * u, sy: 1 + 0.08 * u, glow: u * 0.5 }),
};
function fxFire(v, part, b) {
  if (!part || part.kind === 'none') return;
  const s = part.right ? 1 : -1, k = part.kind, tgt = fxTargetView(b, v);
  part.pre = null;
  const pose = (fn) => (u) => fn(u);
  if (k === 'swing') {
    const rot = fxTrack([[0, -100 * s], [0.2, 35 * s, 'in'], [0.4, 28 * s, 'out'], [1, 0, 'io']]), dx = fxTrack([[0, -8], [0.2, 46, 'in'], [0.45, 40], [1, 0, 'io']]);
    fxClip(part.clips, 0.55, (u) => ({ rot: rot(u) })); fxClip(v.clips, 0.55, (u) => ({ dx: dx(u) }));
  } else if (k === 'stomp') {
    const dy = fxTrack([[0, -16], [0.25, 6, 'in'], [0.45, 2], [1, 0, 'io']]), rot = fxTrack([[0, -30 * s], [0.25, 14 * s, 'in'], [1, 0, 'io']]);
    fxClip(part.clips, 0.5, (u) => ({ dy: dy(u), rot: rot(u) })); fxClip(v.clips, 0.5, (u) => ({ dy: dy(u) * 0.3 }));
    fxAt(0.12, () => fxDust(v, part));
  } else if (k === 'bite') {
    const dx = fxTrack([[0, -12], [0.3, 30, 'in'], [0.5, 26], [1, 0, 'io']]), sq = fxTrack([[0, 1], [0.3, 1.18, 'in'], [0.5, 0.9], [0.7, 1.04], [1, 1]]);
    fxClip(part.clips, 0.45, (u) => ({ dx: dx(u), sx: sq(u), sy: 2 - sq(u) })); fxClip(v.clips, 0.45, (u) => ({ dx: dx(u) * 0.5 }));
  } else if (k === 'cast') {
    fxClip(part.clips, 0.6, (u) => ({ dy: -6 * (1 - u), glow: 1 - u, glowC: '#b070ff' }));
    fxOrb(v, tgt, part, '#b070ff');
  } else if (k === 'flap') {
    const rot = fxTrack([[0, -55 * s], [0.25, 30 * s, 'in'], [0.5, -45 * s, 'out'], [0.75, 20 * s, 'in'], [1, 0, 'io']]);
    fxClip(part.clips, 0.8, (u) => ({ rot: rot(u) })); fxClip(v.clips, 0.8, (u) => ({ dy: -8 * Math.sin(u * Math.PI) }));
    fxOrb(v, tgt, part, '#bfe6ff');
  } else if (k === 'whip') {
    const rot = fxTrack([[0, 40 * s], [0.25, -75 * s, 'in'], [0.45, -60 * s, 'out'], [1, 0, 'io']]);
    fxClip(part.clips, 0.6, (u) => ({ rot: rot(u) })); fxClip(v.clips, 0.6, (u) => ({ dx: 14 * Math.sin(u * Math.PI) }));
  } else {
    fxClip(part.clips, 0.6, (u) => ({ sx: 1 + 0.12 * Math.sin(u * Math.PI), sy: 1 + 0.12 * Math.sin(u * Math.PI), glow: Math.sin(u * Math.PI), glowC: '#7dffb0' }));
    fxRing(v, part, '#7dffb0');
  }
}
function fxHit(v, power = 1, kind = 'hit') {
  if (!v || v.dead) return;
  const p = fxClamp(power, 0.5, 1.8);
  fxClip(v.clips, 0.4, (u) => ({ dx: -14 * p * FX_E.out(1 - u) * (u < 0.15 ? u / 0.15 : 1) + Math.sin(u * 46) * 5 * p * (1 - u) ** 2, dy: Math.cos(u * 38) * 2 * p * (1 - u) }));
  const flash = kind === 'dot' ? 0.4 : 1;
  for (const q of v.parts) {
    fxClip(q.clips, 0.14, (u) => ({ white: (1 - u) * flash }));
    if (kind === 'dot') continue;
    fxAt(q.dist * 0.035, () => { q.sp.vx += -140 * p * (1 + q.dist * 0.15); q.sp.vy += (Math.random() - 0.5) * 60; q.sp.vr += (q.right ? -1 : 1) * 260 * p * (0.4 + q.dist * 0.2); });
  }
  if (kind === 'dot') return;
  const cand = v.parts.filter((q) => q.slot !== 'torso'), t = cand.length ? cand[(Math.random() * cand.length) | 0] : v.tor;
  fxClip(t.clips, 0.35, (u) => ({ sx: 1 - 0.2 * Math.sin(u * Math.PI), sy: 1 + 0.12 * Math.sin(u * Math.PI), white: u < 0.2 ? 1 - u / 0.2 : 0 }));
  fxSpark(v, t);
}
function fxDie(v) {
  if (v.dead) return;
  v.dead = true;
  for (const q of v.parts) {
    const d = q.dist * 0.05 + Math.random() * 0.1, vx = (Math.random() - 0.5) * 80 - 30, vy = -90 - Math.random() * 60;
    fxClip(q.clips, 1.2, (u) => ({ dx: vx * u, dy: vy * u + 380 * u * u, rot: 300 * u * (q.right ? 1 : -1), op: 1 - fxClamp((u - 0.5) / 0.5, 0, 1) }), d);
  }
  fxClip(v.clips, 1.5, (u) => ({ op: 1 - fxClamp((u - 0.7) / 0.3, 0, 1) * 0.6 }));
}

// ── 이펙트(DOM + Web Animations) ──
function fxCenter(v, q) { const r = q.el.getBoundingClientRect(), s = v.stage.getBoundingClientRect(); return [r.left - s.left + r.width / 2, r.top - s.top + r.height / 2]; }
function fxMk(v, cls, x, y, css = '') { const e = document.createElement('div'); e.className = 'fx ' + cls; e.style.cssText = `left:${x}px;top:${y}px;${css}`; v.stage.append(e); return e; }
function fxSpark(v, q) {
  const [x, y] = fxCenter(v, q);
  for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, d = 14 + Math.random() * 18, e = fxMk(v, 'fx-spark', x, y); e.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d - 3}px,${Math.sin(a) * d - 3}px) scale(.2)`, opacity: 0 }], { duration: 300 }).onfinish = () => e.remove(); }
  const f = fxMk(v, 'fx-flash', x, y); f.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0.9 }, { transform: 'translate(-50%,-50%) scale(1.6)', opacity: 0 }], { duration: 200 }).onfinish = () => f.remove();
}
function fxDust(v, q) { const [x, y] = fxCenter(v, q); for (let i = 0; i < 5; i++) { const sg = i < 3 ? -1 : 1, e = fxMk(v, 'fx-dust', x + sg * 5, y + 30); e.animate([{ transform: 'translate(-50%,-50%) scale(.4)', opacity: 0.7 }, { transform: `translate(${sg * (12 + i * 5)}px,-${5 + i}px) scale(1.3)`, opacity: 0 }], { duration: 450 }).onfinish = () => e.remove(); } }
function fxRing(v, q, color) { const [x, y] = fxCenter(v, q), e = fxMk(v, 'fx-ring', x, y, `border-color:${color}`); e.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0.9 }, { transform: 'translate(-50%,-50%) scale(2)', opacity: 0 }], { duration: 550 }).onfinish = () => e.remove(); }
function fxOrb(v, tv, q, color) {
  if (!tv) return;
  const [x0, y0] = fxCenter(v, q), [x1, y1] = fxCenter(v, tv.tor), e = fxMk(v, 'fx-orb', x0, y0, `background:${color};box-shadow:0 0 10px ${color}`);
  e.animate([{ transform: 'translate(-50%,-50%) scale(.5)' }, { transform: `translate(${x1 - x0}px,${y1 - y0}px) scale(1.1)` }], { duration: 160, easing: 'ease-in' }).onfinish = () => e.remove();
}

// ── 몸 그림(파츠를 노드로) ──
function fxBuildView(D, body, unit, opt) {
  const C = FX.cell, live = connectedSet(D, body), tor = mainTorso(D, body);
  const items = body.parts.filter((p) => live.has(p)).map((p) => { const sh = partShape(D, p.id, rotOf(p)); return { p, sh, cells: sh.cells.map(([dx, dy]) => [p.x + dx, p.y + dy]) }; });
  const tcells = new Set(items.find((i) => i.p === tor).cells.map((c) => `${c[0]},${c[1]}`));
  const xs = items.flatMap((i) => i.cells.map((c) => c[0])), ys = items.flatMap((i) => i.cells.map((c) => c[1]));
  const minx = Math.min(...xs), miny = Math.min(...ys), W = (Math.max(...xs) - minx + 1) * C, H = (Math.max(...ys) - miny + 1) * C;
  const tm = [[...tcells].reduce((a, k) => a + +k.split(',')[0] + 0.5, 0) / tcells.size, [...tcells].reduce((a, k) => a + +k.split(',')[1] + 0.5, 0) / tcells.size];
  const wrap = document.createElement('div'), boxEl = document.createElement('div'), inner = document.createElement('div');
  wrap.className = 'fxwrap'; boxEl.className = 'fxbox'; inner.className = 'fxin';
  boxEl.style.width = W + 'px'; boxEl.style.height = H + 'px'; boxEl.append(inner); wrap.append(boxEl);
  const v = { unit, body, wrap, box: boxEl, inner, W, H, parts: [], byUid: new Map(), clips: [], dead: false, side: opt.side, mirror: !!opt.mirror, stage: opt.stage, hpSeen: 0 };
  const topRow = Math.min(...[...tcells].map((k) => +k.split(',')[1]));
  for (const { p, sh, cells } of items) {
    const el = document.createElement('div'); el.className = 'fxpart' + (isBroken(D, p) ? ' broken' : '');
    const px = (Math.min(...cells.map((c) => c[0])) - minx) * C, py = (Math.min(...cells.map((c) => c[1])) - miny) * C;
    el.style.cssText = `left:${px}px;top:${py}px;width:${sh.w * C}px;height:${sh.h * C}px`;
    el.innerHTML = artSvg(D, p.id, rotOf(p), 'fxart', 'none');
    let pivot = [sh.w * C / 2, 0], found = false;
    const x0 = Math.min(...cells.map((c) => c[0])), y0 = Math.min(...cells.map((c) => c[1]));
    outer: for (const [cx, cy] of cells) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (tcells.has(`${cx + dx},${cy + dy}`) && p !== tor) { found = true; pivot = [(cx + (dx > 0 ? 1 : dx < 0 ? 0 : 0.5) - x0) * C, (cy + (dy > 0 ? 1 : dy < 0 ? 0 : 0.5) - y0) * C]; break outer; }
    }
    if (!found && p !== tor) { // 몸통에 직접 닿지 않으면 몸통 중심에 가장 가까운 칸의 그쪽 변을 축으로
      let bc = cells[0], bd = 1e9; for (const c of cells) { const d = Math.hypot(c[0] + 0.5 - tm[0], c[1] + 0.5 - tm[1]); if (d < bd) { bd = d; bc = c; } }
      const ddx = tm[0] - (bc[0] + 0.5), ddy = tm[1] - (bc[1] + 0.5), ax = Math.abs(ddx) > Math.abs(ddy);
      pivot = [(bc[0] + (ax ? (ddx > 0 ? 1 : 0) : 0.5) - x0) * C, (bc[1] + (ax ? 0.5 : (ddy > 0 ? 1 : 0)) - y0) * C];
    }
    el.style.transformOrigin = `${pivot[0]}px ${pivot[1]}px`;
    inner.append(el);
    const cx = cells.reduce((a, c) => a + c[0] + 0.5, 0) / cells.length, cy = cells.reduce((a, c) => a + c[1] + 0.5, 0) / cells.length;
    const slot = D.parts[p.id].slot, right = cx > tm[0], row = Math.round(cy - topRow - 0.5);
    const part = { p, el, slot, right, dist: Math.hypot(cx - tm[0], cy - tm[1]), center: [(cx - minx) * C, (cy - miny) * C], kind: fxKind(D, p), clips: [], sp: { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }, pre: null, ph: Math.random() * 6,
      rest: slot === 'arm' ? (10 + 20 * fxClamp(row, 0, 3)) * (right ? 1 : -1) : slot === 'leg' ? -10 * Math.round(cx - tm[0]) : slot === 'wing' ? -20 * (right ? 1 : -1) : 0, skill: D.parts[p.id].skill };
    v.parts.push(part); v.byUid.set(p.uid, part);
  }
  v.tor = v.parts.find((q) => q.p === tor) || v.parts[0];
  v.skillParts = v.parts.filter((q) => q.skill && q.kind !== 'none');
  return v;
}
const fxViewOf = (u) => FX.views.find((v) => v.unit === u);
const fxTargetView = (b, v) => (v.unit.side === 'player' ? fxViewOf(b.currentTarget?.() || b.enemies[0]) : fxViewOf(b.player));
function fxPartOf(v, u, s) {
  if (!v) return null;
  const q = v.byUid.get(s.partUid);
  if (q) return q;
  const list = v.skillParts.length ? v.skillParts : v.parts.filter((x) => x.slot !== 'torso');
  return list.length ? list[(s.idx ?? 0) % list.length] : v.tor;
}

// ── 화면 연결 ──
export function mountBattleFx(D, b, body) {
  FX.views = []; FX.ev = []; FX.T = b ? b.time : 0;
  const stage = document.getElementById('fxstage');
  if (!stage || !b) return;
  const sl = stage.querySelector('.fxside.l'), sr = stage.querySelector('.fxside.r');
  sl.textContent = ''; sr.textContent = '';
  const sw = stage.clientWidth || 340, sh = stage.clientHeight || 220, n = b.enemies.length;
  const mk = (unit, bd, side, mirror, host, idx, aw, ah) => {
    const v = fxBuildView(D, bd, unit, { side, mirror, stage });
    const k = Math.min(aw / v.W, ah / v.H, 1.1);
    v.box.style.transform = `scale(${k})`; v.wrap.style.width = v.W * k + 'px'; v.wrap.style.height = v.H * k + 'px';
    if (mirror) v.wrap.classList.add('mirror');
    if (side === 'enemy') { v.wrap.dataset.target = idx; }
    host.append(v.wrap); FX.views.push(v);
  };
  mk(b.player, body, 'player', false, sl, 0, sw * 0.46, sh * 0.86);
  b.enemies.forEach((e, i) => { const eb = raceBodyOf(D, e.race); if (eb) mk(e, eb, 'enemy', true, sr, i, (sw * 0.46) / n * (n > 1 ? 1.12 : 1), sh * (n > 1 ? 0.78 : 0.86)); });
}
export function battleFxEvent(b, type, data) {
  if (!FX.views.length || !b) return;
  if (type === 'skill') { const v = fxViewOf(data.u); fxFire(v, fxPartOf(v, data.u, data.s), b); return; }
  if (type === 'float') {
    const v = fxViewOf(data.u); if (!v) return;
    const dmg = typeof data.text === 'number';
    if (dmg || data.cls === 'tail') {
      const pw = fxClamp(0.7 + (dmg ? data.text / (data.u.maxHp || 100) * 3 : 0.3), 0.6, 1.7) * (data.cls === 'crit' ? 1.3 : 1);
      const kind = data.cls === 'dot' || data.cls === 'reflect' ? 'dot' : 'hit';
      fxAt(kind === 'dot' ? 0 : FX_HIT_D, () => fxHit(v, pw, kind));
    }
  }
}
function fxEval(list, T) {
  const o = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, white: 0, glow: 0, glowC: '#ffd070', op: 1 };
  for (let i = list.length - 1; i >= 0; i--) {
    const c = list[i], u = (T - c.t0) / c.dur;
    if (u < 0) continue;
    if (u >= 1) { list.splice(i, 1); continue; }
    const r = c.fn(u);
    for (const k in r) { if (k === 'sx' || k === 'sy' || k === 'op') o[k] *= r[k]; else if (k === 'glowC') o.glowC = r[k]; else if (k === 'white' || k === 'glow') o[k] = Math.max(o[k], r[k]); else o[k] += r[k]; }
  }
  return o;
}
let fxShown = -1;
export function updateBattleFx(b) {
  if (!FX.views.length || !b) return;
  const dt = Math.max(0, Math.min(0.5, b.time - FX.T)); FX.T = b.time;
  const tgt = b.currentTarget?.();
  for (const v of FX.views) {
    const u = v.unit;
    if (u.dead) fxDie(v);
    v.wrap.classList.toggle('targeted', v.side === 'enemy' && u === tgt);
    if (!u.dead) for (const s of u.skills) { // 준비 동작: 쿨타임이 끝나기 직전(또는 대기열에서 차례를 기다리는 동안) 팔을 젖히는 식으로 미리 보여 준다
      const q = fxPartOf(v, u, s); if (!q || q.kind === 'none' || s.manual) continue;
      const sp = Math.max(0.01, b.speedOf(u)), rem = (s.cd - s.t) / sp; // 남은 전투 시간(초)
      const near = (s.queued || rem <= FX_WU) && !(u.stun > 0);
      if (!q.pre && near) q.pre = { t0: FX.T, dur: Math.max(0.08, Math.min(FX_WU, rem)), kind: q.kind };
      else if (q.pre && !near) q.pre = null;
    }
  }
  for (let i = FX.ev.length - 1; i >= 0; i--) if (FX.ev[i].t <= FX.T) { const e = FX.ev.splice(i, 1)[0]; e.fn(); }
  const frame = Math.floor(FX.T * FX.fps), Tq = frame / FX.fps;
  for (const v of FX.views) {
    for (const q of v.parts) {
      const sp = q.sp, k = 90, c = 9; // 감쇠 스프링(전투 시계 기준)
      const n = Math.max(1, Math.ceil(dt / 0.016)), h = dt / n;
      for (let i = 0; i < n; i++) { sp.vx += (-k * sp.x - c * sp.vx) * h; sp.x += sp.vx * h; sp.vy += (-k * sp.y - c * sp.vy) * h; sp.y += sp.vy * h; sp.vr += (-k * 1.4 * sp.r - c * 0.7 * sp.vr) * h; sp.r += sp.vr * h; }
    }
    if (frame === fxShown && dt > 0) continue;
    const bo = fxEval(v.clips, Tq);
    let bdx = bo.dx, bdy = bo.dy;
    for (const q of v.parts) {
      const o = fxEval(q.clips, Tq);
      if (q.pre && !v.dead) { const pr = FX_PRE[q.pre.kind]?.(fxClamp((Tq - q.pre.t0) / q.pre.dur, 0, 1), q.right ? 1 : -1) || {}; o.rot += pr.rot || 0; o.dx += pr.dx || 0; o.dy += pr.dy || 0; o.glow = Math.max(o.glow, pr.glow || 0); o.sx *= pr.sx || 1; o.sy *= pr.sy || 1; bdx += pr.bdx || 0; bdy += pr.bdy || 0; }
      let rot = Math.round((o.rot + q.sp.r) / 10) * 10 + q.rest; // 도트가 뭉개지지 않게 회전은 10° 단위
      if (q.slot === 'wing') rot += Math.round(Math.sin(FX.T * 3 + q.ph) * 8 / 5) * 5 * (q.right ? 1 : -1);
      if (q.slot === 'tail') rot += Math.round(Math.sin(FX.T * 2 + q.ph) * 12 / 5) * 5;
      q.el.style.transform = `translate(${(o.dx + q.sp.x).toFixed(1)}px,${(o.dy + q.sp.y + Math.round(Math.sin(FX.T * 2.2 + q.ph) * 1.2)).toFixed(1)}px) rotate(${rot}deg) scale(${o.sx.toFixed(3)},${o.sy.toFixed(3)})`;
      const f = [];
      if (o.white > 0.01) f.push(`brightness(${1 + 2.4 * o.white}) saturate(${1 - o.white})`);
      if (o.glow > 0.01) f.push(`drop-shadow(0 0 ${5 * o.glow}px ${o.glowC})`);
      q.el.style.filter = f.join(' '); q.el.style.opacity = o.op;
    }
    v.inner.style.transform = `translate(${bdx.toFixed(1)}px,${bdy.toFixed(1)}px) rotate(4deg)`;
    v.inner.style.opacity = bo.op;
  }
  fxShown = frame;
}

// ── 환경 배경 ──
const fxHash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const fxRng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const fxMix = (a, b, t) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const [x, y] = [p(a), p(b)]; return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const fxPoly = (pts, c) => `<polygon points="${pts.map((p) => p.join(',')).join(' ')}" fill="${c}"/>`;
const FXS = {
  mountains: (r, y, amp, c) => { const p = [[0, 100]]; for (let x = 0; x <= 160; x += 8) p.push([x, y - r() * amp]); p.push([160, 100]); return fxPoly(p, c); },
  stalact: (r, c, n, top) => Array.from({ length: n }, () => { const x = r() * 160, w = 3 + r() * 5, h = 8 + r() * 22; return top ? fxPoly([[x - w, 0], [x + w, 0], [x, h]], c) : fxPoly([[x - w, 100], [x + w, 100], [x, 100 - h * 0.7]], c); }).join(''),
  pines: (r, y, c, n) => Array.from({ length: n }, () => { const x = r() * 160, h = 16 + r() * 22, w = 4 + r() * 4; return fxPoly([[x - w, y], [x + w, y], [x, y - h * 0.5]], c) + fxPoly([[x - w * 0.8, y - h * 0.3], [x + w * 0.8, y - h * 0.3], [x, y - h * 0.8]], c) + fxPoly([[x - w * 0.55, y - h * 0.6], [x + w * 0.55, y - h * 0.6], [x, y - h]], c) + `<rect x="${x - 0.8}" y="${y}" width="1.6" height="6" fill="${c}"/>`; }).join(''),
  dead: (r, y, c, n) => Array.from({ length: n }, () => { const x = r() * 160, h = 18 + r() * 20; let s = `<rect x="${x - 1}" y="${y - h}" width="2" height="${h + 6}" fill="${c}"/>`; for (let i = 0; i < 3; i++) { const by = y - h * (0.4 + i * 0.2), d = i % 2 ? 1 : -1; s += fxPoly([[x, by], [x + d * (7 + r() * 6), by - 6 - r() * 4], [x + d * (7 + r() * 6), by - 4 - r() * 4]], c); } return s; }).join(''),
  pillars: (r, y, c, n, broken) => Array.from({ length: n }, (_, i) => { const x = 8 + (i * 144) / Math.max(1, n - 1) + (r() - 0.5) * 6, h = 28 + r() * 22 - (broken && r() < 0.5 ? 14 : 0); return `<rect x="${x - 3}" y="${y - h}" width="6" height="${h + 8}" fill="${c}"/><rect x="${x - 4.5}" y="${y - h - 2}" width="9" height="2.5" fill="${c}"/><rect x="${x - 4.5}" y="${y + 6}" width="9" height="2.5" fill="${c}"/>`; }).join(''),
  arches: (r, y, c, n) => Array.from({ length: n }, (_, i) => { const x = (i + 0.5) * (160 / n), w = 160 / n * 0.4; return `<path d="M${x - w - 3},100 V${y} a${w + 3},${w + 3} 0 0 1 ${(w + 3) * 2},0 V100 Z M${x - w},100 V${y} a${w},${w} 0 0 1 ${w * 2},0 V100 Z" fill="${c}" fill-rule="evenodd"/>`; }).join(''),
  volcano: (c, g) => `${fxPoly([[40, 100], [78, 34], [90, 34], [128, 100]], c)}${fxPoly([[78, 34], [90, 34], [86, 38], [82, 37]], g)}<rect x="82" y="34" width="4" height="30" fill="${g}" opacity=".7"/>`,
  bricks: (r, c, y0) => { let s = ''; for (let y = y0; y < 100; y += 7) for (let x = (Math.round(y / 7) % 2) * 6; x < 160; x += 12) s += `<rect x="${x + 0.5}" y="${y + 0.5}" width="11" height="6" fill="${fxMix(c, '#000000', r() * 0.18)}"/>`; return s; },
  bridge: (c) => `<rect x="0" y="62" width="160" height="5" fill="${c}"/><path d="M20,100 V70 a20,16 0 0 1 40,0 V100 Z M60,100 V70 a20,16 0 0 1 40,0 V100 Z M100,100 V70 a20,16 0 0 1 40,0 V100 Z" fill="${c}"/><rect x="0" y="56" width="160" height="2" fill="${c}"/>${Array.from({ length: 9 }, (_, i) => `<rect x="${i * 20}" y="56" width="2" height="7" fill="${c}"/>`).join('')}`,
  tents: (r, y, c, n) => Array.from({ length: n }, (_, i) => { const x = 14 + i * 40 + r() * 8, w = 14 + r() * 8, h = 18 + r() * 8; return fxPoly([[x - w, y], [x + w, y], [x, y - h]], c) + `<rect x="${x - 0.7}" y="${y - h - 6}" width="1.4" height="6" fill="${c}"/>`; }).join(''),
  mush: (r, y, c, n) => Array.from({ length: n }, () => { const x = r() * 160, h = 12 + r() * 20, w = 7 + r() * 9; return `<rect x="${x - 1.5}" y="${y - h}" width="3" height="${h + 6}" fill="${c}"/><ellipse cx="${x}" cy="${y - h}" rx="${w}" ry="${w * 0.55}" fill="${c}"/>`; }).join(''),
  blobs: (r, y, c, n) => Array.from({ length: n }, () => { const x = r() * 160, w = 8 + r() * 14; return `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${w * 0.55}" fill="${c}"/>`; }).join(''),
  ribs: (r, y, c, n) => Array.from({ length: n }, (_, i) => `<path d="M${20 + i * 30},100 q-8,-${y} 0,-${y + 20}" stroke="${c}" stroke-width="3" fill="none"/>`).join(''),
  boulders: (r, y, c, n) => Array.from({ length: n }, () => { const x = r() * 160, w = 10 + r() * 20, h = 8 + r() * 16; return fxPoly([[x - w, y], [x - w * 0.6, y - h], [x + w * 0.3, y - h * 1.1], [x + w, y]], c); }).join(''),
  web: (c) => `${[20, 60, 100, 140].map((x) => `<path d="M${x},0 L${x - 16},40 M${x},0 L${x + 14},44 M${x},0 L${x},52" stroke="${c}" stroke-width=".8" fill="none"/><path d="M${x - 11},28 L${x + 10},30 M${x - 7},18 L${x + 7},19" stroke="${c}" stroke-width=".6" fill="none"/>`).join('')}`,
  moon: (c) => `<circle cx="120" cy="22" r="10" fill="${c}"/><circle cx="125" cy="19" r="9" fill="${fxMix(c, '#000000', 0.55)}" opacity=".35"/>`,
};
// 환경: [하늘 위, 하늘 아래, 땅, 먼 층, 가까운 층, 장면 종류]
const FX_ENV = {
  cramped: ['#1a1410', '#2b2118', '#3b2e22', '#241a12', '#161009', 'cave'], mud: ['#2a2a1a', '#4a4a2a', '#3a2f1c', '#33301c', '#252212', 'reeds'],
  plague: ['#1f2a1c', '#4a5a30', '#2d3320', '#2c3a22', '#1a2214', 'dead'], nest: ['#241722', '#43283e', '#2e1c2c', '#2f1d2c', '#1d111b', 'web'],
  cliff: ['#4a6a8c', '#b8cfdc', '#5d5a52', '#6f7f93', '#4a5260', 'peaks'], swamp: ['#1c2a26', '#3d5a48', '#26352b', '#2a3d32', '#17241d', 'reeds'],
  bloody: ['#3a0f14', '#8c2a2a', '#3a1818', '#4d1a1c', '#2b0e10', 'ribs'], dark: ['#07070c', '#12121c', '#15151f', '#0c0c14', '#05050a', 'eyes'],
  moonforest: ['#0e1830', '#2c3e68', '#1b2a2a', '#1c2c44', '#0f1a22', 'pines-moon'], quarry: ['#6a5a4a', '#c8a878', '#6e5a40', '#8a7255', '#5a4630', 'steps'],
  wasteland: ['#6a3a22', '#d08a4a', '#7a4a2a', '#8a5030', '#5a3018', 'peaks'], volcano: ['#2a0a08', '#a83a10', '#2e1410', '#3a1410', '#1d0b08', 'volcano'],
  oldgrove: ['#16301c', '#3e6a34', '#2a3a1e', '#1f4a2a', '#12281a', 'pines'], sunkentemple: ['#143034', '#3c7a78', '#20403f', '#255558', '#12302f', 'pillars'],
  crypt: ['#120e16', '#2a2234', '#241e2c', '#1c1624', '#0e0a12', 'arches'], bridge: ['#2a3a5a', '#9aa8c8', '#444a58', '#4a5870', '#2c3446', 'bridge'],
  cathedral: ['#1a1830', '#4a4478', '#2e2a40', '#2c2850', '#171528', 'arches-light'], sporecave: ['#14222a', '#2e5a52', '#1e3836', '#244a46', '#122622', 'mush'],
  giantsteps: ['#3a3a52', '#8a8aa8', '#4a4a50', '#58587a', '#32324a', 'boulders'], labyrinth: ['#1a1a24', '#2c2c3c', '#2a2a34', '#242430', '#16161e', 'bricks'],
  ogrecamp: ['#2a1a14', '#6a3a22', '#3a2a1c', '#3a2418', '#241410', 'tents'], slimepit: ['#10261a', '#2e6a3a', '#1c3a24', '#1f4a2c', '#10281a', 'slime'],
};
export function envBackdrop(D, envId) {
  const def = FX_ENV[envId] || FX_ENV.cramped, [top, bot, gnd, far, near, kind] = def, r = fxRng(fxHash(envId || 'x'));
  const bands = Array.from({ length: 12 }, (_, i) => `<rect x="0" y="${i * 7}" width="160" height="7.6" fill="${fxMix(top, bot, i / 11)}"/>`).join('');
  let farL = '', nearL = '', sky = '';
  const F = fxMix(far, bot, 0.1), N = near;
  if (kind === 'cave') { farL = FXS.mountains(r, 58, 20, F) + FXS.stalact(r, F, 16, true); nearL = FXS.boulders(r, 86, N, 4) + FXS.stalact(r, N, 10, false); }
  else if (kind === 'reeds') { farL = FXS.mountains(r, 66, 12, F) + FXS.dead(r, 72, N, 7); nearL = FXS.blobs(r, 92, fxMix(gnd, '#000000', 0.25), 8); }
  else if (kind === 'dead') { farL = FXS.mountains(r, 62, 10, F); nearL = FXS.dead(r, 76, N, 9); }
  else if (kind === 'web') { farL = FXS.stalact(r, F, 10, true); nearL = FXS.web(fxMix(bot, '#ffffff', 0.35)); }
  else if (kind === 'peaks') { farL = FXS.mountains(r, 58, 34, F); nearL = FXS.mountains(r, 74, 20, N); }
  else if (kind === 'ribs') { farL = FXS.mountains(r, 66, 14, F); nearL = FXS.ribs(r, 38, N, 5); }
  else if (kind === 'eyes') { farL = FXS.blobs(r, 60, F, 5); nearL = Array.from({ length: 5 }, () => { const x = 10 + r() * 140, y = 20 + r() * 40; return `<circle cx="${x}" cy="${y}" r="1.1" fill="#ffd070"/><circle cx="${x + 4}" cy="${y}" r="1.1" fill="#ffd070"/>`; }).join(''); }
  else if (kind === 'pines-moon') { sky = FXS.moon('#e8eefc'); farL = FXS.pines(r, 70, F, 12); nearL = FXS.pines(r, 84, N, 8); }
  else if (kind === 'pines') { farL = FXS.pines(r, 70, F, 12); nearL = FXS.pines(r, 86, N, 8); }
  else if (kind === 'steps') { farL = FXS.mountains(r, 58, 16, F); nearL = [0, 1, 2, 3].map((i) => `<rect x="${i * 40}" y="${70 - i * 6}" width="42" height="40" fill="${fxMix(N, '#ffffff', i * 0.05)}"/>`).join(''); }
  else if (kind === 'volcano') { farL = FXS.volcano(F, '#ff7a22'); nearL = FXS.mountains(r, 80, 10, N); }
  else if (kind === 'pillars') { farL = FXS.mountains(r, 66, 10, F); nearL = FXS.pillars(r, 70, N, 7, true); }
  else if (kind === 'arches' || kind === 'arches-light') { farL = FXS.arches(r, 40, F, 4); nearL = FXS.pillars(r, 74, N, 5, false); if (kind === 'arches-light') sky = Array.from({ length: 4 }, (_, i) => `<polygon points="${22 + i * 40},0 ${34 + i * 40},0 ${50 + i * 40},90 ${14 + i * 40},90" fill="#ffffff" opacity=".06"/>`).join(''); }
  else if (kind === 'bridge') { farL = FXS.mountains(r, 62, 22, F); nearL = FXS.bridge(N); }
  else if (kind === 'mush') { farL = FXS.stalact(r, F, 9, true) + FXS.mush(r, 76, F, 6); nearL = FXS.mush(r, 90, N, 7); }
  else if (kind === 'boulders') { farL = FXS.mountains(r, 62, 20, F); nearL = FXS.boulders(r, 84, N, 5); }
  else if (kind === 'bricks') { farL = FXS.bricks(r, far, 0); nearL = `<rect x="0" y="0" width="160" height="100" fill="#000" opacity=".25"/>` + FXS.pillars(r, 70, N, 3, false); }
  else if (kind === 'tents') { farL = FXS.mountains(r, 64, 12, F); nearL = FXS.tents(r, 80, N, 4) + `<circle cx="80" cy="86" r="3" fill="#ff9a3a"/><circle cx="80" cy="85" r="1.6" fill="#ffe27a"/>`; }
  else if (kind === 'slime') { farL = FXS.stalact(r, F, 14, true); nearL = FXS.blobs(r, 90, N, 8) + FXS.blobs(r, 78, fxMix(N, bot, 0.3), 5); }
  const ground = `<rect x="0" y="82" width="160" height="18" fill="${gnd}"/><rect x="0" y="82" width="160" height="1.2" fill="${fxMix(gnd, '#ffffff', 0.18)}"/>${Array.from({ length: 14 }, () => `<rect x="${r() * 160}" y="${84 + r() * 14}" width="${2 + r() * 6}" height="1" fill="${fxMix(gnd, '#000000', 0.3)}"/>`).join('')}`;
  return `<svg class="fxbg" viewBox="0 0 160 100" preserveAspectRatio="xMidYMax slice" shape-rendering="crispEdges" aria-hidden="true">${bands}${sky}${farL}${nearL}${ground}</svg><div class="fxfog"></div>`;
}

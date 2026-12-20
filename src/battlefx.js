// 전투 연출: 몸에 붙은 파츠가 공격·피격 때 따로 움직이고(내 몸과 적 몸이 마주 봄), 환경별 배경을 깐다.
// 전투 계산(combat.js)은 건드리지 않고 skill·float 이벤트와 쿨타임 진행도만 읽는다. 연출 시간은 전투 시계(b.time)로 돌아서
// 일시정지·배속(×1/×2/×4)에 그대로 따라간다. 연출 설계 근거와 시범은 tools/build-anim-demo.mjs(전투 연출 시범 페이지) 참고.
import { partShape, rotOf, mainTorso, connectedSet, isBroken } from './body.js';
import { artSvg, sideMirror } from './art.js';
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
const FX_WU = 0.45; // (달려가는 시간 포함)
const FX_MELEE = new Set(['swing', 'stomp', 'bite', 'whip']); // 상대 앞까지 이동해서 때리는 종류(마법·날갯짓·강화는 제자리)
const FX_RUN = 0.3, FX_BACK = 0.45; // 달려가는·돌아오는 시간(전투 시계 초) // 쿨타임이 끝나기 이 시간 전부터 준비 동작(전투 시계 기준 초)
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
  if (FX_MELEE.has(k)) { v.hold = FX.T + 0.3; fxLunge(v, tgt); } // 타격 뒤에도 잠깐 상대 앞에 머문다
  const pose = (fn) => (u) => fn(u);
  if (k === 'swing') {
    const rot = fxTrack([[0, -100 * s], [0.2, 35 * s, 'in'], [0.4, 28 * s, 'out'], [1, 0, 'io']]), dx = fxTrack([[0, -8], [0.2, 46, 'in'], [0.45, 40], [1, 0, 'io']]);
    fxClip(part.clips, 0.55, (u) => ({ rot: rot(u) }));
  } else if (k === 'stomp') {
    const dy = fxTrack([[0, -16], [0.25, 6, 'in'], [0.45, 2], [1, 0, 'io']]), rot = fxTrack([[0, -30 * s], [0.25, 14 * s, 'in'], [1, 0, 'io']]);
    fxClip(part.clips, 0.5, (u) => ({ dy: dy(u), rot: rot(u) })); fxClip(v.clips, 0.5, (u) => ({ dy: dy(u) * 0.3 }));
    fxAt(0.12, () => fxDust(v, part));
  } else if (k === 'bite') {
    const dx = fxTrack([[0, -12], [0.3, 30, 'in'], [0.5, 26], [1, 0, 'io']]), sq = fxTrack([[0, 1], [0.3, 1.18, 'in'], [0.5, 0.9], [0.7, 1.04], [1, 1]]);
    fxClip(part.clips, 0.45, (u) => ({ dx: dx(u), sx: sq(u), sy: 2 - sq(u) }));
  } else if (k === 'cast') {
    fxClip(part.clips, 0.6, (u) => ({ dy: -6 * (1 - u), glow: 1 - u, glowC: '#b070ff' }));
    fxOrb(v, tgt, part, '#b070ff');
  } else if (k === 'flap') {
    const rot = fxTrack([[0, -55 * s], [0.25, 30 * s, 'in'], [0.5, -45 * s, 'out'], [0.75, 20 * s, 'in'], [1, 0, 'io']]);
    fxClip(part.clips, 0.8, (u) => ({ rot: rot(u) })); fxClip(v.clips, 0.8, (u) => ({ dy: -8 * Math.sin(u * Math.PI) }));
    fxOrb(v, tgt, part, '#bfe6ff');
  } else if (k === 'whip') {
    const rot = fxTrack([[0, 40 * s], [0.25, -75 * s, 'in'], [0.45, -60 * s, 'out'], [1, 0, 'io']]);
    fxClip(part.clips, 0.6, (u) => ({ rot: rot(u) }));
  } else {
    fxClip(part.clips, 0.6, (u) => ({ sx: 1 + 0.12 * Math.sin(u * Math.PI), sy: 1 + 0.12 * Math.sin(u * Math.PI), glow: Math.sin(u * Math.PI), glowC: '#7dffb0' }));
    fxRing(v, part, '#7dffb0');
  }
}
// 상대 앞까지의 거리(상자 좌표)를 구한다. 앞쪽은 두 몸 모두 상자의 +x 방향(적은 좌우 반전돼 있음)
function fxLunge(v, tv) {
  if (!tv || !v.k) return;
  const a = v.tor.el.getBoundingClientRect(), t = tv.tor.el.getBoundingClientRect(); // 몸통끼리의 거리(팔다리가 닿을 만큼만 다가간다)
  const gap = v.side === 'player' ? t.left - a.right : a.left - t.right;
  v.lunge = Math.max(0, v.advX + (gap - 12) / v.k); // 지금 이미 앞으로 나와 있는 만큼(advX)을 더해 처음 자리 기준으로 환산
}
function fxHit(v, power = 1, kind = 'hit') {
  if (!v || v.dead) return;
  const crit = kind === 'crit', p = fxClamp(power * (crit ? 1.45 : 1), 0.5, 2.4);
  fxClip(v.clips, crit ? 0.55 : 0.4, (u) => ({ dx: -14 * p * FX_E.out(1 - u) * (u < 0.15 ? u / 0.15 : 1) + Math.sin(u * 46) * 5 * p * (1 - u) ** 2, dy: Math.cos(u * 38) * 2 * p * (1 - u) }));
  for (const q of v.parts) {
    // 맞으면 빨갛게 번쩍(지속 피해는 옅게). 치명타는 먼저 하얗게 터진 뒤 더 오래 진하게 빨개진다
    if (kind === 'dot') fxClip(q.clips, 0.3, (u) => ({ red: (1 - u) * 0.4 }));
    else if (crit) { fxClip(q.clips, 0.08, (u) => ({ white: 1 - u })); fxClip(q.clips, 0.5, (u) => ({ red: u < 0.6 ? 1 : (1 - u) / 0.4 }), 0.05); }
    else fxClip(q.clips, 0.26, (u) => ({ red: u < 0.5 ? 1 : (1 - u) / 0.5 }));
    if (kind === 'dot') continue;
    fxAt(q.dist * 0.035, () => { q.sp.vx += -140 * p * (1 + q.dist * 0.15); q.sp.vy += (Math.random() - 0.5) * 60; q.sp.vr += (q.right ? -1 : 1) * 260 * p * (0.4 + q.dist * 0.2); });
  }
  if (kind === 'dot') return;
  const cand = v.parts.filter((q) => q.slot !== 'torso'), t = cand.length ? cand[(Math.random() * cand.length) | 0] : v.tor;
  fxClip(t.clips, crit ? 0.5 : 0.35, (u) => ({ sx: 1 - (crit ? 0.32 : 0.2) * Math.sin(u * Math.PI), sy: 1 + (crit ? 0.2 : 0.12) * Math.sin(u * Math.PI) }));
  fxSpark(v, t, crit);
  if (crit) fxCrit(v);
}
// 치명타 전용: 붉은 X자 베기 + 큰 충격 고리 + 화면 흔들림
function fxCrit(v) {
  const [x, y] = fxCenter(v, v.tor);
  [38, -38].forEach((deg, i) => {
    const e = fxMk(v, 'fx-slash', x, y, `--r:${deg}deg`);
    e.animate([{ transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(0)`, opacity: 1 }, { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(1)`, opacity: 1, offset: 0.35 }, { transform: `translate(-50%,-50%) rotate(${deg}deg) scaleX(1.1)`, opacity: 0 }], { duration: 380, delay: i * 70, fill: 'backwards' }).onfinish = () => e.remove();
  });
  const r = fxMk(v, 'fx-ring', x, y, 'border-color:#ff3030;width:56px;height:56px;border-width:4px');
  r.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 }, { transform: 'translate(-50%,-50%) scale(2.4)', opacity: 0 }], { duration: 420 }).onfinish = () => r.remove();
  v.stage.animate([{ transform: 'translate(0,0)' }, { transform: 'translate(-4px,2px)' }, { transform: 'translate(4px,-2px)' }, { transform: 'translate(-3px,-2px)' }, { transform: 'translate(2px,1px)' }, { transform: 'translate(0,0)' }], { duration: 280, easing: 'steps(6)' });
}
function fxDie(v, instant = false) {
  if (v.dead) return;
  v.dead = true; v.advX = 0; v.hold = 0; v.wrap.style.zIndex = '';
  v.clips.length = 0;
  for (const q of v.parts) {
    q.clips.length = 0; q.pre = null; q.sp.x = q.sp.y = q.sp.r = q.sp.vx = q.sp.vy = q.sp.vr = 0;
    // 바닥에 닿을 때까지 떨어진 뒤 그 자리에 눕는다(몸통에서 먼 파츠일수록 늦게·멀리 떨어짐)
    const land = Math.max(0, v.gnd - (q.top + q.hgt)) - Math.random() * 3;
    q.fall = { t0: FX.T + (instant ? -9 : q.dist * 0.05 + Math.random() * 0.12), dur: instant ? 0.01 : 0.7, dx: (q.right ? 1 : -1) * (6 + Math.random() * 16) * (q.slot === 'torso' ? 0.3 : 1) - 8, dy: land, rot: (q.right ? 1 : -1) * (q.slot === 'torso' ? 14 : 50 + Math.random() * 60) };
  }
  v.wrap.classList.add('fallen');
}
const fxFallPose = (f, T) => { // 떨어질 때 가속, 바닥에서 한 번 튕김, 이후 고정
  const u = fxClamp((T - f.t0) / f.dur, 0, 1), y = u < 0.78 ? (u / 0.78) ** 2 : 1 - 0.07 * Math.sin(((u - 0.78) / 0.22) * Math.PI);
  return { dx: f.dx * FX_E.out(u), dy: f.dy * y, rot: f.rot * FX_E.out(u) };
};

// ── 이펙트(DOM + Web Animations) ──
function fxCenter(v, q) { const r = q.el.getBoundingClientRect(), s = v.stage.getBoundingClientRect(); return [r.left - s.left + r.width / 2, r.top - s.top + r.height / 2]; }
function fxMk(v, cls, x, y, css = '') { const e = document.createElement('div'); e.className = 'fx ' + cls; e.style.cssText = `left:${x}px;top:${y}px;${css}`; v.stage.append(e); return e; }
function fxSpark(v, q, big = false) {
  const [x, y] = fxCenter(v, q);
  for (let i = 0; i < (big ? 14 : 6); i++) { const a = Math.random() * 6.28, d = (big ? 22 : 14) + Math.random() * (big ? 30 : 18), e = fxMk(v, 'fx-spark', x, y); e.animate([{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d - 3}px,${Math.sin(a) * d - 3}px) scale(.2)`, opacity: 0 }], { duration: 300 }).onfinish = () => e.remove(); }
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
  let items = body.parts.filter((p) => live.has(p)).map((p) => { const sh = partShape(D, p.id, rotOf(p)); return { p, vr: sideMirror(D, body, p, rotOf(p)), sh, cells: sh.cells.map(([dx, dy]) => [p.x + dx, p.y + dy]) }; });
  // 서는 방향: 다리가 몸통 아래에 있으면 그대로, 아래엔 없고 옆(오른쪽·왼쪽)이나 위에 붙었으면 그 다리가 바닥으로 가도록 몸 전체를 90°씩 돌린다
  const tI = items.find((i) => i.p === tor), tc = [tI.cells.reduce((a, c) => a + c[0] + 0.5, 0) / tI.cells.length, tI.cells.reduce((a, c) => a + c[1] + 0.5, 0) / tI.cells.length];
  const dirOf = (i) => { const cx = i.cells.reduce((a, c) => a + c[0] + 0.5, 0) / i.cells.length - tc[0], cy = i.cells.reduce((a, c) => a + c[1] + 0.5, 0) / i.cells.length - tc[1]; return Math.abs(cy) >= Math.abs(cx) ? (cy >= 0 ? 'b' : 't') : (cx > 0 ? 'r' : 'l'); };
  const legs = items.filter((i) => D.parts[i.p.id].slot === 'leg' && !isBroken(D, i.p)), cnt = { b: 0, r: 0, l: 0, t: 0 };
  for (const i of legs) cnt[dirOf(i)]++;
  const stand = cnt.b ? 'b' : ['r', 'l', 't'].sort((a, b2) => cnt[b2] - cnt[a])[0], turn = !legs.length || cnt[stand] === 0 ? 0 : { b: 0, r: 1, t: 2, l: 3 }[stand];
  const standing = new Set(legs.filter((i) => dirOf(i) === (turn ? stand : 'b')).map((i) => i.p));
  if (turn) items = items.map((i) => { // 시계 방향 90° × turn: (x,y)→(-y,x), 파츠 그림도 같은 만큼 돌린다
    let cells = i.cells; for (let t = 0; t < turn; t++) cells = cells.map(([x, y]) => [-y, x]);
    const vr = (i.vr & 4) | (((i.vr & 3) + turn) & 3);
    return { p: i.p, vr, sh: partShape(D, i.p.id, vr), cells };
  });
  const tcells = new Set(items.find((i) => i.p === tor).cells.map((c) => `${c[0]},${c[1]}`));
  const xs = items.flatMap((i) => i.cells.map((c) => c[0])), ys = items.flatMap((i) => i.cells.map((c) => c[1]));
  const minx = Math.min(...xs), miny = Math.min(...ys), W = (Math.max(...xs) - minx + 1) * C, H = (Math.max(...ys) - miny + 1) * C;
  const tm = [[...tcells].reduce((a, k) => a + +k.split(',')[0] + 0.5, 0) / tcells.size, [...tcells].reduce((a, k) => a + +k.split(',')[1] + 0.5, 0) / tcells.size];
  const wrap = document.createElement('div'), boxEl = document.createElement('div'), inner = document.createElement('div');
  wrap.className = 'fxwrap'; boxEl.className = 'fxbox'; inner.className = 'fxin';
  boxEl.style.width = W + 'px'; boxEl.style.height = H + 'px'; boxEl.append(inner); wrap.append(boxEl);
  const legB = Math.max(0, ...items.filter((i) => standing.has(i.p)).map((i) => (Math.max(...i.cells.map((c) => c[1])) + 1 - miny) * C));
  const v = { unit, body, wrap, box: boxEl, inner, W, H, gnd: legB || H, turn, parts: [], byUid: new Map(), clips: [], dead: false, side: opt.side, mirror: !!opt.mirror, stage: opt.stage, hpSeen: 0, advX: 0, lunge: 0, hold: 0, advOn: false };
  const topRow = Math.min(...[...tcells].map((k) => +k.split(',')[1]));
  for (const { p, sh, cells, vr } of items) {
    const el = document.createElement('div'); el.className = 'fxpart' + (isBroken(D, p) ? ' broken' : '');
    const px = (Math.min(...cells.map((c) => c[0])) - minx) * C, py = (Math.min(...cells.map((c) => c[1])) - miny) * C;
    el.style.cssText = `left:${px}px;top:${py}px;width:${sh.w * C}px;height:${sh.h * C}px`;
    el.innerHTML = artSvg(D, p.id, vr, 'fxart', 'none');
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
    let lo = null;
    if ((D.parts[p.id].slot === 'arm' || D.parts[p.id].slot === 'leg') && cells.length === sh.w * sh.h) { // 곧은 팔다리는 가운데 관절에서 두 마디로 나눠 꺾는다
      let fx = pivot[0], fy = pivot[1], fd = -1;
      for (const [cx2, cy2] of cells) { const ex = (cx2 + 0.5 - x0) * C, ey = (cy2 + 0.5 - y0) * C, d = Math.hypot(ex - pivot[0], ey - pivot[1]); if (d > fd) { fd = d; fx = ex; fy = ey; } }
      const ax = Math.abs(fx - pivot[0]) > Math.abs(fy - pivot[1]), ux = ax ? Math.sign(fx - pivot[0]) || 1 : 0, uy = ax ? 0 : Math.sign(fy - pivot[1]) || 1;
      const ext = Math.max(...cells.flatMap(([cx2, cy2]) => [0, 1].flatMap((a2) => [0, 1].map((b2) => ((cx2 + a2 - x0) * C - pivot[0]) * ux + ((cy2 + b2 - y0) * C - pivot[1]) * uy))));
      if (FX_JOINT && ext >= C * 1.8) {
        const jx = pivot[0] + ux * ext / 2, jy = pivot[1] + uy * ext / 2, nx = -uy, ny = ux, L = 1000, ov = 3;
        const poly = (pts) => `polygon(${pts.map((q2) => `${q2[0].toFixed(1)}px ${q2[1].toFixed(1)}px`).join(',')})`;
        const loClip = poly([[jx + nx * L, jy + ny * L], [jx - nx * L, jy - ny * L], [jx - nx * L + ux * L, jy - ny * L + uy * L], [jx + nx * L + ux * L, jy + ny * L + uy * L]]);
        const upClip = poly([[jx + nx * L + ux * ov, jy + ny * L + uy * ov], [jx - nx * L + ux * ov, jy - ny * L + uy * ov], [jx - nx * L - ux * L, jy - ny * L - uy * L], [jx + nx * L - ux * L, jy + ny * L - uy * L]]);
        const art = el.innerHTML;
        el.innerHTML = `<div class="fxj up">${art}</div><div class="fxj lo" style="transform-origin:${jx}px ${jy}px">${art}</div>`;
        el.querySelector('.up svg').style.clipPath = upClip; el.querySelector('.lo svg').style.clipPath = loClip;
        lo = el.querySelector('.lo');
      }
    }
    inner.append(el);
    const cx = cells.reduce((a, c) => a + c[0] + 0.5, 0) / cells.length, cy = cells.reduce((a, c) => a + c[1] + 0.5, 0) / cells.length;
    const slot = D.parts[p.id].slot, right = cx > tm[0], row = Math.round(cy - topRow - 0.5);
    const part = { p, el, lo, jb: 0, jv: 0, jTarget: 0, prevRot: 0, slot, right, top: py, hgt: sh.h * C, fall: null, dist: Math.hypot(cx - tm[0], cy - tm[1]), center: [(cx - minx) * C, (cy - miny) * C], kind: fxKind(D, p), clips: [], sp: { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }, pre: null, ph: Math.random() * 6,
      rest: slot === 'arm' ? (10 + 20 * fxClamp(row, 0, 3)) * (right ? 1 : -1) : slot === 'leg' ? -10 * Math.round(cx - tm[0]) : slot === 'wing' ? -20 * (right ? 1 : -1) : 0, skill: D.parts[p.id].skill };
    v.parts.push(part); v.byUid.set(p.uid, part);
  }
  v.tor = v.parts.find((q) => q.p === tor) || v.parts[0];
  v.skillParts = v.parts.filter((q) => q.skill && q.kind !== 'none');
  return v;
}
// 팔다리 가운데 관절 꺾임(두 마디). 12/20 사용자 요청으로 끔 — true로 바꾸면 다시 켜진다.
const FX_JOINT = false;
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
  if (!document.getElementById('fxredf')) document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="fxredf" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0.45 0.85 0.15 0 0.1  0.07 0.12 0.02 0 0  0.05 0.07 0.01 0 0  0 0 0 1 0"/></filter></svg>');
  const sl = stage.querySelector('.fxside.l'), sr = stage.querySelector('.fxside.r');
  sl.textContent = ''; sr.textContent = '';
  const sw = stage.clientWidth || 340, sh = stage.clientHeight || 220, n = b.enemies.length;
  // 몸마다 따로 화면에 맞추지 않고, 모든 몸이 같은 칸 크기(같은 배율)를 쓴다 → 파츠 칸 수만큼 키 차이가 난다
  const list = [{ unit: b.player, bd: body, side: 'player', mirror: false, host: sl, idx: 0, aw: sw * 0.46, ah: sh * 0.86 }];
  b.enemies.forEach((e, i) => { const eb = raceBodyOf(D, e.race); if (eb) list.push({ unit: e, bd: eb, side: 'enemy', mirror: true, host: sr, idx: i, aw: (sw * 0.46) / n * (n > 1 ? 1.12 : 1), ah: sh * (n > 1 ? 0.78 : 0.86) }); });
  for (const it of list) { it.v = fxBuildView(D, it.bd, it.unit, { side: it.side, mirror: it.mirror, stage }); }
  const k = Math.min(1.1, ...list.map((it) => Math.min(it.aw / it.v.W, it.ah / it.v.H)));
  for (const it of list) {
    const v = it.v;
    v.k = k; v.box.style.transform = `scale(${k})`; v.wrap.style.width = v.W * k + 'px'; v.wrap.style.height = v.gnd * k + 'px'; // 서 있는 다리 끝이 바닥(래퍼 아래)
    if (it.mirror) v.wrap.classList.add('mirror');
    if (it.side === 'enemy') v.wrap.dataset.target = it.idx;
    it.host.append(v.wrap); FX.views.push(v);
    if (it.unit.dead) fxDie(v, true); // 다시 그릴 때 이미 죽은 몸은 쓰러진 채로 시작
  }
}
export function battleFxEvent(b, type, data) {
  if (!FX.views.length || !b) return;
  if (type === 'skill') { const v = fxViewOf(data.u); fxFire(v, fxPartOf(v, data.u, data.s), b); return; }
  if (type === 'float') {
    const v = fxViewOf(data.u); if (!v) return;
    const dmg = typeof data.text === 'number';
    if (dmg || data.cls === 'tail') {
      const pw = fxClamp(0.7 + (dmg ? data.text / (data.u.maxHp || 100) * 3 : 0.3), 0.6, 1.7) * 1;
      const kind = data.cls === 'dot' || data.cls === 'reflect' ? 'dot' : String(data.cls).includes('crit') ? 'crit' : 'hit';
      fxAt(kind === 'dot' ? 0 : FX_HIT_D, () => fxHit(v, pw, kind));
    }
  }
}
function fxEval(list, T) {
  const o = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1, white: 0, red: 0, glow: 0, glowC: '#ffd070', op: 1 };
  for (let i = list.length - 1; i >= 0; i--) {
    const c = list[i], u = (T - c.t0) / c.dur;
    if (u < 0) continue;
    if (u >= 1) { list.splice(i, 1); continue; }
    const r = c.fn(u);
    for (const k in r) { if (k === 'sx' || k === 'sy' || k === 'op') o[k] *= r[k]; else if (k === 'glowC') o.glowC = r[k]; else if (k === 'white' || k === 'glow' || k === 'red') o[k] = Math.max(o[k], r[k]); else o[k] += r[k]; }
  }
  return o;
}
let fxShown = -1;
export function updateBattleFx(b) {
  if (!FX.views.length || !b) return;
  // 연출 시계는 전투 시계를 따라가되, 전투가 끝난 뒤(전투 시계가 멈춘 뒤)에는 실제 시간으로 흘려서 쓰러지는 모션·복귀 동작이 마저 끝나게 한다
  const real = performance.now(); let dt = Math.max(0, Math.min(0.5, b.time - FX.T));
  if (b.result) dt = Math.min(0.1, Math.max(0, (real - (FX.real || real)) / 1000));
  FX.real = real; FX.T = b.result ? FX.T + dt : b.time;
  const tgt = b.currentTarget?.();
  for (const v of FX.views) {
    const u = v.unit;
    if (u.dead) fxDie(v);
    v.wrap.classList.toggle('targeted', v.side === 'enemy' && u === tgt);
    if (b.result) for (const q of v.parts) q.pre = null; // 전투가 끝나면 준비 동작을 풀고 제자리로
    if (!u.dead) { // 근접 스킬의 준비·타격 동안 상대 앞으로 이동, 끝나면 제자리로
      const want = v.hold > FX.T || v.parts.some((q) => q.pre && FX_MELEE.has(q.pre.kind));
      if (want && !v.advOn) { v.advOn = true; fxLunge(v, fxTargetView(b, v)); }
      if (!want) v.advOn = false;
      const spd = v.advOn ? v.lunge / FX_RUN : -v.lunge / FX_BACK;
      v.advX = fxClamp(v.advX + spd * dt, 0, v.lunge);
      v.wrap.style.zIndex = v.advX > 1 ? 3 : '';
    }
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
      if (q.lo) for (let i = 0; i < n; i++) { q.jv += (-62 * (q.jb - (q.jTarget || 0)) - 5.5 * q.jv) * h; q.jb += q.jv * h; q.jb = fxClamp(q.jb, -60, 60); }
      for (let i = 0; i < n; i++) { sp.vx += (-k * sp.x - c * sp.vx) * h; sp.x += sp.vx * h; sp.vy += (-k * sp.y - c * sp.vy) * h; sp.y += sp.vy * h; sp.vr += (-k * 1.4 * sp.r - c * 0.7 * sp.vr) * h; sp.r += sp.vr * h; }
    }
    if (frame === fxShown && dt > 0) continue;
    const bo = fxEval(v.clips, Tq);
    let bdx = bo.dx + v.advX, bdy = bo.dy;
    for (const q of v.parts) {
      const o = fxEval(q.clips, Tq);
      if (q.pre && !v.dead) { const pr = FX_PRE[q.pre.kind]?.(fxClamp((Tq - q.pre.t0) / q.pre.dur, 0, 1), q.right ? 1 : -1) || {}; o.rot += pr.rot || 0; o.dx += pr.dx || 0; o.dy += pr.dy || 0; o.glow = Math.max(o.glow, pr.glow || 0); o.sx *= pr.sx || 1; o.sy *= pr.sy || 1; bdx += pr.bdx || 0; bdy += pr.bdy || 0; }
      if (q.fall) { const fp = fxFallPose(q.fall, Tq); o.dx += fp.dx; o.dy += fp.dy; o.rot += fp.rot; }
      let rot = Math.round((o.rot + q.sp.r) / 10) * 10 + (q.fall ? q.rest * 0.2 : q.rest); // 도트가 뭉개지지 않게 회전은 10° 단위
      if (q.slot === 'wing' && !q.fall) rot += Math.round(Math.sin(FX.T * 3 + q.ph) * 8 / 5) * 5 * (q.right ? 1 : -1);
      if (q.slot === 'tail' && !q.fall) rot += Math.round(Math.sin(FX.T * 2 + q.ph) * 12 / 5) * 5;
      if (q.lo) { // 관절: 위 마디가 움직이면 아랫마디가 늦게 따라오고, 스프링으로 출렁이며 가라앉는다(항상 ±30° 안쪽)
        const sg = q.right ? 1 : -1, dRot = rot - q.prevRot; q.prevRot = rot;
        q.jv -= dRot * 7; // 위 마디가 돌아간 만큼 아랫마디는 반대로 밀린다(관성)
        q.jTarget = q.fall ? 20 * sg : (q.slot === 'arm' ? 14 * sg : -10 * sg) + 0.15 * (rot - q.rest) + Math.sin(FX.T * 2.1 + q.ph) * 3; // 평소 자세 + 느린 잔 흔들림
        q.lo.style.transform = `rotate(${(Math.round(30 * Math.tanh(q.jb / 30) / 2.5) * 2.5).toFixed(1)}deg)`; // 30°에 가까워질수록 부드럽게 눌러 막는다
      }
      q.el.style.transform = `translate(${(o.dx + q.sp.x).toFixed(1)}px,${(o.dy + q.sp.y + (q.fall ? 0 : Math.round(Math.sin(FX.T * 2.2 + q.ph) * 1.2))).toFixed(1)}px) rotate(${rot}deg) scale(${o.sx.toFixed(3)},${o.sy.toFixed(3)})`;
      const f = [];
      if (o.white > 0.01) f.push(`brightness(${1 + 2.4 * o.white}) saturate(${1 - o.white})`);
      else if (o.red > 0.45) f.push('url(#fxredf)'); // 밝기를 붉은색 한 가지로 바꾸는 SVG 필터(CSS 색조 회전은 분홍·보라로 번져서 쓰지 않는다)
      else if (o.red > 0.02) f.push(`drop-shadow(0 0 ${(6 * o.red).toFixed(1)}px #ff2a2a)`);
      if (o.glow > 0.01) f.push(`drop-shadow(0 0 ${5 * o.glow}px ${o.glowC})`);
      if (q.fall) f.push('brightness(.72) saturate(.7)'); // 쓰러진 몸은 어둡게
      q.el.style.filter = f.join(' '); q.el.style.opacity = o.op;
    }
    v.inner.style.transform = `translate(${bdx.toFixed(1)}px,${bdy.toFixed(1)}px) rotate(${v.dead ? 0 : 4}deg)`;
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

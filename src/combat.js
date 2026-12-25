// 쿨타임 기반 실시간 자동 전투. 스킬마다 충전 게이지가 차면 자동 발동(수동 지정 스킬은 클릭 대기).
import { createRaceBody, computePlayer, evaEffective } from './body.js';

const rnd = Math.random;

function makeUnit(D, base) {
  return {
    ...base,
    hp: base.hp ?? base.maxHp,
    dots: [], // {kind:'poison'|'bleed', dps, left}
    buffs: [], // {dmgMult, left}
    stun: 0,
    tenacityUsed: false,
    dead: false,
    skills: base.skills.map((s, i) => { const st = (s.effects || []).some((e) => e.type === 'stun') || s.bound?.stun; const cd = st && !s._stunCd ? s.cd * (D.config.stunCdMult ?? 1) : s.cd; return { ...s, cd, _stunCd: true, idx: i, t: rnd() * cd * 0.3, manual: s.manual || false, ready: false }; }),
  };
}

export function playerUnit(D, profile, hp, manualSet) {
  return makeUnit(D, {
    side: 'player', name: '키메라', ...profile, hp,
    skills: profile.skills.map((s) => ({ ...s, manual: manualSet.has(s.partUid) })),
  });
}

// 적 = 그 종족의 시작 몸을 플레이어 규칙(파츠 합계·체력 100+건강×2.5·비대화·소형화·파츠 회피·속도 보정·종족 보너스)으로 계산한 값
// × 등급 배수 × 단계 보정 배수(config.difficulty: 층별 시작→끝, 전투 번호로 보간). 스킬·특성은 유닛 정의를 그대로 쓴다.
const raceProfiles = new WeakMap();
function raceProfile(D, race) {
  let m = raceProfiles.get(D);
  if (!m) raceProfiles.set(D, (m = {}));
  if (!m[race]) m[race] = computePlayer(D, createRaceBody(D, race), { noPenalties: true });
  return m[race];
}
// 전투 연출용: 그 종족의 시작 몸(그림만 쓴다. 스킬·수치는 raceProfile 쪽)
export const raceBodyOf = (D, race) => createRaceBody(D, race);
export function stageMult(D, ctx) {
  // 단일 조정점: config.difficulty.floors (층별 hp·atk·def 배수, 층 안에서 첫→마지막 전투로 보간) + early(런 초반 완화)
  const T = D.config.difficulty, n = T.fightsPerFloor;
  const fl = Math.max(1, Math.min(T.floors.length, ctx.floor || 1)), row = T.floors[fl - 1];
  const t = Math.max(0, Math.min(1, ((ctx.fight || 0) - ((ctx.floor || 1) - 1) * n) / (n - 1)));
  const lerp = (a) => a[0] + (a[1] - a[0]) * t;
  const E = T.early, f0 = ctx.fight || 0;
  let em = 1; // 초반 완화: 1~easyFights번째 ×easy 고정, 이후 rampUntil번째까지 easy→1
  if (E) {
    const k = f0 + 1;
    if (k <= E.easyFights) em = E.easy;
    else if (k < E.rampUntil) em = E.easy + (1 - E.easy) * ((k - E.easyFights) / (E.rampUntil - E.easyFights));
  }
  const ema = 1 + (em - 1) * (E?.atkShare ?? 1); // 공격에는 완화를 일부만
  return { hp: lerp(row.hp) * em * (ctx.boss ? (row.bossHpRel ?? 1) : 1), atk: lerp(row.atk) * ema, def: lerp(row.def) };
}
// ctx = { fight: 전투 번호(0부터, 런 전체), floor: 층(1부터), tut: 튜토리얼 배수(선택) }
export function enemyUnit(D, id, ctx) {
  const def = D.enemies.units[id];
  const G = D.config.grades, rank = def.rank || D.enemies.races[def.race]?.rank || 'D';
  const g0 = G?.enemyMult?.[def.grade] ?? 1, gm = g0 * (G?.enemyRankMult?.[rank] ?? 1); // 체력·공격은 등급×랭크 배수
  const P = raceProfile(D, def.race), st = stageMult(D, ctx), tut = (ctx.tut ?? 1) * (ctx.diff ?? 1); // diff: 테스트 탭 난이도 배율(체력·공격에 곱함)
  const dm = 1 + (g0 - 1) * 0.5; // 방어는 등급 효과를 절반만
  const c = {
    maxHp: Math.max(1, Math.round(P.maxHp * gm * st.hp * tut * (def.hpMult || 1))),
    atk: P.atk * gm * st.atk * tut, dex: P.dex * gm * st.atk * tut, matk: P.matk * gm * st.atk * tut,
    def: P.def * dm * st.def, mdef: P.mdef * dm * st.def,
    eva: Math.min(D.config.derive.evaCap, P.eva + (D.config.enemyBonus?.eva || 0)), speed: P.speed, acc: P.acc + (D.config.enemyBonus?.acc || 0), armAcc: 0,
  };
  // 체질(적에게만): 날뛰는 몸은 속도·공격을, 메마른 몸은 회피를 여기서 바꾸고 나머지는 맞을 때 계산한다
  const NT = D.config.natures, nature = NT?.races?.[def.race] || null, N = nature ? NT.types[nature] : null, nv = (a) => a[Math.min(a.length, Math.max(1, ctx.floor || 1)) - 1];
  if (nature === 'wild') { c.speed *= N.speed; c.atk *= N.atk; c.matk *= N.atk; c.dex *= N.atk; }
  if (nature === 'dry') c.eva = Math.min(D.config.derive.evaCap, c.eva + N.eva);
  const nat = nature ? { ...N, key: nature, cut: N.cut && nv(N.cut), cap: N.cap && nv(N.cap), heal: N.heal && nv(N.heal) } : null;
  const traits = {};
  for (const t of def.traits) traits[t] = (traits[t] || 0) + 1;
  if (traits.nimble && D.traits.nimble) c.eva = Math.min(D.config.derive.evaCap, c.eva + traits.nimble * D.traits.nimble.eva); // 날렵함: 회피 +eva%p(중첩당). 플레이어는 body.js의 특성 mods로 반영
  if (ctx.boss && D.config.difficulty.boss) { const B = D.config.difficulty.boss, k = Math.min(1, (ctx.floor || 1) / (B.rampFloors || 1)), f = (m) => 1 + (m - 1) * k; c.maxHp = Math.round(c.maxHp * f(B.hp)); c.atk *= f(B.atk); c.matk *= f(B.atk); c.dex *= f(B.atk); c.def *= f(B.def); c.mdef *= f(B.def); } // 보스 보정: 낮은 층은 완만하게 시작해 rampFloors층에서 전부 // 보스 특별 보정
  return makeUnit(D, { side: 'enemy', id, name: def.name, tier: def.tier, grade: def.grade, rank, race: def.race, ...c, maxHp: c.maxHp + (D.config.enemyHpFlat || 0), takenBonus: P.takenBonus || 0, dotRes: Math.max((D.config.undeadRaces || []).includes(def.race) ? 1 : 0, nat?.dotRes || 0), nature: nat, traits, skills: def.skills, overgrowth: 0, minHitPct: (D.config.enemyMinHit?.[Math.min((ctx.floor || 1), D.config.enemyMinHit.length) - 1] || 0) * tut });
}

export class Battle {
  constructor(D, player, enemies, env, onEvent) {
    this.D = D; this.cfg = D.config; this.T = D.traits;
    this.player = player; this.enemies = enemies;
    this.env = env; this.mods = env?.mods || {};
    this.onEvent = onEvent || (() => {});
    this.time = 0; this.result = null; this.target = 0;
    this.log = [];
    this.stats = { skills: {}, dots: { player: {}, enemy: {} }, heal: { player: { steal: 0, regen: 0 }, enemy: { steal: 0, regen: 0 } }, dealt: 0, taken: 0, blocked: 0, reflectTaken: 0, reflectDealt: 0, events: [] }; // 전투 결산용 집계
    this.inst = player.inst || {}; this.casts = 0; this.streak = { t: null, n: 0 }; // 종족 본능: 켜진 값, 쓴 공격 스킬 수, 같은 적을 때린 횟수
    if (this.inst.arachne) for (const e of enemies) e.webbed = this.inst.arachne.sec; // 아라크네: 적의 충전이 그만큼 늦게 시작된다
    const pre = Math.min(3, this.player.traits?.preempt || 0); // 선제: 전투 시작 때 무작위 스킬 중첩 수만큼 즉시 발동
    if (pre) { const pool = this.player.skills.filter((s) => !s.manual); for (let i = 0; i < pre && pool.length; i++) { const s = pool.splice(Math.floor(Math.random() * pool.length), 1)[0]; s.t = s.cd; } }
    if (this.mods.startBleed) for (const u of this.all()) this.addDot(u, 'bleed', this.mods.startBleed.dps, this.mods.startBleed.dur);
  }

  all() { return [this.player, ...this.enemies]; }
  // 전투 결산: 스킬 한 줄 기록(쓴 쪽·유닛·스킬 이름별)
  sk(u, s) {
    const key = `${u.side}|${u.name}|${s.name}`;
    return this.stats.skills[key] ??= { side: u.side, unit: u.name, name: s.name, type: s.type, uses: 0, fail: 0, hits: 0, miss: 0, eva: 0, dmg: 0, crit: 0, max: 0, dot: 0, shield: 0 };
  }
  note(text) { this.stats.events.push({ t: Math.round(this.time * 10) / 10, text }); }
  report() {
    const st = this.stats, P = this.player;
    return {
      result: this.result, time: Math.round(this.time * 10) / 10, hpEnd: Math.max(0, Math.round(P.hp)), maxHp: P.maxHp,
      dealt: Math.round(st.dealt), taken: Math.round(st.taken), blocked: Math.round(st.blocked), reflectTaken: Math.round(st.reflectTaken), reflectDealt: Math.round(st.reflectDealt),
      heal: { steal: Math.round(st.heal.player.steal), regen: Math.round(st.heal.player.regen) }, enemyHeal: Math.round(st.heal.enemy.steal + st.heal.enemy.regen),
      dots: { player: { ...st.dots.player }, enemy: { ...st.dots.enemy } }, events: st.events.slice(),
      enemies: this.enemies.map((e) => ({ name: e.name, maxHp: e.maxHp, dead: !!e.dead })),
      skills: Object.values(st.skills).map((r) => ({ ...r, dot: Math.round(r.dot) })),
    };
  }
  emit(type, data) { this.onEvent(type, data); }
  say(msg, cls = '') { this.log.push({ t: this.time, msg, cls }); if (this.log.length > 80) this.log.shift(); this.emit('log'); }

  speedOf(u) {
    let s = u.speed * (this.mods.speedMult || 1);
    if (u.side === 'player') {
      const I = this.inst;
      if (I.goblin && this.time < 5) s *= 1 + I.goblin.speed / 100;
      if (I.wolf) { const t = this.currentTarget(); if (t && t.hp < t.maxHp * 0.5) s *= 1 + I.wolf.speed / 100; }
    }
    s *= 1 + ((u.traits.agile || 0) * this.T.agile.pct) / 100;
    if (u.bl?.burst && this.time < u.bl.burst.sec) s *= 1 + u.bl.burst.speed; // 혈통(고블린 기습): 전투 초반 충전 속도
    if (u.bl?.rage) s *= 1 + Math.min(u.bl.rage.cap, Math.floor((u.taken || 0) / (u.maxHp * u.bl.rage.step)) * u.bl.rage.speed); // 혈통(오크): 이번 전투에서 받은 피해에 비례해 충전 속도 증가
    if (u.overgrowth > 0 && this.mods.overgrownSpeedMult) s *= this.mods.overgrownSpeedMult;
    if (u.chill && u.chill.left > 0) s *= Math.max(0.2, 1 - (u.chill.stacks * this.T.drench.pct) / 100); // 속박(침수 키 drench): 충전 속도 감소 = 쿨타임이 길어짐
    return s;
  }
  evaOf(u) {
    let e = u.eva + (this.mods.evaAdd || 0) - (u.side === 'player' ? 0 : (u.traits.frenzy || 0) * this.T.frenzy.evaLoss); // 플레이어의 광란 회피 감소는 능력치(화면 표시)에 이미 들어 있다
    if (u.overgrowth > 0 && this.mods.overgrownEvaPenalty) e -= this.mods.overgrownEvaPenalty;
    if (u.bl?.burst && this.time < u.bl.burst.sec) e += u.bl.burst.eva; // 혈통(고블린 기습)
    e = Math.max(0, Math.min(this.cfg.derive.evaCap, e)); // 회피 상한은 derive.evaCap 하나로
    return evaEffective(this.cfg, e); // 소프트캡: 회피가 높을수록 올려도 덜 오른다
  }
  dmgMultOf(u) {
    let m = 1 + ((u.traits.frenzy || 0) * this.T.frenzy.pct) / 100;
    for (const b of u.buffs) m += b.dmgMult;
    m += u.dmgBonus || 0; // 큰 파츠 보너스
    return m * this.cfg.globalDamageMult * (u.bl?.dmgMult || 1) * (u.bl?.lowHp && u.hp <= u.maxHp * u.bl.lowHp.at ? 1 + u.bl.lowHp.dmg : 1); // 혈통(인간 적응자·오크 전투광기): 주는 직접 피해
  }
  takenMultOf(u) {
    let m = 1 - Math.min(0.6, ((u.traits.hardened || 0) * this.T.hardened.pct) / 100);
    if (u.overgrowth >= this.cfg.overgrowth.bigTargetAt) m += this.cfg.overgrowth.dmgTakenAdd;
    m += u.takenBonus || 0;
    return m;
  }

  currentTarget() {
    const alive = this.enemies.filter((e) => !e.dead);
    if (!alive.length) return null;
    const t = this.enemies[this.target];
    return t && !t.dead ? t : alive[0];
  }

  update(dt) {
    if (this.result) return;
    dt *= this.cfg.battleSpeed;
    this.time += dt;
    for (const u of this.all()) {
      if (u.dead) continue;
      this.tickStatus(u, dt);
      if (u.dead) continue;
      if (u.stun > 0) { u.stun -= dt; continue; }
      if (u.webbed > 0) { u.webbed -= dt; continue; }
      const sp = this.speedOf(u);
      // 스킬은 쿨타임이 끝난 순서대로 대기열에 서고, 한 스킬을 쓰면 skillGap초 뒤에 다음 스킬이 나간다.
      u.gcd = (u.gcd || 0) - dt;
      for (const s of u.skills) {
        if (s.ready || s.queued) continue;
        s.t += dt * sp * (s.type === 'magic' ? 1 + ((u.traits.quicken || 0) * this.T.quicken.pct) / 100 : 1); // 주문 가속: 마법 스킬만
        if (s.t >= s.cd) {
          const over = (s.t - s.cd) / Math.max(0.01, sp); // 이번 틱에서 쿨타임이 끝난 뒤 지난 시간(같은 틱에 끝난 스킬의 순서를 가르는 데 쓴다)
          s.t = s.cd;
          if (s.manual) { s.ready = true; this.emit('ready', { u, s }); }
          else { s.queued = true; s.doneAt = this.time - over; (u.queue ??= []).push(s); }
        }
      }
      if (u.queue?.length) {
        u.queue.sort((a, b) => a.doneAt - b.doneAt);
        const gap = this.cfg.skillGap ?? 0;
        while (u.queue.length && u.gcd <= 0 && !this.result && !u.dead) {
          const s = u.queue.shift(); s.queued = false;
          this.useSkill(u, s);
          u.gcd = Math.max(u.gcd, -dt) + gap;
        }
      }
      if (this.result) return;
    }
  }

  // 수동 지정 스킬 발동
  fireManual(skillIdx) {
    const s = this.player.skills[skillIdx];
    if (!s || !s.ready || this.result || this.player.stun > 0) return false;
    this.useSkill(this.player, s);
    return true;
  }

  useSkill(u, s) {
    s.t = 0; s.ready = false; s.queued = false;
    if (s.fromTail && u.tailCuts?.has(s.partUid)) return; // 잘린 꼬리의 스킬은 그 전투에서 못 쓴다
    const fz = u.traits.frenzy || 0, FZ = this.T.frenzy; // 광란의 대가: 시전하려는 순간 확률로 집중이 흐트러져 그 스킬의 쿨타임이 처음부터 다시 돈다(시전 실패)
    if (fz && FZ.resetPct && rnd() * 100 < Math.min(FZ.resetMax ?? 60, fz * FZ.resetPct)) {
      this.sk(u, s).fail++;
      this.say(`${u.name}: 광란! ${s.name} 시전 실패 — 쿨타임 다시`, 'dim'); this.emit('float', { u, text: '시전 실패', cls: 'miss' });
      return;
    }
    const R = this.sk(u, s); R.uses++;
    if (s.type === 'buff') {
      u.buffs.push({ dmgMult: s.buff.dmgMult, left: s.buff.dur });
      this.say(`${u.name}: ${s.name}! (피해 +${Math.round(s.buff.dmgMult * 100)}%)`, 'buff');
      this.emit('skill', { u, s });
      return;
    }
    if (s.barrier) { // 베리어: 자신에게 보호막. 양 = 마공 × 위력, 일정 시간 뒤 사라진다(독·출혈 같은 지속 피해는 막지 못한다)
      const amt = Math.round(u.matk * s.power * (u.side === 'player' ? (this.cfg.skillBase?.int?.mult ?? 1) : 1) * this.cfg.globalDamageMult);
      const cap = Math.round(u.maxHp * (this.cfg.barrierCapPct ?? 0.6));
      R.shield += amt;
      u.shield = Math.min(cap, Math.max(u.shield || 0, 0) + amt); u.shieldLeft = s.barrier;
      this.say(`${u.name}: ${s.name}! (보호막 ${u.shield})`, 'buff');
      this.emit('float', { u, text: `보호막 ${amt}`, cls: 'status' });
      this.emit('skill', { u, s });
      return;
    }
    const target = u.side === 'player' ? this.currentTarget() : this.player;
    if (!target) return;
    this.emit('skill', { u, s });
    const hits = s.hits || 1;
    u.castMul = u.side === 'player' ? this.castInstinct(u) : 1;
    s._fxDone = false;
    for (let i = 0; i < hits && !target.dead && !u.dead; i++) this.hit(u, target, s);
    if (u.side === 'player' && this.inst.manticore && !target.dead && !u.dead && rnd() * 100 < this.inst.manticore.chance) { // 맨티코어 본능: 한 번 더
      this.emit('float', { u, text: '한 번 더', cls: 'status' });
      s._fxDone = false;
      for (let i = 0; i < hits && !target.dead && !u.dead; i++) this.hit(u, target, s);
    }
    u.castMul = 1;
    if (u.tail && !s.fromTail && !target.dead && !u.dead) { // 꼬리치기: 매 공격마다 살아 있는 꼬리가 각각 추가타
      const alive = u.tail.tails.filter((x) => !u.tailCuts?.has(x.uid));
      for (const tl of alive) { if (target.dead || u.dead) break; this.tailHit(u, target, tl); } // 꼬리마다 각각 추가타(합치지 않고 따로 표시)
    }
  }

  // 종족 본능: 스킬 순서로 정해지는 피해 배수(미노타우로스 처음 세 번, 사이클롭스 네 번째마다, 임프 세 번째마다, 하피 회피 뒤)
  castInstinct(u) {
    const I = this.inst, n = ++this.casts;
    let m = 1;
    if (I.minotaur && n <= 3) m *= I.minotaur.mult;
    if (I.cyclops && n % 4 === 0) m *= I.cyclops.mult;
    if (I.imp && n % 3 === 0) m *= I.imp.mult;
    if (u.dodged) { m *= 1.5; u.dodged = false; }
    return m;
  }
  // 종족 본능: 시간·대상·상대의 약화로 정해지는 직접 피해 배수
  hitInstinct(a, t) {
    const I = this.inst;
    let m = 1;
    if (a.side === 'player') {
      m *= a.castMul || 1;
      if (I.human) m *= 1 + (I.human.per / 100) * Math.min(8, a.raceKinds || 0);
      if (I.ifrit) m *= 1 + Math.min(I.ifrit.max, this.time * I.ifrit.per) / 100;
      if (I.sahagin) {
        if (this.streak.t !== t) this.streak = { t, n: 0 };
        m *= 1 + Math.min(I.sahagin.max, this.streak.n++ * I.sahagin.per) / 100;
      }
    } else {
      if (I.insect) m *= 1 - Math.min(I.insect.max, (a.weakened || 0) * I.insect.per) / 100;
      if (I.gargoyle && this.time < 7) m *= 1 - I.gargoyle.cut / 100;
    }
    return m;
  }
  // 적 체질: 방어·치명타까지 계산한 한 대의 피해를 마지막에 바꾼다(지속 피해에는 쓰지 않는다)
  natureHit(t, dmg, magic) {
    const N = t.nature;
    if (!N) return dmg;
    if (N.key === 'shell') return Math.max(dmg * N.floorPct, dmg - N.cut);
    if (N.key === 'thick') return dmg > N.cap ? N.cap + (dmg - N.cap) * N.over : dmg;
    if (N.key === 'smooth' && magic) return dmg * N.magic;
    return dmg;
  }

  // 꼬리 추가타: 항상 명중, 치명타 없음, 위력 = 그 꼬리의 칸 수 × 등급 × 칸당 위력(config.tail)
  tailHit(a, t, tl) {
    const fzv = a.fear && a.fear.left > 0 && this.T.fear ? Math.min(0.6, (a.fear.stacks * this.T.fear.pct) / 100) : 0;
    let dmg = a.atk * tl.power * (this.cfg.skillBase?.str?.mult ?? 1) * this.dmgMultOf(a) * (1 - fzv) * this.cfg.defConstant / (this.cfg.defConstant + t.def) * this.takenMultOf(t);
    dmg = this.natureHit(t, dmg, false);
    dmg = Math.max(1, Math.round(dmg));
    const R = this.sk(a, { name: '꼬리 추가타', type: 'phys' }); R.uses++; R.hits++; R.dmg += dmg; if (dmg > R.max) R.max = dmg;
    this.damage(t, dmg, a, '', true); // 숫자는 아래에서 '꼬리 N'으로 따로 띄운다(일반 공격과 구분)
    this.emit('float', { u: t, text: `꼬리 ${dmg}`, cls: 'tail' });
    this.say(`${a.name}의 꼬리 추가타 → ${t.name} ${dmg}`, 'tail');
  }

  hit(a, t, s) {
    const sure = s.sure || s.bound?.sure;
    const A = this.cfg.accuracy || { min: 0 };
    const hitCh = Math.max(A.min ?? 0, Math.min(A.max ?? 100, (s.acc ?? 100) + (a.acc || 0) - (s.fromArm ? (a.armAcc || 0) : 0)));
    if (!sure && rnd() * 100 >= hitCh) {
      this.sk(a, s).miss++;
      this.emit('float', { u: t, text: '빗나감', cls: 'miss' });
      this.say(`${a.name}의 ${s.name} → ${t.name} 빗나감`, 'dim');
      return;
    }
    const HP = t.side === 'player' ? this.inst.harpy : null;
    if (HP && this.time >= (t.nextDodge ?? HP.sec)) { // 하피 본능: 정해진 시간마다 공격 하나를 반드시 피한다
      t.nextDodge = this.time + HP.sec; t.dodged = true;
      this.sk(a, s).eva++;
      this.emit('float', { u: t, text: '훌쩍 피함', cls: 'miss' });
      this.say(`${a.name}의 ${s.name} → ${t.name} 하피 본능으로 피함`, 'dim');
      return;
    }
    if (!sure && !(s.type === 'magic' && t.nature?.key === 'dry') && rnd() * 100 < this.evaOf(t)) {
      this.sk(a, s).eva++;
      this.emit('float', { u: t, text: '회피', cls: 'miss' });
      this.say(`${a.name}의 ${s.name} → ${t.name} 회피`, 'dim');
      return;
    }
    const magic = s.type === 'magic';
    const base = s.base || (magic ? 'int' : 'str'); // 스킬 피해의 바탕: 힘·민첩·지능
    const stat = base === 'int' ? a.matk : a.atk; // 물리는 힘 기반(민첩은 회피·명중·속도)
    const nb = (k) => (s.bound ? (s.bound[k] || 0) : (a.traits[k] || 0)); // 스킬에 귀속된 특성(플레이어는 낸 파츠의 것만)
    const fz = (u) => (u.fear && u.fear.left > 0 && this.T.fear ? Math.min(0.6, (u.fear.stacks * this.T.fear.pct) / 100) : 0); // 공포: 공격력·방어력 감소
    let dmg = stat * s.power * (a.side === 'player' ? (this.cfg.skillBase?.[base]?.mult ?? 1) : 1) * this.dmgMultOf(a) * (1 - fz(a));
    if (magic && a.bl?.magicMult) dmg *= a.bl.magicMult; // 혈통(스켈레톤): 마법 피해
    if (!magic && base !== 'int' && a.bl?.burst && this.time < a.bl.burst.sec) dmg *= 1 + a.bl.burst.str; // 혈통(고블린 기습): 힘 감소
    dmg *= this.hitInstinct(a, t);
    if (magic && a.traits.arcane) dmg *= 1 + (a.traits.arcane * this.T.arcane.pct) / 100; // 비전 증폭: 마법 전용
    if (a.traits.hunter && t.hp / t.maxHp <= this.T.hunter.hp / 100) dmg *= 1 + (a.traits.hunter * this.T.hunter.pct) / 100; // 사냥꾼: 약해진 적에게
    const crit = rnd() < Math.min(0.75, this.cfg.critChance + ((a.traits.keen || 0) * this.T.keen.pct) / 100);
    if (crit) dmg *= this.cfg.critMult;
    const C = this.cfg.defConstant;
    const ign = Math.min(0.6, (s.pierce || 0) + (magic ? Math.min(nb('spellpierce'), this.T.spellpierce.max) * this.T.spellpierce.pct : Math.min(nb('pierce'), this.T.pierce.max) * this.T.pierce.pct) / 100);
    dmg *= C / (C + (magic ? t.mdef : t.def) * (1 - fz(t)) * (1 - ign)); // 스킬 고유 pierce(산성 등) + 관통·마력 관통 특성이 무시하는 방어 비율
    dmg *= this.takenMultOf(t);
    if (a.minHitPct) dmg = Math.max(dmg, a.minHitPct * t.maxHp * Math.min(1.5, s.power || 0)); // 적의 최소 타격: 내 최대 체력 비례(초반 1짜리 피해 방지)
    dmg = this.natureHit(t, dmg, magic);
    if (t.side === 'player' && this.inst.golem) dmg = Math.min(dmg, (t.maxHp * this.inst.golem.cap) / 100);
    dmg = Math.max(1, Math.round(dmg));
    if (a.side === 'player') {
      if (this.inst.insect) t.weakened = (t.weakened || 0) + 1;
      if (this.inst.naga) for (const x of t.skills) if (!x.queued) x.t = Math.max(0, x.t - this.inst.naga.sec);
    } else if (this.inst.orc) for (const x of t.skills) x.t += this.inst.orc.sec; // 다 찬 스킬은 다음 계산에서 순서대로 나간다
    { const R = this.sk(a, s); R.hits++; R.dmg += dmg; if (crit) R.crit++; if (dmg > R.max) R.max = dmg; }
    this.damage(t, dmg, a, crit ? 'crit' : '');
    if (a.side === 'player' && this.inst.ghoul && !t.eaten && t.hp < t.maxHp * 0.5) { // 구울 본능: 적마다 한 번
      t.eaten = true; this.heal(a, (a.maxHp * this.inst.ghoul.heal) / 100); this.note('구울 본능: 체력 회복');
    }
    this.say(`${a.name}의 ${s.name} → ${t.name} ${dmg}${crit ? ' (치명타)' : ''}`, a.side === 'player' ? 'mine' : 'theirs');

    if (t.traits.counter && t.side === 'player' && !s._counter && !t.dead && !a.dead && this.cfg.counter) { // 12/24 반격(임시 수치): 가장 쿨타임이 짧은 공격 스킬 기준
      const CN = this.cfg.counter, n = t.traits.counter;
      if (rnd() * 100 < Math.min(CN.maxChance, n * CN.chancePerStack)) {
        const atk = t.skills.filter((x) => (x.type === 'phys' || x.type === 'magic') && x.power > 0 && !x.barrier && !x.broken).sort((p, q) => p.cd - q.cd)[0];
        if (atk) { this.say(`${t.name}의 반격!`, 'mine'); this.hit(t, a, { ...atk, hits: 1, power: atk.power * Math.min(CN.maxPower, n * CN.powerPerStack), name: '반격 ' + atk.name, _counter: true, _fxDone: true, sure: true }); }
      }
    }
    const lsN = s.bound ? (s.bound.lifesteal || 0) : (a.traits.lifesteal || 0), venomN = s.bound ? (s.bound.venom || 0) : (a.traits.venom || 0); // 플레이어는 스킬을 낸 파츠의 특성만
    if (lsN && !(this.cfg.noLifestealTargetRaces || []).includes(t.race) && this.resistOf(t, 'coldblood') < 1) this.heal(a, Math.max(this.cfg.lifestealMin ?? 0, (dmg * Math.min(lsN, this.T.lifesteal.max || 99) * this.T.lifesteal.pct) / 100 * (this.mods.lifestealMult || 1)) * (1 - this.resistOf(t, 'coldblood')), 'steal'); // 냉혈: 흡혈 회복 감소
    if (t.traits.spiked && !a.dead) { // 12/24 마법 피해도 반사(같은 비율)
      const r = Math.max(1, Math.round((dmg * t.traits.spiked * this.T.spiked.pct) / 100));
      this.damage(a, r, t, 'reflect');
    }
    const dotBase = stat * s.power; // 지속 피해(독·출혈·점화)의 바탕: 그 스킬의 공격 능력치 × 위력(방어·치명타·전체 피해 배수는 안 탐)
    if (!s._fxDone) { // 다단 히트: 독·출혈·기절은 스킬 한 번에 한 번만
      s._fxDone = true;
      const RR = this.sk(a, s);
      if (venomN) this.addDot(t, 'poison', dotBase * (this.T.venom.pct / 100) * Math.min(venomN, this.T.venom.maxStack || 1) * (a.side === 'player' ? 1 + (a.fx?.venomMult || 0) : 1), this.T.venom.dur, RR); // 맹독 중첩: 초당 피해 × 중첩(최대 maxStack)
      if (this.T.drench && nb('drench')) this.addChill(t, nb('drench')); // 침수 파츠 수만큼 한 번에 중첩
      if (this.T.fear && nb('fear')) this.addFear(t);
      if (magic && nb('ignite')) this.addDot(t, 'burn', dotBase * (this.T.ignite.pct / 100) * Math.min(nb('ignite'), this.T.ignite.maxStack || 1), this.T.ignite.dur, RR, a.side === 'player' ? { dbl: a.fx?.igniteDouble || 0 } : null); // 점화: 마법 전용 화상
      if (s.bound?.bleed) this.addDot(t, 'bleed', dotBase * (this.T.bleed.pct / 100) * Math.min(s.bound.bleed, this.T.bleed.maxStack || 1), this.T.bleed.dur, RR, a.side === 'player' ? { burst: a.fx?.bleedBurst || 0, by: a } : null);
      if (s.bound?.stun) this.stunUnit(t);
      for (const e of s.effects || []) {
        if (e.type === 'stun') this.stunUnit(t);
        else this.addDot(t, e.type, e.dps, e.dur, RR);
      }
    }
    if (a.traits.execution && !t.dead && t.hp / t.maxHp <= this.T.execution.pct / 100) {
      t.tenacityUsed = true;
      this.note(`${a.name}이(가) ${t.name} 처형`);
      this.say(`${a.name}이(가) ${t.name}을(를) 처형!`, 'big');
      this.damage(t, t.hp, a, 'crit', true);
    }
  }

  // 저항 특성: 중첩당 해당 상태이상의 피해(초당 수치)를 pct% 줄이고 3중첩이면 사실상 면역. 독=해독, 출혈=응혈, 화상=방염
  resistOf(u, trait) { if (u.bleedRes && trait === 'clot') return Math.max(u.bleedRes, u.dotRes || 0, Math.min(1, ((u.traits[trait] || 0) * (this.T[trait]?.pct || 0)) / 100)); /* 스켈레톤 종족 보너스: 출혈만 내성 */
    if (u.dotRes && (trait === 'antidote' || trait === 'clot')) return Math.max(u.dotRes, Math.min(1, ((u.traits[trait] || 0) * (this.T[trait]?.pct || 0)) / 100)); /* 스켈레톤 종족 보너스: 독·출혈 내성 */ return Math.min(1, ((u.traits[trait] || 0) * (this.T[trait]?.pct || 0)) / 100); }
  // 기절: 멈추지 않는다. 충전 중이던 스킬의 쿨타임만 처음부터 다시(준비 완료된 수동 스킬은 유지). 부동 특성은 이 효과를 막을 확률(중첩 3이면 면역).
  stunUnit(t) {
    if (t.dead) return;
    if (rnd() < this.resistOf(t, 'steadfast')) { this.emit('float', { u: t, text: '저항', cls: 'status' }); return; }
    let any = false;
    for (const s of t.skills) if (!s.ready && s.t > 0) { s.t = 0; s.queued = false; any = true; }
    if (t.queue) t.queue = t.queue.filter((s) => s.queued);
    this.emit('float', { u: t, text: any ? '쿨 초기화' : '기절', cls: 'status' });
  }
  // 침수(물 속성): 맞은 쪽의 충전 속도를 pct%씩(중첩 max) dur초 동안 늦춘다. 다시 맞으면 시간이 갱신된다.
  addChill(u, n = 1) {
    if (u.dead) return;
    const T = this.T.drench;
    if (rnd() < this.resistOf(u, 'steadfast') || rnd() < this.resistOf(u, 'waterproof')) { this.emit('float', { u, text: '저항', cls: 'status' }); return; } // 속박 저항(방수 키): 속박 저항
    const st = Math.min(T.max, (u.chill && u.chill.left > 0 ? u.chill.stacks : 0) + n);
    u.chill = { stacks: st, left: T.dur };
    this.emit('float', { u, text: `속박 ${st}`, cls: 'status' });
  }
  // 공포: 맞은 쪽의 공격력·방어력을 pct%씩(중첩 max) dur초 동안 깎는다. 다시 맞으면 시간이 갱신된다.
  addFear(u) {
    if (u.dead) return;
    const T = this.T.fear;
    if (rnd() < this.resistOf(u, 'steadfast')) { this.emit('float', { u, text: '저항', cls: 'status' }); return; }
    const st = Math.min(T.max, (u.fear && u.fear.left > 0 ? u.fear.stacks : 0) + 1);
    u.fear = { stacks: st, left: T.dur };
    this.emit('float', { u, text: `공포 ${st}`, cls: 'status' });
  }
  addDot(u, kind, dps, dur, R = null, X = null) {
    if (u.dead) return;
    const res = this.resistOf(u, { poison: 'antidote', bleed: 'clot', burn: 'fireproof' }[kind]);
    if (res >= 1) return;
    dps *= 1 - res;
    const same = u.dots.filter((d) => d.kind === kind);
    if (same.length >= this.T.maxDotStacks) { same.sort((a, b) => a.left - b.left)[0].left = dur; if (!(kind === 'bleed' && X?.burst)) return; }
    if (kind === 'bleed' && X?.burst && same.length >= 3) { // 출혈 폭발(종족 보너스): 네 번째 출혈이 쌓이는 순간 남은 출혈 피해의 burst 비율을 즉시 입히고 출혈을 해제
      const cur = [...same, { dps: dps * this.cfg.globalDamageMult, left: dur }];
      const total = cur.reduce((n, d) => n + d.dps * d.left, 0) * X.burst, n = Math.max(1, Math.round(total));
      u.dots = u.dots.filter((d) => d.kind !== 'bleed');
      this.say(`${X.by.name}: 출혈 폭발! ${u.name}에게 ${n}`, 'big');
      this.emit('float', { u, text: `출혈 폭발 ${n}`, cls: 'crit' });
      if (R) { R.dot += n; }
      { const dk = this.stats.dots[u.side === 'player' ? 'player' : 'enemy']; dk.bleed = (dk.bleed || 0) + n; }
      this.damage(u, n, X.by, 'dot', true);
      return;
    }
    const tick = this.T[{ poison: 'venom', bleed: 'bleed', burn: 'ignite' }[kind]]?.tick || 1; // 트레잇에 적힌 피해 간격(초)
    u.dots.push({ kind, dps: dps * this.cfg.globalDamageMult, left: dur, R, tick, timer: 0, acc: 0, dbl: X?.dbl || 0 });
  }

  // kind: 'steal'(흡혈, 타격마다 숫자) | 'regen'(재생·언데드 등 지속 회복은 1 이상 모일 때마다 숫자)
  heal(u, amt, kind = 'regen') {
    if (u.dead || amt <= 0) return;
    amt *= (this.mods.healMult || 1) * (u.bl?.healMult ?? 1); // 혈통(스켈레톤): 회복 효과 감소
    const gain = Math.min(u.maxHp, u.hp + amt) - u.hp;
    u.hp += gain;
    if (gain <= 0) return;
    this.stats.heal[u.side === 'player' ? 'player' : 'enemy'][kind === 'steal' ? 'steal' : 'regen'] += gain;
    if (kind === 'steal') {
      this.emit('float', { u, text: `+${gain < 1 ? gain.toFixed(1) : Math.round(gain)}`, cls: 'heal' });
    } else {
      u.healAcc = (u.healAcc || 0) + gain;
      if (u.healAcc >= 1) { const n = Math.floor(u.healAcc); u.healAcc -= n; this.emit('float', { u, text: `+${n}`, cls: 'heal regen' }); }
    }
  }

  damage(u, amt, src, cls = '', noFloat = false) {
    if (u.dead) return;
    if (u.shield > 0 && cls !== 'dot') { // 보호막이 먼저 막는다
      const ab = Math.min(u.shield, amt);
      u.shield -= ab; amt -= ab;
      if (u.side === 'player') this.stats.blocked += ab;
      if (ab > 0 && !noFloat) this.emit('float', { u, text: `막음 ${Math.round(ab)}`, cls: 'status' });
      if (u.shield <= 0) u.shield = 0;
      if (amt <= 0) return;
    }
    if (u.tail?.cutters.length && u.side === 'player' && cls !== 'dot' && cls !== 'reflect' && u.hp > u.maxHp * u.tail.cutPct && u.hp - amt < u.maxHp * u.tail.cutPct) { // 꼬리자르기: 한 번에 큰 피해는 살아 있는 꼬리 하나(무작위)가 대신 받는다(전부 무효). 그 꼬리는 이 전투에서 추가타·스킬 중단, 다음 전투에 복구
      const alive = u.tail.cutters.filter((x) => !u.tailCuts?.has(x.uid));
      if (alive.length) {
        const tl = alive[Math.floor(rnd() * alive.length)];
        (u.tailCuts ??= new Set()).add(tl.uid); this.stats.tailCuts = (this.stats.tailCuts || 0) + 1;
        this.note(`꼬리자르기! ${tl.name}이(가) ${Math.round(amt)} 피해를 대신 받음`);
        this.say(`${u.name}: 꼬리자르기! (${tl.name}이(가) ${Math.round(amt)} 피해를 대신 받음)`, 'buff');
        if (!noFloat) this.emit('float', { u, text: '꼬리자르기', cls: 'status' });
        return;
      }
    }
    { const real = Math.min(amt, Math.max(0, u.hp)); if (u.side === 'player') { this.stats.taken += real; if (cls === 'reflect') this.stats.reflectTaken += real; } else { this.stats.dealt += real; if (cls === 'reflect') this.stats.reflectDealt += real; } }
    u.hp -= amt;
    if (u.side === 'player' && cls !== 'reflect') u.taken = (u.taken || 0) + Math.max(0, Math.min(amt, u.hp + amt)); // 이번 전투에서 받은 체력 피해(오크 혈통)
    if (u.side === 'player' && cls !== 'dot' && cls !== 'reflect') u.hitsTaken = (u.hitsTaken || 0) + 1; // 파츠 손상 굴림용
    if (!noFloat) this.emit('float', { u, text: Math.round(amt), cls });
    if (u.side === 'player' && u.hp > 0) this.lowHp(u); // 체력이 임계 아래로 처음 내려가면 파츠 손상 기록
    if (u.hp <= 0) {
      const tn = u.side === 'player' ? (u.traits.tenacity || 0) : Math.min(1, u.traits.tenacity || 0); // 플레이어: 온전한(손상 없는) 불굴 파츠 수만큼 발동, 적: 전투마다 1회
      if (!u.tenacityUsed && tn > (u.tenacityN || 0)) {
        u.tenacityN = (u.tenacityN || 0) + 1; u.hp = 1;
        if (u.tenacityN >= tn) u.tenacityUsed = true; // 더 쓸 불굴이 없음
        this.note(`${u.name} 불굴 발동`);
        this.say(`${u.name}: 불굴! 체력 1로 버팀${u.side === 'player' && tn > 1 ? ` (남은 불굴 ${tn - u.tenacityN})` : ''}`, 'big');
        this.emit('float', { u, text: '불굴', cls: 'status' });
        this.reviveNote(u, u.side === 'player' ? 0 : undefined); // 플레이어는 임의 파츠 대신 불굴 파츠 자신이 손상된다(전투 뒤 main.applyPartDamage)
        return;
      }
      if (u.side === 'player' && this.inst.skeleton && !u.rebuilt) { // 스켈레톤 본능: 전투마다 한 번 다시 조립
        u.rebuilt = true; u.hp = Math.max(1, Math.round((u.maxHp * this.inst.skeleton.hp) / 100));
        this.note(`${u.name} 다시 조립`);
        this.say(`${u.name}: 다시 조립! 체력 ${this.inst.skeleton.hp}%로 일어섬`, 'big');
        this.emit('float', { u, text: '다시 조립', cls: 'status' });
        return;
      }
      const LV = this.T.lifevessel;
      if (LV && (u.traits.lifevessel || 0) > (u.vesselUsed || 0)) { // 라이프 베슬: 죽을 때 이 전투 동안 전투력 +pct%, 체력 hp%로 부활(파츠는 파손)
        u.vesselUsed = (u.vesselUsed || 0) + 1; u.hp = Math.round(u.maxHp * LV.hp / 100);
        u.buffs.push({ dmgMult: LV.pct / 100, left: 1e9 });
        this.note(`${u.name} 라이프 베슬로 부활`);
        this.say(`${u.name}: 라이프 베슬! 체력 ${LV.hp}%로 부활, 전투력 +${LV.pct}%`, 'big');
        this.emit('float', { u, text: '라이프 베슬', cls: 'status' });
        this.reviveNote(u);
        return;
      }
      u.hp = 0; u.dead = true;
      this.say(`${u.name} 쓰러짐`, 'big');
      this.checkEnd();
    }
  }

  // 파츠 손상 기록: 체력이 dmgAt[i] 비율 이하로 처음 내려가면 그 칸에 해당하는 수만큼 파츠에 손상을 준다(전투 뒤 적용). 부활하면 reviveParts개.
  lowHp(u) {
    const C = this.cfg.partDamage; if (!C) return;
    u.lowFlags ??= {}; u.lowEvents ??= [];
    for (const th of C.thresholds || []) if (u.hp / u.maxHp <= th.hp && !u.lowFlags[th.hp]) { u.lowFlags[th.hp] = 1; u.lowEvents.push(th.parts); }
  }
  reviveNote(u, parts) { const C = this.cfg.partDamage; if (!C) return; u.lowEvents ??= []; if (parts !== 0) u.lowEvents.push(parts ?? C.reviveParts ?? 3); u.lowFlags ??= {}; for (const th of C.thresholds || []) if (u.hp / u.maxHp <= th.hp) u.lowFlags[th.hp] = 1; }

  tickStatus(u, dt) {
    if (u.chill) { u.chill.left -= dt; if (u.chill.left <= 0) u.chill = null; }
    if (u.fear) { u.fear.left -= dt; if (u.fear.left <= 0) u.fear = null; }
    if (u.traits.barrier && this.T.barrier && !u.dead) { // 배리어(특성): 전투 시작과 cd초마다 자신에게 보호막. 양 = 마공(지능) × 계수 × 중첩
      if (!u.barrierDone) { // 전투 시작 때 한 번만(깨져도 다시 만들지 않음)
        const B = this.T.barrier; u.barrierDone = true;
        const amt = Math.round(u.matk * B.coef * u.traits.barrier * (u.side === 'player' ? (this.cfg.skillBase?.int?.mult ?? 1) : 1) * this.cfg.globalDamageMult);
        const cap = Math.round(u.maxHp * (this.cfg.barrierCapPct ?? 0.6));
        const R = this.sk(u, { name: '배리어(특성)', type: 'magic' }); R.shield += amt;
        u.shield = Math.min(cap, Math.max(u.shield || 0, 0) + amt); u.shieldLeft = B.dur;
        this.emit('float', { u, text: `보호막 ${amt}`, cls: 'status' });
      }
    }
    if (u.shield > 0 && (u.shieldLeft -= dt) <= 0) { u.shield = 0; u.shieldLeft = 0; }
    for (const b of u.buffs) b.left -= dt;
    u.buffs = u.buffs.filter((b) => b.left > 0);
    let dot = 0; const dotKinds = {}; // 이번에 들어간 지속 피해(독·출혈·점화)를 종류별로 모아 전투 기록에 남긴다
    for (const d of u.dots) {
      const step = Math.min(dt, d.left);
      d.acc += d.dps * step; d.timer += step; // 피해는 tick초마다 모아서 한 번에 준다(끝날 때 못 채운 간격의 피해는 사라진다)
      if (d.timer >= d.tick - 1e-9) {
        const hitAcc = d.acc * (1 + (d.dbl || 0)); // 점화 두 번 타(종족 보너스): 틱마다 한 번 더, 두 번째는 dbl 비율
        dot += hitAcc; dotKinds[d.kind] = (dotKinds[d.kind] || 0) + hitAcc; if (d.R) d.R.dot += hitAcc;
        { const dk = this.stats.dots[u.side === 'player' ? 'player' : 'enemy']; dk[d.kind] = (dk[d.kind] || 0) + hitAcc; }
        d.acc = 0; d.timer = 0;
      }
      d.left -= dt;
    }
    u.dots = u.dots.filter((d) => d.left > 0);
    if (dot > 0) {
      u.dotAcc = (u.dotAcc || 0) + dot;
      if (u.dotAcc >= 1) { const n = Math.floor(u.dotAcc); u.dotAcc -= n; this.damage(u, n, null, 'dot'); }
      if (u.side === 'player') for (const [k, v] of Object.entries(dotKinds)) { const n = Math.round(v); if (n > 0) this.say(`${u.name}: ${{ poison: '독', bleed: '출혈', burn: '점화' }[k] || k} 피해 ${n}`, 'dot'); }
    }
    if (u.nature?.key === 'regrow' && !u.dots.length) this.heal(u, u.maxHp * u.nature.heal * dt); // 아무는 몸
    if (u.side === 'player') this.tickInstinct(u, dt);
    if (u.traits.regen) this.heal(u, (u.maxHp * u.traits.regen * this.T.regen.pct) / 100 / 2 * dt); // 2초당 pct%
    if (this.mods.undeadRegenPct && (this.cfg.undeadRaces || []).includes(u.race)) this.heal(u, (u.maxHp * this.mods.undeadRegenPct) / 100 * dt);
  }

  // 시간에 따라 도는 종족 본능(드라이어드 회복, 트롤 회복, 리자드맨 보호막)
  tickInstinct(u, dt) {
    const I = this.inst;
    if (u.dead) return;
    if (I.dryad) this.heal(u, ((u.maxHp * I.dryad.regen) / 100) * dt);
    if (I.troll && !u.regrown && u.hp < u.maxHp * 0.5) {
      u.regrown = true; this.heal(u, (u.maxHp * I.troll.heal) / 100);
      this.note('트롤 본능: 체력 회복'); this.emit('float', { u, text: '살이 차오름', cls: 'status' });
    }
    if (I.lizard && this.time >= (u.nextScale ?? 0)) {
      u.nextScale = this.time + 8;
      const amt = Math.round((u.maxHp * I.lizard.shield) / 100);
      u.shield = Math.max(u.shield || 0, amt); u.shieldLeft = Math.max(u.shieldLeft || 0, 8);
      this.emit('float', { u, text: `비늘 ${amt}`, cls: 'status' });
    }
  }

  checkEnd() {
    if (this.player.dead) this.result = 'lose';
    else if (this.enemies.every((e) => e.dead)) this.result = 'win';
    if (this.result) this.emit('end', this.result);
  }
}

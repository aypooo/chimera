// 종족별 파츠 도감 데이터 추출. 사용: node race-parts-data.mjs <chimera 저장소 경로> > data.json
import { readFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const root = process.argv[2].replace(/\/?$/, '/');
const B = await import(root + 'src/body.js');
const load = (f) => JSON.parse(readFileSync(`${root}data/${f}.json`));
const D = Object.fromEntries(['config', 'body', 'parts', 'traits', 'enemies', 'environments'].map((f) => [f, load(f)]));
const sh = (c) => execSync(c, { cwd: root }).toString().trim();
const SLOT = { arm: '팔', leg: '다리', head: '머리', torso: '몸통', organ: '장기', wing: '날개', tail: '꼬리' };
const ST = { str: '힘', agi: '민첩', vit: '건강', int: '지능', dur: '내구', spi: '정신' };
const BASE = { str: '힘', int: '지능', agi: '민첩', hybrid: '힘·민첩' };
const G = D.config.grades.names;
const fill = (t) => String(t.desc || '').replace(/\{(\w+)\}/g, (_, k) => t[k] ?? `{${k}}`);
const used = new Set();
const parts = Object.entries(D.parts).filter(([k, v]) => !k.startsWith('_') && v && v.slot).map(([id, def]) => {
  const s = B.partShape(D, id, 0);
  const at = new Set((s.attach || []).map((c) => c.join(',')));
  const cells = new Set(s.cells.map((c) => c.join(',')));
  const grid = [];
  for (let y = 0; y < s.h; y++) { let r = ''; for (let x = 0; x < s.w; x++) { const k = x + ',' + y; r += cells.has(k) ? (at.has(k) && def.slot !== 'torso' && def.slot !== 'organ' ? 'A' : 'X') : '.'; } grid.push(r); }
  const real = B.partStats(D, { id, level: 1, organs: [], extraTraits: [], q: 0 }); // 1레벨 실제값(등급·랭크 배수, 크기 보너스 반영)
  const traits = B.defTraits(D, id); traits.forEach((t) => used.add(t));
  const sk = def.skill;
  return {
    id, name: def.name, race: def.race, slot: SLOT[def.slot] || def.slot, grade: G[def.grade] || def.grade, rank: def.rank, core: !!def.core,
    grid, cells: s.cells.length, organSlots: def.slot === 'organ' ? (def.slots || 1) : 0,
    socket: def.sockets ? `${D.body.socketNames?.[def.sockets.type] || def.sockets.type} ${def.sockets.count}칸` : (def.socket ? `${D.body.socketNames?.[def.socket] || def.socket}에 넣음` : ''),
    stats: Object.entries(real).map(([k, v]) => [ST[k] || k, Math.round(v * 10) / 10, def.stats[k]]),
    traits: traits.map((t) => D.traits[t]?.name || t), traitIds: traits,
    scout: 0, taken: Math.round((B.sizeBonus(D, id).taken || 0) * 100),
    skill: sk ? { name: sk.name, type: sk.type === 'magic' ? '마법' : sk.type === 'phys' ? '물리' : sk.type === 'buff' ? '강화' : sk.type, base: BASE[sk.base] || '', cd: sk.cd, power: sk.power, hits: sk.hits || 1, acc: sk.acc ?? null, sure: !!sk.sure, desc: sk.desc || '' } : null,
  };
});
const races = Object.entries(D.enemies.races).map(([id, r]) => ({ id, name: r.name, rank: r.rank, bonus: (D.config.raceBonus[id] || []).map((b) => `${b.at}개: ${b.text}`) }));
if (!races.find((r) => r.id === 'human')) races.unshift({ id: 'human', name: '인간', rank: 'D', bonus: (D.config.raceBonus.human || []).map((b) => `${b.at}개: ${b.text}`) });
const traits = [...used].map((t) => ({ id: t, name: D.traits[t]?.name || t, desc: D.traits[t] ? fill(D.traits[t]) : '' }));
const at = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') + ' KST';
console.log(JSON.stringify({ at, commit: sh('git rev-parse --short HEAD'), version: 'v' + readFileSync(new URL('../VERSION', import.meta.url), 'utf8').trim(), races, parts, traits }));

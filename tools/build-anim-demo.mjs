// 전투 연출 시범 페이지(한 파일)를 만든다: node tools/build-anim-demo.mjs [출력 경로]
// 게임 본체(main.js·index.html)는 건드리지 않고, 파츠 그림·데이터만 그대로 가져다 쓴다.
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const data = Object.fromEntries(['config', 'body', 'parts', 'traits', 'enemies', 'environments'].map((f) => [f, JSON.parse(read(`data/${f}.json`))]));
const js = ['data', 'body', 'sprites', 'pixelparts', 'musclepaint', 'gauntpaint', 'bonepaint', 'symbolpaint', 'charpaint', 'handparts', 'art', 'view34', 'animdemo']
  .map((m) => read(`src/${m}.js`).replace(/^import[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '').replace(/^export\s+/gm, ''))
  .join('\n');
const css = `
:root{color-scheme:dark}*{box-sizing:border-box}
body{margin:0;background:#15111c;color:#e8e2f0;font:14px/1.5 system-ui,'Noto Sans KR',sans-serif}
header{padding:10px 14px;border-bottom:1px solid #2c2438}header b{font-size:15px}header span{color:#9a90ad;font-size:12px;display:block}
#stage{position:relative;margin:10px auto;max-width:900px;height:min(62vw,360px);min-height:290px;background:linear-gradient(#1d1729,#241a30);border:1px solid #2c2438;border-radius:10px;overflow:hidden;touch-action:manipulation}
#stage:after{content:'';position:absolute;left:0;right:0;bottom:36px;height:2px;background:#3a2f4a}
.slot{position:absolute;bottom:38px;width:45%;display:flex;justify-content:center}#slotL{left:2%}#slotR{right:2%}
.bodybox{position:relative}.bodyin{position:absolute;inset:0;transform-origin:50% 100%}.mirror{transform:scaleX(-1)}
.part{position:absolute;cursor:pointer;will-change:transform}.part:hover{outline:1px dashed #ffffff40}
.pa{width:100%;height:100%;display:block;overflow:visible;image-rendering:pixelated;pointer-events:none}
.bar{position:absolute;top:10px;width:38%;height:10px;background:#0006;border:1px solid #3a2f4a;border-radius:6px;overflow:hidden}.bar i{display:block;height:100%;transition:width .2s;background:linear-gradient(90deg,#d9534f,#ef8f6b)}
#barL{left:4%}#barR{right:4%}#barR i{margin-left:auto}
.fx{position:absolute;pointer-events:none;z-index:5}
.spark{width:6px;height:6px;border-radius:1px}.flash{width:44px;height:44px;border-radius:50%;background:radial-gradient(#fff,#fff0 70%)}
.num{font-weight:800;color:#ffe9a8;text-shadow:0 1px 0 #000,0 0 6px #000;font-size:18px}
.dust{width:12px;height:12px;border-radius:50%;background:#bba}.ring{width:60px;height:60px;border-radius:50%;border:3px solid}
.orb{width:16px;height:16px;border-radius:50%}
#note{min-height:24px;text-align:center;color:#cfc6e0;font-size:13px}
.ctl{display:flex;flex-wrap:wrap;gap:8px 14px;justify-content:center;padding:8px 12px;max-width:900px;margin:0 auto}
.ctl button,.ctl select{background:#2a2036;color:#eee;border:1px solid #453a58;border-radius:8px;padding:7px 12px;font:inherit}.ctl label{display:flex;align-items:center;gap:6px}
.help{max-width:900px;margin:6px auto;padding:0 14px;color:#a59bb8;font-size:12px}`;
const body = `<header><b>키메라 · 전투 연출 시범</b><span>게임의 파츠 그림과 배치 그대로, 파츠가 따로 움직입니다. 파츠를 눌러 그 파츠의 스킬 연출을 볼 수 있어요.</span></header>
<div id="stage"><div class="bar" id="barL"><i id="hpL" style="width:100%"></i></div><div class="bar" id="barR"><i id="hpR" style="width:100%"></i></div><div class="slot" id="slotL"></div><div class="slot" id="slotR"></div></div>
<div id="note">파츠를 눌러 보세요</div>
<div class="ctl"><label>시점 <select id="view"><option value="34" selected>45도(새 그림)</option><option value="front">정면(게임 그림)</option></select></label><label><input type="checkbox" id="auto" checked> 자동 전투</label>
<label><input type="checkbox" id="snap" checked> 회전 10°씩 끊기</label>
<label>프레임 <select id="fps"><option value="12" selected>12fps(도트 느낌)</option><option value="24">24fps</option><option value="0">부드럽게</option></select></label>
<label>속도 <select id="spd"><option value="0.5">0.5배</option><option value="1" selected>1배</option><option value="2">2배</option></select></label>
<button id="bHit">피격만</button><button id="bBreak">파츠 파손</button></div>
<div class="help">연출 종류: 팔=휘두르기, 다리=내려찍기, 머리=박치기·물기, 마법 스킬=주문(구슬 발사), 강화=파동. 피격은 몸 흔들림·번쩍임에 몸통에서 먼 파츠일수록 늦게 흔들리는 스프링을 더했습니다.</div>`;
const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>키메라 · 전투 연출 시범</title><meta name="claude:search" content="몬스터 신체 부위를 이어 붙인 캐릭터 두 명이 서로 공격하는 도트 전투 연출 시범 페이지. 파츠를 누르면 휘두르기, 내려찍기, 박치기, 주문 같은 동작이 나오고 피격 때는 몸이 흔들리고 번쩍이며 파츠가 시간차로 떨린다. 어두운 배경의 2D 도트 오토배틀러 연출 프로토타입."><style>${css}</style></head><body>${body}<script>globalThis.CHIMERA_DATA=${JSON.stringify(data)};</script><script type="module">\n${js}\n</script></body></html>`;
const out = process.argv[2] || new URL('chimera-anim-demo.html', root).pathname;
writeFileSync(out, html);
console.log('wrote', out, html.length);

// 파일 하나로 묶기: 서버 없이 더블클릭으로 열 수 있는 chimera-play.html을 만든다.
// 사용: node tools/bundle.mjs [출력 경로]
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const data = Object.fromEntries(['config', 'body', 'parts', 'traits', 'enemies', 'environments'].map((f) => [f, JSON.parse(read(`data/${f}.json`))]));
const js = ['data', 'body', 'combat', 'map', 'bot', 'sprites', 'pixelparts', 'musclepaint', 'gauntpaint','bonepaint','symbolpaint','charpaint', 'handparts', 'humanparts', 'art', 'audio', 'battlefx', 'main']
  .map((m) => read(`src/${m}.js`).replace(/^import[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '').replace(/^export\s+/gm, ''))
  .join('\n');
// 빌드 정보: 버전 번호(VERSION 파일, 큰 변경 때만 수동으로 올림)·짧은 커밋·빌드 시각(KST). 커밋 안 한 변경이 있으면 '+'가 붙는다.
import { execSync } from 'node:child_process';
const sh = (c) => { try { return execSync(c, { cwd: new URL('../', import.meta.url).pathname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const dirty = sh('git status --porcelain -- src data style.css index.html') ? '+' : '';
const kst = new Date(Date.now() + 9 * 3600e3).toISOString().slice(5, 16).replace('T', ' ');
const build = { n: Number(read('VERSION').trim()) || 0, sha: sh('git rev-parse --short HEAD') || 'local', at: kst, dirty };
const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', `<style>\n${read('style.css')}\n</style>`)
  .replace('<script type="module" src="src/main.js"></script>', () => `<script>globalThis.CHIMERA_DATA = ${JSON.stringify(data)}; globalThis.CHIMERA_BUILD = ${JSON.stringify(build)};</script>\n<script type="module">\n${js}\n</script>`);
const out = process.argv[2] || new URL('chimera-play.html', root).pathname;
writeFileSync(out, html);
console.log('wrote', out, html.length, 'bytes');

// 참고 문서(docs/)도 같이 다시 만든다. 프로젝트 공유 폴더가 있으면 거기에도 복사한다.
try { execSync(`node ${new URL('./gen-docs.mjs', import.meta.url).pathname}`, { stdio: 'ignore' }); execSync(`node ${new URL('./gen-race-parts.mjs', import.meta.url).pathname}`, { stdio: 'ignore' }); const ref = '/mnt/project-files/prototype/ref/'; if (existsSync('/mnt/project-files/prototype/')) { mkdirSync(ref, { recursive: true }); for (const f of readdirSync(new URL('../docs/', import.meta.url))) copyFileSync(new URL(`../docs/${f}`, import.meta.url), ref + f); } } catch (e) { console.log('docs 생성 건너뜀', e.message); }

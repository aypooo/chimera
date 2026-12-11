// 파일 하나로 묶기: 서버 없이 더블클릭으로 열 수 있는 chimera-play.html을 만든다.
// 사용: node tools/bundle.mjs [출력 경로]
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const data = Object.fromEntries(['config', 'body', 'parts', 'traits', 'enemies', 'environments'].map((f) => [f, JSON.parse(read(`data/${f}.json`))]));
const js = ['data', 'body', 'combat', 'map', 'bot', 'art', 'audio', 'main']
  .map((m) => read(`src/${m}.js`).replace(/^import[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '').replace(/^export\s+/gm, ''))
  .join('\n');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', `<style>\n${read('style.css')}\n</style>`)
  .replace('<script type="module" src="src/main.js"></script>', () => `<script>globalThis.CHIMERA_DATA = ${JSON.stringify(data)};</script>\n<script type="module">\n${js}\n</script>`);
const out = process.argv[2] || new URL('chimera-play.html', root).pathname;
writeFileSync(out, html);
console.log('wrote', out, html.length, 'bytes');

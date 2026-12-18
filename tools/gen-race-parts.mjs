// 종족별 파츠 도감 생성: docs/race-parts.html (번들 때 gen-docs와 함께 실행, ref/로 복사됨)
// 사용: node tools/gen-race-parts.mjs [출력 파일]
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const root = new URL('../', import.meta.url).pathname;
const out = process.argv[2] || `${root}docs/race-parts.html`;
const data = execFileSync(process.execPath, [new URL('./race-parts-data.mjs', import.meta.url).pathname, root], { maxBuffer: 1 << 28 }).toString();
const tpl = readFileSync(new URL('./race-parts-template.html', import.meta.url), 'utf8');
writeFileSync(out, tpl.replace('__DATA__', () => data.replace(/<\//g, '<\\/')));
console.log('도감 생성', out);

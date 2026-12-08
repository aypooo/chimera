// 데이터 로딩. data/*.json을 읽고, 수치 패널에서 바꾼 config는 localStorage 값으로 덮어쓴다.
const FILES = ['config', 'body', 'parts', 'traits', 'enemies', 'environments'];
// v2: 예전에는 config 전체를 저장해서, 데이터 파일의 밸런스 수정이 저장된 옛 값에 덮였다. 이제는 바꾼 값만 저장한다.
export const CONFIG_KEY = 'chimera.config.override.v2';

export async function loadData() {
  // 한 파일 번들(tools/bundle.mjs)로 만든 경우 데이터가 페이지에 들어 있다
  const entries = globalThis.CHIMERA_DATA ? Object.entries(structuredClone(globalThis.CHIMERA_DATA)) : await fetchAll();
  return finish(Object.fromEntries(entries));
}

async function fetchAll() {
  return Promise.all(
    FILES.map(async (f) => {
      const res = await fetch(`data/${f}.json`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`data/${f}.json 로드 실패 (${res.status})`);
      return [f, await res.json()];
    })
  );
}

function finish(data) {
  data.defaultConfig = structuredClone(data.config);
  let saved = null;
  try { saved = localStorage.getItem(CONFIG_KEY); } catch { /* 저장소 없음 */ }
  if (saved) {
    try { deepMerge(data.config, JSON.parse(saved)); } catch { /* 무시 */ }
  }
  for (const k of Object.keys(data)) {
    if (data[k] && typeof data[k] === 'object') delete data[k]._comment;
  }
  return data;
}

export function deepMerge(target, src) {
  for (const [k, v] of Object.entries(src)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object') deepMerge(target[k], v);
    else target[k] = v;
  }
  return target;
}

// 기본값과 다른 값만 남긴다(수치 패널·전투 속도에서 바꾼 것만 저장되게)
export function configDiff(cur, def) {
  const out = {};
  for (const [k, v] of Object.entries(cur)) {
    if (k === '_comment') continue;
    if (v && typeof v === 'object' && !Array.isArray(v) && def?.[k] && typeof def[k] === 'object') {
      const d = configDiff(v, def[k]);
      if (Object.keys(d).length) out[k] = d;
    } else if (JSON.stringify(v) !== JSON.stringify(def?.[k])) out[k] = v;
  }
  return out;
}

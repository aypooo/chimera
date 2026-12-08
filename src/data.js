// 데이터 로딩. data/*.json을 읽고, 수치 패널에서 바꾼 config는 localStorage 값으로 덮어쓴다.
const FILES = ['config', 'body', 'parts', 'traits', 'enemies', 'environments'];
export const CONFIG_KEY = 'chimera.config.override';

export async function loadData() {
  const entries = await Promise.all(
    FILES.map(async (f) => {
      const res = await fetch(`data/${f}.json`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`data/${f}.json 로드 실패 (${res.status})`);
      return [f, await res.json()];
    })
  );
  const data = Object.fromEntries(entries);
  data.defaultConfig = structuredClone(data.config);
  const saved = localStorage.getItem(CONFIG_KEY);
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

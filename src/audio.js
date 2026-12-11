// BGM 재생 관리자. 상황(bgmMood)에 맞는 곡을 루프로 틀고, 바뀔 때 크로스페이드한다.
// 곡 소스는 둘 중 하나: ① 파일(BGM_TRACKS[bgmMood].src, assets/bgm/ 아래 mp3/ogg) ② 코드로 만든 임시 곡(synth).
// 파일이 없거나 불러오지 못하면 자동으로 synth를 쓴다. 파일 곡으로 교체할 때는 BGM_TRACKS의 src만 채우면 된다.
// 출처·라이선스는 assets/bgm/CREDITS.md 에 곡마다 적는다(확인하지 못한 곡은 넣지 않는다).
// 브라우저는 사용자 입력 전에는 소리를 막으므로, 첫 터치·클릭에서 unlockAudio()를 불러 시작한다.

const BGM_KEY = 'chimera.bgm.v1';
const BGM_TRACKS = {
  // synth: 코드로 만든 임시 곡 — bpm, 조(루트 MIDI), 코드 진행(루트 반음 오프셋), 패드 파형, 베이스·아르페지오·타악 여부
  explore: { src: null, synth: { bpm: 72, root: 50, prog: [0, -4, -2, -5], scale: [0, 3, 5, 7, 10], pad: 'triangle', bass: true, arp: 0.5, drums: 0, vol: 0.55 } },
  battle: { src: null, synth: { bpm: 128, root: 45, prog: [0, 0, -4, -2], scale: [0, 2, 3, 7, 8], pad: 'sawtooth', bass: true, arp: 1, drums: 1, vol: 0.5 } },
  boss: { src: null, synth: { bpm: 148, root: 41, prog: [0, 1, 0, -2], scale: [0, 1, 3, 7, 8], pad: 'sawtooth', bass: true, arp: 1, drums: 2, vol: 0.5 } },
  altar: { src: null, synth: { bpm: 56, root: 52, prog: [0, 5, 3, 7], scale: [0, 4, 7, 11, 14], pad: 'sine', bass: false, arp: 0.25, drums: 0, vol: 0.6 } },
};

let bgmCtx = null, bgmMaster = null, bgmVol = 0.5, bgmMuted = false, bgmMood = null, bgmWant = null, bgmCur = null;
try { const s = JSON.parse(localStorage.getItem(BGM_KEY)); if (s) { bgmVol = s.vol ?? bgmVol; bgmMuted = !!s.muted; } } catch { /* 저장소 없음 */ }
const bgmSave = () => { try { localStorage.setItem(BGM_KEY, JSON.stringify({ vol: bgmVol, muted: bgmMuted })); } catch { /* 저장소 없음 */ } };
const bgmMtof = (m) => 440 * 2 ** ((m - 69) / 12);

export function unlockAudio() {
  if (bgmCtx) { if (bgmCtx.state === 'suspended') bgmCtx.resume(); return; }
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!AC) return;
  bgmCtx = new AC();
  bgmMaster = bgmCtx.createGain();
  bgmMaster.gain.value = bgmMuted ? 0 : bgmVol;
  bgmMaster.connect(bgmCtx.destination);
  if (bgmWant) setMood(bgmWant);
}
export function bgmState() { return { vol: bgmVol, muted: bgmMuted, mood: bgmMood, ready: !!bgmCtx }; }
export function setBgmVolume(v) { bgmVol = Math.max(0, Math.min(1, v)); bgmSave(); if (bgmMaster) bgmMaster.gain.setTargetAtTime(bgmMuted ? 0 : bgmVol, bgmCtx.currentTime, 0.1); }
export function setBgmMuted(m) { bgmMuted = !!m; bgmSave(); if (bgmMaster) bgmMaster.gain.setTargetAtTime(bgmMuted ? 0 : bgmVol, bgmCtx.currentTime, 0.1); }

// 상황이 바뀌면 호출. 같은 곡이면 그대로 둔다.
export function setMood(name) {
  bgmWant = name;
  if (!bgmCtx || !BGM_TRACKS[name] || name === bgmMood) return;
  bgmMood = name;
  const old = bgmCur;
  const g = bgmCtx.createGain();
  g.gain.value = 0;
  g.connect(bgmMaster);
  g.gain.setTargetAtTime(1, bgmCtx.currentTime, 0.5);
  bgmCur = { name, gain: g, stop: startTrack(BGM_TRACKS[name], g) };
  if (old) { old.gain.gain.setTargetAtTime(0, bgmCtx.currentTime, 0.5); setTimeout(() => { old.stop(); old.gain.disconnect(); }, 2500); }
}

function startTrack(T, out) {
  if (T.src) { // 파일 곡: 불러오지 못하면 synth로 대체
    const a = new Audio(T.src); a.loop = true; a.crossOrigin = 'anonymous';
    let fallback = null, ok = false;
    const src = bgmCtx.createMediaElementSource(a); src.connect(out);
    a.addEventListener('canplay', () => { ok = true; });
    a.addEventListener('error', () => { if (!fallback && T.synth) fallback = startSynth(T.synth, out); });
    a.play().catch(() => { if (!ok && !fallback && T.synth) fallback = startSynth(T.synth, out); });
    return () => { a.pause(); a.src = ''; if (fallback) fallback(); };
  }
  return startSynth(T.synth, out);
}

// 코드로 만드는 임시 곡: 16스텝 시퀀서(앞서 예약). 패드(코드)·베이스·아르페지오·킥/하이햇.
function startSynth(S, out) {
  const bgmStep = 60 / S.bpm / 4; // 16분음표
  let t = bgmCtx.currentTime + 0.1, n = 0, alive = true, timer = 0;
  const tone = (type, f, when, dur, v, dest = out) => {
    const o = bgmCtx.createOscillator(), g = bgmCtx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(v * S.vol, when + Math.min(0.05, dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(dest); o.start(when); o.stop(when + dur + 0.05);
  };
  const noise = (when, dur, v, hp) => {
    const len = Math.max(1, Math.floor(bgmCtx.sampleRate * dur)), buf = bgmCtx.createBuffer(1, len, bgmCtx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = bgmCtx.createBufferSource(), f = bgmCtx.createBiquadFilter(), g = bgmCtx.createGain();
    s.buffer = buf; f.type = 'highpass'; f.frequency.value = hp;
    g.gain.setValueAtTime(v * S.vol, when); g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(when);
  };
  const kick = (when) => {
    const o = bgmCtx.createOscillator(), g = bgmCtx.createGain();
    o.frequency.setValueAtTime(140, when); o.frequency.exponentialRampToValueAtTime(40, when + 0.14);
    g.gain.setValueAtTime(0.9 * S.vol, when); g.gain.exponentialRampToValueAtTime(0.0001, when + 0.2);
    o.connect(g); g.connect(out); o.start(when); o.stop(when + 0.25);
  };
  const bgmTick = () => {
    if (!alive) return;
    while (t < bgmCtx.currentTime + 0.4) {
      const bar = Math.floor(n / 16) % S.prog.length, s = n % 16, r = S.root + S.prog[bar];
      if (s === 0) for (const iv of [0, S.scale[2], S.scale[3]]) tone(S.pad, bgmMtof(r + 12 + iv), t, bgmStep * 16, 0.12);
      if (S.bass && s % 4 === 0) tone('sine', bgmMtof(r - 12), t, bgmStep * 3.5, 0.34);
      if (S.arp && s % Math.round(2 / S.arp) === 0) {
        const deg = S.scale[(s / 2 + bar) % S.scale.length | 0];
        tone('square', bgmMtof(r + 24 + deg), t, bgmStep * 1.6, 0.05);
      }
      if (S.drums) {
        if (s % 4 === 0) kick(t);
        if (s % 2 === 1) noise(t, 0.04, 0.12, 7000);
        if (S.drums > 1 && (s === 4 || s === 12)) noise(t, 0.14, 0.2, 1800);
      }
      t += bgmStep; n++;
    }
    timer = setTimeout(bgmTick, 100);
  };
  bgmTick();
  return () => { alive = false; clearTimeout(timer); };
}

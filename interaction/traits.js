// Au revoir - interaction: personality (dog-library runtime/personality.js traits, -1..1) + habits, per breed by default.
// A new breed with no entry gets neutral traits; a custom dog can pass its own { energy, sociability, curiosity, confidence, habits }.
export const BREED_TRAITS = {
  milk: { energy: 0.2, sociability: 0.8, curiosity: 0.3, confidence: 0.1, habits: ['checkIn'] },
  dachshund: { energy: 0, sociability: 0.3, curiosity: 0.9, confidence: 0.3, habits: ['sniffer'] },
  corgi: { energy: 0.5, sociability: 0.6, curiosity: 0.3, confidence: 0.5, habits: ['zoomies'] },
  pom: { energy: 0.6, sociability: 0.3, curiosity: 0.5, confidence: -0.3, habits: ['alert'] },
  jindo: { energy: 0.1, sociability: -0.4, curiosity: 0.2, confidence: 0.8, habits: ['lookout', 'marker'] },
  'border-collie': { energy: 0.9, sociability: 0.4, curiosity: 0.6, confidence: 0.5, habits: ['watcher', 'zoomies'] },
};
export const PRESETS = {
  breed: { name: '견종 기본' },
  calm: { name: '차분', energy: -0.8, sociability: 0.2, curiosity: -0.2, confidence: 0.3 },
  lively: { name: '활발', energy: 0.9, sociability: 0.6, curiosity: 0.3, confidence: 0.5 },
  curious: { name: '호기심', energy: 0.3, sociability: 0, curiosity: 1, confidence: 0.3 },
  shy: { name: '수줍음', energy: -0.2, sociability: -0.7, curiosity: 0.2, confidence: -0.8 },
};
export const DEFAULT_NAMES = { milk: '밀크', dachshund: '소시', corgi: '콩이', pom: '솜이', jindo: '백구', 'border-collie': '보리' };
export const HABIT_NAMES = { checkIn: '자주 눈 맞춤', sniffer: '냄새 탐정', zoomies: '우다다', alert: '작은 것에 예민', lookout: '높은 데서 망보기', marker: '영역 표시', watcher: '움직이는 것 지켜보기' };

export function traitsFor(breedId, preset = 'breed') {
  const base = { energy: 0, sociability: 0, curiosity: 0, confidence: 0, habits: [], ...(BREED_TRAITS[breedId] || {}) };
  const p = PRESETS[preset]; if (!p || preset === 'breed') return base;
  const { name, ...t } = p; return { ...base, ...t };
}
/** trait -1..1 -> multiplier lo..1..hi (as personality.js) */
export const mul = (x, lo, hi) => 1 + (x >= 0 ? x * (hi - 1) : -x * (lo - 1));

import { sound, unlockAudio } from './sound/index.js';

export { unlockAudio };
export function pop({ volume = 0.5 } = {}) {
  return Boolean(sound('pop', { volume }));
}

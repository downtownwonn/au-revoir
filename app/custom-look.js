import { applyCoat } from './look/coat.js';
import { normalizeLook } from './look/look.js';

export function loadLook(breedId) {
  try { const v = localStorage.getItem('au-revoir-look-' + breedId); return v ? JSON.parse(v) : null; } catch { return null; }
}
export async function applyCustomLook(pet, look) {
  const q = new URLSearchParams(location.search);
  // the owner's coat (?coat=0 = the breed's own coat, for comparisons)
  const lk = q.get('coat') === '0' ? null : normalizeLook(look);
  if (lk && pet.breed) {
    try {
      const rig = await fetch(`../dog-library/breeds/${pet.breed.folder}/${pet.breed.files.rig}`).then((r) => r.json());
      pet.coat = applyCoat(pet, rig, lk);
    } catch (e) { console.warn('custom look: coat not applied', e); }
  }
  return pet;
}

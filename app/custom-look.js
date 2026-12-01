// Au revoir app - the slot for custom dog looks (맞춤 외형). Developed separately (see dog-breed-experiment/PERSONALIZATION.md:
// texture-only changes on the breed's base model, UV / rig / animation untouched). Until then this does nothing.
//   look = loadLook(breedId)           the owner's saved look for this dog, or null (localStorage 'au-revoir-look-<id>')
//   applyCustomLook(pet, look)         called once right after loadDog(), before the dog is added to the scene
export function loadLook(breedId) {
  try { const v = localStorage.getItem('au-revoir-look-' + breedId); return v ? JSON.parse(v) : null; } catch { return null; }
}
export function applyCustomLook(pet, look) {
  if (!look) return pet;
  // (to be filled in by the custom-look work: e.g. swap pet.skinned.material.map for the owner's coat texture)
  return pet;
}

// Au revoir - official dog library (dog-library/, integration 2026-11-29)
// One entry point for every map / page that needs a dog:
//
//   import { loadBreeds, loadDog } from '../dog-library/index.js';
//   const breeds = await loadBreeds();                       // breeds.json (6 breeds, status, known issues)
//   const dog = await loadDog('corgi', { env });             // -> createCharacter(...) result
//   scene.add(dog.root); ... dog.update(dt) every frame; dog.animator.sit() / lie() / sleep() / ...
//
// The model, rig and character data of a breed always come from the SAME folder (breeds/<id>/): texture fixes, triangle
// numbers and bone lists only fit their own model.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createCharacter } from './runtime/character.js';
export { createCharacter, MILK_HEIGHT_M, GARDEN_UNITS_PER_METRE } from './runtime/character.js';
export { WAG_LEVELS, BODY_PRESETS } from './runtime/animator-generic.js';

export const LIBRARY_BASE = new URL('./', import.meta.url);
const url = (p) => new URL(p, LIBRARY_BASE).href;
let manifest = null;

// the breed list (breeds.json). cache: false re-reads it
export async function loadBreeds({ cache = true } = {}) {
  if (!manifest || !cache) manifest = await fetch(url('breeds.json'), { cache: 'no-cache' }).then((r) => r.json());
  return manifest.breeds;
}

export async function getBreed(id) {
  const b = (await loadBreeds()).find((x) => x.id === id);
  if (!b) throw new Error(`dog-library: unknown breed '${id}'`);
  return b;
}

// raw files of a breed: { breed, gltf, rig, profile }. bust: add ?v=<time> to skip the browser cache (after a rebuild)
export async function loadBreedFiles(id, { loader = null, bust = false } = {}) {
  const breed = await getBreed(id), dir = `breeds/${breed.folder}/`, q = bust ? '?v=' + Date.now() : '';
  const ld = loader || new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [gltf, rig, profile] = await Promise.all([
    ld.loadAsync(url(dir + breed.files.model) + q),
    fetch(url(dir + breed.files.rig) + q).then((r) => r.json()),
    fetch(url(dir + breed.files.character) + q).then((r) => r.json()),
  ]);
  return { breed, gltf, rig, profile };
}

// a living dog. opts go to createCharacter: env (environment map for the dog material only), seed, standHeight
// (used when the breed has no heightMeters), animOpts. ignoreHeight: true shows every breed at standHeight (test pages)
export async function loadDog(id, { env = null, seed = 1, standHeight = 3.6, animOpts = {}, ignoreHeight = false, loader = null, bust = false } = {}) {
  const { breed, gltf, rig, profile } = await loadBreedFiles(id, { loader, bust });
  const prof = ignoreHeight ? { ...profile, world: { ...(profile.world || {}), heightMeters: { value: null } } } : profile;
  const dog = createCharacter({ gltf, rig, profile: prof, env, seed, standHeight, animOpts });
  dog.breed = breed;
  return dog;
}

export { THREE };

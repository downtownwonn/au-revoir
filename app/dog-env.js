// The soft studio reflection on the dog's felt (three's RoomEnvironment), baked (2026-12-24): working it out at every start
// took ~1.5 s on a laptop. app/dog-env.bin.gz = the finished prefiltered cube (6 faces x 6 sizes, half floats, mirrored in x
// because three mirrors cubes it did not render itself). Missing or broken: worked out live, as before.
//   bake (again after a three.js update): /app/?dog=milk&env=bake -> __dogEnvBake() downloads the file. off: ?env=live
import * as THREE from 'three';
const SIZE = 256, LODS = 6, MODE = new URLSearchParams(location.search).get('env');

export async function dogEnv(renderer) {
  if (!MODE) try {
    const response = await fetch(new URL('./dog-env.bin.gz', import.meta.url));
    if (!response.ok) throw 0;
    const data = await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); let at = 0;
    const faces = Array.from({ length: 6 }, () => ({ width: SIZE, height: SIZE, mipmaps: Array.from({ length: LODS }, (_, lod) => {
      const side = SIZE >> lod, mip = { width: side, height: side, data: new Uint16Array(data, at, side * side * 4) }; at += side * side * 8; return mip; }) }));
    if (at !== data.byteLength) throw 0;
    const cube = new THREE.CompressedCubeTexture(faces, THREE.RGBAFormat, THREE.HalfFloatType);
    Object.assign(cube, { isPMREMTexture: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.LinearSRGBColorSpace, needsUpdate: true });
    return cube;
  } catch {}
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
  const target = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04);
  if (MODE === 'bake') bake(renderer, target.texture);
  return target.texture;
}

function bake(renderer, map) {
  const material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, uniforms: { map: { value: map }, face: { value: 0 }, lod: { value: 0 }, side: { value: 1 } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform samplerCube map; uniform int face; uniform float lod, side; out vec4 c;
      void main() { vec2 p = gl_FragCoord.xy / side * 2. - 1.;
        vec3 d = face == 0 ? vec3(1., -p.y, -p.x) : face == 1 ? vec3(-1., -p.y, p.x) : face == 2 ? vec3(p.x, 1., p.y) : face == 3 ? vec3(p.x, -1., -p.y) : face == 4 ? vec3(p.x, -p.y, 1.) : vec3(-p.x, -p.y, -1.);
        c = textureLod(map, vec3(-d.x, d.yz), lod); }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), scene = new THREE.Scene(), parts = []; quad.frustumCulled = false; scene.add(quad);
  for (let face = 0; face < 6; face++) for (let lod = 0; lod < LODS; lod++) {
    const side = SIZE >> lod, copy = new THREE.WebGLRenderTarget(side, side, { type: THREE.HalfFloatType, depthBuffer: false }), pixels = new Uint16Array(side * side * 4);
    Object.assign(material.uniforms.face, { value: face }); material.uniforms.lod.value = lod; material.uniforms.side.value = side;
    renderer.setRenderTarget(copy); renderer.render(scene, new THREE.Camera()); renderer.setRenderTarget(null);
    renderer.readRenderTargetPixels(copy, 0, 0, side, side, pixels); copy.dispose();
    parts.push(pixels.map((v) => (v + 4) & 0xfff8));   // 7 mantissa bits: under 0.4 % off, and it packs far smaller
  }
  window.__dogEnvBake = async () => {
    const blob = await new Response(new Blob(parts).stream().pipeThrough(new CompressionStream('gzip'))).blob(), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'dog-env.bin.gz'; a.click(); return blob.size;
  };
}

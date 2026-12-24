import * as THREE from 'three';
import { U, SUN } from './common.js?v=621d3891';
import { Q as QL } from './quality.js?v=621d3891';
export function makeShadows(renderer) {
  const S = [QL.shadow, QL.shadow, QL.shadow], uL = { value: new THREE.Matrix4() }, uLP = { value: 0 };
  const rts = S.map(s => { const r = new THREE.WebGLRenderTarget(s, s, { format: THREE.RedFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); const d = new THREE.DepthTexture(s, s, THREE.FloatType); d.compareFunction = THREE.GreaterEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; r.depthTexture = d; return r; });
  U.uS0.value = rts[0].depthTexture; U.uS1.value = rts[1].depthTexture; U.uS2.value = rts[2].depthTexture;
  const z = SUN.clone(), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x), basis = () => { z.copy(SUN); x.set(0, 1, 0).cross(z).normalize(); y.copy(z).cross(x); }, scene = new THREE.Scene(), cam = Object.assign(new THREE.Camera(), { _reversedDepth: true }), c = new THREE.Vector3(); let n = 0;
  const DEP = [120, 260, 900];
  return { scene, uL, uLP, center: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
    update(cp, fwd, all, before) { n++; basis(); for (let i = 0; i < 3; i++) { if (!all && i === 1 && n % 2) continue; if (!all && i === 2 && n % 16 !== 1) continue; const R = U.uCR.value.getComponent(i), t = 2 * R / S[i]; c.copy(cp); const u = Math.round(c.dot(x) / t) * t, v = Math.round(c.dot(y) / t) * t, w = c.dot(z), D = DEP[i], m = U.uSM.value[i];
        m.set(x.x / R, x.y / R, x.z / R, -u / R, y.x / R, y.y / R, y.z / R, -v / R, z.x / (2 * D), z.y / (2 * D), z.z / (2 * D), .5 - w / (2 * D), 0, 0, 0, 1); uL.value.copy(m); uLP.value = i; before?.(i); renderer.setRenderTarget(rts[i]); renderer.clear(); renderer.render(scene, cam); } } };
}

// Трава у ног: пучки на сетке вокруг камеры, густота из масок (нет на снегу, в густом лесу, на скалах и в воде), качается на ветру
import * as THREE from 'three';
import { Q as QL } from './quality.js?v=64290685';
import { mat, GLSL_COMMON, GLSL_SHADOW, GLSL_TERRA, GLSL_VOUT, GLSL_FOUT } from './common.js?v=64290685';
export function makeGrass(scene) {
  const NB = 7, P = [], UV = [], I = []; // пучок: NB травинок по 4 вершины в высоту
  for (let b = 0; b < NB; b++) { const a = b / NB * 6.283 + b * 1.7, r = .03 + .09 * ((b * 37) % 7) / 7, x = Math.cos(a) * r, z = Math.sin(a) * r, w = .022 + .01 * (b % 3), dx = Math.cos(a + 1.57) * w, dz = Math.sin(a + 1.57) * w, lean = .18 + .12 * (b % 2), base = P.length / 3;
    for (let k = 0; k <= 3; k++) { const t = k / 3, s = 1 - t * .85; P.push(x - dx * s + Math.cos(a) * lean * t * t, t, z - dz * s + Math.sin(a) * lean * t * t, x + dx * s + Math.cos(a) * lean * t * t, t, z + dz * s + Math.sin(a) * lean * t * t); UV.push(0, t, b / NB, 1, t, b / NB); }
    for (let k = 0; k < 3; k++) { const o = base + k * 2; I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(I);
  const GN = QL.grass, SP = .36; g.instanceCount = GN * GN;
  const vs = `${GLSL_COMMON}${GLSL_TERRA}${GLSL_VOUT} out vec3 vW,vG; out vec3 vT; out float vH;
  void main(){int id=gl_InstanceID;vec2 c=vec2(float(id%${GN}),float(id/${GN}))-${GN / 2}.;vec2 o=floor(uCam.xz/${SP})*${SP};vec2 w=o+c*${SP};vec3 r=h32(w*1.37+.5);w+=(r.xy-.5)*${SP}*1.4;
   vec2 uv=nuv(w);vec4 L=textureLod(uHL,uv,0.);float wl=textureLod(uHW,uv,0.).r;float y=bsp(uH,uv);vec2 gr=textureLod(uHG,uv,0.).rg;vec4 X=textureLod(uHX,uv,0.);
   float mead=texture(uNoise,w/23.).g*.6+texture(uNoise,w/6.).b*.4;
   float dens=(1.-smoothstep(.3,.5,L.b))*(1.-smoothstep(.55,.85,L.a)*.85)*(1.-smoothstep(.5,.75,length(gr)))*step(wl,y-.03)*(1.-smoothstep(.3,.7,X.r))*smoothstep(.12,.32,mead);
   float d=length(w-uCam.xz);dens*=1.-smoothstep(${(GN * SP * .36).toFixed(2)},${(GN * SP * .48).toFixed(2)},d);
   float h=(.42+.55*r.z)*dens*(.75+.6*mead);vH=h;if(h<.05||!(inWorld(w)>2.)){gl_Position=vec4(0,0,-9,1);return;}
   float a=r.x*6.283;vec3 p=position;p=vec3(cos(a)*p.x-sin(a)*p.z,p.y,sin(a)*p.x+cos(a)*p.z);p.xz*=.8+.5*r.y;
   float t=p.y;p.y*=h;float wind=sin(uTime*1.7+w.x*.35+w.y*.21)*.5+sin(uTime*3.1+w.x*.9)*.25;p.x+=wind*.09*t*t;p.z+=wind*.05*t*t;
   vW=vec3(w.x,y-.03,w.y)+p;vG=normalize(vec3(-gr.x,1,-gr.y));vT=vec3(t,0.,r.z);emit(vW,vW);}`;
  const fs = `${GLSL_COMMON}${GLSL_SHADOW}${GLSL_TERRA}${GLSL_FOUT} in vec3 vW,vG; in vec3 vT; in float vH;
  void main(){float t=vT.x;vec3 V=normalize(uCam-vW);vec3 base=mix(vec3(.050,.085,.022),vec3(.13,.17,.05),vT.z);base=mix(base,vec3(.22,.20,.09),smoothstep(.75,1.,vT.z)*.6);vec3 al=mix(base*.55,base*1.25,t);
   if(vT.z>.93&&t>.85)al=mix(vec3(.75,.7,.2),vec3(.6,.3,.65),fract(vT.z*37.));
   vec3 N=normalize(vG+vec3(0,.3,0));float nl=dot(N,uSun);float sh=shadowAt(vW,N,0.);float tr=pow(sat(dot(-V,uSun)),2.)*.6;
   vec3 c=al/PI*uSunCol*sh*(sat(nl*.7+.3)+tr*t)*mix(.45,1.,t)+al*ambient(N,mix(.35,1.,t))+al*fireL(vW,N);fin(aerial(c,vW));}`;
  const m = mat({ vs, fs, side: THREE.DoubleSide }); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; scene.add(mesh); return mesh;
}

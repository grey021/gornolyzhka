// Вода: озёра и реки. Кольца сетки вокруг камеры, высота из карты уровня, течение из карты берегов
import * as THREE from 'three';
import { U, mat, GLSL_COMMON, GLSL_SHADOW, GLSL_TERRA, GLSL_VOUT, GLSL_FOUT, GLSL_SNOW } from './common.js?v=621d3891';

export const GLSL_WATER = /* glsl */`
float wlev(vec2 w,out float ok){vec2 c=nuv(w)*TN-.5;ivec2 i=ivec2(floor(c));vec2 f=c-vec2(i);float s=0.,ws=0.;
 for(int k=0;k<4;k++){ivec2 o=ivec2(k&1,k>>1);float h=texelFetch(uHW,clamp(i+o,ivec2(0),ivec2(int(TN)-1)),0).r;float wt=(o.x==1?f.x:1.-f.x)*(o.y==1?f.y:1.-f.y);if(h>-9000.){s+=h*wt;ws+=wt;}}
 ok=ws>.01?1.:0.;return ws>.01?s/ws:-1e4;}
`;

export function makeWater(scene) {
  const G = 192, h = G / 2;
  const build = ring => { const pos = [], ix = []; for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) pos.push(i - h, 0, j - h); const w = G + 1, lo = h / 2 + 2, hi = G - h / 2 - 2; for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { if (ring && i >= lo && i < hi && j >= lo && j < hi) continue; const a = j * w + i, b = a + 1, c = a + w, d = c + 1; ix.push(a, c, b, b, c, d); } const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(ix); return g; };
  const vs = `${GLSL_COMMON}${GLSL_TERRA}${GLSL_VOUT}${GLSL_WATER}
  in float lv; out vec3 vW; out float vOk; out float vD;
  void main(){float s=.4*exp2(lv);vec2 o=floor(uCam.xz/(2.*s))*2.*s;vec2 g=position.xz;vec2 w=o+g*s;vec2 dd=abs(w-uCam.xz)/(s*${h}.);float m=smoothstep(.78,.93,max(dd.x,dd.y));g-=fract(g*.5)*2.*m;w=o+g*s;w=clamp(w,WC-vec2(NR*.5-3.),WC+vec2(NR*.5-3.));
   float ok;float y=wlev(w,ok);float tg=bsp(uH,nuv(w));if(ok<.5)y=tg-2.5;vOk=ok;vD=y-tg;vW=vec3(w.x,y,w.y);emit(vW,vW);}`;
  const fs = `${GLSL_COMMON}${GLSL_SHADOW}${GLSL_TERRA}${GLSL_SNOW}
  in vec3 vW; in float vOk; in float vD; in vec4 vC,vP; layout(location=0) out vec4 oCol; layout(location=1) out vec4 oVel;
  vec2 wn(vec2 p,vec2 fl,float t){vec2 a=texture(uNoise,p/9.+fl*t*.11+vec2(t*.013,0)).rg-.5,b=texture(uNoise,p/3.3-fl*t*.05+vec2(0,t*.02)).ba-.5,c=texture(uNoise,p/1.1+fl*t*.25+vec2(t*.05,-t*.04)).rg-.5;return a*.5+b*.35+c*.22;}
  void main(){if(vOk<.05)discard;vec2 uv=nuv(vW.xz);float tg=bsp(uH,uv);float dep=vW.y-tg;if(dep<-.05)discard;
   vec4 X=texture(uHX,uv);vec2 fl=(X.ba*2.-1.)*X.g*2.2;float sp=X.g;
   vec3 V=normalize(uCam-vW);float d=length(uCam-vW);float t=uTime;
   // течение: две фазы, чтобы рябь не растягивалась
   float ph=fract(t*.25),ph2=fract(t*.25+.5);vec2 n1=wn(vW.xz,vec2(0),t)+wn(vW.xz+fl*ph*3.,vec2(0),0.)*sp*(1.-abs(ph*2.-1.))+wn(vW.xz+fl*ph2*3.+.37,vec2(0),0.)*sp*(1.-abs(ph2*2.-1.));
   float amp=mix(.10,.26,sp)*(1.-smoothstep(40.,500.,d)*.7);vec3 N=normalize(vec3(-n1.x*amp,1.,-n1.y*amp));
   float nv=max(dot(N,V),0.);float F=.02+.98*pow(1.-nv,5.);
   vec3 R=reflect(-V,N);vec3 refl=skyL(normalize(vec3(R.x,max(R.y,.03),R.z)));
   float sh=d<uCR.z?shadowAt(vW,vec3(0,1,0),0.):1.;sh*=mix(1.,texture(uHL,uv).r,uBake);
   vec3 H_=normalize(V+uSun);refl+=uSunCol*sh*ggx(max(dot(N,H_),0.),.07+.10*sp)*.9;
   // толща: поглощение по пути до дна
   float path=max(dep,0.)*(1.+1./max(V.y,.08))*.5;vec3 T=exp(-vec3(.45,.12,.10)*path*1.6);
   vec3 body=vec3(.010,.035,.032)*(uSunCol*sh/PI*.6+ambient(vec3(0,1,0),1.)+fireL(vW,vec3(0,1,0))*3.);
   float foam=smoothstep(.84,1.,texture(uNoise,vW.xz/1.7+fl*t*.4).r)*smoothstep(.05,.14,length(texture(uHG,uv).rg))*sp*.8+smoothstep(.07,0.,dep)*.3; // пена только на перекатах и тонкой полоской у берега
   vec3 fc=vec3(.85,.88,.9)*(uSunCol*sh/PI*max(uSun.y,0.)+ambient(vec3(0,1,0),1.));
   float tr=(T.r+T.g+T.b)/3.;vec3 c=refl*F+body*(1.-F)*(1.-tr);float a=1.-tr*(1.-F);
   c=mix(c,fc,foam*.7);a=mix(a,1.,foam*.7);float ef=smoothstep(0.,.6,dep)*smoothstep(.55,.95,vOk);a*=ef;c*=ef; // мягкий край вместо ступенек сетки
   vec3 ae=aerial(c,vW);oCol=vec4(min(ae,vec3(60.)),a);oVel=vec4((vC.xy/vC.w-vP.xy/vP.w)*.5*a,0,a);}`;
  const m = mat({ vs, fs, transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide });
  const add = (g, lv) => { g.setAttribute('lv', new THREE.InstancedBufferAttribute(new Float32Array(lv), 1)); g.instanceCount = lv.length; const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = 3000; scene.add(x); return x; };
  add(build(false), [0]); add(build(true), [1, 2, 3, 4, 5, 6, 7, 8]);
  return m;
}

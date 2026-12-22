// Общие юниформы, атмосфера (CPU LUT), GLSL-блоки освещения
import * as THREE from 'three';
const az = 52 * Math.PI / 180, el = 25 * Math.PI / 180;
export const SUN = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
export const NEAR = 4096, FAR = 48000, N = 2048, TRK = 64; // TRK: окно следов, м
export const U = { // единый набор: материалы ссылаются на одни и те же объекты
  uSun: { value: SUN }, uSunCol: { value: new THREE.Vector3() }, uSH: { value: [] }, uBounce: { value: new THREE.Vector3() }, uSky: { value: null },
  uVP: { value: new THREE.Matrix4() }, uPVP: { value: new THREE.Matrix4() }, uJit: { value: new THREE.Vector2() }, uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uFrame: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
  uSM: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] }, uS0: { value: null }, uS1: { value: null }, uS2: { value: null }, uCR: { value: new THREE.Vector3(14, 80, 480) },
  uH: { value: null }, uHG: { value: null }, uHL: { value: null }, uFH: { value: null }, uFG: { value: null }, uFL: { value: null },
  uPow: { value: null }, uTrk: { value: null }, uRock: { value: null }, uRockA: { value: null }, uNoise: { value: null }, uDef: { value: null }, uDefC: { value: new THREE.Vector2() },
};

// ---------- небо: Рэлей + Ми + озон, одиночное рассеяние с добавкой многократного ----------
export function buildSky() {
  const W = 256, H = 128, R = 6360e3, T = 6460e3, h0 = R + 2300, bR = [5.802e-6, 13.558e-6, 33.1e-6], bM = 2.2e-6, bMe = 2.5e-6, bO = [.65e-6, 1.881e-6, .085e-6], g = .78, s = SUN;
  const top = (r, mu) => { const d = r * r * (mu * mu - 1) + T * T; return Math.max(0, -r * mu + Math.sqrt(d)); };
  const od = (r, mu, n, L) => { let a = 0, b = 0, c = 0; const dt = L / n; for (let i = 0; i < n; i++) { const t = (i + .5) * dt, rr = Math.sqrt(r * r + t * t + 2 * r * mu * t), h = Math.max(0, rr - R); a += Math.exp(-h / 8000) * dt; b += Math.exp(-h / 1200) * dt; c += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * dt; } return [a, b, c]; };
  const tr = o => [0, 1, 2].map(k => Math.exp(-(bR[k] * o[0] + bMe * o[1] + bO[k] * o[2])));
  const E = 20, data = new Float32Array(W * H * 4);
  const sunT = tr(od(h0, s.y, 24, top(h0, s.y)));
  const at = (dx, dy, dz) => { const mu = Math.max(dy, .0), L = Math.min(top(h0, mu), 400e3), n = 20, mus = dx * s.x + dy * s.y + dz * s.z, pR = 3 / (16 * Math.PI) * (1 + mus * mus), pM = 3 / (8 * Math.PI) * (1 - g * g) * (1 + mus * mus) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mus, 1.5)); let oa = 0, ob = 0, oc = 0; const c = [0, 0, 0]; let t0 = 0;
    for (let i = 0; i < n; i++) { const t1 = L * ((i + 1) / n) ** 2, dt = t1 - t0, t = (t0 + t1) / 2; t0 = t1; const r = Math.sqrt(h0 * h0 + t * t + 2 * h0 * mu * t), h = r - R, dR = Math.exp(-h / 8000) * dt, dM = Math.exp(-h / 1200) * dt; oa += dR; ob += dM; oc += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * dt; const ms = Math.min(1, Math.max(.05, (h0 * s.y + t * (dx * s.x + dy * s.y + dz * s.z)) / r)), o = od(r, ms, 6, top(r, ms)), Ts = tr(o), Tv = tr([oa, ob, oc]);
      for (let k = 0; k < 3; k++) c[k] += Tv[k] * Ts[k] * (bR[k] * dR * (pR + .075 + .05 * (1 - mu) ** 4) + bM * dM * (pM + .10)); } return c.map(v => v * E); };
  for (let j = 0; j < H; j++) { const v = (j + .5) / H * 2 - 1, th = Math.sign(v) * v * v * Math.PI / 2; for (let i = 0; i < W; i++) { const ph = (i + .5) / W * 2 * Math.PI, c = at(Math.cos(ph) * Math.cos(th), Math.sin(th), Math.sin(ph) * Math.cos(th)), p = (j * W + i) * 4; const lu = c[0] * .25 + c[1] * .5 + c[2] * .25, hz = .62 * Math.exp(-Math.max(0, Math.sin(th)) * 7); data[p] = lerp(c[0], lu * .90, hz); data[p + 1] = lerp(c[1], lu * .98, hz); data[p + 2] = lerp(c[2], lu * 1.16, hz); data[p + 3] = 1; } }
  const sun = sunT.map(v => v * E * .80); U.uSunCol.value.fromArray(sun); // .80: калибровка солнце/небо под фото на снегу
  // SH2 верхней полусферы (снизу — отражение от снега, добавляется отдельно)
  const sh = [...Array(9)].map(() => [0, 0, 0]); const ns = 4000; for (let i = 0; i < ns; i++) { const y = (i + .5) / ns, ph = i * 2.399963, q = Math.sqrt(1 - y * y), x = Math.cos(ph) * q, z = Math.sin(ph) * q; const v = Math.sqrt(Math.asin(y) / (Math.PI / 2)), jj = Math.min(H - 1, (v * .5 + .5) * H | 0), ii = Math.floor((((Math.atan2(z, x) / (2 * Math.PI)) % 1) + 1) % 1 * W) % W, p = (jj * W + ii) * 4, b = [.282095, .488603 * y, .488603 * z, .488603 * x, 1.092548 * x * y, 1.092548 * y * z, .315392 * (3 * z * z - 1), 1.092548 * x * z, .546274 * (x * x - y * y)]; for (let k = 0; k < 9; k++) for (let c = 0; c < 3; c++) sh[k][c] += Math.min(data[p + c], 3) * b[k] * 2 * Math.PI / ns; }
  const A = [1, 2 / 3, 2 / 3, 2 / 3, .25, .25, .25, .25, .25]; U.uSH.value = sh.map((c, k) => new THREE.Vector3(...c.map(v => v * A[k]))); // уже делено на pi
  const up = [0, 1, 2].map(c => .282095 * sh[0][c] + .488603 * sh[1][c] * 2 / 3); U.uBounce.value.set(...[0, 1, 2].map(c => .82 * (sun[c] / Math.PI * s.y * .62 + up[c] * .9)));
  const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType); t.wrapS = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; U.uSky.value = t;
}

export const GLSL_COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2DShadow; precision highp sampler2D;
#define PI 3.14159265
uniform vec3 uSun,uSunCol,uBounce,uCam; uniform vec3 uSH[9]; uniform sampler2D uSky; uniform mat4 uVP,uPVP; uniform vec2 uJit,uRes; uniform float uTime,uFrame;
float sat(float x){return clamp(x,0.,1.);} float sq(float x){return x*x;}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 h32(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float ign(vec2 p){p+=5.588238*mod(uFrame,64.);return fract(52.9829189*fract(.06711056*p.x+.00583715*p.y));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
vec3 skyL(vec3 d){float y=asin(clamp(d.y,-1.,1.))/(PI*.5);return texture(uSky,vec2(atan(d.z,d.x)/(2.*PI),sign(y)*sqrt(abs(y))*.5+.5)).rgb;}
vec3 shE(vec3 n){return max(vec3(0),uSH[0]*.282095+uSH[1]*(.488603*n.y)+uSH[2]*(.488603*n.z)+uSH[3]*(.488603*n.x)+uSH[4]*(1.092548*n.x*n.y)+uSH[5]*(1.092548*n.y*n.z)+uSH[6]*(.315392*(3.*n.z*n.z-1.))+uSH[7]*(1.092548*n.x*n.z)+uSH[8]*(.546274*(n.x*n.x-n.y*n.y)));}
// небо + переотражение от снега (без деления на pi: SH уже поделена)
vec3 ambient(vec3 n,float ao){return shE(n)*ao+uBounce*sq(.5-.5*n.y)*mix(.5,1.,ao);}
vec3 envSpec(vec3 r,float rough){vec3 a=skyL(normalize(vec3(r.x,max(r.y,.02),r.z)));vec3 b=uBounce*1.05;return mix(b,a,smoothstep(-.12-rough*.6,.12+rough*.6,r.y));}
// воздушная перспектива + туман в долине
vec3 aerial(vec3 col,vec3 p){vec3 v=p-uCam;float d=length(v);v/=d;float H=8000.;float k=v.y*d/H;float f=abs(k)>1e-3?(1.-exp(-k))/k:1.;
 vec3 b=vec3(5.8,13.5,33.1)*1e-6*.72;float m=5.5e-6;vec3 T=exp(-(b+m)*d*f*exp(-(uCam.y-200.)/H));
 vec3 hd=normalize(vec3(v.x,.035,v.z));vec3 L=skyL(hd);float mu=dot(v,uSun);col=col*T+L*(1.-T)*.92;
 float y0=-560.,hh=85.,r0=1./1500.;float a=(uCam.y-y0)/hh,bb=(p.y-y0)/hh;float dy=p.y-uCam.y;float od=abs(dy)>1.?r0*hh*d/abs(dy)*abs(exp(-max(bb,-1.5))-exp(-max(a,-1.5))):0.;float F=1.-exp(-min(od,8.));
 vec3 fog=L*.45+uSunCol*vec3(.92,.98,1.06)*(.060+.09*pow(max(mu,0.),6.));return mix(col,fog,F*.96);}
`;

export const GLSL_SHADOW = /* glsl */`
uniform mat4 uSM[3]; uniform sampler2DShadow uS0,uS1,uS2; uniform vec3 uCR;
const vec2 PD[12]=vec2[](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
float pcf(sampler2DShadow s,vec3 q,float r,mat2 R){float a=0.;for(int i=0;i<12;i++)a+=texture(s,vec3(q.xy+R*PD[i]*r,q.z));return a/12.;}
float shadowAt(vec3 p,vec3 n,float nb){vec3 d=p-uCam;float D=length(d);float a=ign(gl_FragCoord.xy)*6.2832;mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));float c=ign(gl_FragCoord.yx+17.)*.12;
 vec3 q;vec3 m; if(D<uCR.x*(.86+c)){q=(uSM[0]*vec4(p+n*.02*nb,1)).xyz;q.xy=q.xy*.5+.5;q.z+=.0004;return pcf(uS0,q,.035/uCR.x*.5,R);}
 if(D<uCR.y*(.86+c)){q=(uSM[1]*vec4(p+n*.07*nb,1)).xyz;q.xy=q.xy*.5+.5;q.z+=.0006;return pcf(uS1,q,.11/uCR.y*.5,R);}
 if(D<uCR.z*.98){q=(uSM[2]*vec4(p+n*.35*nb,1)).xyz;q.xy=q.xy*.5+.5;q.z+=.0012;float s=pcf(uS2,q,.55/uCR.z*.5,R);return mix(s,1.,smoothstep(.8,.98,D/uCR.z));}
 return 1.;}
`;

export const GLSL_TERRA = /* glsl */`
uniform sampler2D uH,uHG,uHL,uFH,uFG,uFL,uPow,uTrk,uRock,uRockA,uNoise,uDef; uniform vec2 uDefC;
const float NR=${NEAR}.,FR=${FAR}.,TN=${N}.,TRK=${TRK}.;
float bsp(sampler2D t,vec2 uv){vec2 c=uv*TN-.5,i=floor(c),f=c-i,f2=f*f,f3=f2*f;vec2 w0=(1.-3.*f+3.*f2-f3)/6.,w1=(4.-6.*f2+3.*f3)/6.,w3=f3/6.,w2=1.-w0-w1-w3;vec2 a=w0+w1,b=w2+w3;vec2 u0=(i-.5+w1/a)/TN,u1=(i+1.5+w3/b)/TN;
 return a.y*(a.x*textureLod(t,u0,0.).r+b.x*textureLod(t,vec2(u1.x,u0.y),0.).r)+b.y*(a.x*textureLod(t,vec2(u0.x,u1.y),0.).r+b.x*textureLod(t,u1,0.).r);}
vec2 nuv(vec2 p){return p/NR+.5;} vec2 fuv(vec2 p){return p/FR+.5;}
float pisteX(float z){float t=(1100.-z)/2200.;float e=smoothstep(-.02,.12,t)*(1.-smoothstep(.9,1.,t));return e*(150.*sin(t*7.4+.3)+60.*sin(t*15.1+1.2));}
vec4 defm(vec2 p){vec2 e=abs(p-uDefC)/(TRK*.5);float k=1.-smoothstep(.9,.98,max(e.x,e.y));return k<=0.?vec4(0):textureLod(uDef,p/TRK,0.)*k;}
float defH(vec4 d){return -d.r+d.g*(1.-sat(d.r*30.));}
`;
// вершина: pos -> clip + скорости
export const GLSL_VOUT = /* glsl */`
out vec4 vC,vP; void emit(vec3 w,vec3 prev){vC=uVP*vec4(w,1);vP=uPVP*vec4(prev,1);gl_Position=vC;gl_Position.xy+=uJit*gl_Position.w;}
`;
export const GLSL_FOUT = /* glsl */`
in vec4 vC,vP; layout(location=0) out vec4 oCol; layout(location=1) out vec4 oVel; void fin(vec3 c){oCol=vec4(min(c,vec3(60.)),1);oVel=vec4((vC.xy/vC.w-vP.xy/vP.w)*.5,0,1);}
`;
// снег: обёрнутая диффузия, прямое рассеяние, блёстки
export const GLSL_SNOW = /* glsl */`
float ggx(float nh,float r){float a=r*r;a*=a;float d=nh*nh*(a-1.)+1.;return a/(PI*d*d);}
vec3 glint(vec3 p,vec3 N,vec3 V,float d){vec3 H=normalize(V+uSun);float s=0.;vec3 c=vec3(0);float lv=log2(max(d*.0022,.0016)/.0016);float l0=floor(lv),fr=lv-l0;
 for(int k=0;k<2;k++){float cs=.0016*exp2(l0+float(k))*1.6;vec2 q=p.xz/cs,i=floor(q);vec3 r=h32(i+float(k)*31.+l0*17.);vec3 r2=h32(i*1.7+91.);vec3 m=normalize(N+(r-.5)*vec3(1.7,.9,1.7));float a=pow(max(dot(m,H),0.),900.);vec2 o=fract(q)-.5-(r2.xy-.5)*.5;a*=smoothstep(.42,.1,length(o))*step(.55,r2.z);float w=k==0?1.-fr:fr;c+=a*w*mix(vec3(1),.6+.8*r.zxy,.35);}
 return c;}
vec3 snowLit(vec3 p,vec3 N,vec3 G,vec3 V,float d,vec3 alb,float sh,float ao,float comp){float nl=dot(N,uSun),nv=max(dot(N,V),.02);vec3 H=normalize(V+uSun);
 float w=.16;float wr=sat((nl+w)/(1.+w));wr*=wr*(1.+w*.0)+0.;float df=mix(max(nl,0.),wr,.55);
 vec3 sss=vec3(.55,.78,1.)*.09*sat(.6+nl)*(1.-max(nl,0.)); // свет, прошедший сквозь толщу
 float fw=pow(1.-nv,4.)*pow(sat(dot(normalize(vec3(-V.x,0,-V.z)),normalize(vec3(uSun.x,0,uSun.z)))),3.); // прямое рассеяние против солнца
 vec3 c=alb/PI*uSunCol*sh*(df+sss+fw*.22*sat(nl*4.));
 vec3 amb=ambient(N,ao);c+=alb*amb*mix(vec3(.80,.90,1.),vec3(1),ao);
 float r=mix(.62,.42,comp),F=.02+.5*pow(1.-max(dot(V,H),0.),5.);c+=uSunCol*sh*ggx(max(dot(N,H),0.),r)*F*max(nl,0.)*.25/max(nv+.15,.1);
 c+=envSpec(reflect(-V,N),r)*(.02+.10*pow(1.-nv,5.))*ao;
 if(d<140.)c+=glint(p,normalize(mix(G,N,.5)),V,d)*uSunCol*sh*sat(nl*3.)*3.2*smoothstep(140.,20.,d);
 return c;}
`;
export function mat(o) { // ShaderMaterial с общими юниформами
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { ...U, ...(o.uniforms || {}) }, vertexShader: o.vs, fragmentShader: o.fs, side: o.side ?? THREE.FrontSide, defines: o.defines || {}, depthTest: o.depthTest ?? true, depthWrite: o.depthWrite ?? true, depthFunc: o.depthFunc ?? THREE.LessEqualDepth, transparent: o.transparent ?? false, blending: o.blending ?? THREE.NoBlending, blendEquation: o.blendEquation ?? THREE.AddEquation, blendSrc: o.blendSrc ?? THREE.OneFactor, blendDst: o.blendDst ?? THREE.OneFactor });
}
export const hash = (x, y = 0, s = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
export const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const lerp = (a, b, t) => a + (b - a) * t;
export function vnoise(x, y) { const X = Math.floor(x), Y = Math.floor(y); x -= X; y -= Y; x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); return lerp(lerp(hash(X, Y), hash(X + 1, Y), x), lerp(hash(X, Y + 1), hash(X + 1, Y + 1), x), y); }
export function pisteX(z) { const t = (1100 - z) / 2200, e = ss(-.02, .12, t) * (1 - ss(.9, 1, t)); return e * (150 * Math.sin(t * 7.4 + .3) + 60 * Math.sin(t * 15.1 + 1.2)); }
export function pisteW(z) { const t = (1100 - z) / 2200; return 25 + 9 * Math.sin(t * 11 + 2) + 5 * Math.sin(t * 23) + 26 * (1 - ss(0, .07, t)) + 50 * ss(.93, 1, t); }
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

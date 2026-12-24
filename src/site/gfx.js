// 画面：低清场景 → 绿色网点；人物和能点的东西按屏幕清晰度重画，再勾墨线和白边。
import * as T from 'three';
import { paper } from './time.js';
T.ColorManagement.enabled = false;
export { T };
const { min, max, round, abs, floor, ceil } = Math;
export const rgb = (h) => new T.Color(h),
  vec = (a) => new T.Vector3(...a);
const RAW = [Int8Array, Uint8Array, Int16Array, Uint16Array, Float32Array, Uint32Array];

/** 没下载成功就歇一下再试，最多五次 */
const again = async (f) => {
  for (let n = 1; ; n++)
    try {
      return await f(n);
    } catch (e) {
      if (n > 4) throw e;
      await new Promise((ok) => setTimeout(ok, 500 * n));
    }
};
/** 八秒没有回音就断开重来，下一次多等八秒；已经在下载的不打断 */
const get = (url) =>
  again(async (n) => {
    const c = new AbortController(),
      t = setTimeout(() => c.abort(), 8000 * n),
      r = await fetch(url, { signal: c.signal }).finally(() => clearTimeout(t));
    if (!r.ok) throw Error(url + ' ' + r.status);
    return r.json();
  });
/** 读一个打包文件：说明 + 数组（gzip 后转成文字） */
export async function load(url) {
  const { gz } = await get(url),
    bytes = Uint8Array.from(atob(gz), (c) => c.charCodeAt(0));
  const buf = await new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer();
  const n = new Uint32Array(buf, 0, 1)[0],
    head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  for (const k in head.a) {
    const [t, o, len] = head.a[k];
    head.a[k] = new RAW[t](buf, 4 + n + o, len);
  }
  return head;
}
export const image = (src) =>
  again(
    () =>
      new Promise((ok, no) => {
        const i = new Image();
        i.crossOrigin = 'anonymous';
        i.onload = () => ok(i);
        i.onerror = no;
        i.src = src;
      }),
  );
export function texture(img, { repeat, smooth, mips = smooth, flip = true } = {}) {
  const t = new T.Texture(img);
  t.magFilter = smooth ? T.LinearFilter : T.NearestFilter;
  t.minFilter = smooth
    ? T.LinearMipmapLinearFilter
    : mips
      ? T.NearestMipmapNearestFilter
      : T.NearestFilter;
  t.generateMipmaps = !!mips;
  t.flipY = flip;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

/** 全场共用：网格大小、时间、人物受光的方向、雾（门洞里外各一套） */
const v = (value) => ({ value });
export const SKY = {
  res: v(new T.Vector2(426, 240)),
  time: v(0),
  key: v(vec([-0.5, 0.8, 0.6])),
  beam: v(0),
  gate: v(-99),
  fog: v([]),
  fogC: v([]),
};
/** 换场景时换雾：fog [[颜色, 几米外开始, 几米外全是雾]…]，第二套给门洞（gate）里面 */
export function air({ fog: [a, b = a], gate = [0, -99], beam = 0 }) {
  SKY.fogC.value = [rgb(a[0]), rgb(b[0])];
  SKY.fog.value = [a, b].map((f) => new T.Vector2(f[1], f[2]));
  SKY.gate.value = gate[1];
  SKY.beam.value = beam;
}

// 窗口射进来的一束光（只有 EMIDA 的房间用）
const BEAM = `uniform float beam;float gob(vec3 w){if(beam<.5)return 0.;vec3 D=vec3(.10,-.62,.9);float t=(w.z+4.6)/D.z;if(t<.02)return 0.;vec2 h=w.xy-D.xy*t;if(h.x<-1.2||h.x>.62||h.y<.95||h.y>2.15||abs(h.x+.06)<.028)return 0.;
float y=h.y+(h.x>-.06?(h.x+.06)*.42:0.),s=h.x>-.06&&y<1.56?1.:step(.46,fract((y-.95)/.1));float u=(w.z+4.15)/D.z;vec2 b=w.xy-D.xy*u;if(w.z>-3.95&&b.x>-.8&&b.x<-.08&&b.y>.72&&b.y<1.24)s=0.;return s;}`;
const glsl = (vertexShader, fragmentShader, uniforms, o = {}) =>
  new T.RawShaderMaterial({
    glslVersion: T.GLSL3,
    side: T.DoubleSide,
    vertexShader: 'precision highp float;precision highp int;' + vertexShader,
    fragmentShader: 'precision highp float;precision highp int;' + fragmentShader,
    uniforms,
    ...o,
  });

const PROJ = 'uniform mat4 modelMatrix,viewMatrix,projectionMatrix;';
/** 只多带一样东西（法线、贴图位置、编号）的顶点着色器 */
const carry = (a, b, set) =>
  `in vec3 position;in ${a};${PROJ}${b};out float z;void main(){vec4 v=viewMatrix*modelMatrix*vec4(position,1.);${set};z=-v.z;gl_Position=projectionMatrix*v;}`;
/** 斜着排的网点：散开、聚拢时先后露出哪些点 */
const DOTS =
  'float dots(){vec2 r=mat2(.7071,-.7071,.7071,.7071)*gl_FragCoord.xy*.6;return(cos(r.x)*cos(r.y)+1.)*.5;}';
/** 场景材质：光和影子烤在顶点颜色里；顶点吸到低清格子上、贴图轻微扭动，都是 PS1 的做法。move：草叶跟着风动多少、漂着的东西的节拍 */
const sceneMat = (map, cut = 0, alpha = 1, add = 0, nofog = 0, two = 1, lod = 1) =>
  glsl(
    `in vec3 position,color;in vec2 uv,move;${PROJ}uniform vec3 fogC[2];uniform vec2 fog[2],res;uniform float time,gate;uniform vec4 f;out vec3 C,Q,G;out vec2 U;out float F;
void main(){vec4 w=modelMatrix*vec4(position,1.);w.xz+=vec2(sin(time*1.3+w.x*2.1+w.z*1.7)*.035,cos(time*1.1+w.x*1.9)*.025)*move.x;if(move.y>0.)w.y+=sin(time*.7+move.y*99.)*.05;vec4 v=viewMatrix*w,p=projectionMatrix*v;p.xy=floor(p.xy/p.w*res*.5+.5)/(res*.5)*p.w;int i=w.z<gate?1:0;G=f.y>.5?vec3(0.):fogC[i];F=f.x*clamp((-v.z-fog[i].x)/(fog[i].y-fog[i].x),0.,1.);C=color;if(f.y>1.5)C*=.6+.4*sin(time*2.2+w.x*9.+w.z*5.);U=uv/2048.;Q=vec3(U*p.w,p.w);gl_Position=p;}`,
    `in vec3 C,Q,G;in vec2 U;in float F;out vec4 o;uniform sampler2D map;uniform vec4 f;uniform float has,alpha;void main(){vec4 t=vec4(1.);if(has>.5){vec2 u=mix(U,Q.xy/Q.z,.4),d=max(abs(dFdx(u)),abs(dFdy(u)))*vec2(textureSize(map,0));t=textureLod(map,u,clamp(floor(log2(max(d.x,d.y))+.5),0.,f.w));if(t.a<f.z)discard;}o=vec4(mix(t.rgb*C,G,F),alpha);}`,
    {
      ...SKY,
      map: v(map),
      has: v(map ? 1 : 0),
      alpha: v(alpha),
      f: v(new T.Vector4(nofog ? 0 : add ? 0.6 : 1, add, cut, lod)),
    },
    {
      side: two ? T.DoubleSide : T.FrontSide,
      transparent: alpha < 1 || !!add,
      depthWrite: alpha >= 1 && !add,
      blending: add ? T.AdditiveBlending : T.NormalBlending,
    },
  );
const attr = (a, n, norm) => new T.BufferAttribute(a, n, norm);
export function mesh(attributes, index, material, layer = 0) {
  const g = new T.BufferGeometry();
  for (const k in attributes) g.setAttribute(k, attributes[k]);
  if (index) g.setIndex(index);
  const m = new T.Mesh(g, material);
  m.frustumCulled = false;
  m.layers.set(layer);
  m.u = material.uniforms;
  return m;
}
/** 手工做的小片：四个点，一样的灰 */
const slip = (position, uv, index, map) =>
  mesh(
    {
      position,
      uv,
      color: attr(new Uint8Array(12).fill(117), 3, true),
      move: attr(new Uint8Array(8), 2),
    },
    index,
    sceneMat(map, 0.5),
  );
/** 雾里的纸片：缩成低清贴图，和场景一起印成网点 */
export function card(img, w, h, size = 96) {
  const k = size / max(img.width, img.height),
    c = paper(round(img.width * k), round(img.height * k)),
    g = new T.PlaneGeometry(w, h),
    a = g.attributes;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return slip(
    a.position,
    attr(
      a.uv.array.map((q) => q * 2048),
      2,
    ),
    g.index,
    texture(c),
  );
}
/** 场景里的一根细杆：挂画的绳子 */
export function rope(x0, y0, x1, y1, d = 0.016) {
  const g = new T.PlaneGeometry(),
    { position, uv } = g.attributes;
  [
    [x1 - d, y1],
    [x1 + d, y1],
    [x0 - d, y0],
    [x0 + d, y0],
  ].forEach((p, i) => position.setXY(i, ...p));
  return slip(position, uv, g.index);
}
/** 一个场景（scene.mjs 从定稿的 GLB 收来的）：按材质分成几段；门扇单独能转；房间里的家具另外勾线 */
export async function world(url) {
  const { s, bk, doors, tex, a } = await load(url),
    g = new T.Group(),
    maps = await Promise.all(
      tex.map(async ([u, repeat]) => texture(await image(u), { repeat, mips: true, flip: false })),
    );
  const position = attr(a.p, 3),
    at = { position, color: attr(a.c, 3, true), uv: attr(a.u, 2), move: attr(a.k, 2, true) },
    ix = attr(a.i, 1);
  const leaves = doors.map((q) => {
    const h = new T.Group(),
      l = new T.Group();
    h.applyMatrix4(new T.Matrix4().fromArray(q.m));
    l.rotation.y = l.ajar = q.open;
    h.add(l);
    g.add(h);
    return l;
  });
  bk.forEach(([t, cut, alpha, add, nofog, two, lod, start, count, leaf], i) => {
    const m = mesh(at, ix, sceneMat(maps[t], cut, alpha, add, nofog, two, lod));
    m.geometry.setDrawRange(start, count);
    m.renderOrder = i;
    (leaves[leaf] || g).add(m);
  });
  if (a.z)
    g.add(
      mesh(
        { position, part: attr(a.z, 1) },
        attr(a.lix, 1),
        glsl(
          carry('float part', 'flat out float g', 'g=part'),
          `flat in float g;in float z;${OUT}void main(){o0=vec4(1.);o1=vec4(52.,g,z,1.);}`,
          {},
        ),
        1,
      ),
    );
  g.traverse((m) => {
    if (m.isMesh) m.scale.setScalar(s);
  });
  return Object.assign(g, { leaves });
}

// ---- 清楚画的东西：颜色一张，「种类、编号、远近」一张，勾线靠第二张
const OUT = 'layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;';
/** 纯色的小物件（书、球、门框）：只有亮暗两档 */
export function solid(geo, [light, dark], id, part = 0) {
  const m = mesh(
    { position: geo.attributes.position, normal: geo.attributes.normal },
    geo.index,
    glsl(
      carry('vec3 normal', 'out vec3 n', 'n=mat3(modelMatrix)*normal'),
      `in vec3 n;in float z;${OUT}uniform vec3 a,b,key;uniform vec2 tag;uniform float show;void main(){if(show<.5)discard;vec3 m=normalize(n)*(gl_FrontFacing?1.:-1.);float d=dot(m,normalize(key))*.5+.5,t=smoothstep(.30,.34,d)*.55+smoothstep(.60,.64,d)*.45;o0=vec4(mix(b,a,t),1.);o1=vec4(tag,z,m.y*.5+.5);}`,
      {
        a: v(rgb(light)),
        b: v(rgb(dark)),
        tag: v(new T.Vector2(id, part)),
        key: SKY.key,
        show: v(1),
      },
    ),
    1,
  );
  return m;
}
/** 画、海报、屏幕：clear 从 0 到 1，由网点变清楚 */
export function picture(tex, w, h, id = 30) {
  const g = new T.PlaneGeometry(w, h);
  return mesh(
    { position: g.attributes.position, uv: g.attributes.uv },
    g.index,
    glsl(
      carry('vec2 uv', 'out vec2 u', 'u=uv'),
      `in vec2 u;in float z;${OUT}uniform sampler2D map;uniform float clear,id;${DOTS}void main(){if(clear<.999&&dots()>clear*1.02-.01)discard;vec4 t=texture(map,u);if(t.a<.5)discard;o0=vec4(t.rgb,1.);o1=vec4(clear<.999?61.:id,1.,z,1.);}`,
      { map: v(tex), clear: v(1), id: v(id) },
    ),
    1,
  );
}

/** 人物：动作存成一张贴图（每帧每个点的位置和法线），显卡里取两帧插值，再和上一个动作混合 */
export async function actor(url) {
  const d = await load(url),
    a = d.a,
    n = d.pts * 3,
    L = d.frames * n,
    P = new Int16Array(L),
    W = 2048,
    V = d.verts,
    groups = a.off.length - 1;
  // 存的是：比上一帧动了多少，减去旁边那个点动了多少
  for (let i = 0, c = 0; i < n; i++)
    for (let o = i; o < L; o += n, c++) {
      const u = a.pos[c] | (a.pos[L + c] << 8),
        p = o - n;
      P[o] =
        ((u >> 1) ^ -(u & 1)) +
        (p < 0 ? 0 : P[p]) +
        (i < 3 ? 0 : P[o - 3]) -
        (i < 3 || p < 0 ? 0 : P[p - 3]);
    }
  const X = new Int16Array(W * ceil((d.frames * V) / W) * 4),
    F = new Float32Array(a.tri.length),
    N = new Int16Array(groups);
  for (let f = 0; f < d.frames; f++) {
    const o = f * n;
    for (let t = 0; t < F.length; t += 3) {
      const [i, j, k] = [a.tri[t] * 3 + o, a.tri[t + 1] * 3 + o, a.tri[t + 2] * 3 + o],
        ax = P[j] - P[i],
        ay = P[j + 1] - P[i + 1],
        az = P[j + 2] - P[i + 2],
        bx = P[k] - P[i],
        by = P[k + 1] - P[i + 1],
        bz = P[k + 2] - P[i + 2];
      const x = ay * bz - az * by,
        y = az * bx - ax * bz,
        z = ax * by - ay * bx,
        l = Math.hypot(x, y, z) || 1;
      F[t] = x / l;
      F[t + 1] = y / l;
      F[t + 2] = z / l;
    }
    for (let g = 0; g < groups; g++) {
      let x = 0,
        y = 0,
        z = 0;
      for (let e = a.off[g]; e < a.off[g + 1]; e++) {
        const t = a.ent[e] * 3,
          w = a.w8[e];
        x += F[t] * w;
        y += F[t + 1] * w;
        z += F[t + 2] * w;
      }
      const s = abs(x) + abs(y) + abs(z) || 1;
      let u = x / s,
        v = y / s;
      if (z < 0) [u, v] = [(1 - abs(v)) * (u < 0 ? -1 : 1), (1 - abs(u)) * (v < 0 ? -1 : 1)];
      N[g] = (round(u * 127) + 128) | ((round(v * 127) + 128) << 8);
    }
    for (let v = 0; v < V; v++) {
      const q = (f * V + v) * 4,
        p = o + a.vp[v] * 3;
      X[q] = P[p];
      X[q + 1] = P[p + 1];
      X[q + 2] = P[p + 2];
      X[q + 3] = N[a.vn[v]];
    }
  }
  const vat = new T.DataTexture(X, W, X.length / W / 4, T.RGBAIntegerFormat, T.ShortType);
  vat.internalFormat = 'RGBA16I';
  vat.needsUpdate = true;
  const [atlas, face] = await Promise.all(
    d.tex.map(async (u) => texture(await image(u), { flip: false, mips: true })),
  );
  const m = mesh(
    {
      position: attr(new Uint8Array(V * 3), 3),
      uv: attr(a.uv, 2, true),
      ao: attr(a.ao, 3, true),
      tag: attr(a.id, 4),
    },
    attr(a.idx, 1),
    glsl(
      `in vec3 position,ao;in vec2 uv;in vec4 tag;${PROJ}uniform highp isampler2D vat;uniform int count;uniform vec4 fa,fb;uniform vec2 pose,mood;uniform vec3 key;out vec3 A,B,N,W;out vec2 u;flat out vec3 g;out float z;
vec4 at(float f){int k=int(f)*count+gl_VertexID;return vec4(texelFetch(vat,ivec2(k%2048,k/2048),0));}
vec3 oct(float w){int i=int(w)&65535;vec2 e=vec2(i&255,i>>8)/127.-1.00787;vec3 v=vec3(e,1.-abs(e.x)-abs(e.y));if(v.z<0.)v.xy=(1.-abs(v.yx))*vec2(v.x<0.?-1.:1.,v.y<0.?-1.:1.);return normalize(v);}
void clip(vec4 f,out vec3 p,out vec3 n){vec4 a=at(f.x),b=at(f.y);p=mix(a.xyz,b.xyz,f.z);n=mix(oct(a.w),oct(b.w),f.z);}
vec3 lit(vec3 n){vec3 k=normalize(key);return vec3(.42,.47,.50)+vec3(.58,.54,.47)*max(0.,dot(n,k))+vec3(.05,.08,.10)*max(0.,dot(n,normalize(vec3(-k.x,.15,k.z))))+vec3(.05,.06,.06)*(n.y*.5+.5);}
void main(){vec3 p,n;clip(fa,p,n);if(fb.w>.001){vec3 q,m;clip(fb,q,m);p=mix(p,q,fb.w);n=mix(n,m,fb.w);}p*=${(1.6 / 1100 / 8).toFixed(9)};
float h=pose.x*tag.z/255.,c=cos(h),s=sin(h);mat2 r=mat2(c,-s,s,c);p.xz=r*(p.xz+vec2(0.,.015))-vec2(0.,.015);n.xz=r*n.xz;p.x+=p.y*pose.y;
vec4 w=modelMatrix*vec4(p,1.),v=viewMatrix*w;N=normalize(mat3(modelMatrix)*n);A=tag.w>1.5?ao:ao*lit(N);B=ao*lit(-N)*vec3(.42,.52,.58);W=w.xyz;u=tag.w==1.?(uv+vec2(mood.x,0.))*.25:uv+vec2(tag.w>2.5?mood.y*.078125:0.,0.);g=tag.xyw;z=-v.z;gl_Position=projectionMatrix*v;}`,
      `in vec3 A,B,N,W;in vec2 u;flat in vec3 g;in float z;${OUT}uniform sampler2D atlas,face;uniform float px,wet,pale,show;uniform vec3 key,lampN;uniform vec4 lamp;${BEAM}${DOTS}
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}vec3 srgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));}
float bay(vec2 a){a=floor(a);vec2 b=floor(a*.5);return fract(b.x*.5+b.y*b.y*.75)*.25+fract(a.x*.5+a.y*a.y*.75);}
// 人走远时用缩小过的贴图；pale：缩小时往最深的颜色靠多少，浅色的眼睛不会缩没
vec3 far(sampler2D s,float k){float n=float(textureSize(s,0).x),l=floor(clamp(log2(max(length(dFdx(u)),length(dFdy(u)))*n),0.,2.)+.5),w=exp2(l)/n;vec3 c=textureLod(s,u,l).rgb,L=vec3(.3,.59,.11),m=c;if(k*l>0.)for(int j=0;j<4;j++){vec3 d=textureLod(s,(floor(u/w)+.25+.5*vec2(j&1,j>>1))*w,l-1.).rgb;if(dot(d,L)<dot(m,L))m=d;}return mix(c,m,k);}
// 手里的书和手机画得清楚；手机亮着时，屏幕前面的脸和衣服分四档变亮，头上别处压暗。show 换角色时用：正数是散出来的，负数是散掉的
void main(){float q=dots(),b=bay(gl_FragCoord.xy/px);if(show<0.?q<-show:show<1.&&q>show)discard;vec3 n=normalize(gl_FrontFacing?N:-N),c;
if(g.z>1.5){c=texture(face,u).rgb;if(g.z<2.5)c=pow(c*A,vec3(.7))*(dot(n,normalize(key))>.15?1.:.74);}
else{c=lin(g.z>.5?far(face,pale):far(atlas,0.))*(gl_FrontFacing?A:B)*mix(vec3(1.),vec3(1.22,1.14,1.02),gob(W)*.8);vec3 s=srgb(clamp(c,0.,1.));
if(lamp.w>.01){vec3 d=lamp.xyz-W,e=normalize(d);float f=max(0.,dot(n,e)*.8+.2)*smoothstep(0.,.6,dot(-e,lampN))/(1.+dot(d,d)/.09)*2.1*lamp.w;s=mix(s*mix(vec3(1.),vec3(.56,.66,.85),min(1.,lamp.w)*(g.x<3.5||g.x==13.?1.:.35)),srgb(clamp(c*1.25,0.,1.))*vec3(.8,.97,1.)+vec3(.02,.06,.1),floor(clamp(f,0.,1.)*4.+b*.9+.05)/4.);}c=floor(clamp(s,0.,1.)*31.+b*.8+.1)/31.;}
o0=vec4(c,g.z>1.5?1.:.5);o1=vec4(W.y<wet?63.:g.x,g.y,z,N.y*.5+.5);}`,
      {
        vat: v(vat),
        count: v(V),
        fa: v(new T.Vector4()),
        fb: v(new T.Vector4()),
        pose: v(new T.Vector2()),
        mood: v(new T.Vector2()),
        lamp: v(new T.Vector4(0, 0, 0, 0)),
        lampN: v(vec([0, 0, 1])),
        show: v(1),
        atlas: v(atlas),
        face: v(face),
        px: v(2),
        wet: v(-9),
        pale: v(0.6),
        key: SKY.key,
        beam: SKY.beam,
      },
    ),
    1,
  );
  return Object.assign(m, { clips: d.at, meta: d.meta });
}

// ---- 印刷
const QUAD = 'in vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}',
  R = 9;
const PRINT = `out vec4 O;uniform sampler2D a,h,k,e;uniform vec2 lo,size;uniform vec3 pal[4],warm[4],cool[4],inkC,edgeC,lineC;uniform vec4 box,tone;uniform float S,time,spot,line,fp;
vec3 bic(vec2 p){vec2 q=p*lo-.5,f=fract(q),i=floor(q),z=1./lo;f=f*f*(3.-2.*f);return mix(mix(texture(a,(i+.5)*z).rgb,texture(a,(i+vec2(1.5,.5))*z).rgb,f.x),mix(texture(a,(i+vec2(.5,1.5))*z).rgb,texture(a,(i+1.5)*z).rgb,f.x),f.y);}
float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
vec4 K(vec2 p){return texelFetch(k,ivec2(p),0);}
float rim(vec2 p,float z){float d=99.;for(int y=-${R};y<=${R};y++){vec2 v=texelFetch(e,clamp(ivec2(p)+ivec2(0,y),ivec2(0),ivec2(size)-1),0).rg;if(v.g<z)d=min(d,length(vec2(v.r,float(y))));}return d;}
void main(){vec2 px=gl_FragCoord.xy;vec3 c=bic(px/size);float per=tone.w,l=dot(c,vec3(.3,.59,.11)),g=pow(clamp((l-tone.x)/(tone.y-tone.x),0.,1.),tone.z);
vec2 r=mat2(.7071,-.7071,.7071,.7071)*px*6.28318/per;float sc=.42*(.5-.5*cos(r.x)*cos(r.y)),mx=max(c.r,max(c.g,c.b)),n=hs(floor(px/per))*.35+.33;vec3 P[4]=pal;
if(spot>.5&&mx>.1){if(smoothstep(.10,.26,(c.r-max(c.g,c.b*1.05))/mx)>n)P=warm;else if(smoothstep(.12,.3,(c.b-c.g)/mx)>n)P=cool;}
vec3 o=g>.93?P[3]:g>.5+sc?P[2]:g>.18+sc?P[1]:P[0];
if(all(greaterThan(px,box.xy))&&all(lessThan(px,box.zw))){vec2 p=px+(vec2(ns(px/(26.*S)+time*7.3),ns(px/(26.*S)+40.+time*5.1))-.5)*1.1*S;vec4 m=K(p);
if(m.r>.5&&(m.r<39.5||m.r>60.5)&&m.r<62.5){vec4 q=texelFetch(h,ivec2(p),0);bool pt=q.a<.75;if(pt){vec2 b=(floor(px/(2.*S))+.5)*2.*S;float i=K(b).r;if(i>.5&&i<39.5)q=texelFetch(h,ivec2(b),0);}o=q.rgb;
float E=0.;for(int j=0;j<8;j++){float t=float(j)*.7853982;vec4 v=K(p+vec2(cos(t),sin(t))*(pt?.65:.8)*S);if(v.r<.5||v.r>39.5)continue;float dz=abs(v.b-m.b),A=min(v.r,m.r),B=max(v.r,m.r);
if(pt){bool same=B-A<.5||(A>3.5&&B<5.5)||(A>5.5&&B<7.5)||(A>10.5&&B<12.5)||(A<3.5&&A>2.5&&B>7.5&&B<8.5);if(!same)E=max(E,abs(m.r-13.)<.5?0.:A>1.5&&B<3.5?smoothstep(360.,460.,1.6*fp/(m.b*S)):1.);else if(dz>.07&&(m.r<2.5&&m.r>1.5||m.r>5.7&&m.r<7.3||abs(m.r-9.)<.5))E=1.;}else if(B-A>.5||abs(v.g-m.g)>.5||dz>.045)E=1.;}o=mix(o,inkC,E);}
else if(m.r<39.5||m.r>49.5&&m.r<62.5){float z=m.r>49.5?m.b+.04:1e3;if(rim(p+vec2(-.77,.99)*S,z)<=2.2*S)o=inkC;else if(rim(p,z)<=5.2*S)o=edgeC;else if(m.r>56.5&&m.r<60.5)o=texelFetch(h,ivec2(p),0).rgb*(.86+.14*sin(px.y/S*2.1));}}
else{vec4 m=K(px);if(m.r>56.5&&m.r<60.5)o=texelFetch(h,ivec2(px),0).rgb*(.86+.14*sin(px.y/S*2.1));}
if(line>.5){vec4 m=K(px);if(m.r>49.5&&m.r<56.5&&o!=inkC&&o!=edgeC){float E=0.;for(int j=0;j<8;j++){float t=float(j)*.7853982;vec4 v=K(px+vec2(cos(t),sin(t))*.75*S);if(v.r>.5&&v.r<49.5)continue;if(v.r<.5||abs(v.g-m.g)>.5||v.b-m.b>.05+.02*m.b)E=1.;}if(E>.5)o=g<.4?mix(o,lineC,.9):inkC;}}
O=vec4(o,1.);}`;
const GREEN = ['#071825', '#1f7a45', '#cdeccb', '#f7fff2'],
  ORANGE = ['#071825', '#a83a10', '#ffb98f', '#fff0e2'],
  VIOLET = ['#071825', '#4a35c8', '#b9adff', '#f1eeff'];
const cols = (a) => a.map((h) => rgb(h));

export class Stage {
  constructor(canvas) {
    const r = (this.r = new T.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    }));
    r.outputColorSpace = T.LinearSRGBColorSpace;
    r.setPixelRatio(1);
    r.autoClear = false;
    r.setClearColor(0, 0);
    const tri = new T.BufferGeometry();
    tri.setAttribute('position', attr(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const pass = (fs, u) => {
      const s = new T.Scene(),
        m = new T.Mesh(tri, glsl(QUAD, fs, u, { depthTest: false }));
      m.frustumCulled = false;
      s.add(m);
      return Object.assign(s, { u });
    };
    this.edge = pass(
      `out vec4 O;uniform sampler2D k;uniform float rad;void main(){ivec2 p=ivec2(gl_FragCoord.xy);vec2 b=vec2(99.,1e4);for(int i=-${R};i<=${R};i++){float a=abs(float(i));if(a>rad)continue;vec4 v=texelFetch(k,p+ivec2(i,0),0);if(v.r>.5&&v.r<49.5&&a<b.x)b=vec2(a,v.b);}O=vec4(b,0.,1.);}`,
      { k: v(null), rad: v(6) },
    );
    this.print = pass(PRINT, {
      a: v(null),
      h: v(null),
      k: v(null),
      e: v(null),
      lo: v(new T.Vector2()),
      size: v(new T.Vector2()),
      pal: v(),
      warm: v(),
      cool: v(),
      inkC: v(),
      edgeC: v(),
      lineC: v(rgb('#b5431a')),
      box: v(new T.Vector4()),
      tone: v(new T.Vector4()),
      S: v(1),
      time: v(0),
      spot: v(1),
      line: v(0),
      fp: v(1),
    });
    this.none = new T.Camera();
  }
  size(w, h) {
    if (this.w === w && this.h === h) return;
    this.w = w;
    this.h = h;
    const lw = round((240 * w) / h),
      n = { magFilter: T.NearestFilter, minFilter: T.NearestFilter };
    this.r.setSize(w, h, false);
    for (const k of ['low', 'full', 'rim']) this[k]?.dispose();
    this.low = new T.WebGLRenderTarget(lw, 240, n);
    this.full = new T.WebGLRenderTarget(w, h, { ...n, count: 2 });
    this.full.textures[1].type = T.HalfFloatType;
    this.rim = new T.WebGLRenderTarget(w, h, { ...n, type: T.HalfFloatType, depthBuffer: false });
    const u = this.print.u;
    u.a.value = this.low.texture;
    [u.h.value, u.k.value] = this.full.textures;
    this.edge.u.k.value = u.k.value;
    u.e.value = this.rim.texture;
    u.lo.value.set(lw, 240);
    u.size.value.set(w, h);
    u.S.value = h / 720;
    this.edge.u.rad.value = min(R, (5.2 * h) / 720 + 1);
    SKY.res.value.set(lw, 240);
  }
  /** tone：[最暗, 最亮, 曲线, 人物受光的方向 x y z, 有没有橘紫两色的点]；focus：要勾线的东西在哪 [[点, 半径]…] */
  draw(scene, cam, { tone, bg, focus = [], look = {}, time = 0 }) {
    const r = this.r,
      u = this.print.u,
      mats = [],
      M = new T.Vector3();
    SKY.time.value = time;
    SKY.key.value.set(...tone.slice(3, 6));
    r.setRenderTarget(this.low);
    r.setClearColor(bg, 1);
    r.clear();
    cam.layers.set(0);
    r.render(scene, cam);
    r.setRenderTarget(this.full);
    r.setClearColor(0, 0);
    r.clear();
    scene.traverse((m) => {
      if (m.isMesh && m.layers.mask === 1) {
        mats.push(m.material);
        m.material.colorWrite = false;
      }
    });
    r.render(scene, cam);
    for (const m of mats) m.colorWrite = true;
    cam.layers.set(1);
    r.render(scene, cam);
    let [x0, y0, x1, y1] = [1, 1, -1, -1];
    const f = 1 / Math.tan((cam.fov * Math.PI) / 360);
    for (const [p, rad] of focus) {
      M.copy(p).applyMatrix4(cam.matrixWorldInverse);
      const z = max(0.12, -M.z),
        k = (rad * f) / max(0.1, z - rad * 0.5),
        x = (M.x * f) / z / cam.aspect,
        y = (M.y * f) / z;
      x0 = min(x0, x - k / cam.aspect);
      x1 = max(x1, x + k / cam.aspect);
      y0 = min(y0, y - k);
      y1 = max(y1, y + k);
    }
    const b = u.box.value.set(
      ((max(-1, x0) + 1) / 2) * this.w,
      ((max(-1, y0) + 1) / 2) * this.h,
      ((min(1, x1) + 1) / 2) * this.w,
      ((min(1, y1) + 1) / 2) * this.h,
    );
    this.rim.scissorTest = true;
    this.rim.scissor.set(
      floor(b.x),
      max(0, floor(b.y) - R),
      max(0, ceil(b.z - b.x)),
      max(0, ceil(b.w - b.y) + 2 * R),
    );
    r.setRenderTarget(this.rim);
    r.render(this.edge, this.none);
    u.tone.value.set(...tone.slice(0, 3), round(this.h / 144) * Math.SQRT2);
    u.fp.value = (f * this.h) / 2;
    u.time.value = (floor(time * 8) / 8) % 50;
    u.spot.value = tone[6];
    u.line.value = look.line ? 1 : 0;
    if (look !== this.look) {
      this.look = look;
      u.pal.value = cols(look.pal || GREEN);
      u.warm.value = cols(look.pal || ORANGE);
      u.cool.value = cols(look.pal || VIOLET);
      u.inkC.value = rgb(look.ink || '#071825');
      u.edgeC.value = rgb(look.edge || '#f7fff2');
    }
    r.setRenderTarget(null);
    r.render(this.print, this.none);
  }
}

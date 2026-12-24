import { T, Stage, world, actor, air, picture, texture, image } from '../src/site/gfx.js';
import { SCENES } from '../src/site/data.js';
const cv = document.createElement('canvas');
document.body.append(cv);
const st = new Stage(cv),
  W = {},
  A = {};
// o：at [x,z,朝向] clip f；cam [x y z, x y z, fov]；tone；bare 不印刷直接看低清场景
window.still = async (name, i, o = {}) => {
  const s = SCENES[name];
  W[name] ??= await world('a/' + s.file + '.json');
  A[s.who] ??= await actor('a/' + s.who + '.json');
  st.size(o.w || 1280, o.h || 720);
  const sc = new T.Scene(),
    me = A[s.who],
    q = s.cams[i || 0],
    p = o.at || [q[0], q[1], o.yaw ?? 2.8],
    g = s.ground || [],
    y =
      o.y ??
      (g.length
        ? g.reduce(
            (a, [z, h], k) =>
              k && p[1] <= g[k - 1][0] && p[1] >= z
                ? g[k - 1][1] + ((h - g[k - 1][1]) * (p[1] - g[k - 1][0])) / (z - g[k - 1][0])
                : a,
            0,
          )
        : 0);
  air(s);
  sc.add(W[name]);
  if (!o.empty) sc.add(me);
  me.position.set(p[0], y, p[1]);
  me.rotation.y = p[2];
  const c = me.clips[o.clip || (s.who === 'emida' ? 'ewalk' : 'walk')],
    f = c[0] + (o.f ?? 3);
  me.u.fa.value.set(f, f, 0, 0);
  me.u.wet.value = y < (s.wet ?? -9) ? s.wet : -9;
  me.u.px.value = 2;
  const e = o.cam || q.slice(2, 9),
    cam = new T.PerspectiveCamera(e[6], st.w / st.h, 0.1, 80);
  cam.position.set(e[0], e[1], e[2]);
  cam.lookAt(e[3], e[4], e[5]);
  if (o.up) {
    cam.up.set(0, 0, -1);
    cam.lookAt(e[3], e[4], e[5]);
  }
  st.draw(sc, cam, {
    tone: o.tone || q[9],
    bg: (p[1] < -8.5 && s.bg2) || s.bg,
    focus: o.empty ? [] : [[new T.Vector3(p[0], 0.85 + y, p[1]), 1.1]],
    look: s.look || (window.LK ??= {}),
    time: 1,
  });
  return { url: cv.toDataURL('image/png'), tris: st.r.info.render.calls };
};
window.ready = 1;

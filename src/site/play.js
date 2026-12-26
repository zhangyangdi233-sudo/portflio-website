// 走路、点东西、开门、抓书。每次换地方都是一个长方形（门、画、海报、尽头的光）放大成下一屏。
import {
  T,
  Stage,
  world,
  actor,
  picture,
  card,
  rope,
  solid,
  texture,
  image,
  vec,
  air,
} from './gfx.js';
import { SCENES } from './data.js';
import { Loop, clamp, lp, ss, s5, seg, near, along, calm, paper } from './time.js';
import { plate } from './ways.js';
const { hypot, sin, cos, tan, atan2, PI, exp, sqrt, min, max, abs, sign, floor, ceil, round } =
    Math,
  U = 1.6 / 1100,
  SPEED = 1.3,
  STRIDE = 0.96,
  OPEN = -1.75;
/** 贴在 (x,z)、朝 a 的东西上的一点，变成场景里的位置 */
const on =
  (x, z, a) =>
  (lx, y, lz = 0) => {
    const [X, Z] = turned(x, z, a, lx, lz);
    return vec([X, y, Z]);
  };
const wrap = (d) => ((((d + PI) % (2 * PI)) + 2 * PI) % (2 * PI)) - PI,
  turned = (x, z, a, lx, lz) => [x + cos(a) * lx + sin(a) * lz, z - sin(a) * lx + cos(a) * lz];
/** 两个机位之间：平时走直线；b 带着第 8 个数（最后从哪个方向看）时，绕着看的那一点转过去，先升高靠拢，画面跟着转正 */
const glide = (a, b, u) => {
  if (b.length < 8) return b.map((v, i) => lp(a[i], v, u));
  const f = a[7] ?? atan2(a[0] - a[3], a[2] - a[5]),
    k = f + (wrap(b[7] - f - PI + 0.5) + PI - 0.5) * u,
    t = [3, 4, 5, 6].map((i) => lp(a[i], b[i], u));
  const arm = (e, q) => (e[0] - e[3]) * sin(q) + (e[2] - e[5]) * cos(q),
    r = lp(arm(b, b[7]), arm(a, f), (1 - u) ** 2);
  return [t[0] + sin(k) * r, t[1] + lp(a[1] - a[4], b[1] - b[4], u), t[2] + cos(k) * r, ...t, k];
};
/** 地上两点隔多远 */
const gap = ([a, b], [c, d]) => hypot(a - c, b - d);
/** 几个点占的范围 [左, 右, 上, 下] */
export const bounds = (q) =>
  [0, 1].flatMap((i) => {
    const l = q.map((p) => p[i]);
    return [min(...l), max(...l)];
  });
/** 一个平面：P(右, 上, 前) 给出场景里的位置 */
const face = (o, P, w, h) =>
    Object.assign(o, {
      P,
      size: [w, h],
      quad: [P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2)],
      top: P(0, h / 2 + 0.1),
      mid: P(0, 0),
    }),
  T20 = tan(PI / 9);
const HOME = { aphasia: 'wood', emida: 'room' },
  PLAIN = {},
  DAY7 = Array(7).fill(0);
const FPS = { walk: 24, idle: 4, read: 20, reading: 4, leaf: 20, door: 20, touch: 20, pause: 12 },
  REST = 60;

/** 一本书：两片封面、两叠书页、一张翻动的纸 */
function book(cover, part) {
  const g = new T.Group(),
    page = ['#fbfaf0', '#d9dcc4'],
    box = (w, h, d, x, y, c, id, n) => {
      const b = new T.BoxGeometry(w, h, d);
      b.translate(x, y, 0);
      return solid(b, c, id, n);
    };
  const sides = [-1, 1].map((d) => {
    const s = new T.Group();
    s.add(
      box(0.18, 0.012, 0.26, 0.09 * d, -0.006, cover, 20, part),
      box(0.17, 0.022, 0.24, 0.085 * d, 0.011, page, 21, part + 1),
    );
    g.add(s);
    return s;
  });
  const sheets = [-0.5, 0.15, 0.6, 0].map((a) => {
      const p = new T.PlaneGeometry(0.17, 0.23, 5, 1);
      p.rotateX(-PI / 2);
      p.translate(0.085, 0.024, 0);
      const m = solid(p, page, 21, part + 2);
      m.rotation.z = PI / 2 - a;
      g.add(m);
      return m;
    }),
    leaf = sheets.pop();
  leaf.scale.x = -1;
  g.rotation.order = 'YXZ';
  leaf.visible = false;
  g.pose = ([x, y, z], [rx, ry, rz], open, k = 1.2) => {
    g.position.set(x, y, z);
    g.rotation.set(rx, ry, rz);
    g.scale.setScalar(k);
    sides.forEach((s, i) => {
      s.rotation.z = ((i ? 1 : -1) * (1 - open) * PI) / 2;
    });
    for (const s of sheets) s.visible = open > 0.4 && open < 0.85;
  };
  g.turn = (u) => {
    leaf.visible = u > 0 && u < 1;
    if (!leaf.visible) return;
    const p = leaf.geometry.attributes.position,
      a = PI * u,
      bend = sin(a) * 0.9;
    let x = 0,
      y = 0;
    for (let i = 0; i < 6; i++) {
      if (i) {
        const t = a - bend * (1 - i / 5);
        x += cos(t) * 0.034;
        y += sin(t) * 0.034;
      }
      for (const j of [i, i + 6]) p.setXYZ(j, x, y + 0.024, p.getZ(j));
    }
    p.needsUpdate = true;
    leaf.rotation.z = 0;
  };
  return g;
}
/** 场景里半透明的小片：影子、水波 */
const glow = (geo, color, opacity, add) =>
  new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      color,
      opacity,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: add ? T.AdditiveBlending : T.NormalBlending,
    }),
  );
/** 能点的东西外面那圈白边：形状和位置，平时藏着 */
const edge = (s, geo, id, [x, y, z], a = 0) => {
  const m = solid(geo, ['#ffffff', '#ffffff'], 45, id);
  m.position.set(x, y, z);
  m.rotation.y = a;
  m.u.show.value = 0;
  s.g.add(m);
  return m;
};

export class Play extends Loop {
  /** on：url(名字) 素材地址；name() 名字印成的图；page(作品, 哪块展示板) 作品页；read(书) 书上的字；look(素材, 第几件, 共几件) 停下来看；
   *  near(东西) 走近了；tap() 点了；busy(忙不忙)；place(场景) 换了场景；sound(什么, 哪种)；frame() 每画一次 */
  constructor(el, on) {
    super();
    Object.assign(this, {
      el,
      on,
      who: 'ciba',
      cache: {},
      actors: {},
      keys: new Set(),
      path: [],
      pos: [0, 0],
      yaw: 0,
      w: 0,
      phase: 0,
      clock: 0,
      quiet: 0,
      act: null,
      shot: { u: 0 },
      seen: new Set(),
    });
    this.canvas = el.appendChild(
      Object.assign(document.createElement('canvas'), { className: 'world' }),
    );
    this.stage = new Stage(this.canvas);
    this.cam = new T.PerspectiveCamera(50, 16 / 9, 0.1, 80);
    this.shadow = glow(new T.CircleGeometry(0.3, 12).rotateX(-PI / 2), '#04100c', 0.5);
    this.ripples = Array.from({ length: 6 }, () =>
      Object.assign(glow(new T.RingGeometry(0.86, 1, 18).rotateX(-PI / 2), '#bff5e4', 0, true), {
        t: 9,
        renderOrder: 99,
      }),
    );
    const at = (e) => {
      const r = this.canvas.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * this.W, ((e.clientY - r.top) / r.height) * this.H];
    };
    // 挂着的画、立着的人能拖着晃；没拖动就算点了一下
    const c = this.canvas;
    let hold = null;
    c.onpointerdown = (e) => {
      const p = at(e),
        s = !this.busy || this.reading ? this.pick(...p) : null;
      if (!s?.g || (this.look && s !== this.look)) return this.tap(...p);
      hold = { s, p, x: p[0], t: e.timeStamp, far: 0 };
      c.setPointerCapture(e.pointerId);
    };
    c.onpointermove = (e) => {
      const p = at(e);
      if (hold) {
        const { s } = hold,
          d = p[0] - hold.x,
          [a, b] = s.quad.map((q) => this.px(q)[0]),
          turn = ((d / (b - a || 1)) * s.size[0]) / (s.pin - s.y);
        hold.far += abs(d);
        if (hold.far < 6) return;
        s.grab = true;
        s.sw = clamp(s.sw + turn, -s.max, s.max);
        s.sv = lp(s.sv, turn / max(0.008, (e.timeStamp - hold.t) / 1000), 0.4);
        hold.x = p[0];
        hold.t = e.timeStamp;
        return;
      }
      if (e.pointerType !== 'mouse') return;
      this.hover = this.pick(...p);
      c.style.cursor = this.hover ? 'pointer' : '';
    };
    c.onpointerup = c.onpointercancel = (e) => {
      const h = hold;
      hold = null;
      if (!h) return;
      h.s.grab = false;
      if (h.far < 6 && e.type === 'pointerup') this.tap(...h.p);
    };
    const map = {
      KeyW: 'u',
      ArrowUp: 'u',
      KeyS: 'd',
      ArrowDown: 'd',
      KeyA: 'l',
      ArrowLeft: 'l',
      KeyD: 'r',
      ArrowRight: 'r',
    };
    el.onkeydown = (e) => {
      if (this.paused) return;
      const k = map[e.code],
        turn = this.look && { l: -1, r: 1 }[k];
      if (turn) {
        e.preventDefault();
        this.reading?.(turn);
      } else if (k) {
        e.preventDefault();
        this.keys.add(k);
        this.reading?.();
      } else if ((e.code === 'KeyE' || e.code === 'Enter') && e.target === el) {
        if (this.reading) this.reading();
        else if (this.busy) this.hurry = true;
        else if (this.near) this.use(this.near);
      }
    };
    el.onkeyup = (e) => {
      this.keys.delete(map[e.code]);
    };
    el.onblur = () => this.keys.clear();
  }
  /** 她正忙着（开门、看书、换场景）时，外面的按钮要跟着收起来 */
  get busy() {
    return this.held;
  }
  set busy(v) {
    this.held = v;
    this.on.busy?.(v);
  }
  async start() {
    this.resize();
    const [s, me] = await Promise.all([this.scene('home'), this.cast(this.who)]);
    this.mine = me;
    this.enter(s);
    this.step(0.016);
    this.wake();
    this.name();
  }
  resize() {
    this.W = this.el.clientWidth || 1280;
    this.H = this.el.clientHeight || 720;
    const k = min(devicePixelRatio || 1, 1920 / this.W, 1080 / this.H, 2);
    this.stage.size(max(2, round(this.W * k)), max(2, round(this.H * k)));
    if (this.plate) this.name();
    if (this.sc && this.paused) this.draw();
  }

  // ---- 角色
  /** 取一个角色，第一次用到才下载 */
  cast(id) {
    return (this.actors[id] ??= actor(this.on.url(id)).catch((e) => {
      this.actors[id] = null;
      throw e;
    }));
  }
  /** 换角色：旧的散成网点，新的从同样的网点里长出来。走着、坐着都能换；EMIDA 的房间里永远是蓝色的那个 */
  async wear(id) {
    this.want = id;
    const a = this.mine,
      b = await this.cast(id).catch(() => a);
    if (this.want !== id || b === this.mine) return;
    this.who = id;
    this.mine = b;
    if (this.sc.me) return;
    this.me = b;
    this.sc.g.add(b);
    await this.tween(0.6, (u) => {
      b.u.show.value = u;
      a.u.show.value = u < 1 ? -u : 1;
    });
    if (this.me !== a) a.removeFromParent();
  }
  /** 一分钟没人动：她掏出书（蓝色的是手机）看一会儿。背对镜头先转过来，镜头找一个没东西挡着的角度凑近；站在一幅画跟前就原地看 */
  async doze() {
    this.nap = true;
    const [x, z] = this.pos,
      q = this.near,
      c = this.cam.position,
      b = atan2(c.x - x, c.z - z),
      at = (h) => vec([x, this.y + h, z]),
      eye = (a) => vec([x + sin(b + a) * 2.35, this.y + 1.5, z + cos(b + a) * 2.35]);
    const open = (a) =>
      [1.45, 0.95].every((h) => {
        const d = eye(a).sub(at(h));
        return !new T.Raycaster(at(h), d.clone().normalize(), 0.3, d.length() + 0.25)
          .intersectObject(this.sc.world)
          .some((q) => !q.object.material.transparent);
      });
    if (!q?.mid || gap(q.stand, this.pos) > 0.35) {
      const a = [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1].find(open),
        to = b + (a || 0),
        off = wrap(this.yaw - to);
      if (a !== undefined) this.aim([eye(a), at(1.1), 40], 1.5);
      if (abs(off) > 0.85 && !(await this.goto([x, z, to + sign(off) * 0.6]))) return;
    }
    this.tween((this.me.clips.pause[1] - 1) / FPS.pause - 0.8, () => 0).then(() =>
      this.release(1.1),
    );
    await this.play('pause', { fade: 0.2 });
    this.rest();
    this.nap = false;
  }
  /** 有人动了：马上收起来，镜头回去 */
  stir() {
    this.quiet = 0;
    if (!this.nap) return;
    this.nap = false;
    this.tweens = [];
    this.arrive?.ok(false);
    this.arrive = null;
    this.path = [];
    if (this.act) this.rest();
    this.release(0.5);
  }

  // ---- 场景
  scene(name) {
    return (this.cache[name] ??= this.build(name));
  }
  /** 门后面有场景的，趁她还在走，先取回来 */
  fetch(key) {
    if (HOME[key])
      this.scene(HOME[key]).catch(() => {
        this.cache[HOME[key]] = null;
      });
  }
  async build(name) {
    const s = { ...SCENES[name], name, g: new T.Scene(), spots: [] };
    [s.world, s.me] = await Promise.all([world(this.on.url(s.file)), s.who && this.cast(s.who)]);
    s.g.add(s.world);
    (s.doors || []).forEach(([key, x, z, a], i) => {
      const at = on(x, z, a),
        frame = edge(s, new T.BoxGeometry(1.4, 2.38, 0.3).translate(0, 1.17, 0), 960, [x, 0, z], a);
      s.spots.push({
        kind: 'door',
        key,
        leaf: s.world.leaves[i],
        frame,
        stand: [...turned(x, z, a, -0.19, 0.52), a + PI],
        quad: [at(-0.5, 0), at(0.5, 0), at(0.5, 2.2), at(-0.5, 2.2)],
        eye: [at(0, 1.2, 1.15), at(0, 1.12, -1), 50],
        side: [at(-1.2, 1.5, 1.85), at(-0.02, 1.02), 44],
        top: at(0, 2.42),
      });
    });
    // 雾林里的素材：远处是低清网点，走近换成清楚的；挂着的从 8.2 米高垂下来，立着的脚在地上
    s.spots.push(
      ...(await Promise.all(
        (s.pics || []).map(async ([key, x, up, z, a, h]) => {
          const img = await image(this.on.url(key)),
            w = (h * img.width) / img.height,
            y = up || h / 2 - 0.02,
            pin = up ? 8.2 : 0,
            g = new T.Group(),
            m = picture(texture(img, { smooth: true }), w, h),
            low = card(img, w, h),
            at = on(x, z, a),
            d = x < 0 ? 1 : -1,
            stand = up ? turned(x, z, a, d * 0.25, 1.7) : turned(x, z, a, d * (w / 2 + 0.42), 0.06);
          m.position.set(0, y - pin, 0.02);
          low.position.y = y - pin;
          g.add(m, low);
          if (up)
            for (const k of [-1, 1]) g.add(rope(k * w * 0.36, y + h / 2 - pin, k * w * 0.3, 0));
          else s.block = [...s.block, [x, z, 0.2]];
          g.position.set(x, pin, z);
          g.rotation.y = a;
          m.u.clear.value = 0;
          s.g.add(g);
          return face(
            {
              kind: 'pic',
              key,
              m,
              g,
              y,
              pin,
              sw: 0,
              sv: 0,
              max: up ? 0.13 : 0.3,
              stand: [...stand, atan2(x - stand[0], z - stand[1])],
            },
            (r, u, f = 0) => at(r, y + u, f),
            w,
            h,
          );
        }),
      )),
    );
    // 房间里的展示板：贴在墙上、放在电视里、摊在桌上
    s.spots.push(
      ...(await Promise.all(
        (s.boards || []).map(
          async ({ key, at: [x, y, z, a], size: [w, h], stand, eye, frame, lie }) => {
            const at = on(x, z, a),
              P = lie
                ? (r, u, f = 0) => vec([x + r, y + f, z - u])
                : (r, u, f = 0) => at(r, y + u, f),
              q = face(
                { kind: 'board', key, eye, stand: [...stand, atan2(x - stand[0], z - stand[1])] },
                P,
                w,
                h,
              ),
              put = async (id, r, w, kind) => {
                const m = picture(
                  texture(await image(this.on.url(id)), { smooth: true }),
                  w,
                  h,
                  kind,
                );
                m.position.copy(P(r, 0, 0.006));
                m.rotation.set(lie ? -PI / 2 : 0, a, 0);
                s.g.add(m);
              };
            if (frame) {
              const [W, H, D, r, u] = frame;
              q.frame = edge(s, new T.BoxGeometry(W, H, D), 962, P(r, u, 0.02 - D / 2), a);
            }
            await Promise.all(
              lie
                ? lie.map((id, i) => put(id, ((i - 0.5) * w) / 2, w / 2 - 0.012))
                : [put(frame ? 'emida-tv' : key, 0, w, frame && 58)],
            );
            return q;
          },
        ),
      )),
    );
    if (s.chair) {
      const [cx, cz, ca] = s.chair,
        q = (await this.cast(this.who)).meta.read[0];
      s.spots.push(
        ...s.books.map(([key], i) => {
          const m = book(i ? ['#d8541c', '#9c3710'] : ['#2f7d4a', '#1c5633'], 900 + i * 10);
          s.g.add(m);
          return {
            kind: 'book',
            key,
            m,
            i,
            at: i,
            stand: [...turned(cx, cz, ca, q[0] * U, q[1] * U), ca + (q[2] * PI) / 180],
            quad: [0, 1, 2, 3].map(() => vec([0, 0, 0])),
            top: vec([0, 0, 0]),
          };
        }),
      );
    }
    if (s.gate) {
      const [x, z, w, h] = s.gate,
        at = on(x, z, 0),
        frame = edge(s, new T.PlaneGeometry(w, h).translate(0, h / 2, 0), 961, [x, 0, z]);
      frame.material.depthWrite = false;
      frame.renderOrder = -1;
      s.spots.push({
        kind: 'way',
        frame,
        stand: [x, z - 0.9],
        quad: [at(-w / 2, 0), at(w / 2, 0), at(w / 2, h), at(-w / 2, h)],
      });
    }
    if (s.ball) {
      s.orb = solid(new T.IcosahedronGeometry(0.17, 1), ['#3ad65a', '#0f7a36'], 22, 950);
      s.orb.position.set(s.ball[0], 0.17, s.ball[1]);
      s.orb.v = [0, 0];
      s.g.add(s.orb);
    }
    return s;
  }
  enter(s, [x, z, yaw] = s.start) {
    this.sc?.g.remove(this.shadow, this.me, ...this.ripples);
    this.sc = s;
    this.me = s.me || this.mine;
    this.pos = [x, z];
    this.yaw = yaw;
    this.path = [];
    this.w = 0;
    this.act = null;
    this.near = null;
    this.on.near?.(null);
    this.eye = null;
    air(s);
    s.g.add(this.shadow, this.me, ...this.ripples);
    this.rail(1);
    this.on.place?.(s);
  }
  /** 把另一个场景画成一张图，盖在现在的画面上，等着放大 */
  snap(s, at) {
    const { sc, pos, yaw, eye, shot, act, canvas } = this,
      c = paper(canvas.width, canvas.height);
    this.shot = { u: 0 };
    this.enter(s, at);
    this.pose();
    this.draw();
    c.className = 'snap';
    c.getContext('2d').drawImage(canvas, 0, 0);
    this.enter(sc, [...pos, yaw]);
    Object.assign(this, { eye, shot, act });
    return c;
  }

  // ---- 时间
  step(dt) {
    const d = dt * (this.hurry ? 7 : 1);
    this.clock += dt;
    this.quiet =
      this.busy || this.nap || this.keys.size || this.path.length || this.w > 0.05
        ? 0
        : this.quiet + dt;
    if (this.quiet > REST && !calm) this.doze();
    this.run(d);
    this.move(d);
    this.things(dt, d);
    this.pose();
    this.rail(d);
    this.draw();
  }
  /** 播一段动作；到点以后停在最后一帧，或接着循环 */
  play(clip, { rate = 1, from = 0, to, loop, fade = 0.17, each } = {}) {
    const n = this.me.clips[clip][1],
      end = to ?? (n - 1) / FPS[clip],
      a = (this.act = { clip, t: from, loop, fade, in: 0, prev: this.last2 }),
      d = abs(end - from) / rate;
    return loop
      ? null
      : this.tween(d, (u) => {
          a.t = lp(from, end, u);
          each?.(a.t);
        });
  }
  rest() {
    if (this.act) this.back = { ...this.act, in: 0, fade: 0.25 };
    this.act = null;
  }

  // ---- 走
  /** 脚下多高：长廊中间陷下去积着水，门前有台阶 */
  level(x, z) {
    const { ground, doors } = this.sc;
    if (!ground) return 0;
    const h = along(ground, -z);
    return lp(
      h,
      max(h, -0.02),
      max(
        ...doors.map((d) =>
          min(seg(0.82 - abs(z - d[2]), 0, 0.2), seg((x - 1.5) * sign(d[1] - 1.5), 1.02, 1.22)),
        ),
      ),
    );
  }
  /** 站在水里吗 */
  get wet() {
    return this.y < (this.sc.wet ?? -9) - 0.05;
  }
  /** 这里能不能站。me 是现在站的地方：已经贴着东西时（刚从椅子上站起来），只要不往里挤就放行 */
  free(x, z, pad = 0.16, me) {
    const s = this.sc;
    return (
      s.free.some(([a, b, c, d]) => x > a && x < c && z > b && z < d) &&
      !s.block.some(([a, b, r]) => hypot(x - a, z - b) < min(r + pad, me ? gap(me, [a, b]) : 9))
    );
  }
  see(p, q) {
    const n = ceil(gap(p, q) / 0.1);
    for (let i = 1; i <= n; i++)
      if (!this.free(lp(p[0], q[0], i / n), lp(p[1], q[1], i / n), 0.1)) return false;
    return true;
  }
  /** 找路：20 厘米一格，从脚下一圈圈往外铺，停在离目标最近的一格；再把能直走的拐点去掉 */
  route(to) {
    const ok = this.free(...to);
    if (ok && this.see(this.pos, to)) return [to];
    const at = (c) => c.map((v) => v * 0.2),
      far = (c) => gap(at(c), to),
      list = [this.pos.map((v) => round(v / 0.2))],
      from = new Map([[list + '', null]]),
      out = [];
    let end = list[0],
      p = this.pos;
    for (const c of list) {
      if (far(c) < far(end)) end = c;
      if (far(end) < 0.15) break;
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const n = [c[0] + a, c[1] + b];
        if (!from.has(n + '') && this.free(...at(n))) {
          from.set(n + '', c);
          list.push(n);
        }
      }
    }
    const path = [ok && far(end) < 0.2 ? to : at(end)];
    for (let c = from.get(end + ''); c; c = from.get(c + '')) path.unshift(at(c));
    while (path.length) {
      let k = path.length - 1;
      while (k && !this.see(p, path[k])) k--;
      out.push((p = path[k]));
      path.splice(0, k + 1);
    }
    return out;
  }
  /** 走过去；最后一步对准要做的动作，中途改道就返回 false */
  goto([x, z, yaw]) {
    this.arrive?.ok(false);
    const path = (this.path = this.route([x, z])),
      e = path.at(-1);
    if (yaw !== undefined && gap(e, [x, z]) < 0.3) path[path.length - 1] = [x, z];
    return new Promise((ok) => {
      this.arrive = { yaw, ok };
    });
  }
  /** 走一步；撞上东西就贴着边滑过去 */
  move(dt) {
    if (this.act?.root) return;
    const [x, z] = this.pos;
    let dir = null,
      left = 9;
    if (this.keys.size && !this.busy) {
      this.arrive?.ok(false);
      this.arrive = null;
      this.path = [];
      const f = this.cam.getWorldDirection(new T.Vector3()),
        l = hypot(f.x, f.z) || 1,
        k = (c) => +this.keys.has(c),
        a = k('u') - k('d'),
        b = k('r') - k('l');
      if (!this.keys.held) {
        this.keys.held = [f.x / l, f.z / l];
      }
      const [fx, fz] = (this.keys.held = [
        lp(this.keys.held[0], f.x / l, near(0.8, dt)),
        lp(this.keys.held[1], f.z / l, near(0.8, dt)),
      ]);
      dir = [fx * a - fz * b, fz * a + fx * b];
      if (!a && !b) dir = null;
      // 刚从椅子上站起来，又往椅子里走：贴着边绕过去
      if (dir)
        for (const [p, q, r] of this.sc.block) {
          const d = gap([x, z], [p, q]),
            i = (x - p) / d,
            j = (z - q) / d;
          if (d < r + 0.15 && i * dir[0] + j * dir[1] < 0) {
            const s = dir[0] * j - dir[1] * i < -0.1 ? -1 : 1;
            dir = [j * s + i * 0.4, j * 0.4 - i * s];
          }
        }
    } else {
      this.keys.held = null;
      while (this.path.length && gap(this.path[0], this.pos) < (this.path.length > 1 ? 0.12 : 0.02))
        this.path.shift();
      if (this.path.length) {
        dir = [this.path[0][0] - x, this.path[0][1] - z];
        left = hypot(...dir) + (this.path.length > 1 ? 1 : 0);
      }
    }
    if (dir) {
      const l = hypot(...dir) || 1;
      dir = [dir[0] / l, dir[1] / l];
    }
    const want = dir ? atan2(...dir) : this.arrive?.yaw,
      off = want === undefined ? 0 : wrap(want - this.yaw),
      spin = clamp(off / 0.11, -8, 8) * dt;
    this.yaw += abs(spin) > abs(off) ? off : spin;
    this.lean = lp(this.lean || 0, dir ? clamp(-off * 0.05, -0.05, 0.05) : 0, near(0.12, dt));
    this.w = lp(this.w, dir ? 1 : min(0.5, abs(off) * 1.2), near(dir ? 0.1 : 0.12, dt));
    if (this.w < 0.002) this.w = 0;
    if (dir) {
      const v = min(SPEED * this.w * max(0, cos(off)) * dt, left),
        k = this.side || 1;
      for (let i = 0; i < 18; i++) {
        const r = ceil(i / 2) * 0.17 * (i % 2 ? k : -k),
          c = cos(r),
          s = sin(r),
          p = [x + (dir[0] * c + dir[1] * s) * v * c, z + (dir[1] * c - dir[0] * s) * v * c];
        if (this.path.length || this.free(...p, 0.16, this.pos)) {
          this.pos = p;
          if (i) this.side = sign(r);
          break;
        }
      }
    } else if (this.arrive && abs(off) < 0.02) {
      const a = this.arrive;
      this.arrive = null;
      a.ok(true);
    }
    const p0 = this.phase;
    this.phase += dir ? gap(this.pos, [x, z]) / STRIDE : this.w * dt * 0.8;
    if (this.w > 0.3 && floor(p0 * 2) !== floor(this.phase * 2)) this.footfall();
  }
  footfall() {
    const [x, z] = this.pos,
      { wet } = this;
    this.on.sound?.(
      'step',
      wet
        ? 'water'
        : this.sc.name === 'home' && z > -9
          ? 'grass'
          : this.sc.name === 'wood'
            ? 'leaf'
            : 'floor',
    );
    if (wet) {
      const r = this.ripples.reduce((a, b) => (a.t > b.t ? a : b));
      r.t = 0;
      const s = floor(this.phase * 2) % 2 ? 0.1 : -0.1;
      r.position.set(x + cos(this.yaw) * s, this.sc.wet + 0.012, z - sin(this.yaw) * s);
    }
  }
  /** 球、水波、书的漂浮、画变清楚、门描边；几样东西都近，算她正对着的那样 */
  things(dt, go) {
    const s = this.sc,
      [x, z] = this.pos;
    for (const r of this.ripples) {
      r.t += dt;
      const u = r.t / 1.1;
      r.visible = u < 1;
      r.scale.setScalar(0.08 + 0.75 * sqrt(clamp(u)));
      r.material.opacity = 0.75 * (1 - clamp(u)) ** 1.5;
    }
    if (s.orb) {
      const b = s.orb,
        p = b.position,
        d = hypot(p.x - x, p.z - z);
      if (d < 0.36 && this.w > 0.2) {
        b.v = [((p.x - x) / d) * 2.4, ((p.z - z) / d) * 2.4];
        this.on.sound?.('ball');
      }
      const l = hypot(...b.v);
      if (l > 0.02) {
        for (const [i, k] of [
          [0, 'x'],
          [1, 'z'],
        ]) {
          const q = p[k] + b.v[i] * dt;
          if (this.free(i ? p.x : q, i ? q : p.z, 0.02)) p[k] = q;
          else b.v[i] *= -0.6;
          b.v[i] *= exp(-dt * 1.1);
        }
        b.rotateOnWorldAxis(new T.Vector3(b.v[1] / l, 0, -b.v[0] / l), (l * dt) / 0.17);
      }
    }
    const free = !this.busy && !this.nap,
      u0 = this.plate?.u.clear;
    if (u0)
      u0.value += clamp(
        (free && s.name === 'home' && gap(s.start, this.pos) < 0.12) - u0.value,
        -dt * 1.7,
        dt * 1.7,
      );
    let best = null,
      bd = 9;
    const t = this.clock;
    for (const q of s.spots) {
      const d = gap(q.i ? [q.top.x, q.top.z] : q.stand, this.pos),
        e = q.mid || q.top,
        v =
          free && e && (this.goal ? q === this.goal : d < (s.reach || 1.25))
            ? (d + 0.3) *
              (2 - cos(atan2(e.x - x, e.z - z) - this.yaw)) *
              (q === this.near ? 0.85 : 1)
            : 9;
      if (v < bd) {
        bd = v;
        best = q;
      }
      if (q.kind === 'book' && !q.held) {
        q.at += clamp(
          (this.goal?.kind === 'book' ? q !== this.goal : q.i) - q.at,
          -go / 1.4,
          go / 1.4,
        );
        const u = ss(q.at),
          [a, b] = s.books,
          w = (i, j) => lp(a[i + 1][j], b[i + 1][j], u);
        if (q.land > 0) q.land = max(0, q.land - dt / 1.2);
        const p = [
            w(0, 0),
            w(0, 1) + sin(t * 1.7 + q.key.length) * 0.035 + (q.i ? 0.5 : -0.4) * sin(PI * u),
            w(0, 2),
          ],
          r = [w(1, 0), w(1, 1) + sin(t * 1.1) * 0.1, w(1, 2)],
          k = ss(q.land || 0),
          e = q.from;
        q.m.pose(
          k ? p.map((v, i) => lp(v, e[0][i], k)) : p,
          k ? r.map((v, i) => lp(v, e[1][i], k)) : r,
          lp(lp(a[3], b[3], u), e?.[2] ?? 0, k),
          1.4 - 0.2 * k,
        );
        const m = q.m.position;
        q.quad.forEach((c, i) =>
          c.set(m.x + (i % 3 ? 0.24 : -0.24), m.y + (i > 1 ? 0.24 : -0.24), m.z),
        );
        q.top.set(m.x, m.y + 0.32, m.z);
      }
      if (q.g) {
        const u = q.m.u.clear,
          touch = hypot(q.mid.x - x, q.mid.z - z) < 0.5 && this.w > 0.3;
        u.value += clamp(
          (this.look ? this.look === q : this.hover === q || d < 1.6) - u.value,
          -dt * 1.8,
          dt * 1.8,
        );
        if (touch) q.sv += (q.pin ? 0.25 : 1.4) * dt;
        if (!q.grab) {
          q.sv -= (q.sw * (q.pin ? 7 : 70) + q.sv * (q.pin ? 0.7 : 5)) * dt;
          q.sw += q.sv * dt;
        }
        q.g.rotation.z = q.sw + (q.pin ? sin(t * 0.9 + q.y * 40) * 0.005 : 0);
      }
      if (q.frame)
        q.frame.u.show.value = +(
          q.kind === 'board' ||
          (q.kind === 'way'
            ? z > q.stand[1] + 1
            : q === this.near ||
              q === this.hover ||
              (!this.seen.has('tap') && sin(t * 4) > 0.55 && d < 7))
        );
    }
    if (best !== this.near) {
      this.near = best;
      if (best?.kind === 'door') this.fetch(best.key);
      this.on.near?.(best);
    }
    if (!this.busy && s.exit && gap(s.exit, this.pos) < s.exit[2]) this.leaveBy();
  }
  // ---- 点
  px(p) {
    const v = p.clone().project(this.cam);
    return [((v.x + 1) / 2) * this.W, ((1 - v.y) / 2) * this.H, v.z];
  }
  /** 点到了哪样东西；人在花房时认门洞，进了长廊才认门 */
  pick(x, y) {
    let hit = null,
      area = 1e12;
    const g = this.sc.gate,
      hall = g && this.pos[1] < g[1];
    for (const s of this.sc.spots) {
      if (g && s.kind !== 'book' && hall === (s.kind === 'way')) continue;
      const q = s.quad.map((p) => this.px(p));
      if (q.some((p) => p[2] > 1)) continue;
      const [x0, x1, y0, y1] = bounds(q),
        size = (x1 - x0) * (y1 - y0),
        k = s.g ? q[0][2] * 1e6 : size;
      if (x > x0 - 12 && x < x1 + 12 && y > y0 - 12 && y < y1 + 12 && k < area && size > 60) {
        area = k;
        hit = s;
      }
    }
    return hit;
  }
  tap(x, y) {
    this.el.focus({ preventScroll: true });
    if (this.reading) return this.reading();
    if (this.busy) {
      this.hurry = true;
      return;
    }
    const s = this.pick(x, y);
    this.seen.add('tap');
    this.on.tap?.(s);
    if (s) return s.kind === 'way' ? this.goto(s.stand) : this.use(s);
    const d = new T.Vector3((x / this.W) * 2 - 1, 1 - (y / this.H) * 2, 0.5)
        .unproject(this.cam)
        .sub(this.cam.position),
      c = this.cam.position;
    if (d.y > -0.02) return;
    const k = (this.y - c.y) / d.y;
    this.goto([c.x + d.x * k, c.z + d.z * k]);
  }
  /** 走过去，到了才动手；要拿的书先漂到椅子边，另一本让开，看完各回原处 */
  async use(s) {
    if (this.busy || this.goal === s) return;
    if (s.kind === 'door') this.fetch(s.key);
    this.goal = s;
    if ((await this.goto(s.stand)) && !this.busy && gap(s.stand, this.pos) < 0.3) {
      this.near = null;
      this.on.near?.(null);
      await this.hold(() => this[s.kind](s));
    }
    if (this.goal === s) this.goal = null;
  }
  /** 做一件事，做完才能走；中途出错也会放手 */
  async hold(f) {
    if (this.busy) return;
    this.stir();
    this.busy = true;
    try {
      return await f();
    } finally {
      this.hurry = this.busy = false;
    }
  }

  // ---- 镜头
  /** 人在 (x,z) 时的镜头和明暗：附近几个机位按远近混合 */
  view(s, [x, z]) {
    const W = s.cams.map(
        (c) => exp(-((c[0] - x) ** 2 + (c[1] - z) ** 2) / (2 * c[10] ** 2)) + 1e-9,
      ),
      sum = W.reduce((a, b) => a + b),
      mix = (f) => DAY7.map((_, j) => s.cams.reduce((t, c, i) => t + f(c)[j] * W[i], 0) / sum);
    return [mix((c) => c.slice(2)), mix((c) => c[9])];
  }
  film(c, e) {
    c.position.set(e[0], e[1], e[2]);
    c.fov = e[6] * clamp((1.62 * this.H) / this.W, 1, 1.25);
    c.up.set(...(e.length < 8 ? [0, 1, 0] : [-sin(e[7]), 1, -cos(e[7])]));
    c.lookAt(e[3], e[4], e[5]);
    c.aspect = this.W / this.H;
    c.updateMatrixWorld();
    c.updateProjectionMatrix();
    return c;
  }
  rail(dt) {
    const [v, tone] = this.view(this.sc, this.pos),
      k = near(0.32, dt),
      h = this.shot,
      u = s5(h.u);
    this.eye = this.eye && dt < 1 ? this.eye.map((q, i) => lp(q, v[i], k)) : v;
    this.tone = h.tone ? tone.map((q, i) => lp(q, h.tone[i], u)) : tone;
    this.film(this.cam, h.to ? glide(this.eye, h.to, u) : this.eye);
  }
  aim([p, t, ...f], d, o = {}) {
    const to = [...p, ...t, ...f],
      u0 = this.shot.u,
      a = u0 ? this.shot.to : to,
      h = (this.shot = { ...o, u: u0, to: a });
    return this.tween(d, (u) => {
      h.u = lp(u0, 1, u);
      h.to = glide(a, to, s5(u));
    });
  }
  release(d) {
    const h = this.shot,
      u0 = h.u;
    return this.tween(d, (u) => {
      h.u = u0 * (1 - u);
    });
  }

  // ---- 画
  pose() {
    const m = this.me,
      fr = (c, t, loop) => {
        const [o, n] = m.clips[c],
          x = t * FPS[c],
          i = floor(x),
          f = x - i;
        return loop
          ? [o + (((i % n) + n) % n), o + ((((i + 1) % n) + n) % n), f]
          : [o + min(n - 1, i), o + min(n - 1, i + 1), f];
      },
      idle = fr('idle', this.clock, true),
      walk = fr('walk', this.phase, true);
    let a = idle,
      b = walk,
      k = ss(this.w);
    const dt = 1 / 60;
    if (this.act) {
      const c = this.act;
      c.in = min(1, c.in + dt / c.fade);
      if (c.loop) c.t += dt;
      b = c.prev || (this.w > 0.5 ? walk : idle);
      a = fr(c.clip, c.t, c.loop);
      k = 1 - ss(c.in);
    } else if (this.back) {
      const c = this.back;
      c.in += dt / c.fade;
      if (c.in >= 1) this.back = null;
      else {
        b = fr(c.clip, c.t, c.loop);
        k = 1 - ss(c.in);
      }
    }
    this.last2 = k > 0.5 ? b : a;
    m.u.fa.value.set(...a, 0);
    m.u.fb.value.set(...b, k);
    const [x, z] = this.pos,
      y = (this.y = this.level(x, z));
    m.position.set(x, y, z);
    m.rotation.y = this.yaw;
    m.u.wet.value = this.wet ? this.sc.wet : -9;
    m.u.px.value = (2 * this.stage.h) / 720;
    const t = this.near || this.hover,
      p = t && (t.mid || t.top),
      look =
        p && !this.act && !this.busy
          ? clamp(wrap(atan2(p.x - x, p.z - z) - this.yaw), -0.55, 0.55)
          : 0;
    this.head = lp(this.head || 0, abs(look) > 0.54 ? 0 : look, 0.07);
    m.u.pose.value.set(this.head, this.lean || 0);
    this.shadow.position.set(x, y + 0.02, z);
    this.shadow.visible = !this.wet;
    // 看书时垂着眼，平时隔几秒眨一下；待机动作自己带着表情、手机画面和屏幕的光
    const c = this.act,
      r = m.meta.pause,
      on = c?.clip === 'pause',
      now = (K) => (K ? K.findLast((q) => c.t >= q[0])[1] : 0),
      down = c && (c.clip === 'read' ? c.t > 2.2 : /^(leaf|reading)$/.test(c.clip)),
      l = m.u.lamp.value;
    m.u.mood.value.set(
      on ? now(r.face) : down ? 1 : this.clock % 3.9 < 0.13 ? 2 : 0,
      on ? now(r.page) : 0,
    );
    if (on && r.light) {
      const [lx, ly, lz, a, b, d] = r.lamp[min(r.lamp.length - 1, floor(c.t * 12))],
        [X, Z] = turned(x, z, this.yaw, lx, lz),
        [nx, nz] = turned(0, 0, this.yaw, a, d);
      l.set(X, y + ly, Z, along(r.light, c.t));
      m.u.lampN.value.set(nx, b, nz);
    } else l.w *= 0.75;
  }
  draw() {
    const s = this.sc,
      f = [[vec([this.pos[0], this.y + 0.85, this.pos[1]]), 1.05]];
    for (const q of s.spots) {
      if (q.kind === 'book') f.push([q.m.position, 0.34]);
      if (q.kind === 'board' || (q.g && q.m.u.clear.value > 0.02))
        f.push([q.mid, max(...q.size) * 0.6 + 0.15]);
      if (q.frame?.u.show.value) f.push([vec([q.frame.position.x, 1.2, q.frame.position.z]), 1.5]);
    }
    if (s.orb) f.push([s.orb.position, 0.24]);
    if (this.plate?.u.clear.value) f.push([this.plate.position, 2]);
    this.stage.draw(s.g, this.cam, {
      tone: this.tone,
      bg: s.bg2 && this.pos[1] < -8.5 ? s.bg2 : s.bg,
      focus: f,
      look: s.look || PLAIN,
      time: this.clock,
    });
    this.on.frame?.();
  }
  /** 名字立在起点的画面左下：一走动就散掉，走回来又聚拢 */
  async name() {
    const [img, s] = await Promise.all([this.on.name(), this.scene('home')]),
      k = img.width / img.height,
      m = (this.plate ??= picture(texture(img, { smooth: true }), k, 1, 61)),
      c = this.film(new T.PerspectiveCamera(), this.view(s, s.start)[0]),
      H = 4.4 * tan((c.fov * PI) / 360),
      h = H * 0.3;
    m.scale.setScalar(h);
    m.quaternion.copy(c.quaternion);
    m.position
      .set((h * k) / 2 + H * (0.04 - c.aspect / 2), h / 2 - H * 0.46, -2.2)
      .applyMatrix4(c.matrixWorld);
    s.g.add(m);
  }

  // ---- 长方形放大 / 缩回
  quad(s) {
    return s.quad.map((p) => this.px(p).slice(0, 2));
  }
  /** 推门：手按下把手，门往里开，人走进去，门框放大成下一屏 */
  async door(s) {
    const y = s.leaf.rotation.y,
      [x, z] = this.pos,
      a = this.yaw,
      root = this.me.meta.door;
    this.on.sound?.('door');
    this.play('door', {
      rate: 1.15,
      each: (t) => {
        const i = t * 20,
          k = min(root.length - 1, floor(i)),
          v = lp(root[k][1], root[min(root.length - 1, k + 1)][1], i - k) * U;
        this.pos = [x + sin(a) * v, z + cos(a) * v];
      },
    }).then(() => {
      this.act = null;
    });
    this.act.root = true;
    this.tween(1.1, (u) => {
      s.leaf.rotation.y = lp(y, OPEN, ss(seg(u, 0.36, 1)));
    });
    this.aim(s.side, 0.62);
    await this.tween(0.74, () => 0);
    this.aim(s.eye, 0.85);
    await this.visit(s.key, () => this.quad(s), 0.8);
    s.leaf.rotation.y = s.leaf.ajar;
  }
  /** 场景 s 从一个长方形里长出来 */
  async grow(s, quad, d) {
    const p = this.snap(s);
    await this.reveal(p, quad, d);
    this.enter(s);
    this.shot = { u: 0 };
    this.step(0.016);
    p.remove();
  }
  leaveBy() {
    const q = [
      [0.5, 0],
      [2.5, 0],
      [2.5, 2.5],
      [0.5, 2.5],
    ].map(([x, y]) => vec([x, y, -28.7]));
    return this.hold(() => this.grow(this.sc, () => this.quad({ quad: q }), 1));
  }
  /** 走进一件作品：01 和 02 先到自己的场景，其余直接是作品页 */
  async visit(key, quad, d = 1, old) {
    const home = await this.scene('home');
    this.door0 = home.spots.find((s) => s.kind === 'door' && s.key === key);
    if (HOME[key]) {
      await this.grow(await this.scene(HOME[key]), quad, d);
      old?.remove();
      return;
    }
    const page = this.on.page(key);
    this.el.append(page.el);
    page.start();
    page.scroller.focus({ preventScroll: true });
    await this.reveal(page.el, quad, d);
    old?.remove();
    const r = await this.shown(page);
    return r.next ? this.visit(r.next, r.quad, 1, page.el) : this.home(page.el);
  }
  /** 不走过去，直接打开一件（作品列表、网址里写了作品名） */
  jump(key, quad) {
    return this.hold(() => this.visit(key, quad, 0.9));
  }
  /** 作品页开着的时候，3D 停下来省电 */
  async shown(page) {
    this.sleep();
    const r = await page.done;
    this.hurry = false;
    this.wake();
    return r;
  }
  async home(node) {
    const h = await this.scene('home'),
      s = this.door0;
    if (this.sc !== h || !this.shot.u) {
      this.enter(h, [s.stand[0], s.stand[1], s.stand[2] + PI]);
      this.shot = { u: 1, to: [...s.eye[0], ...s.eye[1], s.eye[2]] };
    } else {
      this.act = this.back = null;
      this.pos = s.stand.slice(0, 2);
      this.yaw = s.stand[2] + PI;
    }
    s.leaf.rotation.y = OPEN;
    this.tween(1, (u) => {
      s.leaf.rotation.y = lp(OPEN, s.leaf.ajar, ss(seg(u, 0.4, 1)));
    });
    this.release(1.1);
    await this.reveal(node, () => this.quad(s), 0.9, true);
    node.remove();
  }
  /** 停在一件素材前面看：左右键走到上一件、下一件；点一下、别的键、返回都是走开 */
  async pic(s) {
    const L = this.sc.spots.filter((q) => q.g);
    let i = L.indexOf(s),
      go = 0;
    do {
      const q = (this.look = L[i]),
        [w, h] = q.size,
        d = max(h / 0.76, ((w / 0.84) * this.H) / this.W) / 2 / T20,
        y = -0.1 * d * T20,
        far = gap(q.stand, this.pos);
      await Promise.all([
        far > 0.05 && this.goto(q.stand),
        this.aim([q.P(0, y, d), q.P(0, y), 40], clamp(far * 0.7, 0.95, 2)),
      ]);
      this.hurry = false;
      go = await new Promise((ok) => {
        this.reading = ok;
        this.on.look?.(q, i, L.length);
      });
      this.reading = null;
    } while (go && L[(i += go)]);
    this.look = null;
    this.on.look?.(null);
    this.release(0.9);
  }
  /** 房间里的展示板：镜头推到面前，那个长方形就是作品页 */
  async board(s) {
    const { W, H } = this,
      [w, h] = s.size,
      [bx, by, , bh] = plate(W, H, h / w),
      k = h / bh,
      [r, u, f] = s.eye || [(W / 2 - bx) * k, (by - H / 2) * k, (H * k) / 2 / T20];
    if (!s.eye) this.play('touch', { rate: 1.3 });
    const page = this.on.page(this.sc.work, s.key);
    await this.aim([s.P(r, u, f), s.P(s.eye ? 0 : r, s.eye ? 0 : u), 40], 1);
    await page.ready;
    const q = this.quad(s);
    this.el.append(page.el);
    await page.enter(q);
    await this.shown(page);
    this.rest();
    this.release(0.9);
    await page.leave(q);
    page.el.remove();
  }
  /** 返回长廊 */
  leave() {
    return this.hold(async () => {
      const p = this.snap(this.sc, [...this.pos, this.yaw]);
      this.door0 ??= (await this.scene('home')).spots[0];
      this.el.append(p);
      await this.home(p);
    });
  }

  // ---- 抓一本书，坐下来看
  async book(s) {
    const [cx, cz, ca] = this.sc.chair,
      R = this.me.meta.read,
      place = (t) => {
        const i = clamp(t * 20, 0, R.length - 1.001),
          k = floor(i),
          f = i - k,
          q = R[k].map((v, j) => lp(v, R[k + 1][j], f));
        this.pos = turned(cx, cz, ca, q[0] * U, q[1] * U);
        this.yaw = ca + (q[2] * PI) / 180;
        return q;
      };
    const hold = (q) => {
        const [x, z] = turned(...this.pos, this.yaw, q[3] * U, q[5] * U);
        s.m.pose([x, q[4] * U, z], [q[6], q[7] + this.yaw, q[8]], q[9], 1.2);
      },
      sit = [vec([-0.06, 1.63, -3]), vec([-1.7, 0.8, -4.7]), 41],
      GRAB = 0.8;
    let grabbed = false;
    this.aim(sit, 3);
    while (s.at > 0.5) await this.tween(0.05, () => 0);
    const p = this.play('read', {
      each: (t) => {
        const q = place(t);
        if (t >= GRAB) {
          if (!grabbed) {
            grabbed = s.held = true;
            this.on.sound?.('page');
          }
          hold(q);
        }
      },
    });
    this.act.root = true;
    await p;
    const q = R[R.length - 1],
      at = (f, y) => {
        const [x, z] = turned(...this.pos, this.yaw, 0, f);
        return vec([x, y, z]);
      },
      f = q[5] * U,
      y = q[4] * U,
      B = at(f, y),
      OUT = at(f + 0.09, y),
      lean = (u) => {
        s.m.rotation.x = q[6] * (1 - u);
        s.m.position.lerpVectors(B, OUT, u);
      };
    const text = this.on.read(s.key);
    // 坐在对面看她翻三页；翻完镜头绕到她头顶，她在画面下边，书和字都是正的。屏幕矮就凑近一点，字才够大
    const still = (clip, o) => {
        this.play(clip, o);
        this.act.root = true;
      },
      flip = () => {
        this.on.sound?.('page');
        still('leaf', { rate: 1.9, fade: 0.12 });
        return this.tween(0.48, (u) => s.m.turn(ss(u)));
      },
      k = seg(this.H, 290, 720),
      turn = calm ? 0.01 : 2;
    for (let i = 0; i < 3; i++) await flip();
    still('reading', { loop: true, fade: 0.3 });
    this.tween(turn * 0.7, lean);
    await this.aim(
      [at(lp(0.33, 0.4, k), 1.9), at(lp(0.428, 0.348, k), y), lp(17, 25, k), ca + PI],
      turn,
      { tone: [0.14, 0.85, 0.76, -0.2, 0.9, 0.4, 0] },
    );
    this.hurry = false;
    const spots = [1, -1].map((d) =>
      [
        [0, 1],
        [d, 1],
        [d, -1],
        [0, -1],
      ].map(([x, z]) => this.px(s.m.localToWorld(vec([x * 0.165, 0.024, z * 0.115])))),
    );
    this.el.append(text.el);
    text.show(spots);
    await new Promise((ok) => {
      this.reading = ok;
    });
    this.reading = null;
    // 合上书：镜头先转回对面，她再站起来
    text.hide();
    const back = this.release(turn);
    await this.tween(0.7, (u) => lean(1 - u));
    text.el.remove();
    let let0 = false;
    const e = (R.length - 1) / 20,
      o = this.play('read', {
        from: e,
        to: 1.05,
        rate: 1.7,
        fade: 0.25,
        each: (t) => {
          const q = place(t);
          if (t > 1.75) hold(q);
          else if (!let0) {
            let0 = true;
            hold(q);
            s.from = [
              s.m.position.toArray(),
              [s.m.rotation.x, s.m.rotation.y, s.m.rotation.z],
              q[9],
            ];
            s.held = false;
            s.land = 1;
          }
        },
      });
    this.act.root = true;
    await o;
    this.rest();
    this.w = 0;
    await back;
  }
}

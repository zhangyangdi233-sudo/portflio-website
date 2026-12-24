// 看素材的几种走法。每种返回 { n 总步数, pace 一步滚几屏, frame(s) 画第 s 步 }；坐标以屏幕高或宽为 1。
import { clamp, lp, seg, ss, s5, near, calm, paper } from './time.js';
import { h, D, UI, type, button, photo } from './works.js';
const { min, max, sin, cos, abs, PI, atan2, hypot, floor, ceil, round } = Math;
/** 作品名、一句话、年份 */
const intro = (g, ...more) =>
  g.add(h('div', 'intro', g.title(), g.para(g.d.line[g.lang], 'line'), g.meta(), ...more));

/** 纸上的小人：3D 人物印出来的走路图，5 个方向，12 帧走 + 2 帧站 */
const doll = (g) => {
  const e = g.add(h('i', 'doll'));
  e.style.backgroundImage = `url(${g.url(g.key === 'emida' ? 'walk-emida' : 'walk-ciba')})`;
  let far = 0,
    last = null,
    row = 2,
    flip = 1;
  /** 脚在 (x,y)，高 hh；(px,py) 是她在纸上的位置，动了多少就迈多少步；look 是停下时朝哪边（-1 左 1 右） */
  return (x, y, hh, px, py, look = 1, back = 3) => {
    const dx = last ? px - last[0] : 0,
      dy = last ? py - last[1] : 0,
      d = hypot(dx, dy);
    last = [px, py];
    let col = 12 + (floor(g.t * 1.1) % 2);
    const w = (hh * 112) / 230;
    if (d > 0.25) {
      far += min(d, hh * 0.09);
      col = floor((far / (hh * 0.78)) * 12) % 12;
      row = round((abs(atan2(dx, dy)) / PI) * 4);
      if (abs(dx) > 0.1) flip = dx < 0 ? -1 : 1;
      e.still = 0;
    } else if ((e.still = (e.still || 0) + 1) > 9) {
      row = back;
      flip = look;
    } else col = 12;
    e.style.width = w + 'px';
    e.style.height = hh + 'px';
    e.style.backgroundPosition = `${(col / 13) * 100}% ${(row / 4) * 100}%`;
    g.at(e, x - w / 2, y - hh * 0.96, 1, ` scaleX(${flip})`);
  };
};

/** 只露出 R（左上右下）里面的部分；(x,y) 是中心 */
const crop = (e, x, y, w, hh, R) => {
    e.style.clipPath = R
      ? `inset(${[(R[1] - y + hh / 2) / hh, (x + w / 2 - R[2]) / w, (y + hh / 2 - R[3]) / hh, (R[0] - x + w / 2) / w].map((v) => (max(v, -0.05) * 100).toFixed(2) + '%').join(' ')})`
      : '';
  },
  free = (e) => e.held || e.big || e.classList.contains('loose');
/** 图里隔几张插一段字 */
const deal = (g) => {
  const { pieces: P, say: T } = g.d,
    each = max(1, floor(P.length / T.length));
  return P.flatMap((id, i) => {
    const t = T[floor(i / each)],
      a = [{ e: g.piece(id) }];
    if (t && i % each === min(1, each - 1)) a.push({ t });
    return a;
  });
};

/** 展示板在一屏里的位置 [中心 x, y, 宽, 高]；3D 的镜头也停在这里 */
export const plate = (W, H, a) => {
  const h = H * 0.86,
    w = h / a;
  return [max(W * 0.245, w / 2 + W * 0.03), H / 2, w, h];
};
/** 把 w×h 的图按进四个角（左下、右下、右上、左上） */
const warp = (w, h, [[x3, y3], [x2, y2], [x1, y1], [x0, y0]]) => {
  const p = x0 - x1 + x2 - x3,
    q = y0 - y1 + y2 - y3,
    a = x1 - x2,
    b = x3 - x2,
    c = y1 - y2,
    d = y3 - y2,
    n = a * d - b * c,
    g = (p * d - b * q) / n,
    k = (a * q - p * c) / n,
    A = x1 - x0 + g * x1,
    B = x3 - x0 + k * x3,
    E = y1 - y0 + g * y1,
    F = y3 - y0 + k * y3;
  return `matrix3d(${[A / w, E / w, 0, g / w, B / h, F / h, 0, k / h, 0, 0, 1, 0, (A + B) / 2 + x0, (E + F) / 2 + y0, 0, (g + k) / 2 + 1].map((v) => v.toFixed(10))})`;
};
/** 每块展示板细看哪几处 [横, 竖, 说明]，配哪段话 */
const STOP = {
  'emida-cover': [[]],
  'emida-gameplay': [
    [
      [0.5, 0.335, 'screen'],
      [0.13, 0.6, 'clocks'],
      [0.54, 0.68, 'profile'],
      [0.36, 0.895, 'check'],
      [0.85, 0.8, 'edges'],
    ],
    1,
  ],
  'emida-system': [
    [
      [0.26, 0.245, 'blueprint'],
      [0.74, 0.245, 'comic'],
      [0.26, 0.45, 'swirl'],
      [0.74, 0.45, 'corridor'],
      [0.24, 0.8, 'flow-1'],
      [0.55, 0.8, 'flow-2'],
    ],
    0,
  ],
  'emida-endings': [
    [
      [0.27, 0.32, 'note-1'],
      [0.74, 0.32, 'note-2'],
      [0.34, 0.7, 'stand-1'],
      [0.8, 0.63, 'faces'],
      [0.82, 0.84, 'early'],
    ],
    2,
  ],
};

/** 房间里的一块展示板：左边整张，右边放大镜；往下滚一处处看，鼠标移上去或点一下就看那里。封面只有一屏 */
function board(g) {
  const e = g.piece(g.part),
    [stops, say] = STOP[g.part],
    n = max(0, stops.length - 1),
    side = n ? g.add(g.para(g.d.say[say][g.lang])) : intro(g, g.credit()),
    pic = photo(g.url(g.part)),
    name = h('figcaption'),
    lens = h('figure', 'lens', pic, name),
    eye = h('i', 'eye');
  let F = null,
    tilt = null,
    at = null;
  if (n) {
    g.add(lens);
    g.add(eye);
    lens.o = [0, 0];
    g.drag(lens, (x, y) => {
      lens.o[0] += x;
      lens.o[1] += y;
    });
  }
  e.pick = (ev) => {
    if (!ev) return;
    const r = g.el.getBoundingClientRect(),
      k = g.W / r.width;
    g.m = [(ev.clientX - r.left) * k, (ev.clientY - r.top) * k];
    at = g.s;
  };
  for (const b of side.querySelectorAll('.e')) {
    const i = stops.findIndex((q) => 'emida-' + q[2] === b.key);
    if (i < 0) b.replaceWith(...b.childNodes);
    else
      b.onclick = () => {
        g.m = null;
        g.to(i);
      };
  }
  return {
    n,
    pace: 0.62,
    frame(s, dt) {
      if (at !== null && abs(s - at) > 0.05) at = g.m = null;
      const { W, H, m } = g,
        [bx, by, bw, bh] = plate(W, H, e.a),
        k = g.grown ?? 1,
        open = s5(seg(k, 0.5, 1)),
        X = bx + e.o[0],
        Y = by + e.o[1],
        to = n ? [0, 2] : [m ? (m[1] / H - 0.5) * -6 : 0, 9 + (m ? (m[0] / W - 0.5) * 10 : 0)];
      tilt = tilt ? tilt.map((v, i) => lp(v, to[i], near(0.18, dt))) : to;
      // 从房间里那个长方形的四个角，慢慢摆正；之后跟着鼠标歪一点
      const [rx, ry] = tilt.map((v) => (v * PI) / 180),
        end = [
          [-1, 1],
          [1, 1],
          [1, -1],
          [-1, -1],
        ].map(([i, j]) => {
          const x = (i * bw) / 2,
            y = (j * bh) / 2,
            z = -x * sin(ry),
            f = W / (W - y * sin(rx) - z * cos(rx));
          return [X + x * cos(ry) * f, Y + (y * cos(rx) - z * sin(rx)) * f];
        });
      g.put(e, bx, by, bw, 0, 3, 1);
      e.style.transform = warp(
        e.w,
        e.h,
        g.from ? end.map((c, i) => c.map((v, j) => lp(g.from[i][j], v, k))) : end,
      );
      const tx = bx + bw / 2 + W * (n ? 0.035 : 0.09),
        tw = W - tx - W * 0.06;
      side.style.width = tw + 'px';
      if (!n) return g.at(side, tx, H * 0.12, open);
      const i = min(n, floor(s)),
        a = stops[i],
        c = stops[min(n, i + 1)],
        f = s5(seg(s - i, 0.3, 0.9)),
        on = m && abs(m[0] - X) < bw / 2 && abs(m[1] - Y) < bh / 2,
        T = on
          ? [(m[0] - X) / bw + 0.5, (m[1] - Y) / bh + 0.5]
          : [lp(a[0], c[0], f), lp(a[1], c[1], f)];
      F = F ? F.map((v, j) => lp(v, T[j], near(on ? 0.05 : 0.12, dt || 1))) : T;
      const lw = min(W * 0.47, tw) * open,
        lh = H * 0.56 * open,
        Z = 2.15,
        fx = clamp(F[0], lw / bw / Z / 2, 1 - lw / bw / Z / 2),
        fy = clamp(F[1], lh / bh / Z / 2, 1 - lh / bh / Z / 2),
        near1 = stops[round(s)];
      g.at(lens, tx + lens.o[0], H * 0.07 + lens.o[1], open > 0.02 ? 1 : 0);
      lens.style.width = lw + 'px';
      lens.style.height = lh + 'px';
      pic.style.width = bw * Z + 'px';
      pic.style.transform = `translate(${lw / 2 - fx * bw * Z}px,${lh / 2 - fy * bh * Z}px)`;
      name.textContent = !on && near1 ? D.pieces['emida-' + near1[2]].cap[g.lang] : '';
      g.at(
        eye,
        X + (fx - 0.5) * bw - lw / Z / 2,
        Y + (fy - 0.5) * bh - lh / Z / 2,
        open > 0.9 ? 1 : 0,
      );
      eye.style.width = lw / Z + 'px';
      eye.style.height = lh / Z + 'px';
      g.at(side, tx, H * 0.69, open);
      side.fx(seg(s, -0.3, n + 0.3));
    },
  };
}

/** 窗口：左边是软件的名字，右边的窗口一组组排开；窗口能拖，点一下放大 */
function win(g) {
  const B = 'cw-blender-',
    M = 'cw-maya-',
    A = 'cw-ae-pr-',
    name = g.d.name[g.lang],
    cut = g.lang === 'en' ? 6 : 2;
  // 每组窗口 [素材, x, y, 宽]，按 1280×720 量的；同一个窗口可以接着出现在下一组
  const SET = [
    [
      [B + '04', 543, 60, 387],
      [B + '02', 884, 212, 350],
      [B + '05', 576, 378, 300],
      [B + '06', 893, 452, 341],
    ],
    [
      [B + '01', 478, 34, 390],
      [B + '04', 846, 58, 392],
      [B + '05', 496, 300, 300],
      [B + '02', 760, 258, 372],
      [B + '06', 872, 446, 372],
    ],
    [
      [B + '08', 480, 36, 412],
      [B + '03', 866, 74, 380],
      [B + '07', 500, 306, 300],
      [B + '10', 770, 288, 372],
      [B + '09', 884, 470, 356],
    ],
    [
      [M + '01', 482, 58, 510],
      [M + '02', 742, 344, 500],
    ],
    [
      [A + '01', 736, 44, 506],
      [A + '02', 484, 334, 510],
    ],
  ];
  const wins = [];
  SET.forEach((l, s) =>
    l.forEach(([id, ...q], i) => {
      let w = wins.find((w) => w.e.key === id);
      if (!w) {
        wins.push((w = { e: g.piece(id), at: [], i, m: l.length }));
        const { e } = w;
        e.classList.add('win');
        e.bar = 1;
        e.prepend(h('b', 'bar', D.pieces[id].file));
        e.addEventListener('pointerdown', () => {
          e.front = ++top;
        });
      }
      w.at.push([s, ...q]);
    }),
  );
  let top = 20;
  // 左边的大字：打出来，删掉，再打下一个
  const big = [
    [name.slice(0, cut) + '\n' + name.slice(cut), 0, 0],
    ['Blender', 1, 2],
    ['Maya', 3, 3],
    ['AE\nPR', 4, 4],
  ].map(([t, a, b]) => {
    const e = g.add(h(a ? 'h2' : 'h1', 'title')),
      cs = [...t].map((c) => (c === '\n' ? '\n' : h('span', 'c', c)));
    e.append(...cs);
    return { e, a, b, cs: cs.filter((c) => c !== '\n') };
  });
  const count = g.add(h('p', 'count', UI.count[g.lang])),
    says = g.d.say.map((t) => g.add(g.para(t[g.lang]))),
    close = g.add(g.para(g.d.line[g.lang])),
    last = g.end(),
    n = SET.length;
  return {
    n,
    pace: 0.8,
    fit() {
      const { W, H } = g,
        k = W < H ? W / 800 : min(W / 1280, H / 720);
      for (const e of [...says, close]) e.style.width = (W < H ? W * 0.92 : 424 * k) + 'px';
      this.base =
        W < H ? H * 0.3 : min(H * 0.815, H - 26 * k - 16 - max(...says.map((e) => e.offsetHeight)));
      // 大字：不比左边一栏宽，也不顶到上面的返回
      for (const b of big) {
        const { style } = b.e;
        style.fontSize = '100px';
        style.fontSize =
          min(
            (W < H ? 168 : 212) * k,
            ((404 * k) / b.e.offsetWidth) * 100,
            ((this.base - 50) / b.e.offsetHeight) * 100,
          ) + 'px';
        b.h = b.e.offsetHeight;
      }
    },
    frame(s) {
      const { W, H, t } = g,
        tall = W < H,
        k = tall ? W / 800 : min(W / 1280, H / 720),
        R = tall
          ? [W * 0.03, H * 0.4, W * 0.94, H * 0.57]
          : [W * 0.36, H * 0.04, W * 0.625, H * 0.93],
        u = tall ? (R[2] / 802) * 1.32 : min(R[2] / 802, R[3] / 670),
        still = g.el.classList.contains('still'),
        { base } = this,
        x0 = max(W * 0.036, g.L);
      const home = ([, x, y, w], a) => {
        const ww = w * u,
          hh = ww * a;
        return [
          clamp(R[0] + ((x + w / 2 - 460) / 802) * R[2], ww / 2 + 12, W - ww / 2 - 12),
          clamp(R[1] + ((y - 30) / 670) * R[3] + 34, 46, H - hh - 12) + hh / 2,
          ww,
        ];
      };
      wins.forEach(({ e, at, i, m }, j) => {
        const a = at[0][0],
          b = at.at(-1)[0],
          d = i * 0.05,
          open = a
            ? seg(s, a - 0.85 + d, a - 0.2 + d * 0.4)
            : still
              ? 1
              : seg(t, 0.25 + i * 0.09, 1.05 + i * 0.09),
          up = s5(seg(open, 0, 0.6)),
          out = s5(seg(open, 0.45, 1)),
          off = s5(seg(s, b + 0.2 + d, b + 0.85 + d * 0.4)),
          pile = [R[0] + R[2] / 2 + (i - m / 2) * 34 * u, R[1] + R[3] / 2 + (i - m / 2) * 40 * u];
        const p = at
          .slice(1)
          .reduce(
            (p, q) =>
              home(q, e.a).map((v, n) =>
                lp(p[n], v, s5(seg(s, q[0] - 0.8 + d, q[0] - 0.2 + d * 0.4))),
              ),
            home(at[0], e.a),
          );
        g.put(
          e,
          lp(pile[0], p[0], out),
          lp(a ? H * 1.6 : pile[1], lp(pile[1], p[1], out), up) - off * H * 1.4,
          p[2],
          0,
          e.front || 3 + j,
          1,
        );
      });
      for (const { e, a, b, cs, h } of big) {
        const k = ceil(
          cs.length * min(a ? seg(s, a - 0.5, a - 0.2) : 1, 1 - seg(s, b + 0.4, b + 0.5)),
        );
        type(cs, k);
        e.classList.toggle('typing', k < cs.length);
        g.at(e, x0, base - h, k ? 1 : 0);
      }
      g.at(count, x0, base + 26 * k, s < 0.5 ? 1 : 0);
      says.forEach((e, i) => {
        const [a, b] = [
            [1, 2],
            [3, 4],
          ][i],
          p = seg(s, a - 0.5, b + 0.5);
        g.at(e, x0, base + 26 * k, p > 0 && p < 1 ? 1 : 0);
        e.fx(p * (b - a + 1));
      });
      g.at(close, x0, H * (tall ? 0.1 : 0.38), s > n - 0.5 ? 1 : 0);
      close.fx(seg(s, n - 0.5, n + 0.4));
      g.at(
        last,
        tall ? W * 0.06 : W * 0.45,
        tall ? H * 0.34 : H * 0.12,
        ss(seg(s, n - 0.4, n - 0.1)),
      );
    },
  };
}

/** 标题每个字母在图里的左右边界；中间断开的是空格 */
const CUT = [
  [9, 348],
  [348, 643],
  [643, 823],
  [823, 920],
  [920, 1009],
  [1009, 1102],
  [1256, 1373],
  [1373, 1488],
  [1488, 1574],
  [1574, 1668],
  [1668, 1847],
  [1847, 1937],
  [1937, 2030],
];
/** 跑圈：标题跑出右边，拐弯往下，再往左，又从左边跑回来。往下滚，画面跟着箭头转一圈，转完还在门口 */
function run(g) {
  const E = 'escape-',
    TO = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ],
    AT = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    bg = ['gate', 'space', 'loop'].map((k) => {
      const e = g.piece(E + k);
      e.className += ' full';
      return e;
    }),
    sky = g.add(h('i', 'sky')),
    pic = g.title().firstChild,
    [no1, no2, fall, man] = ['no-1', 'no-2', 'fall', 'run'].map((k) => g.piece(E + k)),
    road = g.add(paper(1, 1)),
    x = road.getContext('2d'),
    says = [g.d.line, ...g.d.say].map((t, i) => g.add(g.para(t[g.lang], i ? 'say' : 'line'))),
    last = g.end(),
    arrow = g.add(button('arrow', h('i'), () => g.to(floor(g.s + 0.3) + 1)));
  arrow.ariaLabel = UI.next[g.lang];
  road.className = 'road';
  fall.className += ' bare';
  let once = false;
  return {
    n: 8,
    loop: 4,
    pace: 1.1,
    fit() {
      this.door = last.offsetHeight;
    },
    frame(s) {
      const { W, H, t } = g,
        tall = W < H,
        i = floor(s) % 4,
        f = s5(seg(s - floor(s), 0.28, 1)),
        cx = lp(AT[i][0], AT[(i + 1) % 4][0], f) * W,
        cy = lp(AT[i][1], AT[(i + 1) % 4][1], f) * H;
      if (s > 3.5) once = true;
      const room = (k, x, y) => [(AT[k][0] + x) * W - cx, (AT[k][1] + y) * H - cy],
        box = (k) => [...room(k, 0, 0), ...room(k, 1, 1)];
      bg.forEach((e, k) => {
        const w = max(W, H / e.a),
          hh = w * e.a,
          [X, Y] = room(k, 0.5, 0.5),
          pan = k === 1 ? ((hh - H) / 2) * (1 - 2 * (i === 1 ? f : i === 0 ? 0 : 1)) : 0;
        g.put(e, X, Y + pan, w, 0, 1, 1);
        crop(e, X, Y + pan, w, hh, free(e) ? 0 : box(k));
      });
      g.at(sky, ...room(3, 0, 0));
      sky.style.width = W + 'px';
      sky.style.height = H + 'px';
      const cover = (e, k, w0, x, y, w, z = 5) => {
        const b = bg[k],
          W2 = max(W, H / b.a);
        g.put(
          e,
          room(k, 0.5, 0)[0] + (x - 0.5) * W2,
          room(k, 0, 0.5)[1] + (y - 0.5) * W2 * b.a,
          w * W2,
          0,
          e.front || z,
          w0,
        );
      };
      if (tall)
        [no1, no2].forEach((e, j) =>
          g.put(e, ...room(0, 0.27 + j * 0.46, 0.3), W * 0.4, 0, e.front || 5, 1),
        );
      else {
        cover(no1, 0, 1, 0.1362, 0.2654, 0.18);
        cover(no2, 0, 1, 0.8701, 0.2654, 0.18);
      }
      const [mx, my] = room(1, 0.5, 0.5),
        sp = bg[1],
        sw = max(W, H / sp.a);
      g.put(
        man,
        mx - (tall ? W * 0.2 : sw * 0.27),
        my + (tall ? H * 0.24 : H * 0.5 - sw * 0.155),
        tall ? W * 0.4 : sw * 0.19,
        0,
        5,
        1,
      );
      const [fx, fy] = room(3, 0.5, 0.43),
        fw = tall ? W * 0.9 : min(W * 0.62, H * 0.95);
      g.put(fall, fx, fy, fw, 0, 5, 1);
      sky.style.setProperty('--g', H * 0.43 + (fw * fall.a) / 2 + 'px');
      // 标题沿着一个圆角长方形跑，往下滚会推它一把
      const th = min(H * 0.236, W * 0.3),
        z = th / 240,
        r = th * 0.85,
        [x0, x1, y0, y1] = [-0.16 * W, 1.84 * W, 0.5 * H, 1.76 * H],
        a = x1 - x0 - 2 * r,
        b = y1 - y0 - 2 * r,
        q = (PI * r) / 2,
        all = 2 * (a + b) + 4 * q,
        N = max(1, floor(all / (2030 * z + W * 0.4))),
        gone = [0, W, W + H, 2 * W + H][i] + (i % 2 ? H : W) * f,
        dpr = min(2, devicePixelRatio || 1),
        rw = round(W * dpr),
        rh = round(H * dpr);
      if (road.width !== rw || road.height !== rh) {
        road.width = rw;
        road.height = rh;
        road.style.width = W + 'px';
      }
      const spot = (d) => {
        d = ((d % all) + all) % all;
        for (const [len, X, Y, k] of [
          [a, x0 + r, y0, 0],
          [b, x1, y0 + r, 1],
          [a, x1 - r, y1, 2],
          [b, x0, y1 - r, 3],
        ]) {
          if (d < len) return [X + TO[k][0] * d, Y + TO[k][1] * d, (k * PI) / 2];
          d -= len;
          if (d < q) {
            const u = d / r,
              A = (k * PI) / 2,
              ox = X + TO[k][0] * len + TO[(k + 1) % 4][0] * r,
              oy = Y + TO[k][1] * len + TO[(k + 1) % 4][1] * r;
            return [ox + sin(A + u) * r, oy - cos(A + u) * r, A + u];
          }
          d -= q;
        }
      };
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, road.width, road.height);
      if (pic.naturalWidth)
        for (let j = 0; j < N; j++)
          for (const [l, m] of CUT) {
            const [X, Y, A] = spot(
                (calm ? 0 : t * W * 0.15) +
                  (gone * all) / (2 * W + 2 * H) +
                  (j * all) / N +
                  ((l + m) / 2) * z -
                  W * 0.2,
              ),
              sx = X - cx,
              sy = Y - cy;
            if (abs(sx - W / 2) > W * 0.5 + th * 1.5 || abs(sy - H / 2) > H * 0.5 + th * 1.5)
              continue;
            const c = cos(A) * dpr,
              k = sin(A) * dpr;
            x.setTransform(c, k, -k, c, sx * dpr, sy * dpr);
            x.drawImage(pic, l, 0, m - l, 240, (-(m - l) / 2) * z, -120 * z, (m - l) * z, th);
          }
      // 每间一句话：从来的方向追上来，停一下，朝箭头的方向先跑掉
      says.forEach((e, k) => {
        let d = (s % 4) - k;
        if (d > 2) d -= 4;
        if (d < -2) d += 4;
        const back = TO[(k + 3) % 4],
          go = TO[k],
          a = (1 - ss(seg(d, -0.62, -0.04))) * -2,
          b = ss(seg(d, 0.1, 0.75)) * 2.2,
          x0 = max(W * 0.05, g.L),
          [X, Y] = room(k, x0 / W, max([tall ? 0.11 : 0.66, 0.16, 0.16, 0.11][k], 62 / H));
        e.style.width = W * (tall ? 0.95 : k ? 0.67 : 0.55) - x0 + 'px';
        g.at(
          e,
          X + (back[0] * a + go[0] * b) * W,
          Y + (back[1] * a + go[1] * b) * H,
          abs(d) < 0.8 ? 1 : 0,
        );
      });
      const ex = max(0.07, 62 / W),
        ey = max(0.08, 60 / H),
        spots = [
          [1 - ex, tall ? 0.62 : 0.72],
          [0.5, 1 - ey],
          [ex, 0.5],
          [tall ? 0.8 : 0.5, ey + 0.02],
        ],
        v = lp(0, 1, s5(seg(s - floor(s), 0.5, 1))),
        p = spots[i],
        q2 = spots[(i + 1) % 4],
        hop = calm ? 0 : abs(sin(t * 3)) * 8;
      g.at(
        arrow,
        lp(p[0], q2[0], v) * W + TO[i][0] * hop * (1 - v),
        lp(p[1], q2[1], v) * H + TO[i][1] * hop * (1 - v),
        1,
        ` rotate(${((i + v) * 90).toFixed(1)}deg)`,
      );
      const [lx, ly] = room(0, tall ? 0.06 : 0.56, 0.95);
      g.at(last, lx, ly - this.door, once ? 1 : 0);
    },
  };
}

/** 字就是进度条：滚到哪个字，字亮到哪里；图从那个词里打开，铺满整屏 */
function words(g) {
  const title = g.add(g.title()),
    plate = g.add(h('i', 'plate')),
    text = h(
      'div',
      'text',
      [g.d.line, ...g.d.say].map((t) => g.para(t[g.lang], 'run')),
    ),
    band = g.add(h('div', 'band', text)),
    last = g.end(),
    paras = [...text.children],
    C = [...text.querySelectorAll('.c,.k')],
    from = new Map(C.map((c, i) => [c, i]));
  // 每张图从哪个字开始：点了名的跟着词走，其余的插进最长的空当
  const at = [...text.querySelectorAll('.e')]
    .flatMap((b) =>
      b.key
        .split(',')
        .map((id, i, l) => ({
          id,
          c: from.get(b.querySelector('.c')) + (b.textContent.length * i) / l.length + 1,
          b,
        })),
    )
    .filter((q, i, l) => l.findIndex((p) => p.id === q.id) === i);
  for (const id of g.d.pieces)
    if (!at.some((q) => q.id === id)) {
      const c = [0, ...at.map((q) => q.c), C.length],
        k = c.reduce((m, v, i) => (i && v - c[i - 1] > c[m] - c[m - 1] ? i : m), 1);
      at.splice(k - 1, 0, { id, c: (c[k] + c[k - 1]) / 2 });
    }
  const n = at.length,
    c = [0, ...at.map((q) => q.c), C.length],
    P = at.map((q) => g.piece(q.id));
  let lit = 0,
    box = [],
    ty = null;
  at.forEach((q, i) => {
    if (q.b) q.b.onclick = () => g.to(i + 1.45);
  });
  const spans = paras.map((p) => {
    const l = [...p.querySelectorAll('.c,.k')];
    return [from.get(l[0]), from.get(l.at(-1))];
  });
  return {
    n: n + 1.2,
    pace: 0.55,
    fit() {
      const k = max(g.u, 0.62);
      box = C.map((e) => {
        let x = 0,
          y = 0;
        for (let q = e; q !== text; q = q.offsetParent) {
          x += q.offsetLeft;
          y += q.offsetTop;
        }
        return [x, y, e.offsetWidth, e.offsetHeight];
      });
      this.line = 62 * k;
    },
    frame(s, dt) {
      if (!box.length) return;
      const { W, H } = g,
        i = min(n + 1, floor(s)),
        f = s - i,
        hi = round(lp(c[min(i, n)], c[min(i + 1, n + 1)], i > n ? 1 : f)),
        cur = box[min(C.length - 1, hi)];
      while (lit < hi) C[lit++].toggleAttribute('hi', true);
      while (lit > hi) C[--lit].toggleAttribute('hi', false);
      const X = max(W * 0.05, g.L),
        base = H - this.line * 2.5;
      ty = ty === null ? cur[1] : lp(ty, cur[1], near(0.12, dt || 1));
      const end = i > n ? 1 : 0;
      text.style.transform = `translate(${X}px,${(base - ty - band.offsetTop).toFixed(1)}px)`;
      band.style.opacity = 1 - end * seg(f, 0, 0.12);
      const w0 = box[min(C.length - 1, round(c[min(i, n)]))],
        k = i ? s5(seg(f, 0.02, i > n ? 0.19 : 0.42)) : 0,
        R = [
          lp(X + w0[0], 0, k),
          lp(base - ty + w0[1], 0, k),
          lp(X + w0[0] + w0[2], W, k),
          lp(base - ty + w0[1] + w0[3], H, k),
        ];
      g.at(plate, 0, 0, k > 0 ? 1 : 0);
      plate.style.clipPath = `polygon(${R[0]}px ${R[1]}px,${R[2]}px ${R[1]}px,${R[2]}px ${R[3]}px,${R[0]}px ${R[3]}px)`;
      P.forEach((e, j) => {
        const now = j === i - 1,
          was = j === i - 2;
        if (!now && !was && !free(e)) return g.put(e, 0, 0, 0);
        const q = now ? seg(f, 0.1, 1) : 1,
          cut = D.pieces[e.key].cut,
          w = cut
            ? min(W * 0.7, (H * 0.96) / e.a)
            : e.a > 1.1
              ? max(H / e.a, W * 0.46)
              : max(W, H / e.a),
          x = W / 2 + max(0, w - W) * (0.5 - q),
          y = H / 2 + max(0, w * e.a - H) * (0.5 - q);
        g.put(e, x, y, w, 0, now ? 4 : 2, (now && k > 0.5) || was);
        crop(e, x, y, w, w * e.a, free(e) ? 0 : now ? R : [0, 0, W, H]);
      });
      g.at(title, X, max(H * 0.12, 62), s < 1.5 ? 1 : 0);
      paras.forEach((p, m) => p.fx(max(m ? 0 : 0.3, seg(hi, spans[m][0] - 14, spans[m][1] + 14))));
      g.at(last, W * (W < H ? 0.06 : 0.36), H * 0.1, end * seg(f, 0.06, 0.16));
    },
  };
}

/** 她在摊开的卷宗上走：往下滚，她就往下走；走到哪张，哪张变清楚；走过的词会变 */
function roam(g) {
  const first = intro(g),
    last = g.end(),
    N = deal(g),
    me = doll(g);
  for (const q of N) if (q.t) q.t = g.add(g.para(q.t[g.lang]));
  const n = N.length + 1;
  let start, stop, size;
  N.forEach((q, i) => {
    q.side = i % 2 ? -1 : 1;
    q.r = (((i * 37) % 11) - 5) * 0.013;
    if (q.e) q.e.pick = () => (abs(g.s - i - 1) < 0.4 ? g.grow(q.e) : g.to(i + 1));
  });
  return {
    n,
    pace: 0.5,
    fit() {
      const { W, H } = g,
        tall = W < H,
        uu = max(g.u, 0.62);
      size = H * (tall ? 0.23 : 0.3);
      let y = tall
        ? first.offsetHeight + H * 0.13 + size
        : max(H * 0.5, first.offsetHeight + H * 0.09);
      start = { at: [W * (tall ? 0.74 : 0.4), tall ? y : H * 0.92], cam: 0 };
      for (const q of N) {
        const { e, t, side } = q;
        q.w = e
          ? min(W * (tall ? 0.8 : 0.46), (H * (tall ? 0.5 : 0.7)) / e.a)
          : W * (tall ? 0.74 : 0.4);
        if (t) t.style.width = q.w + 'px';
        q.h = e ? q.w * e.a : t.offsetHeight;
        q.x = W * (0.5 + side * (tall ? 0.06 : 0.215));
        q.y = tall ? y + q.h / 2 : y + (t ? H * 0.06 : 0);
        y += tall ? q.h + (t ? size + H * 0.06 : H * 0.06) : H * (t ? 0.4 : 0.39);
        q.at = [
          q.x - side * (e ? q.w * 0.46 : W * (tall ? 0.3 : 0.23)),
          q.y + (e ? q.h * 0.4 : q.h * 0.5 + (tall ? size + H * 0.02 : 0)),
        ];
        q.cam = max(0, q.at[1] - H * 0.7);
      }
      stop = { x: W * (tall ? 0.08 : 0.4), y: y + H * 0.16 };
      stop.at = [stop.x + 125 * uu, stop.y + 512 * uu + H * 0.02];
      stop.cam = stop.y - H * 0.12;
    },
    frame(s) {
      const { W, H } = g,
        i = min(n - 1, floor(s)),
        f = s - i,
        a = i ? N[i - 1] : start,
        b = N[i] || stop,
        k = s5(seg(f, 0.12, 0.9)),
        x = lp(a.at[0], b.at[0], k),
        y = lp(a.at[1], b.at[1], k),
        cam = lp(a.cam, b.cam, ss(f));
      g.at(first, W * 0.05, H * 0.1 - cam, cam < H ? 1 : 0);
      first.children[1].fx(0.36 + s * 0.12);
      N.forEach((q, j) => {
        const d = s - j - 1;
        if (q.e) g.put(q.e, q.x, q.y - cam, q.w, q.r, abs(d) < 0.55 ? 40 : 2 + j, abs(d) < 0.55);
        else {
          g.at(q.t, q.x - q.w / 2, q.y - q.h / 2 - cam, 1);
          q.t.fx(clamp(0.5 + d * 0.22));
        }
      });
      const near = N[round(s) - 1];
      g.at(last, stop.x, stop.y - cam, 1);
      me(x, y - cam, size, x, y, near ? near.side : 1, near ? 3 : i ? 4 : 0);
    },
  };
}

export const WAYS = { board, win, run, words, roam };
/** 每件作品用哪种看法；两个游戏在 3D 场景里走着看，竖着拿手机时才用 roam */
export const WAY = {
  aphasia: 'roam',
  emida: 'roam',
  'wake-up': 'words',
  'escape-project': 'run',
  coursework: 'win',
};

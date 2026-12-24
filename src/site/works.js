// 作品页：同一份内容，几种看法（ways.js）。这里是共用的：网点印刷、拖动、放大、字的变化、滚动。
import D from './content.json';
import { Loop, clamp, lp, seg, ss, near, calm, paper } from './time.js';
import { WAYS } from './ways.js';
export { D };
const { min, max, sin, cos, abs, round, hypot, ceil } = Math;
export const h = (tag, cls = '', ...kids) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids.flat());
  return e;
};
/** 一张作品图；没下载成功会自己再试几次 */
export const photo = (src, alt = '') => {
  let n = 0;
  const i = Object.assign(new Image(), {
    alt,
    draggable: false,
    onerror: () => {
      if (++n < 5)
        setTimeout(() => {
          i.src = src;
        }, 500 * n);
    },
  });
  i.src = src;
  return i;
};
export const button = (cls, text, f) => {
  const b = h('button', cls, text);
  b.onclick = f;
  return b;
};
export const link = (text, href) =>
  Object.assign(
    h('a', '', text),
    { href },
    /^http/.test(href) && { target: '_blank', rel: 'noopener' },
  );
export const UI = D.ui,
  TAG = { zh: 'zh-Hans', en: 'en', ja: 'ja' };

/** 把一张图印成四种墨的网点 */
export function print(img, inks, dot = 6, k = min(1, 900 / img.naturalWidth)) {
  const w = round(img.naturalWidth * k),
    H = round(img.naturalHeight * k),
    c = paper(w, H),
    x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, H);
  const d = x.getImageData(0, 0, w, H),
    p = d.data,
    n = w * H,
    I = inks.map((q) => [1, 3, 5].map((i) => parseInt(q.slice(i, i + 2), 16))),
    f = (Math.PI * Math.SQRT2) / dot,
    L = new Uint8Array(n),
    bins = new Uint32Array(256);
  let all = 0;
  for (let i = 0; i < n; i++) {
    L[i] = p[i * 4] * 0.3 + p[i * 4 + 1] * 0.59 + p[i * 4 + 2] * 0.11;
    if (p[i * 4 + 3] > 99) {
      bins[L[i]]++;
      all++;
    }
  }
  let lo = 0,
    hi = 255,
    a = 0;
  while (lo < 90 && (a += bins[lo]) < all * 0.03) lo++;
  a = 0;
  while ((a += bins[hi]) < all * 0.03) hi--;
  const span = max(60, hi - lo, 165 - lo);
  for (let i = 0; i < n; i++) {
    const X = i % w,
      Y = (i / w) | 0,
      l = (L[i] - lo) / span,
      s = 0.42 * (0.5 - 0.5 * cos((X + Y) * f) * cos((X - Y) * f)),
      q = I[l > 0.93 ? 3 : l > 0.5 + s ? 2 : l > 0.18 + s ? 1 : 0];
    p[i * 4] = q[0];
    p[i * 4 + 1] = q[1];
    p[i * 4 + 2] = q[2];
  }
  x.putImageData(d, 0, 0);
  return c;
}

/** 打字：露出前 n 个，光标跟在最后一个后面 */
export const type = (cs, n) => {
  if (cs.n === n) return;
  cs.n = n;
  cs.forEach((c, i) => {
    c.className = i < n ? (i === n - 1 ? 'c now' : 'c') : 'c no';
  });
};
/** 往下滚时字怎么变，每件作品一种；p 从 0（刚进来）到 1（快走了） */
const FX = {
  /** 失语症：说过的词一个个被涂黑 */
  aphasia: (e, p) =>
    e.ks.forEach((k, i) => k.classList.toggle('x', p > 0.38 + (0.5 * i) / e.ks.length)),
  /** EMIDA：玩家和角色换位置 */
  emida: (e, p) => e.classList.toggle('swap', p > 0.52),
  /** Wake Up：字泡在水里，聚拢，又散开 */
  'wake-up': (e, p) => {
    const a = 1 - ss(seg(p, 0, 0.3)) + ss(seg(p, 0.74, 1));
    if (a === e.a) return;
    e.a = a;
    e.cs.forEach((c, i) => {
      c.style.transform = a
        ? `translate(${(sin(i * 2.4 + p * 7) * 1.3 * a).toFixed(3)}em,${((0.6 + sin(i * 1.7 + p * 5)) * 1.1 * a).toFixed(3)}em) rotate(${(sin(i * 3.1) * 50 * a).toFixed(1)}deg) scaleY(${(1 - 0.5 * a).toFixed(3)})`
        : '';
      c.style.opacity = 1 - a * 0.88;
    });
  },
  /** 大学课题：像存文件一样一个字一个字打出来 */
  coursework: (e, p) => type(e.cs, ceil(e.cs.length * seg(p, 0.04, 0.34))),
};

/** 一段字：{会变的词} 和 [藏着图的词|素材名] */
export function para(key, text, cls, hit) {
  const p = h('p', cls),
    letters = key === 'wake-up' || key === 'coursework',
    pair = key === 'emida' && [...new Set(text.match(/\{[^}]+\}/g) || [])];
  Object.assign(p, { ks: [], cs: [] });
  const put = (t, to) => {
    if (!letters) return to.append(t);
    for (const w of t.split(/(\s+)/)) {
      if (!w.trim()) {
        to.append(w);
        continue;
      }
      const g = /^[ -~’é]+$/.test(w) ? h('span', 'nw') : to;
      for (const t of w.match(/(?:[\w.]+|.)[，。、；：！？”」）]*/gu)) {
        const b = g === to && t.length > 1 ? h('span', 'nw') : g;
        for (const c of t) {
          const s = h('span', 'c', c);
          b.append(s);
          p.cs.push(s);
        }
        if (b !== g) g.append(b);
      }
      if (g !== to) to.append(g);
    }
  };
  // 标点跟着它旁边的词走，不会掉到行首
  for (const part of text.split(/([“「（"]*(?:\{[^}]+\}|\[[^\]]+\])[，。、；？！”」）",.;?]*)/)) {
    const m = part.match(/^(.*?)([{[])(.+)[}\]](.*)$/);
    if (!m) {
      put(part, p);
      continue;
    }
    const [, a, kind, w, z] = m,
      g = h('span', 'nw');
    put(a, g);
    if (kind === '{') {
      const i = pair && pair.indexOf(`{${w}}`),
        k = h(
          'span',
          'k',
          pair
            ? [h('b', 'p' + i, w), h('b', 'to p' + (1 - i), (pair[1 - i] || ` ${w} `).slice(1, -1))]
            : w,
        );
      g.append(k);
      p.ks.push(k);
    } else {
      const [word, id] = w.split('|'),
        b = Object.assign(h('span', 'e'), { key: id, tabIndex: 0, role: 'button' });
      put(word, b);
      b.onclick = hit(id);
      b.onkeydown = (e) => {
        if (e.key === 'Enter') b.click();
      };
      g.append(b);
    }
    put(z, g);
    p.append(g);
  }
  p.fx = (v) => FX[key](p, v);
  return p;
}

/** 作品名，用那件作品自己的字 */
export const title = (w, lang, url, tag = 'h1') => {
  const t = w.title?.[lang],
    n = w.name[lang];
  return h(tag, 'title', t ? photo(url(t), n) : n);
};
/** 一扇门，印成那件作品的颜色 */
export const gate = (w, lang, url) => {
  const b = h('button', 'door', h('span', 'no', w.no)),
    i = photo(url('door'));
  b.ariaLabel = w.no + ' ' + w.name[lang];
  i.onload = () => b.prepend(print(i, w.ink, 7));
  return b;
};
/** 一个元素在它所在画面里的四角；画面缩放过也对 */
export const corners = (e) => {
  const box = e.closest('.box, .site, .work'),
    q = (e.querySelector('canvas') || e).getBoundingClientRect(),
    r = box.getBoundingClientRect(),
    k = box.clientWidth / r.width,
    c = [
      [q.left, q.bottom],
      [q.right, q.bottom],
      [q.right, q.top],
      [q.left, q.top],
    ].map(([x, y]) => [(x - r.left) * k, (y - r.top) * k]);
  return () => c;
};

export class Page extends Loop {
  /** o：{ key 作品, lang, way 看法, part 哪块展示板, url(素材名) → 地址 } */
  constructor(o) {
    super();
    const d = D.works[o.key];
    Object.assign(this, o, { d, all: [], s: 0, t: 0, W: 1280, H: 720, u: 1 });
    this.done = new Promise((ok) => {
      this.finish = ok;
    });
    this.stage = h('div', 'stage');
    this.len = h('div', 'len', this.stage);
    this.scroller = h('div', 'scroll', this.len);
    this.cap = h('p', 'cap');
    this.back = button('back', UI.back[o.lang], () => (this.top ? this.shrink() : this.finish({})));
    this.el = h('section', `work ${o.key} way-${o.way}`, this.scroller, this.cap, this.back);
    this.el.lang = TAG[o.lang];
    this.el.tabIndex = -1;
    Object.assign(this.scroller, { tabIndex: 0, role: 'region', ariaLabel: d.name[o.lang] });
    this.el.classList.add('still');
    this.el.onkeydown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        this.back.click();
      }
    };
    this.way = WAYS[o.way](this);
    this.el.onpointermove = (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = this.el.getBoundingClientRect(),
        k = this.W / r.width;
      this.m = [(e.clientX - r.left) * k, (e.clientY - r.top) * k];
    };
    this.ready = Promise.race([
      Promise.all(this.all.slice(0, 1).map((e) => e.img.decode().catch(() => 0))),
      new Promise((ok) => setTimeout(ok, 2500)),
    ]);
    this.scroller.onclick = (e) => {
      if (this.top && !e.target.closest('.pc, .e')) this.shrink();
    };
    new ResizeObserver(() => this.fit()).observe(this.el);
    const fonts = document.fonts,
      again = () =>
        this.el.isConnected ? this.fit() : fonts.removeEventListener('loadingdone', again);
    fonts.addEventListener('loadingdone', again);
  }
  /** 尺寸或字变了就重排，正在滚的位置不动；u 是「1280×720 里的 1 像素」 */
  fit() {
    const W = this.el.clientWidth,
      H = this.el.clientHeight;
    if (!W || !H) return;
    const { px } = this,
      t = this.scroller.scrollTop / px;
    Object.assign(this, {
      W,
      H,
      L: this.back.offsetLeft,
      u: min(W / 1280, H / 720),
      px: max(H, 560) * this.way.pace,
    });
    this.el.style.setProperty('--u', max(this.u, 0.62) + 'px');
    this.len.style.height = H + this.way.n * this.px + 'px';
    this.way.fit?.();
    if (t && px !== this.px) this.scroller.scrollTop = t * this.px;
    this.step(0.016);
  }
  start(s = 0) {
    this.s = s;
    this.fit();
    this.scroller.scrollTop = s * this.px;
    this.wake();
    if (!s && this.way.n && !calm) this.peek();
    return this;
  }
  /** 三秒没人动，画面自己往下探一点再回来，告诉人可以往下滚 */
  async peek() {
    const e = this.scroller;
    let y = 0;
    await this.tween(3, () => 0);
    if (!e.scrollTop && !this.top)
      this.tween(1.5, (u) => {
        if (abs(e.scrollTop - y) < 2) {
          e.scrollTop = sin(u * Math.PI) ** 2 * 0.3 * this.px;
          y = e.scrollTop;
        } else y = -9;
      });
  }
  step(dt) {
    if (!this.px) return;
    this.run(dt);
    this.t += dt;
    let t = this.scroller.scrollTop / this.px;
    const L = this.way.loop;
    while (L && t > L + 0.5) {
      this.scroller.scrollTop -= L * this.px;
      t -= L;
      this.s = max(0, this.s - L);
    }
    this.s = abs(t - this.s) < 0.0006 ? t : lp(this.s, t, near(calm ? 0.01 : 0.1, dt));
    for (const p of this.all)
      if (!p.held && (p.v[0] || p.v[1])) {
        const k = Math.exp(-dt * 6);
        p.o[0] += p.v[0] * dt;
        p.o[1] += p.v[1] * dt;
        p.v = hypot(...p.v) < 6 ? [0, 0] : p.v.map((v) => v * k);
      }
    this.way.frame(this.s, dt);
    const q = this.all.find((p) => {
      const i = p.src || p.img;
      return p.seen && !p.dots && i.complete && i.naturalWidth;
    });
    if (q) {
      q.prepend((q.dots = print(q.src || q.img, this.d.ink)));
      setTimeout(() => this.poke());
    }
  }
  /** 一件素材：底下是网点，上面是清楚的原图。能拖；点一下放大，再点一下放回去 */
  piece(id) {
    const q = D.pieces[id],
      img = photo(this.url(id), q.cap[this.lang]),
      x = h('button', 'x', '×'),
      e = h('figure', 'pc' + (q.cut ? ' cut' : ''), img, x);
    e.onkeydown = (ev) => {
      if (ev.key === 'Enter' && ev.target === e) e.pick ? e.pick() : this.grow(e);
    };
    x.ariaLabel = UI.back[this.lang];
    img.onload = () => this.poke();
    e.onpointerenter = (ev) => {
      e.hot = ev.pointerType === 'mouse';
    };
    e.onpointerleave = () => {
      e.hot = false;
    };
    if (q.still) {
      e.src = photo(this.url(q.still));
      e.src.onload = img.onload;
    }
    Object.assign(e, {
      tabIndex: 0,
      role: 'button',
      ariaLabel: img.alt,
      key: id,
      img,
      w: q.w,
      h: q.h,
      a: q.h / q.w,
      o: [0, 0],
      v: [0, 0],
      big: 0,
    });
    e.style.cssText = `width:${q.w}px;height:${q.h}px;margin:${-q.h / 2}px 0 0 ${-q.w / 2}px`;
    x.onclick = (ev) => {
      ev.stopPropagation();
      if (e.big) return this.shrink();
      const a = e.o.slice();
      e.classList.remove('loose');
      this.tween(0.45, (u) => {
        e.o = a.map((v) => v * (1 - ss(u)));
      });
    };
    this.drag(
      e,
      (dx, dy) => {
        e.o[0] += dx;
        e.o[1] += dy;
        e.classList.add('loose');
      },
      (ev) => (e.pick ? e.pick(ev) : this.grow(e)),
    );
    this.stage.append(e);
    this.all.push(e);
    return e;
  }
  /** 拖动：手指跟到哪、东西到哪，松手滑一小段；手机上其实是在滚动页面时，放回原位 */
  drag(e, move, tap) {
    e.onpointerdown = (ev) => {
      if (ev.button || ev.target.closest('.x, video')) return;
      if (e.big) return this.shrink();
      e.setPointerCapture(ev.pointerId);
      let { clientX: x, clientY: y, timeStamp: t } = ev,
        far = 0;
      const k = this.W / this.el.getBoundingClientRect().width,
        still = !e.matches('.loose');
      e.onpointermove = (n) => {
        const dx = (n.clientX - x) * k,
          dy = (n.clientY - y) * k,
          dt = max(8, n.timeStamp - t) / 1000;
        far += hypot(dx, dy);
        if (far < 5) return;
        x = n.clientX;
        y = n.clientY;
        t = n.timeStamp;
        e.held = true;
        e.style.zIndex = e.z = 90;
        move(dx, dy);
        if (e.v) e.v = [lp(e.v[0], dx / dt, 0.4), lp(e.v[1], dy / dt, 0.4)];
        this.poke();
      };
      e.onpointerup = e.onpointercancel = (n) => {
        e.onpointermove = e.onpointerup = e.onpointercancel = null;
        e.held = false;
        if (n.type === 'pointercancel') {
          e.v = [0, 0];
          if (still) e.querySelector('.x')?.click();
        } else if (far < 5) tap?.(n);
        else if (e.v && n.timeStamp - t > 80) e.v = [0, 0];
      };
    };
  }
  /** 滚到第 s 步 */
  to(s) {
    this.scroller.scrollTo({ top: s * this.px, behavior: calm ? 'auto' : 'smooth' });
  }
  /** 放大一件；有原片的，放大以后就播原片 */
  async grow(e) {
    if (this.top) return this.shrink();
    this.top = e;
    const q = D.pieces[e.key];
    this.cap.textContent = q.cap[this.lang];
    this.el.classList.add('dim');
    e.classList.add('big');
    await this.tween(0.42, (u) => {
      e.big = u;
    });
    const src = q.video && this.top === e && this.url(e.key + '.mp4');
    if (src) {
      const v = Object.assign(document.createElement('video'), {
        src,
        controls: true,
        playsInline: true,
        poster: e.img.src,
      });
      e.append(v);
      v.play().catch(() => 0);
    }
  }
  shrink() {
    const e = this.top;
    if (!e) return;
    this.top = null;
    e.querySelector('video')?.remove();
    e.classList.remove('big');
    this.el.classList.remove('dim');
    return this.tween(0.36, (u) => {
      e.big = 1 - u;
    });
  }
  /** 摆一件素材：中心 (x,y)，宽 w，转 r，层 z，on = 变清楚 */
  put(e, x, y, w, r = 0, z = 1, on = 0) {
    const { W, H } = this,
      b = ss(e.big);
    x += e.o[0];
    y += e.o[1];
    if (b) {
      x = lp(x, W / 2, b);
      y = lp(y, H * (e.bar ? 0.52 : 0.47), b);
      w = lp(w, min(W * 0.82, (e.bar ? min(H * 0.76, H - 94) : H * 0.84) / e.a), b);
      r *= 1 - b;
      z = 99;
      on = 1;
    }
    const R = max(w, w * e.a) * 0.72 + 20,
      seen = x > -R && x < W + R && y > -R && y < H + R && w > 2;
    if (seen !== e.seen) {
      e.seen = seen;
      e.style.visibility = seen ? '' : 'hidden';
    }
    if (!seen) return;
    const k = w / e.w;
    e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${r.toFixed(4)}rad) scale(${k.toFixed(4)})`;
    if (abs(k / (e.k || 9) - 1) > 0.02) {
      e.k = k;
      e.style.setProperty('--k', (1 / k).toFixed(3));
      e.classList.toggle('up', k > 1.4);
    }
    if (e.classList.contains('loose'))
      e.lastChild.style.translate = `${min(0, W - 12 - x - w / 2) / k}px ${max(0, 12 + (w * e.a) / 2 - y) / k}px`;
    if (z !== e.z && !e.held) e.style.zIndex = e.z = z;
    on = !!(on || e.held || e.hot);
    if (on !== e.on) e.classList.toggle('on', (e.on = on));
  }
  /** 摆一段字或一扇门：左上角 (x,y) */
  at(e, x, y, o = 1, more = '') {
    const seen = o > 0.004;
    if (seen !== e.seen) {
      e.seen = seen;
      e.style.visibility = seen ? '' : 'hidden';
    }
    if (seen) {
      e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)${more}`;
      e.style.opacity = o;
    }
  }
  add(e) {
    this.stage.append(e);
    return e;
  }
  title() {
    return title(this.d, this.lang, this.url);
  }
  para(text, cls = 'say') {
    return para(this.key, text, cls, (id) => () => {
      const e = this.all.find((q) => q.key === id);
      if (e) this.grow(e);
    });
  }
  end() {
    return this.add(
      h(
        'div',
        'end',
        this.door(),
        h('div', '', h('p', 'nm', D.works[this.d.next].name[this.lang]), this.credit()),
      ),
    );
  }
  meta() {
    const { d, lang } = this;
    return h('p', 'meta', d.meta[lang]);
  }
  credit() {
    const { d, lang } = this;
    return h(
      'div',
      'credit',
      d.credit[lang],
      d.link ? [h('br'), link(d.link[0][lang], d.link[1])] : [],
    );
  }
  /** 下一件作品的门，颜色是下一件的 */
  door() {
    const { next } = this.d,
      b = gate(D.works[next], this.lang, this.url);
    b.onclick = () => this.finish({ next, quad: corners(b) });
    return b;
  }
}

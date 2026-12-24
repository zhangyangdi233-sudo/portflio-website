// 外壳：能走的网页，和竖着拿手机时的五扇门
import css from './style.css?inline';
import { Play, bounds } from './play.js';
import { Page, D, UI, TAG, h, para, button, gate, title, corners, link, photo } from './works.js';
import { WAY } from './ways.js';
import { clamp } from './time.js';
import { sound } from './sound.js';
import { image } from './gfx.js';
import { SCENES } from './data.js';
const { min, max, abs } = Math,
  coarse = matchMedia('(pointer: coarse)');
export const KEYS = Object.keys(D.works);
/** 清空一块地方；样式只放进页面一次 */
const dress = (el) => {
  if (!document.getElementById('ciba-css'))
    document.head.append(Object.assign(h('style'), { id: 'ciba-css', textContent: css }));
  el.replaceChildren();
  return el;
};

/** 五扇门，和每扇门后面的作品页。o：{ key 先开哪件, at 停在第几步, url, lang, shut 全关上时 } */
export class Doors {
  constructor(el, o) {
    Object.assign(this, { lang: 'zh', at: 0 }, o);
    this.box = h('div', 'box');
    dress(el).append((this.root = h('div', 'shelf', this.box)));
    this.hang();
    if (this.key) this.open(this.key, null, this.at);
  }
  hang() {
    this.root.lang = TAG[this.lang];
    this.wall?.remove();
    this.wall = h(
      'nav',
      'doors',
      KEYS.map((k) => {
        const w = D.works[k],
          b = gate(w, this.lang, this.url);
        b.key = k;
        b.onclick = () => this.open(k, corners(b));
        return h('div', '', b, h('p', 'nm', w.name[this.lang]));
      }),
    );
    this.box.prepend(this.wall);
  }
  async open(key, quad, s = 0) {
    const old = this.page,
      { lang, url, box } = this,
      p = (this.page = new Page({ key, way: WAY[key], lang, url }));
    this.key = key;
    box.append(p.el);
    if (quad) p.scroller.focus({ preventScroll: true });
    p.start(s);
    if (quad) await p.reveal(p.el, quad, 0.9);
    old?.el.remove();
    const r = await p.done;
    if (r.next) return this.open(r.next, r.quad);
    if (this.page !== p) return;
    await p.reveal(
      p.el,
      corners([...this.wall.querySelectorAll('.door')].find((b) => b.key === key)),
      0.8,
      true,
    );
    p.el.remove();
    if (this.page === p) this.page = null;
    this.shut?.();
  }
}

export class Site {
  /** o：{ url, lang, key 一打开就进哪件作品 } */
  constructor(el, o) {
    Object.assign(this, { lang: 'zh' }, o);
    const root = (this.root = h('div', 'site')),
      view = h('div', 'view');
    Object.assign(view, { tabIndex: 0, role: 'application' });
    dress(el).append(root);
    Object.assign(this, {
      view,
      tale: h('div', 'tale aphasia'),
      back: button('back', '', () => (this.P.reading ? this.P.reading() : this.P.leave())),
      swap: button('', '', () => this.menu('cast')),
      open: button('', '', () => this.menu('works')),
    });
    this.bar = h('nav', 'list', this.swap, this.open);
    for (const k of [
      'view',
      'tale',
      'near',
      'look',
      'tip',
      'back',
      'bar',
      'sheet',
      'cover',
      'turn',
    ])
      root.append((this[k] ??= h('div', k)));
    this.sheet.hidden = true;
    this.name().then((c) => this.cover.append(c));
    const { url } = this,
      P = (this.P = new Play(view, {
        url,
        name: () => this.name(),
        page: (key, part) => this.page(key, part),
        look: (s, i, n) => this.stop(s, i, n),
        read: (k) => this.read(k),
        sound: (k, a) => sound.play(k, a),
        place: (s) => {
          sound.place(s.name);
          this.draw();
        },
        busy: (on) => {
          this.draw();
          if (
            !on &&
            (document.activeElement === document.body || root.contains(document.activeElement))
          )
            view.focus({ preventScroll: true });
        },
        tap: () => this.moved(),
        near: (s) => {
          this.spot = s;
          if (s) this.label(s);
        },
        frame: () => this.frame(),
      }));
    root.onpointerenter = () => {
      if (
        performance.now() - P.beat < 300 &&
        !(document.hasFocus() && root.contains(document.activeElement))
      ) {
        window.focus();
        view.focus({ preventScroll: true });
      }
    };
    view.addEventListener('keydown', () => this.moved());
    root.onkeydown = (e) => {
      if (e.key === 'Escape')
        this.sheet.hidden ? this.back.hidden || this.back.click() : this.menu();
    };
    // 有人动了，她就把书（手机）收起来；纸开着的时候，点外面只是收起纸
    for (const e of ['keydown', 'pointerdown', 'wheel'])
      root.addEventListener(e, () => P.stir(), { capture: true, passive: true });
    view.addEventListener(
      'pointerdown',
      (e) => {
        if (!this.sheet.hidden) {
          e.stopPropagation();
          this.menu();
        }
      },
      true,
    );
    this.draw();
    this.ready = P.start().then(async () => {
      new ResizeObserver(() => {
        P.resize();
        this.draw();
      }).observe(root);
      if (this.key) {
        this.visit(this.key);
        P.hurry = true;
        while (P.busy && !P.paused) await new Promise((r) => setTimeout(r, 50));
      }
      this.cover.classList.add('gone');
      setTimeout(() => this.cover.remove(), 900);
    });
  }
  /** 网址里写了作品名：从画面中间打开那件 */
  visit(key) {
    const { P } = this;
    return P.jump(key, () =>
      [
        [0.3, 0.7],
        [0.7, 0.7],
        [0.7, 0.3],
        [0.3, 0.3],
      ].map(([x, y]) => [P.W * x, P.H * y]),
    );
  }
  /** 现在在哪件作品里；在花房和长廊里走着时是空的，看书时是 true */
  get inside() {
    const { P } = this;
    return this.view.querySelector(':scope > .work')?.classList[1] || P.sc?.work || !!P.reading;
  }
  /** 往外退一层 */
  out() {
    if (!this.inside) return;
    if (this.sheet.hidden) (this.view.querySelector(':scope > .work > .back') || this.back).click();
    else this.menu();
  }
  t(k) {
    return UI[k][this.lang];
  }
  /** 该露出什么：返回只在别的场景和看书时；要走路时，竖屏手机先请人横过来，作品页竖着也能看 */
  draw() {
    const { P, root, turn } = this,
      tall =
        root.clientWidth < 640 &&
        root.clientHeight > root.clientWidth &&
        !this.view.querySelector(':scope > .work:not(.way-board)');
    root.lang = TAG[this.lang];
    for (const e of root.children) e.inert = tall && e !== turn;
    this.view.ariaLabel = this.t('world');
    this.back.textContent = this.t('back');
    this.open.textContent = this.t('list');
    this.swap.textContent = this.t('cast');
    this.tip.textContent = this.t(root.clientHeight < 480 || coarse.matches ? 'touch' : 'tip');
    const away = P.sc && P.sc.name !== 'home';
    this.back.hidden = !(P.reading || (away && !P.busy));
    this.bar.hidden = P.busy || away;
    if (this.tale.lang !== root.lang) this.tell();
    if (!tall) {
      if (!turn.querySelector('.work')) turn.replaceChildren();
    } else if (!turn.firstChild)
      turn.append(
        h('i', 'phone'),
        h('p', '', this.t('turn')),
        button('', this.t('flat'), () => {
          new Doors(turn, { url: this.url, lang: this.lang, shut: () => this.draw() });
        }),
      );
  }
  moved() {
    if (this.tip.isConnected) {
      this.tip.classList.add('gone');
      setTimeout(() => this.tip.remove(), 700);
    }
  }
  /** 雾林里跟着她走的字：进门是作品名，往里走换成一段段介绍，走过的词会被涂黑；点带线的词，她就走去看那件 */
  tell() {
    const { lang, tale, url } = this,
      w = D.works.aphasia,
      go = (id) => () => this.P.use(this.P.sc.spots.find((q) => q.key === id)),
      p = (t, cls) => para('aphasia', t[lang], cls, go),
      says = SCENES.wood.says;
    tale.lang = TAG[lang];
    const credit = h(
      'div',
      'first',
      h('p', 'meta', w.meta[lang]),
      h('p', '', w.credit[lang]),
      link(w.link[0][lang], w.link[1]),
    );
    this.parts = [
      [h('div', 'first', title(w, lang, url, 'b'), p(w.line, 'line')), ...says[0]],
      ...w.say.map((t, i) => [h('div', '', p(t, 'say')), ...says[i + 1]]),
      [credit, ...says[4]],
    ];
    tale.replaceChildren(...this.parts.map((q) => q[0]));
  }
  /** 停在一件素材前面：名字，和左右两个箭头 */
  stop(s, i, n) {
    const { look, lang, P } = this;
    look.classList.toggle('on', !!s);
    if (!s) return;
    const go = (d, t, k) => {
      const b = button('', t, () => {
        P.reading?.(d);
        this.view.focus({ preventScroll: true });
      });
      b.ariaLabel = UI[k][lang];
      b.style.visibility = i + d < 0 || i + d >= n ? 'hidden' : '';
      return b;
    };
    look.replaceChildren(
      go(-1, '‹', 'prev'),
      h('p', '', D.pieces[s.key].cap[lang]),
      go(1, '›', 'next'),
    );
    this.draw();
  }
  page(key, part) {
    const p = new Page({
      key,
      part,
      way: part ? 'board' : WAY[key],
      lang: this.lang,
      url: this.url,
    });
    p.ready.then(() => this.draw());
    const grow = (q, d, out) => {
      p.from = part && q;
      return p.reveal(
        p.el,
        () => q,
        d,
        out,
        (k) => {
          p.grown = k;
        },
      );
    };
    p.enter = (q) => {
      p.start();
      p.scroller.focus({ preventScroll: true });
      return grow(q, 0.9);
    };
    p.leave = (q) => grow(q, 0.7, true);
    return p;
  }
  /** 走近的东西：名字，下面一句「按 E 进入」；手机上点一下就行，不写 */
  label(s) {
    const w = D.works[s.key === 'emida-cover' ? 'emida' : s.key],
      [a, b] = this.t(s.kind === 'door' ? 'enter' : 'see').split('E');
    this.near.replaceChildren(
      w
        ? h('span', w === D.works.emida ? 'emida' : s.key, title(w, this.lang, this.url, 'b'))
        : h('b', '', UI[s.key] ? this.t(s.key) : D.pieces[s.key].cap[this.lang]),
      ...(coarse.matches ? [] : [h('p', 'key', a, h('kbd', '', 'E'), b)]),
    );
  }
  /** 名字跟着东西走，快碰到角上的字时往下让；雾林里的字看她走到哪 */
  frame() {
    const { P, near, spot } = this,
      on = spot && !P.busy;
    if (!this.sheet.hidden || this.turn.firstChild) P.quiet = 0;
    near.classList.toggle('on', !!on);
    near.classList.toggle('going', !!P.goal);
    const z = P.sc.name === 'wood' && !P.busy ? P.pos[1] : 99;
    for (const [e, a, b] of this.parts) {
      const now = z < a && z > b;
      e.classList.toggle('on', now);
      if (now) for (const p of e.querySelectorAll('p')) p.fx?.(clamp((a - z) / (a - b)));
    }
    if (on) {
      const [x, y] = P.px(spot.top),
        w = near.offsetWidth / 2 + 12,
        X = min(P.W - w, max(w, x)),
        low = max(
          ...[this.bar, this.back].map((e) => {
            const b = e.offsetWidth / 2;
            return b && clamp((b + w + 30 - abs(e.offsetLeft + b - X)) / 30);
          }),
        ),
        t = near.offsetHeight + 10 + 56 * low;
      near.style.transform = `translate(${X.toFixed(1)}px,${max(t, y).toFixed(1)}px) translate(-50%,-100%)`;
    }
  }
  /** 名字：一张印好的图，开场先亮出来，再立在人物身后的同一个地方 */
  name() {
    return (this.plate ??= image(this.url('name')));
  }
  /** 翻开的书：字印在两页上 */
  read(k) {
    const { lang } = this,
      el = h('div', 'book'),
      cv = D.cv[lang],
      pages =
        k === 'about'
          ? [
              [D.about[lang][0]],
              [
                D.about[lang][1],
                ...(D.mail ? [link(D.mail, 'mailto:' + D.mail)] : []),
                link('GitHub', D.github),
              ],
            ]
          : [cv.slice(0, 3), cv.slice(3)];
    pages[0].unshift(h('b', '', this.t(k)));
    return {
      el,
      hide: () => el.classList.remove('on'),
      show: (spots) => {
        let f = 0;
        el.replaceChildren(
          ...spots.map((q, j) => {
            const [x, x1, y, y1] = bounds(q),
              w = x1 - x,
              t = y1 - y,
              e = h(
                'div',
                '',
                pages[j].map((t) => h('p', '', t)),
              );
            f = min(w / 11, 25);
            e.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${t}px;padding:${t * 0.1}px ${w * 0.1}px`;
            return e;
          }),
        );
        do el.style.fontSize = f + 'px';
        while (
          [...el.children].some(
            (e) => e.scrollHeight > e.clientHeight || e.scrollWidth > e.clientWidth,
          ) &&
          (f *= 0.96) > 7
        );
        setTimeout(() => {
          this.draw();
          el.classList.add('on');
        });
      },
    };
  }
  /** 右上角的一张纸：works 作品列表，cast 切换角色；不写就收起来 */
  menu(what) {
    const { sheet } = this;
    this.moved();
    sheet.hidden = !what;
    if (!what) return this.view.focus({ preventScroll: true });
    sheet.replaceChildren(
      button('x', '×', () => this.menu()),
      ...this[what](),
    );
    sheet.firstChild.ariaLabel = this.t('back');
    sheet.querySelector('.who[aria-pressed=true], li button').focus({ preventScroll: true });
  }
  /** 名单在 content.json 的 cast 里，加一行就多一张卡 */
  cast() {
    const { P, lang } = this;
    return [
      h(
        'div',
        'cast',
        Object.entries(D.cast).map(([id, c]) => {
          P.cast(id).catch(() => 0);
          const b = button(
            'who',
            [photo(this.url('cast-' + id)), h('b', '', c.name), c.note[lang]],
            () => {
              this.menu();
              P.wear(id);
            },
          );
          b.ariaPressed = id === P.who;
          return b;
        }),
      ),
    ];
  }
  /** 五件作品、两本书、语言、声音 */
  works() {
    const { P } = this,
      enter = (k, b) => {
        const q = corners(b);
        this.menu();
        P.jump(k, q);
      },
      book = (k) => () => {
        this.menu();
        P.use(P.sc.spots.find((q) => q.key === k));
      };
    return [
      h(
        'ol',
        '',
        KEYS.map((k) => {
          const w = D.works[k],
            b = button('', [h('i', '', w.no), w.name[this.lang]], () => enter(k, b));
          b.style.setProperty('--c', w.ink[1]);
          return h('li', '', b);
        }),
      ),
      h(
        'p',
        '',
        button('', this.t('about'), book('about')),
        button('', this.t('exhibitions'), book('exhibitions')),
      ),
      h(
        'p',
        'set',
        Object.keys(UI.langs).map((l) => {
          const b = button('', UI.langs[l], () => {
            this.lang = l;
            this.draw();
            if (this.spot) this.label(this.spot);
            this.menu('works');
          });
          b.ariaPressed = l === this.lang;
          return b;
        }),
        button('', this.t(sound.on ? 'on' : 'off'), () => {
          sound.toggle(P.sc.name);
          this.menu('works');
        }),
      ),
    ];
  }
}

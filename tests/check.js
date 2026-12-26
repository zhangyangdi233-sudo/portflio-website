// 自动检查：每组在自己的浏览器里跑，用真的鼠标、键盘、触摸
import { Site, Doors } from '../src/site/site.js';
import { D, photo } from '../src/site/works.js';
import { image } from '../src/site/gfx.js';
import { WAY } from '../src/site/ways.js';
import { sound } from '../src/site/sound.js';
import { seen } from './seen.js';
import { SCENES } from '../src/site/data.js';
document.body.style.cssText = 'margin:0;background:#111;overflow:hidden';
const link = document.createElement('link');
link.rel = 'stylesheet';
link.href =
  'https://fonts.googleapis.com/css2?family=BBH+Sans+Bogle&family=Noto+Sans+SC:wght@500;700;900&family=Noto+Sans+JP:wght@500;700;900&family=Noto+Serif+SC:wght@700&family=Noto+Serif+JP:wght@700&family=WDXL+Lubrifont+SC&family=WDXL+Lubrifont+JP+N&display=block';
document.head.append(link);
const el = document.createElement('div');
el.style.cssText = 'position:absolute;inset:0';
document.body.append(el);
const errs = [],
  out = [];
addEventListener('error', (e) => errs.push(e.message));
addEventListener('unhandledrejection', (e) => errs.push(e.reason?.stack || String(e.reason)));
const url = (n) =>
    /\.mp4$/.test(n)
      ? 'v/' + n
      : n in D.cast || n in SCENES
        ? 'a/' + n + '.json'
        : 'm/' + n + '.webp',
  wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  KEYS = Object.keys(D.works);
const until = async (f, ms = 9000) => {
    const t = performance.now();
    for (;;) {
      const v = await f();
      if (v) return v;
      if (performance.now() - t > ms) return null;
      await wait(25);
    }
  },
  ok = (name, v, info = '') => {
    out.push((v ? 'ok   ' : 'FAIL ') + name + (v ? '' : '  ' + JSON.stringify(info)));
  };
const mid = (e) => {
    const r = e.getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2];
  },
  click = (e) => input('click', ...mid(e)),
  $ = (q) => el.querySelector(q),
  dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
let S, P;
const log = [],
  fast = (n) => {
    const st = P.step.bind(P);
    P.step = (dt) => {
      for (let i = 0; i < n; i++) st(dt);
    };
  };
const site = async (o, n = 3) => {
    S = window.S = new Site(el, { url, ...o });
    P = window.P = S.P;
    await S.ready;
    const f = P.on.sound;
    P.on.sound = (k, a) => {
      log.push(k + (a ? '/' + a : ''));
      f(k, a);
    };
    if (n > 1) fast(n);
  },
  spot = (k) => P.sc.spots.find((q) => q.key === k),
  at = (q) => {
    const p = P.quad(q);
    return [(p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2];
  },
  open = () =>
    until(() => {
      const w = $('.view > .work');
      return w && !P.beat2 && P.paused && w;
    }),
  idle = () => until(() => !P.busy && !$('.view > .work') && !P.paused, 12000);
const G = {
  async walk() {
    await site({});
    ok('花房打开', P.sc.name === 'home' && !S.bar.hidden && S.back.hidden);
    ok('名字立在身后', await until(() => P.plate));
    ok('走法提示', S.tip.isConnected && S.tip.textContent === '点击地面或者 WASD 键走路');
    let c = P.cam.position.clone(),
      p = [...P.pos];
    await input('wheel', 640, 400, 600);
    await wait(250);
    ok('场景里滚轮不起作用', c.distanceTo(P.cam.position) < 0.02 && dist(p, P.pos) < 0.01);
    await input('click', 760, 560);
    ok('点地面她走过去', await until(() => dist(p, P.pos) > 0.4));
    ok('提示收起', await until(() => !S.tip.isConnected));
    ok('名字散开', await until(() => !P.plate.material.uniforms.clear.value));
    await until(() => !P.path.length && P.w < 0.05);
    const way = P.sc.spots.find((q) => q.kind === 'way');
    P.enter(P.sc);
    await wait(200);
    ok('门洞描着边', way.frame.material.uniforms.show.value === 1);
    await input('click', ...at(way));
    ok('点门洞走进长廊', await until(() => dist(P.pos, way.stand) < 0.1));
    ok('进了长廊，门洞不描边', way.frame.material.uniforms.show.value === 0);
    P.enter(P.sc);
    await wait(200);
    p = [...P.pos];
    log.length = 0;
    await input('down', 'w');
    await wait(700);
    await input('up', 'w');
    ok('W 往里走', dist(p, P.pos) > 0.5, [p, P.pos]);
    ok('草地脚步声', log.includes('step/grass'), log);
    await wait(500);
    p = [...P.pos];
    await wait(200);
    ok('松手停下', dist(p, P.pos) < 0.02);
    for (const [k, n] of [
      ['a', 'A'],
      ['d', 'D'],
      ['s', 'S'],
      ['ArrowUp', '方向键'],
    ]) {
      P.enter(P.sc, [0.2, -4.6, 3]);
      await wait(120);
      p = [...P.pos];
      await input('down', k);
      await wait(350);
      await input('up', k);
      ok(n + ' 能走', dist(p, P.pos) > 0.12, [p, P.pos]);
    }
    P.enter(P.sc, [0.2, -4.6, 3]);
    await wait(120);
    {
      const b = P.sc.block[0];
      P.goto([b[0], b[1]]);
      ok(
        '点到椅子里面，也会走到旁边停下',
        await until(() => !P.path.length && P.w < 0.05 && dist(P.pos, b) < b[2] + 0.45, 9000),
        [P.pos, b],
      );
    }
    const o = P.sc.orb.position;
    P.enter(P.sc, [o.x - 0.9, o.z, 1.57]);
    const b = [o.x, o.z];
    log.length = 0;
    P.goto([o.x + 0.2, o.z]);
    ok('踢到球，球滚开', await until(() => dist(b, [o.x, o.z]) > 0.3 && log.includes('ball')), [
      b,
      [o.x, o.z],
      log,
    ]);
    P.enter(P.sc);
    await wait(200);
    const s = spot('about'),
      names = new Set(),
      watch = setInterval(() => {
        if (S.near.classList.contains('on')) names.add(S.near.innerText.replace(/\s*E$/, ''));
      }, 16);
    await input('move', ...at(s));
    ok('鼠标移到书上变手形', await until(() => P.canvas.style.cursor === 'pointer'));
    log.length = 0;
    await input('click', ...at(s));
    ok('点书：走过去、抓书、坐下、出字', await until(() => P.reading && $('.book.on'), 15000), [
      P.pos,
      P.busy,
    ]);
    clearInterval(watch);
    ok(
      '走过去的路上只出现要拿的那本的名字',
      [...names].every((n) => n === '关于我'),
      [...names],
    );
    ok(
      '书上是关于我',
      $('.book')?.innerText.includes('CIBA') && $('.book').innerText.includes(D.mail),
    );
    ok('看书时只有返回', !S.back.hidden && S.bar.hidden);
    ok('抓书有纸声', log.includes('page'));
    await shot('walk-book');
    {
      const m = s.m.matrixWorld.elements,
        c = P.px(s.m.position),
        hat = P.px(P.me.position.clone().setY(1.2)),
        up = P.px(
          s.m.position.clone().set(m[12] + m[8] * 0.1, m[13] + m[9] * 0.1, m[14] + m[10] * 0.1),
        );
      ok(
        '镜头在她头顶：书对她是正的，她在书的下面',
        up[1] < c[1] - 20 && Math.abs(up[0] - c[0]) < 8 && hat[1] > c[1] + 100,
        [c, up, hat],
      );
    }
    await input('press', 'd');
    ok('方向键合上书站起来', await until(() => !P.busy && !$('.book'), 9000));
    await wait(1200);
    {
      const [x, y, z] = P.view(P.sc, P.pos)[0],
        q = P.cam.position;
      ok(
        '合上书，镜头回到原来的固定机位',
        P.shot.u === 0 && Math.hypot(q.x - x, q.y - y, q.z - z) < 0.03 && P.cam.up.y === 1,
        [P.shot.u, q.toArray(), [x, y, z]],
      );
    }
    const s2 = spot('exhibitions'),
      far = () => {
        const [a, b] = [at(s), at(s2)];
        return dist(a, b) / innerHeight;
      };
    ok('两本书隔得开', far() > 0.25, far());
    ok('看完各回原处', s.at === 0 && s2.at === 1, [s.at, s2.at]);
    P.enter(P.sc);
    await wait(200);
    await input('click', ...at(s2));
    ok(
      '点了远处的书，名字马上出来',
      await until(
        () => S.near.classList.contains('on') && S.near.innerText.trim() === '展览与经历',
        600,
      ),
      S.near.innerText,
    );
    await input('click', ...at(s));
    ok(
      '半路改点另一本，名字跟着换',
      await until(() => S.near.innerText.trim() === '关于我', 600),
      S.near.innerText,
    );
    await input('click', 300, 640);
    ok('半路不看了，书各回原处', await until(() => !P.goal && s.at === 0 && s2.at === 1, 4000), [
      s.at,
      s2.at,
    ]);
    await until(() => !P.path.length);
    P.enter(P.sc, [s.stand[0], s.stand[1], 0]);
    await wait(100);
    P.use(s2);
    P.use(s2);
    await until(() => P.busy);
    await input('click', 300, 300);
    ok('等不及再点一下就加快', await until(() => P.hurry));
    ok('第二本书出字', await until(() => P.reading && $('.book.on'), 15000));
    await wait(300);
    await click(S.back);
    ok('返回合上书', await until(() => !P.busy && !$('.book')));
    ok('橙色那本飘回远处', await until(() => s2.at === 1 && s.at === 0, 4000), [s.at, s2.at]);
    P.enter(P.sc, [s2.top.x + 0.3, s2.top.z + 0.3, 0]);
    ok('站在它下面，按 E 拿的就是它', await until(() => P.near === s2), P.near?.key);
    P.enter(P.sc, [0.9, -17.4, -1.2]);
    ok(
      '走近 03 出名字',
      await until(
        () =>
          S.near.classList.contains('on') &&
          S.near.querySelector('.wake-up img')?.alt === 'Wake Up',
      ),
    );
    ok('门描边', spot('wake-up').frame.material.uniforms.show.value === 1);
    log.length = 0;
    await input('press', 'e');
    ok('按 E 推门进作品页', (await open())?.classList.contains('wake-up'));
    ok('开门声', log.includes('door'));
    await wait(300);
    await click($('.work .back'));
    ok(
      '返回到门口',
      (await idle()) && dist(P.pos, spot('wake-up').stand) < 0.1 && P.sc.name === 'home',
    );
    log.length = 0;
    P.goto([1.5, -21]);
    await until(() => log.includes('step/water'));
    ok('积水脚步声和水波', log.includes('step/water') && P.ripples.some((r) => r.visible));
    P.enter(P.sc, [1.5, -26, 3.14]);
    await input('down', 'w');
    ok('走到尽头的光回到花房', await until(() => P.pos[1] > -8 && !P.busy, 12000), P.pos);
    await input('up', 'w');
    await shot('walk-end');
  },
  async leave() {
    await site({}, 5);
    const keys = async () => {
      let n = 0;
      for (const k of ['s', 'd', 'w', 'a']) {
        const p = [...P.pos];
        await input('down', k);
        await wait(220);
        await input('up', k);
        await wait(60);
        if (dist(p, P.pos) > 0.15) n++;
      }
      return n;
    };
    for (const [k, how, f] of [
      ['about', '点返回', () => click(S.back)],
      ['exhibitions', '按 W', () => input('press', 'w')],
      ['about', '点画面', () => input('click', 120, 500)],
    ]) {
      P.enter(P.sc);
      await wait(120);
      await input('click', ...at(spot(k)));
      ok(
        `看${k === 'about' ? '「关于我」' : '「展览与经历」'}`,
        await until(() => P.reading && $('.book.on'), 15000),
      );
      await f();
      await until(() => !P.busy && !$('.book'));
      const p = [...P.pos],
        n = await keys();
      ok(`${how}合上书，WASD 四个方向都走得动`, n === 4, [p, P.pos, n]);
      if (how === '点返回') {
        P.enter(P.sc, [...p, P.yaw]);
        await wait(60);
        await input('down', 'w');
        const y = await until(() => P.pos[1] < P.sc.block[0][1] - 0.5, 3000);
        await input('up', 'w');
        ok('按住 W，她绕过椅子往里走', y, P.pos);
      }
    }
    for (const key of [null, 'aphasia', 'emida']) {
      el.replaceChildren();
      await site({ key }, 1);
      P.sleep();
      const bad = P.sc.spots.filter((q) => {
        const [x, z, a = 0] = q.stand;
        return (
          ['u', 'd', 'l', 'r'].filter((k) => {
            P.enter(P.sc, [x, z, a]);
            P.keys.clear();
            P.keys.held = null;
            const p = [...P.pos];
            P.keys.add(k);
            for (let i = 0; i < 40; i++) P.step(0.033);
            P.keys.clear();
            return dist(p, P.pos) > 0.12;
          }).length < 2
        );
      });
      ok(
        `${P.sc.name} 每样东西跟前都走得开`,
        !bad.length,
        bad.map((q) => q.key),
      );
    }
  },
  async hint() {
    const T = {
        zh: ['按 E 进入', '按 E 查看'],
        ja: ['E キーで入る', 'E キーで見る'],
        en: ['Press E to enter', 'Press E to look'],
      },
      key = () => S.near.querySelector('.key'),
      seen = () =>
        S.near.classList.contains('on') &&
        getComputedStyle(key()).visibility === 'visible' &&
        key().innerText.trim();
    let n = 0;
    for (const k of [null, 'aphasia', 'emida']) {
      el.replaceChildren();
      await site({ key: k }, 1);
      P.sleep();
      const bad = [];
      for (const l of ['zh', 'ja', 'en']) {
        S.lang = l;
        S.draw();
        for (const q of P.sc.spots.filter((q) => q.top)) {
          P.quiet = 0;
          P.enter(P.sc, [q.stand[0], q.stand[1], q.stand[2] || 0]);
          for (let i = 0; i < 40; i++) P.step(0.033);
          await Promise.all(
            [...S.near.querySelectorAll('img')].map((m) => m.decode().catch(() => 0)),
          );
          P.step(0.001);
          const b = S.near.getBoundingClientRect(),
            t = P.near && T[l][P.near.kind === 'door' ? 0 : 1],
            over = [S.back, S.open, S.swap]
              .map((e) => e.getBoundingClientRect())
              .some(
                (r) =>
                  r.width &&
                  b.left < r.right &&
                  b.right > r.left &&
                  b.top < r.bottom &&
                  b.bottom > r.top,
              );
          n++;
          if (
            !t ||
            seen() !== t ||
            over ||
            b.left < 0 ||
            b.top < 0 ||
            b.right > innerWidth ||
            b.bottom > innerHeight
          )
            bad.push([l, q.key, t, seen(), over, b.left, b.top]);
        }
      }
      ok(`${P.sc.name} 每样东西跟前都写着按 E，三种语言，不压别的字`, !bad.length, bad.slice(0, 4));
    }
    ok(`出现 ${n} 次以后还在`, n > 60, n);
    el.replaceChildren();
    await site({}, 3);
    const d = spot('wake-up'),
      near = () => P.enter(P.sc, [0.9, -17.4, -1.2]);
    near();
    ok('走近门就写着', await until(() => seen() === T.zh[0]), S.near.innerText);
    await click(S.open);
    await click([...S.sheet.querySelectorAll('.set button')][1]);
    ok(
      '换成日语，提示马上跟着换',
      key().innerText.trim() === T.ja[0] || S.near.textContent.includes(T.ja[0]),
      S.near.textContent,
    );
    await click([...S.sheet.querySelectorAll('.set button')][0]);
    await click(S.sheet.querySelector('.x'));
    near();
    await input('click', ...at(d));
    ok(
      '点了门、她自己走过去时不写',
      (await until(() => !!P.goal && S.near.classList.contains('going') && !seen(), 1500)) ||
        !!$('.view > .work'),
      [!!P.goal, S.near.className],
    );
    await open();
    await click($('.work .back'));
    await idle();
    ok('从作品回到门口又写着', await until(() => seen() === T.zh[0]), S.near.className);
    await input('press', 'e');
    ok('照着按 E，真的进去', (await open())?.classList.contains('wake-up'));
    await shot('hint');
  },
  async net() {
    const real = window.fetch,
      hit = {},
      t = performance.now();
    window.fetch = (u, o) => {
      const k = String(u).split('/').pop(),
        n = (hit[k] = (hit[k] || 0) + 1);
      return k === 'home.json' && n === 1
        ? new Promise((_, no) => o.signal.addEventListener('abort', () => no(o.signal.reason)))
        : k === 'ciba.json' && n < 3
          ? Promise.reject(new TypeError('断了'))
          : real(u, o);
    };
    await site({});
    window.fetch = real;
    const s = (performance.now() - t) / 1000;
    ok(
      '场景没有回音、角色断了两次，也能自己打开',
      P.sc?.name === 'home' && P.me && hit['home.json'] === 2 && hit['ciba.json'] === 3 && s < 14,
      [hit, s],
    );
    const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
    let miss = 0;
    Object.defineProperty(HTMLImageElement.prototype, 'src', {
      ...src,
      set(v) {
        src.set.call(this, ++miss < 5 ? 'data:image/webp,x' : v);
      },
    });
    const a = photo(url('name')),
      b = await image(url('name')).catch(() => 0);
    ok('图片没下载到，会再试', b.naturalWidth > 0 && (await until(() => a.naturalWidth > 0)), miss);
    Object.defineProperty(HTMLImageElement.prototype, 'src', src);
  },
  async names() {
    for (const k of [null, 'aphasia', 'emida']) {
      el.replaceChildren();
      await site({ key: k }, 1);
      P.sleep();
      S.moved();
      const bad = [];
      for (const l of ['zh', 'en']) {
        S.lang = l;
        S.draw();
        for (const q of P.sc.spots.filter((q) => q.top)) {
          P.quiet = 0;
          P.enter(P.sc, [q.stand[0], q.stand[1], q.stand[2] || 0]);
          for (let i = 0; i < 40; i++) P.step(0.033);
          await Promise.all(
            [...S.near.querySelectorAll('img')].map((m) => m.decode().catch(() => 0)),
          );
          P.step(0.001);
          if (!P.near) {
            bad.push([l, q.key, '没有名字']);
            continue;
          }
          const b = S.near.getBoundingClientRect(),
            y = P.px(P.near.top)[1],
            C = [S.back, S.open, S.swap]
              .map((e) => e.getBoundingClientRect())
              .filter((r) => r.width),
            side = (r) => b.left < r.right + 42 && b.right > r.left - 42,
            over = C.some(
              (r) => b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top,
            );
          if (
            over ||
            b.top < 0 ||
            b.left < 0 ||
            b.right > innerWidth ||
            (b.bottom - y > 9 && !C.some(side))
          )
            bad.push([l, P.near.key, over, Math.round(b.top), Math.round(b.bottom - y)]);
        }
      }
      ok(`${P.sc.name} 的名字不盖住东西，也不压角上的字`, !bad.length, bad.slice(0, 5));
    }
  },
  async link() {
    for (const [key, name] of [
      ['aphasia', 'wood'],
      ['emida', 'room'],
      ['escape-project', 'home'],
    ]) {
      el.replaceChildren();
      await site({ key });
      ok(
        `直接打开 ${key} 的网址，封面收走时已经在里面`,
        P.sc.name === name && S.inside === key && S.cover.classList.contains('gone'),
        [P.sc.name, S.inside],
      );
    }
    await click($('.work .back'));
    await idle();
    P.enter(P.sc, [0.9, -17.4, -1.2]);
    await until(() => P.near);
    await input('press', 'e');
    await until(() => P.busy);
    await wait(150);
    await input('click', 640, 360);
    ok('开门时点一下，加快', P.hurry);
    await open();
    await wait(200);
    await click($('.work .back'));
    await wait(60);
    ok('回来时恢复正常速度', P.busy && !P.hurry);
    await idle();
  },
  async cast() {
    await site({});
    const face = () => (P.me.meta.pause.light ? '蓝' : '绿'),
      settled = () =>
        until(
          () => P.me.u.show.value === 1 && P.sc.g.children.filter((c) => c.clips).length === 1,
          5000,
        ),
      pick = async (i) => {
        await click(S.swap);
        await click(S.sheet.querySelectorAll('.who')[i]);
        await wait(60);
        return settled();
      },
      into = async (i) => {
        await click(S.open);
        await click(S.sheet.querySelectorAll('li button')[i]);
      };
    await click(S.swap);
    const b = [...S.sheet.querySelectorAll('.who')];
    ok(
      '选择框里是两个 EMIDA',
      b.length === 2 &&
        b.every((e) => /EMIDA/.test(e.innerText)) &&
        /绿色/.test(b[0].innerText) &&
        /蓝色/.test(b[1].innerText),
    );
    ok(
      '标着现在是哪个',
      b[0].ariaPressed === 'true' &&
        b[1].ariaPressed === 'false' &&
        document.activeElement === b[0],
    );
    ok('头像都在', await until(() => b.every((e) => e.querySelector('img').naturalWidth > 100)));
    const p = [...P.pos];
    await input('click', 300, 500);
    await wait(300);
    ok('点外面收起来，不走路', S.sheet.hidden && dist(p, P.pos) < 0.01);
    await click(S.swap);
    await input('press', 'Escape');
    ok('Esc 收起来', S.sheet.hidden);
    for (const [l, t] of [
      ['en', 'Switch character'],
      ['ja', 'キャラクター変更'],
      ['zh', '切换角色'],
    ]) {
      S.lang = l;
      S.draw();
      ok('按钮换语言 ' + l, S.swap.textContent === t);
    }
    ok('换成蓝色', (await pick(1)) && face() === '蓝' && P.who === 'emida');
    await shot('cast-blue');
    P.enter(P.sc, [0.9, -17.4, -1.2]);
    await until(() => P.near);
    await input('press', 'e');
    ok(
      '蓝色也会开门',
      (await until(() => P.act?.clip === 'door', 5000)) &&
        (await open())?.classList.contains('wake-up'),
    );
    await wait(300);
    await click($('.work .back'));
    await idle();
    ok('回来还是蓝色', face() === '蓝');
    P.enter(P.sc);
    await wait(200);
    P.use(spot('about'));
    ok('蓝色也会抓书坐下', await until(() => P.reading && $('.book.on'), 15000));
    await shot('cast-read');
    await click(S.back);
    ok('也会站起来', await until(() => !P.busy && !$('.book')));
    await into(0);
    ok('雾林里还是蓝色', (await until(() => P.sc.name === 'wood' && !P.busy)) && face() === '蓝');
    ok('作品场景里没有切换角色', S.bar.hidden);
    await click(S.back);
    await until(() => P.sc.name === 'home' && !P.busy);
    ok('换回绿色', (await pick(0)) && face() === '绿' && P.who === 'ciba');
    await into(1);
    ok(
      'EMIDA 的房间里是蓝色',
      (await until(() => P.sc.name === 'room' && !P.busy)) && face() === '蓝',
    );
    await click(S.back);
    ok('出来又是绿色', (await until(() => P.sc.name === 'home' && !P.busy)) && face() === '绿');
    await input('down', 'w');
    const c = pick(1);
    await wait(500);
    await input('up', 'w');
    ok('走着也能换', (await c) && face() === '蓝');
  },
  async book() {
    await site({}, 6);
    for (const l of ['zh', 'ja', 'en'])
      for (const k of ['about', 'exhibitions']) {
        S.lang = l;
        S.draw();
        P.use(P.sc.spots.find((q) => q.key === k));
        await until(() => P.reading && $('.book.on'), 15000);
        await document.fonts.ready;
        await wait(250);
        const E = [...$('.book').children],
          f = parseFloat(getComputedStyle(E[0]).fontSize);
        ok(
          `书页的字不出书页 ${l} ${k}`,
          E.length === 2 &&
            E.every(
              (e) => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1,
            ),
          E.map((e) => [e.scrollHeight, e.clientHeight, e.scrollWidth, e.clientWidth]),
        );
        ok(`字够大 ${l} ${k} ${f.toFixed(1)}`, f > 9.5, f);
        if (k === 'about') {
          const L = [...$('.book').querySelectorAll('a')],
            [m, g] = L.map((e) => e.getBoundingClientRect()),
            R = E[1].getBoundingClientRect();
          ok(
            `邮箱和 GitHub 都点得到、不挨着 ${l}`,
            L.length === 2 &&
              L[0].href === 'mailto:' + D.mail &&
              !L[0].target &&
              L.every((e) => document.elementFromPoint(...mid(e)) === e) &&
              m.height > 43 &&
              g.y - m.y > 43 &&
              m.right < R.right - 8 &&
              g.bottom <= R.bottom,
            [m, g, R].map((r) => [r.x, r.y, r.width, r.height].map(Math.round)),
          );
        }
        await shot(`book-${l}-${k}-${innerWidth}`);
        P.reading();
        await until(() => !P.busy);
      }
  },
  async idle() {
    await site({}, 6);
    await until(() => P.plate);
    await wait(200);
    const nap = (ms = 5000) => {
        P.quiet = Math.max(P.quiet, 56);
        return until(() => P.nap && P.act?.clip === 'pause', ms);
      },
      lit = () => P.me.u.lamp.value.w,
      clear = () => P.plate.material.uniforms.clear.value,
      c = P.cam.position.clone(),
      t0 = P.clock,
      off = () => {
        const q = P.cam.position;
        return Math.abs(
          Math.atan2(
            Math.sin(Math.atan2(q.x - P.pos[0], q.z - P.pos[1]) - P.yaw),
            Math.cos(Math.atan2(q.x - P.pos[0], q.z - P.pos[1]) - P.yaw),
          ),
        );
      };
    ok('没人动，她掏出书', await until(() => P.nap && P.act?.clip === 'pause', 25000));
    ok('等满一分钟才掏', P.clock - t0 > 57 && P.clock - t0 < 63, P.clock - t0);
    ok(
      '镜头凑近',
      await until(
        () => Math.hypot(P.cam.position.x - P.pos[0], P.cam.position.z - P.pos[1]) < 2.5,
        2000,
      ),
    );
    ok('名字先让开', await until(() => clear() < 0.02, 1500));
    ok('垂着眼看书', await until(() => P.me.u.mood.value.x === 1, 1500));
    await input('move', 500, 300);
    await wait(80);
    ok('动鼠标不打断', P.nap);
    await shot('idle-green');
    ok('看完自己收起来', await until(() => !P.nap && !P.act, 5000));
    ok(
      '镜头回到原处',
      await until(() => P.cam.position.distanceTo(c) < 0.06, 3000),
      P.cam.position.distanceTo(c),
    );
    ok('名字又回来', await until(() => clear() > 0.95, 2000));
    ok('收起来以后重新数一分钟', !P.nap && P.quiet < 50, P.quiet);
    for (const [n, f] of [
      ['按键', () => input('press', 'w')],
      ['点击', () => input('click', 760, 560)],
      ['滚轮', () => input('wheel', 640, 400, 100)],
    ]) {
      const a = await nap();
      await f();
      ok(n + '马上打断', a && (await until(() => !P.nap && P.act?.clip !== 'pause', 250)));
      await until(() => !P.path.length && !P.act && P.w < 0.05);
    }
    P.enter(P.sc, [0.4, -6.2, 3.1]);
    ok('背对着人时先转过来', (await nap()) && (await until(() => off() < 1, 2000)), off());
    await input('press', 'w');
    await click(S.swap);
    await wait(2600);
    ok('选择框开着时不做', !P.nap);
    await click(S.sheet.querySelectorAll('.who')[1]);
    await until(() => P.who === 'emida');
    ok('蓝色掏出手机', (await nap()) && !!P.me.meta.pause.light);
    ok('手机的光照在脸上', await until(() => lit() > 0.5, 2000), lit());
    const pg = new Set();
    await until(() => {
      pg.add(P.me.u.mood.value.y);
      return pg.size > 2;
    }, 4000);
    ok('屏幕上的字在变', pg.size > 2, [...pg]);
    await until(() => !P.nap);
    ok('收起来光就灭了', await until(() => lit() < 0.02, 2000), lit());
    await click(S.open);
    await click(S.sheet.querySelectorAll('li button')[1]);
    await until(() => P.sc.name === 'room' && !P.busy);
    ok('在房间里也掏手机', (await nap()) && (await until(() => lit() > 0.5, 2000)));
    await shot('idle-blue');
    ok('这时不出现名字牌', !S.near.classList.contains('on'));
    await input('press', 'e');
    await wait(300);
    ok('按 E 先收起来，再打开跟前的东西', !P.nap);
    const L = P.sc.spots[0];
    await until(() => (!P.busy && !P.nap && !$('.view > .work')) || $('.view > .work'), 3000);
    if ($('.view > .work')) {
      await open();
      await click($('.work .back'));
      await idle();
    }
    P.enter(P.sc, [...L.stand, -1.5]);
    await until(() => P.near === L);
    const e = P.cam.position.clone();
    ok(
      '站在海报前就原地看手机',
      (await nap()) && P.cam.position.distanceTo(e) < 0.3,
      P.cam.position.distanceTo(e),
    );
  },
  async room() {
    await site({});
    await click(S.open);
    await until(() => !S.sheet.hidden);
    await click(S.sheet.querySelectorAll('li button')[1]);
    ok('02 先进橘色房间', await until(() => P.sc.name === 'room' && !P.busy));
    ok('房间里是蓝色的 EMIDA', P.sc.who === 'emida' && P.me === P.sc.me);
    ok('房间里有返回', !S.back.hidden && S.bar.hidden);
    await wait(300);
    await shot('room');
    await input('down', 'a');
    await wait(1500);
    await input('up', 'a');
    ok('只按 A 也不会卡在矮桌边', P.pos[0] < -0.9, P.pos);
    P.enter(P.sc);
    await wait(300);
    const L = P.sc.spots;
    ok(
      '四样东西一直清楚、描着边',
      L.length === 4 &&
        L.filter((q) => q.frame).every((q) => q.frame.material.uniforms.show.value === 1),
    );
    // 用户反馈过走不近海报：键盘和点击各走一遍
    const [cover] = L,
      near = (q) => dist(P.pos, q.stand);
    for (const k of ['a', 'w']) await input('down', k);
    await until(() => P.near === cover && near(cover) < 0.6, 6000);
    for (const k of ['a', 'w']) await input('up', k);
    ok('按 W 和 A 能走到海报前', P.near === cover, [P.pos, P.near?.key]);
    ok(
      '海报上方出名字',
      await until(() => S.near.classList.contains('on') && /EMIDA/.test(S.near.innerText)),
    );
    await input('press', 'e');
    let w = await open();
    ok('按 E 看海报', w?.classList.contains('way-board') && /EMIDA/.test(w.innerText));
    await wait(500);
    const pic = w.querySelector('.pc').getBoundingClientRect();
    ok(
      '海报整张在画面左边',
      pic.x > 0 && pic.right < innerWidth * 0.5 && pic.y >= 0 && pic.bottom <= innerHeight,
      pic,
    );
    const tf = w.querySelector('.pc').style.transform;
    await input('move', 1200, 60);
    await wait(600);
    ok('海报跟着鼠标歪', w.querySelector('.pc').style.transform !== tf);
    await shot('room-cover');
    await click(w.querySelector('.back'));
    ok('返回到房间', (await idle()) && P.sc.name === 'room');
    ok('还站在海报前', near(cover) < 0.2);
    for (const [i, q] of L.entries()) {
      P.enter(P.sc);
      await wait(150);
      const p = at(q);
      await input('click', ...p);
      ok('点得到 ' + q.key, await until(() => P.busy, 9000));
      w = await open();
      ok('走到跟前才打开 ' + q.key, near(q) < 0.1 && w?.classList.contains('way-board'), [
        P.pos,
        q.stand,
      ]);
      await wait(400);
      const sc = w.querySelector('.scroll'),
        n = Math.round((sc.scrollHeight - sc.clientHeight) / (sc.clientHeight * 0.62));
      if (!i) {
        ok('海报页只有一屏', n === 0, n);
        await click(w.querySelector('.back'));
        await idle();
        continue;
      }
      const lens = w.querySelector('.lens'),
        say = w.querySelector('.say'),
        names = new Set(),
        tf = new Set();
      for (let k = 0; k <= n; k++) {
        sc.scrollTop = k * sc.clientHeight * 0.62;
        await wait(450);
        names.add(lens.innerText);
        tf.add(lens.firstChild.style.transform);
      }
      ok('往下滚一处处细看 ' + q.key, names.size === n + 1 && tf.size === n + 1, [n, [...names]]);
      ok('玩家和角色换了位置 ' + q.key, say.classList.contains('swap'));
      const b = say.getBoundingClientRect(),
        l = lens.getBoundingClientRect();
      ok(
        '放大镜和字都在画面里 ' + q.key,
        l.right < innerWidth &&
          b.right <= innerWidth &&
          b.x >= l.x - 2 &&
          b.y > l.bottom - 1 &&
          b.bottom < innerHeight,
        [l, b],
      );
      const e = w.querySelector('.pc').getBoundingClientRect();
      await input('move', e.x + e.width * 0.5, e.y + e.height * 0.5);
      await wait(400);
      const c = w.querySelector('.eye').getBoundingClientRect();
      ok('鼠标指哪放大哪 ' + q.key, Math.abs(c.x + c.width / 2 - e.x - e.width / 2) < 12, [c, e]);
      await shot('room-' + i);
      const a = mid(lens);
      await input('drag', ...a, a[0] - 60, a[1] + 40);
      ok('放大镜拖得动 ' + q.key, dist(mid(lens), a) > 40);
      await click(w.querySelector('.back'));
      ok('返回到房间 ' + q.key, (await idle()) && P.sc.name === 'room');
    }
    await click(S.back);
    ok(
      '返回到 02 门口',
      (await until(() => P.sc.name === 'home' && !P.busy)) &&
        dist(P.pos, spot('emida').stand) < 0.3,
      P.pos,
    );
  },
  async wood(half) {
    await site({});
    await click(S.open);
    await until(() => !S.sheet.hidden);
    await click(S.sheet.querySelectorAll('li button')[0]);
    ok('01 先进雾林', await until(() => P.sc.name === 'wood' && !P.busy));
    const says = () => [...el.querySelectorAll('.tale .on')],
      L = P.sc.spots.filter((q) => q.kind === 'pic');
    ok('十八件素材都在', L.length === 18, L.length);
    if (half === 1) {
      ok(
        '先出大标题',
        (await until(() => says().length === 1)) && /语言/.test(says()[0].innerText),
      );
      const black = () => el.querySelectorAll('.tale .on .k.x').length;
      ok('一开始没有词被涂黑', !black(), black());
      const texts = new Set();
      let most = 0;
      for (let z = 0.6; z > -17.4; z -= 0.6) {
        P.enter(P.sc, [0.1, z, 3.14]);
        await wait(60);
        const t = says();
        if (t.length > 1) ok('同时只有一段字', 0, z);
        t.forEach((e) => texts.add(e.innerText.slice(0, 8)));
        most = Math.max(most, black());
      }
      ok('一路五段字', texts.size === 5, [...texts]);
      ok('走过的词被涂黑', most > 1, most);
      P.enter(P.sc, [0.1, -1.1, 3.14]);
      await wait(200);
      ok(
        '走回来，字又回来',
        says()[0]?.querySelectorAll('.k.x').length > 0 &&
          (P.enter(P.sc, [0.1, 0.9, 3.14]), await wait(200), !black()),
      );
      await shot('wood');
      const q = L.find((q) => q.key.includes('portrait'));
      P.enter(P.sc, [q.stand[0] + 0.5, q.stand[1] + 1.4, 3.14]);
      await wait(300);
      const r = P.quad(q),
        c = [(r[0][0] + r[2][0]) / 2, (r[0][1] + r[2][1]) / 2],
        pos = [...P.pos];
      let far = 0;
      const watch = setInterval(() => {
        far = Math.max(far, Math.abs(q.sw));
      }, 16);
      await input('drag', ...c, c[0] + 70, c[1] + 10);
      await wait(200);
      clearInterval(watch);
      ok('挂着的画能拖着晃', far > 0.03, far);
      ok('拖画时她不走', dist(pos, P.pos) < 0.01 && !P.busy);
      ok(
        '松手后慢慢停下',
        await until(() => Math.abs(q.sw) < 0.012 && Math.abs(q.sv) < 0.05, 9000),
        q.sw,
      );
      await input('click', ...c);
      ok('点一下走过去看', (await until(() => P.reading, 9000)) && P.look === q);
      ok(
        '写着这件是什么',
        S.look.classList.contains('on') && S.look.innerText.includes(D.pieces[q.key].cap.zh),
      );
      const k = L.indexOf(q);
      await input('press', 'd');
      ok('按 D 看下一件', await until(() => P.reading && P.look === L[k + 1], 9000), P.look?.key);
      await click(S.look.querySelector('button'));
      ok('点箭头看上一件', await until(() => P.reading && P.look === q, 9000));
      await input('press', 'w');
      ok('按 W 就走开', (await until(() => !P.busy, 5000)) && !S.look.classList.contains('on'));
      P.use(q);
      await until(() => P.reading);
      await click(S.back);
      ok('返回也是走开', (await until(() => !P.busy)) && P.sc.name === 'wood');
      const link = [...el.querySelectorAll('.tale .e')].find((e) => L.some((q) => q.key === e.key));
      ok('段落里的词连着素材', !!link);
      link.click();
      ok('点词，她走去看那件', await until(() => P.reading && P.look.key === link.key, 16000), [
        link.key,
        P.look?.key,
      ]);
      await input('press', 'Escape');
      await until(() => !P.busy);
      const d = P.sc.spots.find((s) => s.kind === 'door');
      P.use(d);
      ok('雾林尽头的门通到 02', await until(() => P.sc.name === 'room' && !P.busy, 20000));
      await click(S.back);
      ok(
        '再返回到 02 门口',
        (await until(() => P.sc.name === 'home' && !P.busy)) &&
          dist(P.pos, spot('emida').stand) < 0.3,
        P.pos,
      );
      return;
    }
    for (const q of half === 0 ? L.slice(0, 9) : L.slice(9)) {
      P.enter(P.sc);
      P.use(q);
      const got = await until(() => P.reading && P.look === q, 20000);
      await wait(420);
      const r = P.quad(q),
        X = r.map((p) => p[0]),
        Y = r.map((p) => p[1]);
      ok(
        '走得到，变清楚，整件在画面里 ' + q.key,
        got &&
          dist(P.pos, q.stand) < 0.1 &&
          q.m.material.uniforms.clear.value > 0.95 &&
          Math.min(...X) > 0 &&
          Math.max(...X) < P.W &&
          Math.min(...Y) > 0 &&
          Math.max(...Y) < P.H - 50,
        [P.pos, q.stand, X, Y],
      );
      if (got) {
        const k = seen(P, q);
        ok('没被草和别的东西挡住 ' + q.key, k > 0.97, k);
        P.reading();
        await until(() => !P.busy);
      }
    }
  },
  async menu() {
    await site({});
    await click(S.open);
    ok('打开作品列表', !S.sheet.hidden && S.sheet.querySelectorAll('li').length === 5);
    const t = {};
    for (const [i, l] of ['zh', 'ja', 'en'].entries()) {
      await click(S.sheet.querySelectorAll('.set button')[i]);
      t[l] = [S.open.textContent, S.sheet.innerText, S.root.lang].join('|');
    }
    ok(
      '三种语言都换',
      new Set(Object.values(t)).size === 3 &&
        t.en.includes('Works') &&
        t.ja.includes('作品一覧') &&
        t.zh.includes('作品列表'),
      t,
    );
    await click(S.sheet.querySelectorAll('.set button')[3]);
    ok('声音能开', sound.on && S.sheet.innerText.includes('Sound: on'));
    await click(S.sheet.querySelectorAll('.set button')[3]);
    ok('声音能关', !sound.on);
    await shot('menu');
    await input('press', 'Escape');
    ok('Esc 关上', S.sheet.hidden);
    for (const i of [2, 3, 4]) {
      await click(S.open);
      await click(S.sheet.querySelectorAll('li button')[i]);
      const w = await open();
      ok('列表打开 ' + KEYS[i], w?.classList.contains(KEYS[i]));
      ok('作品页是英文', w?.lang === 'en', w?.lang);
      await wait(200);
      await input('press', 'Escape');
      ok('Esc 返回', await idle());
    }
    await click(S.open);
    await click(S.sheet.querySelectorAll('li button')[1]);
    await until(() => P.sc.name === 'room' && !P.busy);
    ok('进了作品场景只有返回', S.bar.hidden && !S.back.hidden);
    await click(S.back);
    await until(() => P.sc.name === 'home' && !P.busy);
    await click(S.open);
    await click(S.sheet.querySelectorAll('p:not(.set) button')[1]);
    ok(
      '从列表点开橙色那本书',
      (await until(() => P.reading && $('.book.on'), 20000)) &&
        /Exhibitions/.test($('.book').innerText),
      [P.sc.name, P.busy],
    );
    await click(S.back);
    ok('合上', await until(() => !P.busy));
    S.lang = 'zh';
    S.draw();
  },
  /** arg：看法/第几件 */
  async pages(arg) {
    const [m, list] = arg.split('/');
    for (const key of list.split(',').map((i) => KEYS[i])) {
      errs.length = 0;
      const T = m + ' ' + key + ' ',
        B = new Doors(el, {
          url,
          key,
          lang: {
            aphasia: 'zh',
            emida: 'ja',
            'wake-up': 'en',
            'escape-project': 'zh',
            coursework: 'ja',
          }[key],
        }),
        p = B.page,
        sc = p.scroller;
      await until(() => p.all.some((e) => e.dots));
      await wait(150);
      const n = p.way.n,
        max = sc.scrollHeight - sc.clientHeight,
        sig = () =>
          [...p.el.querySelectorAll('.say, .line, .run, .text, .title, .count')]
            .filter((e) => {
              const b = e.closest('.say, .intro') || e;
              return b.style.visibility !== 'hidden' && getComputedStyle(e).visibility !== 'hidden';
            })
            .map(
              (e) =>
                e.className +
                (e.style.translate ? Math.round(parseFloat(e.style.translate) / 3) : '') +
                [...e.querySelectorAll('.k, .c, [hi], .swap')]
                  .map(
                    (k) =>
                      k.className +
                      (k.style.opacity ? (+k.style.opacity).toFixed(1) : '') +
                      (k.hasAttribute('hi') ? '!' : ''),
                  )
                  .join(),
            )
            .join('#');
      const steps = Math.min(24, Math.ceil(n * 1.5)),
        go = async (f, f2 = 0.02) => {
          sc.scrollTop = max * f;
          await until(() => Math.abs(p.s - sc.scrollTop / p.px) < f2, 1500);
        },
        seen = new Set(),
        sigs = new Set();
      let empty = 0;
      for (let i = 0; i <= steps; i++) {
        await go(i / steps);
        p.all.forEach((e) => e.seen && seen.add(e.key));
        sigs.add(sig());
        if (
          ![...p.stage.children].some(
            (e) => e.style.visibility !== 'hidden' && e.getBoundingClientRect().width > 8,
          )
        )
          empty++;
      }
      sc.scrollTop = max * 0.25;
      const y = sc.scrollTop;
      document.fonts.dispatchEvent(new Event('loadingdone'));
      ok(T + '字体到了不打断滚动', sc.scrollTop === y, [y, sc.scrollTop]);
      await go(p.way.loop ? 0.5 : 1, 0.01);
      ok(T + '滚到底没有空屏', !empty, empty);
      ok(T + '字随滚动变', sigs.size > 3, sigs.size);
      await until(() => Math.abs(p.s - sc.scrollTop / p.px) < 0.02, 6000);
      const d = p.el.querySelector('.door'),
        r = d?.getBoundingClientRect();
      ok(
        T + '尽头有门',
        r &&
          getComputedStyle(d).visibility !== 'hidden' &&
          r.width > 30 &&
          r.x >= 0 &&
          r.right <= innerWidth &&
          r.y >= 0 &&
          r.bottom <= innerHeight,
        [r, p.s, n],
      );
      const want = D.works[key].pieces,
        miss = want.filter((k) => !seen.has(k));
      ok(T + '素材都露过面', !miss.length, miss);
      let e = null,
        spot = [0.5, 0.5];
      const at = (e, [i, j]) => {
        const r = e.getBoundingClientRect();
        return [r.x + r.width * i, r.y + r.height * j];
      };
      for (const f of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7]) {
        await go(f);
        await wait(350);
        for (const q of [
          [0.5, 0.5],
          [0.5, 0.25],
          [0.3, 0.35],
          [0.7, 0.35],
        ]) {
          e = p.all.find((e) => {
            if (!e.classList.contains('on')) return 0;
            const [x, y] = at(e, q);
            return (
              x > 60 &&
              x < innerWidth - 60 &&
              y > 100 &&
              y < innerHeight - 60 &&
              document.elementFromPoint(x, y)?.closest('.pc') === e
            );
          });
          if (e) {
            spot = q;
            break;
          }
        }
        if (e) break;
      }
      if (!e) ok(T + '找到能拖的图', 0);
      else {
        const a = mid(e);
        {
          const h = at(e, spot);
          await input('drag', ...h, h[0] + 90, h[1] + 60);
        }
        await wait(400);
        ok(T + '拖得动', e.classList.contains('loose') && dist(mid(e), a) > 40, [a, mid(e)]);
        await click(e.querySelector('.x'));
        ok(
          T + '× 放回去',
          await until(() => !e.classList.contains('loose') && dist(mid(e), a) < 12, 2500),
          [a, mid(e)],
        );
        await wait(200);
        await input('click', ...at(e, spot));
        ok(T + '点一下放大', await until(() => p.top, 1500));
        await wait(500);
        const b = e.getBoundingClientRect();
        ok(
          T + '放大后整件在画面里',
          b.x >= 0 && b.right <= innerWidth && b.y >= 0 && b.bottom <= innerHeight - 20,
          b,
        );
        await input('press', 'Escape');
        ok(T + 'Esc 缩回', await until(() => !p.top, 1500));
        await wait(500);
      }
      await go(0.35, 0.0007);
      const s1 = sig();
      await go(0.75);
      await go(0.35, 0.0007);
      if (key !== 'wake-up') ok(T + '往回滚字会还原', sig() === s1);
      if (m === 'win')
        for (const id of ['cw-ae-pr-01', 'cw-blender-10']) {
          const q = p.all.find((e) => e.key === id);
          for (let s = 0; s <= n; s++) {
            sc.scrollTop = s * p.px;
            await until(() => Math.abs(p.s - s) < 0.02, 2500);
            if (q.seen) break;
          }
          await wait(300);
          q.focus();
          await input('press', 'Enter');
          const v = await until(() => q.querySelector('video'), 2500);
          ok(T + '键盘打开影片 ' + id, !!v);
          ok(
            T + '影片在放 ' + id,
            await until(() => v?.currentTime > 0.15, 6000),
            v && [v.error?.message, v.readyState],
          );
          ok(T + '影片能暂停、有进度条 ' + id, v?.controls);
          await click(q.querySelector('.x'));
          ok(T + '× 关掉影片 ' + id, await until(() => !q.querySelector('video') && !p.top, 1500));
          await wait(450);
        }
      if (m !== 'words') {
        await go(m === 'run' ? 0.125 : 0.4, 0.004);
        await wait(500);
        const b = [...p.el.querySelectorAll('.e')].find((b) => {
          const r = b.getBoundingClientRect();
          return (
            r.width &&
            getComputedStyle(b).visibility !== 'hidden' &&
            r.x >= 0 &&
            r.right < innerWidth &&
            r.y > 0 &&
            r.bottom < innerHeight &&
            b.contains(document.elementFromPoint(...mid(b)))
          );
        });
        await click(b);
        ok(T + '点带线的词，那张图放大 ' + b.key, await until(() => p.top?.key === b.key, 1500));
        await wait(600);
        const r = p.top.getBoundingClientRect(),
          cp = p.top.style.clipPath;
        ok(
          T + '放大的是整张',
          r.x >= 0 && r.right <= innerWidth && r.y >= 0 && r.bottom <= innerHeight && !cp,
          [r, cp],
        );
        await shot('word-' + m);
        await input('press', 'Escape');
        await until(() => !p.top);
        await wait(500);
      }
      if (m === 'words') {
        await go(0);
        await wait(400);
        const b = [...p.el.querySelectorAll('.e')].at(-1),
          s0 = p.s;
        b.click();
        ok(
          T + '点带线的词，滚到那张图 ' + b.key,
          await until(
            () => p.s > s0 + 1 && p.all.some((e) => e.seen && e.key === b.key.split(',')[0]),
            6000,
          ),
          [b.key, p.s],
        );
      }
      if (m === 'run') {
        p.to(0);
        await wait(1500);
        const a = p.el.querySelector('.arrow');
        for (const k of [1, 2, 3, 4]) {
          await click(a);
          ok(
            T + '箭头带到下一间 ' + k,
            await until(
              () => Math.abs(p.s - Math.round(p.s)) < 0.01 && Math.round(p.s) % 4 === k % 4,
              4000,
            ),
            p.s,
          );
          await wait(200);
          const r = a.getBoundingClientRect();
          ok(
            T + '箭头整个在画面里 ' + k,
            r.x >= 0 && r.right <= innerWidth && r.y >= 0 && r.bottom <= innerHeight,
            r,
          );
        }
        const s0 = sc.scrollTop;
        for (let i = 0; i < 14; i++) {
          await input('wheel', 640, 400, 700);
          await wait(90);
        }
        ok(T + '能一直绕下去', p.s < 9 && sc.scrollTop < max, [p.s, s0]);
      }
      const next = D.works[key].next;
      await go(p.way.loop ? 0.5 : 1);
      await wait(500);
      await click(p.el.querySelector('.door'));
      ok(
        T + '门通到 ' + next,
        await until(() => B.key === next && el.querySelectorAll('.work').length === 1, 5000),
        [B.key, el.querySelectorAll('.work').length],
      );
      await click(B.page.el.querySelector('.back'));
      ok(
        T + '返回看到五扇门',
        await until(() => !B.page && el.querySelectorAll('.doors .door').length === 5, 4000),
      );
      if (errs.length) ok(T + '没有报错', 0, errs.slice(0, 2));
      B.page?.el.remove();
    }
  },
  /** 三种语言、五件作品，每一步的字都不出画面、不压住返回。arg：语言/第几组 */
  async fit(arg) {
    const [lang, set] = arg.split('/');
    for (const [key] of [
      [['wake-up'], ['coursework']],
      [['escape-project']],
      [['aphasia']],
      [['emida']],
    ][set]) {
      const B = new Doors(el, { url, key, lang }),
        p = B.page,
        sc = p.scroller,
        bad = [];
      await until(() => document.fonts.status === 'loaded');
      await wait(500);
      const n = p.way.loop || p.way.n;
      for (let s = 0; s <= n + 0.01; s += 0.5) {
        sc.scrollTop = s * p.px;
        await until(() => Math.abs(p.s - sc.scrollTop / p.px) < 0.004, 1500);
        const back = p.back.getBoundingClientRect(),
          t = p.back.firstChild,
          rg = document.createRange();
        rg.selectNodeContents(t);
        const bk = rg.getBoundingClientRect(),
          whole = Math.abs(s - Math.round(s)) < 0.01;
        for (const e of p.el.querySelectorAll('.say, .line, .title, .count, .meta, .nm, .credit')) {
          if (
            e.closest('.band') ||
            getComputedStyle(e).visibility === 'hidden' ||
            +getComputedStyle(e.parentNode).opacity < 0.5 ||
            +getComputedStyle(e).opacity < 0.5
          )
            continue;
          rg.selectNodeContents(e);
          const r = (
            e.querySelector('img') || (/title|count/.test(e.className) ? e : rg)
          ).getBoundingClientRect();
          if (r.width < 2 || r.bottom < 0 || r.y > innerHeight) continue;
          const out = r.x < -1 || r.right > innerWidth + 1;
          if (out && (whole || p.way.n < 0))
            bad.push(['出边', s, e.className, r.x | 0, r.right | 0]);
          if (
            whole &&
            !e.closest('.end') &&
            key !== 'aphasia' &&
            key !== 'emida' &&
            r.x < bk.right &&
            r.right > bk.x &&
            r.y < bk.bottom - 3 &&
            r.bottom > bk.y
          )
            bad.push(['压住返回', s, e.className]);
          if (
            whole &&
            r.bottom > innerHeight + 2 &&
            r.y < innerHeight &&
            !['aphasia', 'emida'].includes(key)
          )
            bad.push(['下边切掉', s, e.className, r.bottom | 0]);
        }
        if (whole) {
          const L = [...p.el.querySelectorAll('.say, .line, .title, .count, .end')]
            .filter(
              (e) =>
                !e.closest('.band') &&
                getComputedStyle(e).visibility !== 'hidden' &&
                +getComputedStyle(e).opacity > 0.5 &&
                +getComputedStyle(e.parentNode).opacity > 0.5,
            )
            .map((e) => {
              rg.selectNodeContents(e);
              return [
                e.className,
                (/title|count/.test(e.className) ? e : rg).getBoundingClientRect(),
              ];
            })
            .filter((q) => q[1].width > 2 && q[1].y < innerHeight && q[1].bottom > 0);
          for (const [i, a] of L.entries())
            for (const b of L.slice(i + 1))
              if (
                a[1].x < b[1].right - 4 &&
                b[1].x < a[1].right - 4 &&
                a[1].y < b[1].bottom - 6 &&
                b[1].y < a[1].bottom - 6 &&
                !['aphasia', 'emida'].includes(key)
              )
                bad.push(['字压字', s, a[0], b[0]]);
        }
      }
      ok(`${lang} ${innerWidth} ${key} 字都摆得下`, !bad.length, bad.slice(0, 6));
      for (const [i, s] of [0, 1, n].entries()) {
        sc.scrollTop = s * p.px;
        await wait(500);
        await shot(`fit-${lang}-${innerWidth}-${key}-${i}`);
      }
      p.el.remove();
    }
  },
  async touch() {
    await site({});
    ok('手机提示是点', S.tip.textContent === '点击地面或点击物品');
    let p = [...P.pos];
    await input('tap', 500, 300);
    ok('点地面走', await until(() => dist(p, P.pos) > 0.4));
    await until(() => !P.path.length);
    P.enter(P.sc, [1.5, -16.6, 3.14]);
    await wait(400);
    ok('手机上不出现 E', (S.near.textContent, !S.near.querySelector('kbd')));
    await input('tap', ...at(spot('escape-project')));
    const w = await open();
    ok('点门，走过去再进作品页', w?.classList.contains('escape-project'));
    await wait(500);
    const sc = w.querySelector('.scroll');
    await input('swipe', 420, 320, 420, 60);
    await wait(500);
    ok('手指往上滑会滚动', sc.scrollTop > 100, sc.scrollTop);
    const pg = w.page || null;
    await shot('touch');
    let e;
    for (let i = 1; i < 8 && !e; i++) {
      sc.scrollTop = sc.clientHeight * i * 0.5;
      await wait(600);
      e = [...w.querySelectorAll('.pc.on')].find((e) => {
        const [x, y] = mid(e);
        return (
          x > 60 &&
          x < innerWidth - 60 &&
          y > 60 &&
          y < innerHeight - 40 &&
          document.elementFromPoint(x, y)?.closest('.pc') === e
        );
      });
    }
    await input('tap', ...mid(e));
    ok('点图放大', await until(() => w.querySelector('.dim') || w.classList.contains('dim'), 1500));
    await wait(300);
    await input('tap', ...mid(e));
    ok(
      '再点缩回',
      await until(() => !(w.querySelector('.dim') || w.classList.contains('dim')), 1500),
    );
    await wait(300);
    await input('tap', ...mid(w.querySelector('.back')));
    ok('返回', await idle());
    const b = spot('about'),
      b2 = spot('exhibitions');
    P.enter(P.sc);
    await wait(300);
    {
      const [u, v] = [at(b), at(b2)],
        d = dist(u, v),
        to = (p, q, k) => [p[0] + ((q[0] - p[0]) / d) * k, p[1] + ((q[1] - p[1]) / d) * k];
      ok('手机上两本书隔着一根手指以上', d > 88, d);
      ok(
        '点偏 20 像素也不会点到另一本',
        [0, 10, 20].every((k) => P.pick(...to(u, v, k)) === b && P.pick(...to(v, u, k)) === b2),
        [0, 10, 20].map((k) => [P.pick(...to(u, v, k))?.key, P.pick(...to(v, u, k))?.key]),
      );
    }
    await click(S.open);
    {
      const [x, y] = [...S.sheet.querySelectorAll('p:not(.set) button')].map((e) =>
        e.getBoundingClientRect(),
      );
      ok(
        '列表里两本书分在两栏',
        y.left - x.right > 12 &&
          x.height >= 40 &&
          x.width > 100 &&
          Math.abs(y.left - S.sheet.querySelectorAll('li')[3].getBoundingClientRect().left) < 3,
        [x.toJSON(), y.toJSON()],
      );
    }
    await click(S.sheet.querySelector('.x'));
    await input('tap', ...at(b));
    ok('点书坐下看', await until(() => P.reading && $('.book.on'), 15000));
    await shot('touch-book');
    await input('tap', 420, 200);
    ok('再点合上', await until(() => !P.busy));
    await site({ key: 'coursework' });
    const c = await open(),
      l = c.querySelector('.scroll'),
      W = [...c.querySelectorAll('.pc.win')];
    await wait(1200);
    for (let i = 0; i < 3; i++) {
      const t = l.scrollTop,
        q = W.find((q) => {
          const [x, y] = mid(q);
          return (
            x > 60 &&
            x < innerWidth - 60 &&
            y > 120 &&
            y < innerHeight - 60 &&
            document.elementFromPoint(x, y)?.closest('.pc') === q
          );
        }),
        [x, y] = mid(q);
      await input('swipe', x, y, x, y - 110);
      await wait(700);
      ok(
        '按着窗口的画面往上滑，页面滚动，窗口留在原位 ' + q.key,
        l.scrollTop > t + 60 && !W.some((q) => q.matches('.loose')),
        [l.scrollTop - t, W.filter((q) => q.matches('.loose')).map((q) => q.key + q.o)],
      );
    }
  },
  async portrait() {
    await site({});
    ok('请把手机横过来', S.turn.innerText.includes('请把手机横过来'));
    await input('tap', ...mid(S.turn.querySelector('button')));
    ok('竖屏能看作品列表', await until(() => S.turn.querySelectorAll('.door').length === 5));
    await wait(400);
    for (const i of [0, 1, 2, 3, 4]) {
      const d = S.turn.querySelectorAll('.doors .door')[i];
      d.scrollIntoView();
      await wait(150);
      await input('tap', ...mid(d));
      const w = await until(() => S.turn.querySelector('.work'));
      await wait(1100);
      ok('竖屏打开 ' + KEYS[i], w?.classList.contains(KEYS[i]));
      const sc = w.querySelector('.scroll');
      for (let k = 0; k <= 12; k++) {
        sc.scrollTop = (sc.scrollHeight * k) / 12;
        await wait(90);
      }
      await wait(700);
      const r = w.querySelector('.door').getBoundingClientRect();
      ok(
        '竖屏尽头有门 ' + KEYS[i],
        r.x >= 0 && r.right < innerWidth && r.y > 0 && r.bottom < innerHeight,
        r,
      );
      await shot('portrait-' + i);
      await input('tap', ...mid(w.querySelector('.back')));
      ok('竖屏返回 ' + KEYS[i], await until(() => !S.turn.querySelector('.work'), 3000));
    }
  },
  async turn() {
    const size = async (w, h) => {
        await input('size', w, h);
        await wait(500);
      },
      asks = () => !!S.turn.querySelector('.phone'),
      work = () => until(() => $('.view > .work'));
    await site({});
    for (const k of ['wake-up', 'escape-project', 'coursework']) {
      S.visit(k);
      const w = await open();
      await size(402, 700);
      ok('看着作品竖过来，接着看 ' + k, !asks() && w.clientWidth === 402 && !S.view.inert);
      w.querySelector('.scroll').scrollTop = 700;
      await wait(900);
      await shot('turn-' + k);
      await size(874, 338);
      ok('横回来还在 ' + k, !asks() && w.isConnected && w.clientWidth === 874);
      await click(w.querySelector('.back'));
      await idle();
    }
    S.visit('emida');
    await until(() => P.sc.name === 'room' && !P.busy);
    await size(402, 700);
    ok('房间里竖过来，请人横过来', asks() && S.view.inert);
    await size(874, 338);
    ok('横过来接着走', !asks() && !S.view.inert && P.sc.name === 'room');
    P.use(spot('emida-cover'));
    await work();
    await wait(1500);
    await size(402, 700);
    ok('海报页竖过来，请人横过来', asks());
    await size(874, 338);
    ok('横过来海报还在', !asks() && $('.view > .work.way-board'));
    await shot('turn-poster');
    await click($('.view > .work > .back'));
    await until(() => !P.busy);
    await size(402, 700);
    await site({ key: 'wake-up' });
    await work();
    await wait(1500);
    ok('竖着点开作品网址，直接看到作品', !asks() && $('.view > .work').clientWidth === 402);
    await shot('turn-link');
    await click($('.view > .work > .back'));
    ok('返回以后才请人横过来', await until(asks));
    await site({ key: 'emida' });
    ok(
      '竖着点开 EMIDA 的网址，先请人横过来',
      (await until(() => P.sc.name === 'room' && !P.busy)) && asks(),
    );
  },
  async calm() {
    ok('系统设了减少动态', matchMedia('(prefers-reduced-motion: reduce)').matches);
    await site({});
    await wait(300);
    P.use(spot('wake-up') || P.sc.spots[2]);
    ok('照样能进作品页', await open());
    const sc = $('.work .scroll');
    for (let i = 0; i < 8; i++) {
      sc.scrollTop += 500;
      await wait(100);
    }
    await click($('.work .back'));
    ok('照样能返回', await idle());
    P.quiet = 9.8;
    await wait(600);
    ok('不做待机动作', !P.nap);
  },
  async still() {
    const raf = requestAnimationFrame;
    window.requestAnimationFrame = () => 0;
    for (const [m, key, at] of [
      ['run', 'escape-project', 0],
      ['words', 'wake-up', 3],
      ['win', 'coursework', 0],
      ['roam', 'emida', 2],
    ]) {
      const B = new Doors(el, { url, key, at });
      ok(
        '不播放也有画面 ' + m,
        await until(
          () => B.page.all.some((e) => e.dots && e.getBoundingClientRect().width > 100),
          6000,
        ),
      );
      await wait(700);
      await shot('still-' + m);
      B.page.el.remove();
    }
    S = new Site(el, { url });
    P = S.P;
    await S.ready;
    await wait(600);
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    P.draw();
    const x = c.getContext('2d');
    x.drawImage(P.canvas, 0, 0, 64, 64);
    const d = x.getImageData(0, 0, 64, 64).data;
    ok('不播放也有花房', new Set([...d].filter((_, i) => i % 4 === 1)).size > 5);
    await shot('still-site');
    window.requestAnimationFrame = raf;
    P.wake();
    await wait(200);
    const w = P.W;
    el.style.right = '400px';
    ok('换大小会重排', await until(() => P.W === w - 400, 2000));
    await wait(200);
    await shot('resize');
  },
};
window.go = async (name, arg) => {
  try {
    await G[name](arg);
  } catch (e) {
    ok('中途停下', 0, (e.stack || String(e)).slice(0, 400));
  }
  if (errs.length) ok('页面没有报错', 0, errs.slice(0, 3));
  return out;
};
if (/css/.test(location.search)) {
  const hit = new Set(),
    all = new Set(),
    clean = (q) =>
      q
        .replace(/::[a-z-]+(\([^)]*\))?/g, '')
        .replace(/:(hover|active|focus-visible|focus)/g, '')
        .trim() || '*',
    walk = (l) => {
      for (const r of l) {
        if (r.selectorText)
          for (const q of r.selectorText.split(/,(?![^(]*\))/)) {
            all.add(q.trim());
            if (!hit.has(q.trim()))
              try {
                if (document.querySelector(clean(q))) hit.add(q.trim());
              } catch {
                hit.add(q.trim());
              }
          }
        if (r.cssRules) walk(r.cssRules);
      }
    };
  setInterval(() => {
    const e = document.getElementById('ciba-css');
    if (e?.sheet) walk(e.sheet.cssRules);
  }, 120);
  window.cssMiss = () => [...all].filter((q) => !hit.has(q));
}
window.ready = 1;

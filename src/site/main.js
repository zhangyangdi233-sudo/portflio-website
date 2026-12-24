// 网页入口：语言、网址、浏览器的后退。素材在旁边的 a（模型）、m（图）、v（影片）里；双击打开的那一份，素材都装在 FILES 里
import { Site, Doors, KEYS } from './site.js';
import { D } from './works.js';
import { SCENES } from './data.js';
const fonts = document.querySelector('link[as=style]');
if (fonts) fonts.rel = 'stylesheet';
const root = document.getElementById('ciba'),
  base = root.dataset.base || '',
  want =
    new URLSearchParams(location.search).get('lang') ||
    root.dataset.lang ||
    navigator.language.slice(0, 2),
  named = () => KEYS.find((k) => k === location.hash.slice(1));
const url = (n) =>
    globalThis.FILES?.[n] ||
    base +
      (/\.mp4$/.test(n) ? 'v/' + n : n in D.cast || n in SCENES ? `a/${n}.json` : `m/${n}.webp`),
  o = { url, lang: ['zh', 'ja'].includes(want) ? want : 'en', key: named() || root.dataset.key };
document.documentElement.lang = o.lang;
if (!document.createElement('canvas').getContext('webgl2')) new Doors(root, o);
else {
  // 进到作品里，历史里多记一步；按浏览器的后退，等于按页面上的返回
  const site = (window.site = new Site(root, o)),
    { P } = site,
    put = (how, to) => {
      try {
        history[how](
          to ? { ciba: 1 } : null,
          '',
          location.pathname + location.search + (typeof to === 'string' ? '#' + to : ''),
        );
      } catch {
        /* 有的地方不让改网址，那就不改 */
      }
    };
  let now = false,
    skip = false;
  if (o.key) put('replaceState');
  site.ready.then(() => {
    if (document.activeElement === document.body) site.view.focus({ preventScroll: true });
  });
  setInterval(() => {
    const to = site.inside || false;
    if (to === now || (P.busy && !P.reading && !P.paused)) return;
    if (to) put(now ? 'replaceState' : 'pushState', to);
    else if (history.state?.ciba) {
      skip = true;
      history.back();
    }
    now = to;
  }, 200);
  addEventListener('popstate', () => {
    if (skip) {
      skip = false;
      return;
    }
    now = named() || false;
    if (now) site.visit(now);
    else site.out();
  });
}

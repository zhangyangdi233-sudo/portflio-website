// npm test -- [组名…]   在真的 Chrome 里把功能走一遍，同时跑三组。Chrome 不在默认位置时，用环境变量 CHROME 指出来
import http from 'http';
import fs from 'fs';
import path from 'path';
import puppeteer from 'puppeteer-core';
import { build } from 'esbuild';
const root = path.join(import.meta.dirname, '..'),
  chrome = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
for (const d of ['out', 'tmp']) fs.mkdirSync(root + '/tests/' + d, { recursive: true });
const F = (l, w, h, t) => ['fit', l, w, h, t],
  ALL = {
    walk: ['walk'],
    cast: ['cast'],
    link: ['link'],
    leave: ['leave'],
    hint: ['hint'],
    net: ['net'],
    names: ['names'],
    namesp: ['names', 0, 874, 338, 1, 0, 62],
    book: ['book'],
    bookp: ['book', 0, 874, 292, 1, 0, 62],
    idle: ['idle'],
    room: ['room'],
    wood1: ['wood', 1],
    wood2: ['wood', 0],
    wood3: ['wood', 2],
    menu: ['menu'],
    run: ['pages', 'run/3'],
    words: ['pages', 'words/2'],
    win: ['pages', 'win/4'],
    touch: ['touch', 0, 874, 338, 1],
    portrait: ['portrait', 0, 390, 844, 1],
    turn: ['turn', 0, 874, 338, 1],
    calm: ['calm', 0, 1280, 720, 0, 1],
    still: ['still'],
    ...Object.fromEntries(
      ['zh', 'ja', 'en'].flatMap((l) =>
        [0, 1, 2, 3].flatMap((i) => [
          ...(i < 2
            ? [
                ['fit_' + l + i, F(l + '/' + i, 1280, 720)],
                ['fitl_' + l + i, F(l + '/' + i, 750, 338, 1)],
                ['fits_' + l + i, [...F(l + '/' + i, 874, 338, 1), 0, 62]],
              ]
            : []),
          ['fitp_' + l + i, F(l + '/' + i, 390, 844, 1)],
        ]),
      ),
    ),
  };
const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ALL),
  id = 'check' + process.pid;
await build({
  entryPoints: [root + '/tests/check.js'],
  bundle: true,
  format: 'esm',
  outfile: root + '/tests/tmp/' + id + '.js',
  logLevel: 'error',
  loader: { '.css': 'text' },
});
const srv = http
  .createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (u === '/')
      return (
        r.writeHead(200, { 'content-type': 'text/html' }),
        r.end(
          `<!doctype html><meta charset=utf8><meta name=viewport content="width=device-width,initial-scale=1,viewport-fit=cover"><body><script type=module src=/tests/tmp/${id}.js></script>`,
        )
      );
    const f = [root + u, root + '/public' + u].find((f) => fs.existsSync(f));
    if (!f) {
      r.writeHead(404);
      return r.end();
    }
    r.writeHead(200, {
      'content-type':
        {
          '.js': 'text/javascript',
          '.webp': 'image/webp',
          '.json': 'application/json',
          '.mp4': 'video/mp4',
        }[path.extname(f)] || 'application/octet-stream',
    });
    r.end(fs.readFileSync(f));
  })
  .listen(0, '127.0.0.1');
await new Promise((r) => srv.once('listening', r));
let failed = 0;
const run = async (name) => {
  const [g, arg, w = 1280, h = 720, touch, calm, notch] = ALL[name],
    t0 = Date.now(),
    dir = root + '/tests/tmp/c' + process.pid + name,
    b = await puppeteer.launch({
      executablePath: chrome,
      headless: true,
      userDataDir: dir,
      args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--no-first-run'],
      protocolTimeout: 150000,
    }),
    p = await b.newPage();
  await p.setViewport({
    width: w,
    height: h,
    hasTouch: !!touch,
    isMobile: !!touch,
    deviceScaleFactor: 1,
  });
  if (notch)
    await (
      await p.createCDPSession()
    ).send('Emulation.setSafeAreaInsetsOverride', {
      insets: { left: notch, right: notch, bottom: 21 },
    });
  if (calm) await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const bad = [];
  p.on('pageerror', (e) => bad.push(String(e.stack || e).slice(0, 300)));
  p.on(
    'requestfailed',
    (r) =>
      /127\.0/.test(r.url()) &&
      !(/mp4$/.test(r.url()) && /ABORTED/.test(r.failure()?.errorText)) &&
      bad.push('request ' + r.url()),
  );
  p.on(
    'response',
    (r) => r.status() >= 400 && !/favicon/.test(r.url()) && bad.push(r.status() + ' ' + r.url()),
  );
  await p.exposeFunction('input', async (k, ...a) => {
    const m = p.mouse;
    if (k === 'click') await m.click(...a);
    if (k === 'move') await m.move(...a, { steps: 4 });
    if (k === 'wheel') {
      await m.move(a[0], a[1]);
      await m.wheel({ deltaY: a[2] });
    }
    if (k === 'down') await p.keyboard.down(a[0]);
    if (k === 'up') await p.keyboard.up(a[0]);
    if (k === 'press') await p.keyboard.press(a[0]);
    if (k === 'tap') await p.touchscreen.tap(...a);
    if (k === 'size')
      await p.setViewport({
        width: a[0],
        height: a[1],
        hasTouch: !!touch,
        isMobile: !!touch,
        deviceScaleFactor: 1,
      });
    if (k === 'drag') {
      await m.move(a[0], a[1]);
      await m.down();
      for (let i = 1; i <= 8; i++)
        await m.move(a[0] + ((a[2] - a[0]) * i) / 8, a[1] + ((a[3] - a[1]) * i) / 8);
      await m.up();
    }
    if (k === 'swipe') {
      const c = await p.createCDPSession();
      await c.send('Input.synthesizeScrollGesture', {
        x: a[0],
        y: a[1],
        yDistance: a[3] - a[1],
        gestureSourceType: 'touch',
        speed: 1200,
      });
    }
  });
  await p.exposeFunction('shot', (n) =>
    p.screenshot({ path: root + '/tests/out/' + n + '.png' }).then(() => 0),
  );
  let out;
  try {
    await p.goto(`http://127.0.0.1:${srv.address().port}/`);
    await p.waitForFunction('window.ready', { timeout: 15000 });
    out = await Promise.race([
      p.evaluate((g, a) => window.go(g, a), g, arg),
      new Promise((r) => setTimeout(() => r(['FAIL 超过 140 秒']), 140000)),
    ]);
  } catch (e) {
    out = ['FAIL ' + e.message.slice(0, 300)];
  }
  await b.close().catch(() => 0);
  fs.rmSync(dir, { recursive: true, force: true });
  const f = out.filter((l) => /^FAIL/.test(l));
  bad.forEach((x) => f.push('FAIL 页面报错 ' + x));
  failed += f.length;
  return (
    `${name}: ${out.filter((l) => /^ok/.test(l)).length} 过, ${f.length} 不过, ${((Date.now() - t0) / 1000).toFixed(0)} 秒\n` +
    [...f, ...out.filter((l) => /^ {5}/.test(l))].map((l) => '   ' + l.slice(0, 330)).join('\n')
  );
};
const q = [...want];
await Promise.all(
  Array.from({ length: 3 }, async (_, i) => {
    await new Promise((r) => setTimeout(r, i * 700));
    for (let n; (n = q.shift());) console.log((await run(n)).trimEnd());
  }),
);
fs.rmSync(root + '/tests/tmp', { recursive: true, force: true });
process.exit(failed ? 1 : 0);

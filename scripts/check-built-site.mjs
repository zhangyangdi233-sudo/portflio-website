// 打包以后检查 dist：四个首页、用到的素材、旧网址都在，没有太大的文件，也没有把邮箱带出去
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { SCENES } from '../src/site/data.js';

const dist = new URL('../dist/', import.meta.url).pathname,
  bad = [],
  read = (p) => readFileSync(dist + p, 'utf8');
const need = (p) => {
  if (!existsSync(dist + p)) bad.push(`少了 ${p}`);
  return existsSync(dist + p);
};
const D = JSON.parse(readFileSync(new URL('../src/site/content.json', import.meta.url), 'utf8'));

for (const lang of ['', 'zh/', 'ja/', 'en/'])
  if (need(`${lang}index.html`) && !/id="ciba" data-base="\/"/.test(read(`${lang}index.html`)))
    bad.push(`${lang}index.html 不是新网页`);

const work = {
  'x-wheel': 'aphasia',
  emida: 'emida',
  'wake-up': 'wake-up',
  'escape-project': 'escape-project',
  'university-coursework': 'coursework',
};
for (const lang of ['zh', 'ja', 'en']) {
  for (const p of ['about', 'works'])
    if (
      need(`${lang}/${p}/index.html`) &&
      !read(`${lang}/${p}/index.html`).includes(`url=/${lang}/"`)
    )
      bad.push(`/${lang}/${p}/ 没有转到首页`);
  for (const [slug, key] of Object.entries(work))
    if (
      need(`${lang}/works/${slug}/index.html`) &&
      !read(`${lang}/works/${slug}/index.html`).includes(`url=/${lang}/#${key}"`)
    )
      bad.push(`/${lang}/works/${slug}/ 没有转到 ${key}`);
}

// 素材：模型 a，图 m，影片 v
for (const id of [...Object.values(SCENES).map((s) => s.file), ...Object.keys(D.cast)])
  need(`a/${id}.json`);
const pics = new Set(['name', 'door', ...Object.keys(D.cast).map((id) => `cast-${id}`)]);
for (const [key, piece] of Object.entries(D.pieces)) {
  pics.add(key);
  if (piece.still) pics.add(piece.still);
  if (piece.video) need(`v/${key}.mp4`);
}
for (const w of Object.values(D.works)) for (const t of Object.values(w.title ?? {})) pics.add(t);
for (const s of Object.values(SCENES)) for (const [key] of s.pics ?? []) pics.add(key);
for (const key of pics) need(`m/${key}.webp`);

// EdgeOne 要求每个文件小于 25 MiB
const files = readdirSync(dist, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => `${f.parentPath.replace(/\/?$/, '/')}${f.name}`);
for (const f of files) {
  if (statSync(f).size >= 25 * 1024 * 1024) bad.push(`${f} 超过 25 MiB`);
  if (
    !D.mail &&
    /\.(html|js|json|css)$/.test(f) &&
    /[\w.+-]+@(gmail|outlook|icloud|qq|163)\.com/.test(readFileSync(f, 'utf8'))
  )
    bad.push(`${f} 里有邮箱`);
}

if (bad.length) {
  console.error(`检查没有通过：\n${bad.join('\n')}`);
  process.exit(1);
}
console.log(
  `检查通过：${files.length} 个文件，${(files.reduce((n, f) => n + statSync(f).size, 0) / 1048576).toFixed(1)} MB`,
);

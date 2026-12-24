# CIBA 作品集

线上地址：https://www.mayonezu332.com/

一个能走的作品集。访客操控一个低多边形的小人，在花房和积水长廊里走，五扇门通往五件作品，两本漂浮的书是「关于我」和「展览与经历」。画面用 Three.js 实时算出来，整个网站只有一页，中、日、英三种语言。

## 在自己电脑上打开

需要 Node.js 22（版本写在 `.nvmrc` 里）。第一次先装依赖：

```bash
npm install
```

边改边看：

```bash
npm run dev
```

打包并检查，成品在 `dist/`：

```bash
npm run build
```

推送到 `main` 以后，EdgeOne 会自动打包并更新线上的网站，步骤见 `docs/DEPLOYMENT_GUIDE.md`。

## 想改什么，去哪里改

| 想改的东西 | 在哪里 |
| --- | --- |
| 三种语言的文字、作品介绍、经历 | `src/site/content.json` |
| 书里放邮箱 | 在 `content.json` 最外层加一行 `"mail": "你的邮箱"`，不加就不显示 |
| 作品图片、影片 | `public/m/`（webp）、`public/v/`（mp4），文件名就是 `content.json` 里的名字 |
| 「切换角色」里加一个角色 | `content.json` 的 `cast` 加一行，再放进 `public/a/<名字>.json`（模型和动作）和 `public/m/cast-<名字>.webp`（头像） |
| 场景里东西的位置、镜头 | `src/site/data.js` |
| 没人操作多久播待机动作 | `src/site/play.js` 开头的 `REST`，单位是秒 |
| 界面的样子 | `src/site/style.css` |

文字里的 `[词|图片名]` 会带下划线，点了放大那张图；`{词}` 是会变化的词。

## 代码

- `src/pages/[...lang].astro`：唯一的一页。`/` 跟着浏览器的语言，`/zh/` `/ja/` `/en/` 固定语言。
- `src/pages/[lang]/[...old].astro`：旧网址的中转页，加新的旧网址就在里面添一行。
- `src/site/`：`main.js` 入口，`site.js` 界面和流程，`play.js` 走路、镜头、门、抓书，`gfx.js` 绿色网点加勾线的画法，`works.js` 和 `ways.js` 作品页的几种看法，`sound.js` 声音，`time.js` 时间和缓动，`data.js` 场景数据。
- `public/a/`：四个场景和两个角色的模型、动作。
- `scripts/check-built-site.mjs`：打包后自动检查页面、素材、旧网址和文件大小。
- `tests/`：在真的 Chrome 里用鼠标、键盘和触摸把每个功能走一遍。`npm test` 全跑，`npm test -- walk room` 只跑其中几组。

## 旧网站

2026 年 12 月以前的网站在分支 `codex/ciba-clean-restart` 里，原样保留。旧网址（比如 `/ja/works/emida/`）会自动转到新网页里对应的作品。`DESIGN.md`、`PRODUCT.md`、`design-system/`、`figma-export/` 和 `docs/` 里的研究资料也属于旧网站。

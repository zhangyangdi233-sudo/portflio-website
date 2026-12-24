// 时间、插值和小工具，3D 和作品页共用
const { min, max, exp } = Math;
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x)),
  lp = (a, b, t) => a + (b - a) * t,
  seg = (t, a, b) => clamp((t - a) / (b - a));
export const ss = (x) => ((x = clamp(x)), x * x * (3 - 2 * x)),
  s5 = (x) => ((x = clamp(x)), x ** 3 * (x * (6 * x - 15) + 10)),
  near = (k, dt) => 1 - exp(-dt / k);
/** 一张 [[时间, 值]…] 的表，中间按时间过渡 */
export const along = (K, t) => {
  const i = K.findIndex((q) => q[0] > t),
    a = K[i - 1],
    b = K[i];
  return i < 0 ? K.at(-1)[1] : i ? lp(a[1], b[1], (t - a[0]) / (b[0] - a[0])) : b[1];
};
const still = matchMedia('(prefers-reduced-motion: reduce)');
export let calm = still.matches;
still.onchange = () => {
  calm = still.matches;
};
/** 一张空白的画布 */
export const paper = (width, height) =>
  Object.assign(document.createElement('canvas'), { width, height });
/** 一个会走的钟：tween 返回 Promise，走完才往下。它的元素从页面上拿掉，钟就停 */
export class Loop {
  tweens = [];
  tween(d, f) {
    return new Promise((ok) => {
      f(0);
      this.tweens.push({ t: 0, d: calm ? d * 0.4 : d, f, ok });
    });
  }
  run(dt) {
    for (const t of [...this.tweens]) {
      t.t += dt / t.d;
      t.f(min(1, t.t));
      if (t.t >= 1) {
        this.tweens.splice(this.tweens.indexOf(t), 1);
        t.ok();
      }
    }
  }
  wake() {
    this.paused = false;
    cancelAnimationFrame(this.raf);
    let last = 0;
    const f = (t) => {
      if (!this.el.isConnected) return this.sleep();
      this.raf = requestAnimationFrame(f);
      const dt = last ? min(0.05, (t - last) / 1000) : 0.016;
      last = t;
      this.beat = performance.now();
      this.el.classList.remove('still');
      if (!this.paused) this.step(dt);
    };
    this.raf = requestAnimationFrame(f);
  }
  /** 没有逐帧刷新的时候（画布总览、暂停），手动画一次 */
  poke() {
    if (performance.now() - (this.beat || 0) > 150) this.step(0);
  }
  sleep() {
    this.paused = true;
    cancelAnimationFrame(this.raf);
  }
  /** 一个长方形放大成整屏（out 时缩回去）：quad() 给出四个角，each(放大了多少) */
  reveal(node, quad, d, out, each) {
    if (!node.isConnected) this.el.append(node);
    const W = this.el.clientWidth || 1280,
      H = this.el.clientHeight || 720,
      full = [
        [0, H],
        [W, H],
        [W, 0],
        [0, 0],
      ];
    return this.tween(d, (t) => {
      const u = out ? 1 - t : t,
        q = quad(),
        k = s5(seg(u, 0.15, 1));
      each?.(k);
      node.style.opacity = seg(u, 0, 0.16);
      node.style.clipPath =
        u >= 1
          ? ''
          : `polygon(${full.map((c, i) => `${lp(q[i][0], c[0], k).toFixed(1)}px ${lp(q[i][1], c[1], k).toFixed(1)}px`).join()})`;
    });
  }
}

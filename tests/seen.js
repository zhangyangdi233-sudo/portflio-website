/** 停在一件素材前面时，它露出来多少：数清楚那张图占了几个点，再和画面里只留它一件时比 */
export const seen = (P, q) => {
  const {
      stage: { r, full, w, h },
      sc: { g },
    } = P,
    b = new Uint16Array(w * h * 4),
    count = () => {
      P.draw();
      r.readRenderTargetPixels(full, 0, 0, w, h, b, undefined, 1);
      let n = 0;
      for (let i = 0; i < b.length; i += 4) if (b[i] === 0x4f80) n++;
      return n;
    };
  const some = count(),
    keep = g.children.map((c) => c.visible);
  for (const c of g.children) c.visible = c === q.g;
  const all = count();
  g.children.forEach((c, i) => {
    c.visible = keep[i];
  });
  P.draw();
  return some / all;
};

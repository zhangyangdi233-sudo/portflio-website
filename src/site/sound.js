// 声音全部现场合成，不用音频文件；默认关。
let ctx, out, noise, air;
/** 一声：a 秒升到 v、d 秒落下，音高从 f 滑到 to；end 是最后接出去的那一节 */
const note = (src, pitch, f, to, a, d, v, wait, end = src) => {
  const t = ctx.currentTime + wait,
    z = t + a + d,
    g = ctx.createGain();
  pitch.setValueAtTime(f, t);
  pitch.exponentialRampToValueAtTime(to, z);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(v, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, z);
  end.connect(g).connect(out);
  src.start(t, src.buffer && Math.random());
  src.stop(z);
};
/** 一小段沙沙声：f 是音高，q 越大越细 */
const hiss = (f, Q, a, d, v, to = f, wait = 0) => {
  const s = new AudioBufferSourceNode(ctx, { buffer: noise }),
    b = new BiquadFilterNode(ctx, { type: 'bandpass', Q });
  s.connect(b);
  note(s, b.frequency, f, to, a, d, v, wait, b);
};
const tone = (type, f, to, a, d, v, wait = 0) => {
  const o = new OscillatorNode(ctx, { type });
  note(o, o.frequency, f, to, a, d, v, wait);
};
const STEP = {
  grass: () => hiss(2300, 0.7, 0.02, 0.09, 0.16),
  leaf: () => {
    hiss(3400, 1.4, 0.01, 0.07, 0.14);
    hiss(5200, 3, 0.01, 0.04, 0.1, 4200, 0.05);
  },
  floor: () => {
    hiss(300, 0.8, 0.004, 0.07, 0.5);
    tone('sine', 95, 60, 0.004, 0.06, 0.16);
  },
  water: () => {
    hiss(620, 0.9, 0.02, 0.22, 0.34, 260);
    tone('sine', 420, 980, 0.01, 0.07, 0.05, 0.05);
  },
};
const KIND = {
  step: (a) => STEP[a]?.(),
  page: () => {
    hiss(2600, 0.8, 0.06, 0.16, 0.16, 5200);
    hiss(900, 0.8, 0.01, 0.06, 0.14, 700, 0.2);
  },
  ball: () => tone('sine', 230, 90, 0.005, 0.16, 0.3),
  door: () => {
    hiss(1800, 3, 0.002, 0.03, 0.4, 900, 0.3);
    for (let i = 0; i < 9; i++)
      tone(
        'sawtooth',
        150 + Math.random() * 60,
        120,
        0.01,
        0.07,
        0.018,
        0.45 + i * 0.075 + Math.random() * 0.02,
      );
    hiss(160, 0.8, 0.01, 0.2, 0.5, 90, 1.25);
  },
};
/** 场景的底噪：花房是远处的风，雾林更低，房间是电视的嗡声 */
const AIR = { home: [420, 0.05], wood: [240, 0.11], room: [110, 0.16] };
export const sound = {
  on: false,
  toggle(place) {
    this.on = !this.on;
    if (!ctx) {
      ctx = new AudioContext();
      out = ctx.createGain();
      out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true });
      air = { f: new BiquadFilterNode(ctx), g: new GainNode(ctx, { gain: 0 }) };
      s.connect(air.f).connect(air.g).connect(out);
      s.start();
    }
    ctx.resume();
    out.gain.setTargetAtTime(this.on ? 1.5 : 0, ctx.currentTime, 0.08);
    this.place(place);
    return this.on;
  },
  place(name) {
    const a = AIR[name];
    if (!air || !a) return;
    air.f.frequency.setTargetAtTime(a[0], ctx.currentTime, 0.6);
    air.g.gain.setTargetAtTime(a[1], ctx.currentTime, 0.6);
  },
  play(kind, arg) {
    if (this.on) KIND[kind]?.(arg);
  },
};

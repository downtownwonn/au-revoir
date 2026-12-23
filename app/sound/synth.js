// Original procedural instrument and sound designs. Noise is filtered while
// generating the buffers, so the runtime mix needs only inexpensive voices.
const TAU = Math.PI * 2;

const paper = {
  unfold: [1.45, 2350, [[0, .56, .55], [.26, .85, .82], [.68, .75, .78]]],
  page: [.55, 2400, [[0, .43, 1], [.31, .21, .45]]],
  notebook: [.64, 1900, [[0, .43, 1], [.35, .27, .65]]],
  letter: [.43, 2300, [[0, .25, .8], [.16, .26, .75]]],
  fold: [.38, 1700, [[0, .24, .65], [.18, .18, .9]]],
  pencil: [.095, 1700, [[0, .057, 1], [.041, .05, .7]]],
  envelope: [.34, 1600, [[0, .25, .85], [.21, .12, .7]]],
  albumOpen: [.62, 1100, [[0, .51, .85], [.36, .24, .35]]],
  albumClose: [.46, 850, [[0, .35, .55], [.3, .15, 1]]],
  pant: [.49, 930, [[0, .22, .85], [.25, .22, .7]]],
  sniff: [.32, 1250, [[0, .12, 1], [.17, .13, .8]]],
};

const impacts = {
  grass: [.10, 900, 127, .55], path: [.10, 1400, 175, .59],
  wood: [.13, 1040, 260, .78], sand: [.15, 2100, 93, .79],
  splash: [.22, 2800, 215, .83], lid: [.20, 1000, 240, .65],
  doorOpen: [.43, 820, 136, .64], doorClose: [.19, 800, 106, .75],
  tap: [.08, 1600, 260, .5], slider: [.035, 3400, 520, .42],
};

const beds = {
  wind: [16, 420, 70, .45], rain: [19, 3100, 500, .76],
  snow: [17, 640, 160, .48], stream: [17, 2400, 680, .63],
  sea: [21, 900, 80, .63], lake: [18, 1350, 200, .52],
  room: [16, 325, 65, .32],
  rainIndoor: [19, 760, 140, .72],   // [ob4] the rain through the walls: the hiss gone, a soft low patter
};

function addTone(data, rate, at, duration, from, to, gain, attack = .013) {
  const start = Math.round(at * rate);
  let phase = 0;
  for (let i = 0; i < duration * rate && start + i < data.length; i++) {
    const t = i / rate;
    phase += TAU * from * (to / from) ** Math.min(1, t / (duration * .44)) / rate;
    const envelope = Math.min(1, t / attack) * Math.exp(-5 * t / duration);
    data[start + i] += Math.sin(phase) * gain * envelope * Math.min(1, (duration - t) * 100);
  }
}

function addNoise(data, rate, at, duration, high, low, envelope, random) {
  const start = Math.round(at * rate);
  const highMix = 1 - Math.exp(-TAU * high / rate);
  const lowMix = 1 - Math.exp(-TAU * low / rate);
  let upper = 0, lower = 0;
  for (let i = 0; i < duration * rate && start + i < data.length; i++) {
    const white = 2 * random() - 1;
    upper += (white - upper) * highMix;
    lower += (upper - lower) * lowMix;
    data[start + i] += (upper - lower) * envelope(i / (duration * rate));
  }
}

export function synthBuffer(ctx, name) {
  const durations = { pop: .28, sparkle: .92, tag: .34, send: .19, receive: .26, clock: 8, birds: 24, crickets: 12, music: 32 };
  const duration = paper[name]?.[0] ?? impacts[name]?.[0] ?? beds[name]?.[0] ?? durations[name];
  if (!duration) return null;
  // Fixed randomness keeps the demo render reproducible. The mixer varies each voice.
  let seed = 413;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const rate = 24000, buffer = ctx.createBuffer(1, Math.round(duration * rate), rate);
  const data = buffer.getChannelData(0);
  const tone = (...args) => addTone(data, rate, ...args);
  const noise = (...args) => addNoise(data, rate, ...args, random);
  if (paper[name]) {
    const [, high, bursts] = paper[name];
    for (const [at, span, gain] of bursts) {
      noise(at, span, high, 285, (u) => gain * Math.sin(Math.PI * u) ** 1.4 * (.76 + .24 * Math.cos(u * 42)));
    }
  } else if (impacts[name]) {
    const [span, high, hz, gain] = impacts[name];
    noise(0, span, high, 230, (u) => gain * Math.min(1, u * 16) * (1 - u) ** 3);
    // [ob4] the slider is a dry pencil tick: its falling tone read as water dripping on the onboarding's scales
    if (name !== 'slider') tone(0, span * .86, hz, hz * .68, name === 'wood' || name === 'doorClose' ? .3 : .16, .009);
    if (name === 'splash') tone(.035, .17, 580, 280, .11);
    if (name === 'doorOpen') noise(.11, .29, 700, 150, (u) => .44 * Math.sin(Math.PI * u));
  } else if (beds[name]) {
    const [span, high, low, gain] = beds[name];
    const waves = name === 'sea' ? 3 : name === 'lake' ? 5 : 2;
    noise(0, span, high, low, (u) => {
      const swell = .5 - .5 * Math.cos(TAU * waves * u);
      const amount = name === 'rain' || name === 'rainIndoor' || name === 'room' ? .83 + .17 * swell : .33 + .67 * swell;
      return gain * amount * Math.min(1, u * 110, (1 - u) * 110);
    });
  } else if (name === 'pop') {
    tone(.01, .25, 380, 760, .22, .012);
    tone(.01, .19, 190, 110, .28, .006);
    noise(.01, .09, 2300, 950, (u) => .13 * Math.min(1, u * 20) * (1 - u));
  } else if (name === 'music') {
    // Four slow phrases, with open fifths below a sparse music-box melody.
    const notes = [[0, 60], [1.75, 67], [3.25, 64], [5.5, 62], [8, 57], [9.75, 64],
      [11.25, 67], [13.5, 64], [16, 53], [17.75, 60], [19.25, 65], [21.5, 64],
      [24, 55], [25.75, 62], [27.25, 67], [29, 60]];
    for (const [at, midi] of notes) {
      const hz = 440 * 2 ** ((midi - 69) / 12);
      tone(at, 2.8, hz, hz, .58, .035);
      tone(at, .82, hz * 2.002, hz * 2.002, .11, .025);
      if (at % 8 === 0) tone(at + .035, 3.9, hz * .5, hz * .5, .38, .06);
    }
  } else if (name === 'birds') {
    for (const at of [1.7, 6.8, 13.5, 19.2]) {
      const hz = 1150 + random() * 530;
      tone(at, .17, hz * 1.16, hz, .46, .029);
      tone(at + .19, .22, hz * .94, hz * 1.32, .31, .025);
      tone(at + .46, .28, hz * 1.41, hz * 1.18, .23, .039);
    }
  } else if (name === 'crickets') {
    for (let at = .5; at < 11; at += .90 + random() * .57) {
      for (let i = 0; i < 3; i++) tone(at + i * .059, .082, 2360, 2310, .22, .022);
    }
  } else if (name === 'clock') {
    for (let i = 0; i < 8; i++) tone(i + .1, .045, 370 + 45 * (i % 2), 215, .37, .004);
  } else {
    const notes = { sparkle: [523, 659, 784], tag: [940, 1360], send: [470], receive: [392, 493] }[name];
    notes.forEach((hz, i) => tone(i * (name === 'sparkle' ? .14 : .065), duration * .68, hz, hz * .994, .42 / (1 + i * .27), .018));
  }
  return buffer;
}

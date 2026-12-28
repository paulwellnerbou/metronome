// The metronome's voices, synthesised on the spot: no samples to load, so the
// app works offline from its first visit and every hit lands sample-accurate on
// the time it is scheduled for.

export const SOUNDS = [
  { id: 'click', label: 'Click' },
  { id: 'drums', label: 'Drums' },
  { id: 'claves', label: 'Claves' },
  { id: 'beep', label: 'Beep' },
];

const SILENT = 0.0001;   // exponential ramps can't reach zero
const ATTACK = 0.001;    // long enough not to click, short enough to stay a hit
const STOP_TAIL = 0.02;

let noise = null;

function noiseBuffer(ctx) {
  if (noise && noise.sampleRate === ctx.sampleRate) return noise;
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noise;
}

// A gain is 1 until its first event, and rounding can start a source one sample
// before that: noise would get through at full level, as a tick.
function quietGain(ctx) {
  const gain = ctx.createGain();
  gain.gain.value = SILENT;
  return gain;
}

function hitEnvelope(ctx, dest, time, peak, decay) {
  const gain = quietGain(ctx);
  gain.gain.setValueAtTime(SILENT, time);
  gain.gain.linearRampToValueAtTime(peak, time + ATTACK);
  gain.gain.exponentialRampToValueAtTime(Math.sign(peak) * SILENT, time + ATTACK + decay);
  gain.connect(dest);
  return gain;
}

// A decaying oscillator; `to` lets the pitch fall during the hit (drum skins).
function tone(ctx, dest, time, { freq, to, type = 'sine', peak, decay }) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, time);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, time + decay * 0.45);
  osc.connect(hitEnvelope(ctx, dest, time, peak, decay));
  osc.start(time);
  osc.stop(time + ATTACK + decay + STOP_TAIL);
}

// A decaying burst of filtered noise: stick attacks, snare wires, cymbals.
function burst(ctx, dest, time, { filter, freq, q = 0.8, peak, decay }) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  // a different slice of the buffer per hit, or every hat is the same sample
  const offset = Math.random() * 0.5;
  const shape = ctx.createBiquadFilter();
  shape.type = filter;
  shape.frequency.value = freq;
  shape.Q.value = q;
  src.connect(shape);
  shape.connect(hitEnvelope(ctx, dest, time, peak, decay));
  src.start(time, offset);
  src.stop(time + ATTACK + decay + STOP_TAIL);
}

// A held tone with soft edges — the electronic metronome's pip.
function pip(ctx, dest, time, freq, peak, hold = 0.04) {
  const EDGE = 0.006;
  const osc = ctx.createOscillator();
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(peak, time + EDGE);
  gain.gain.setValueAtTime(peak, time + EDGE + hold);
  gain.gain.linearRampToValueAtTime(0, time + EDGE * 2 + hold);
  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + EDGE * 2 + hold + STOP_TAIL);
}

// Three woodblocks: the low one is the "toc", the high one the "tic", and the
// "tac" in the middle starts a group.
function toc(ctx, dest, time, level) {
  tone(ctx, dest, time, { freq: 920, peak: 0.8 * level, decay: 0.075 });
  tone(ctx, dest, time, { freq: 1390, peak: 0.3 * level, decay: 0.04 });
  burst(ctx, dest, time, { filter: 'bandpass', freq: 2100, q: 1.2, peak: 0.45 * level, decay: 0.012 });
}
function tac(ctx, dest, time, level) {
  tone(ctx, dest, time, { freq: 1300, peak: 0.75 * level, decay: 0.055 });
  tone(ctx, dest, time, { freq: 1965, peak: 0.26 * level, decay: 0.03 });
  burst(ctx, dest, time, { filter: 'bandpass', freq: 3000, q: 1.2, peak: 0.37 * level, decay: 0.01 });
}
function tic(ctx, dest, time, level) {
  tone(ctx, dest, time, { freq: 1850, peak: 0.7 * level, decay: 0.04 });
  tone(ctx, dest, time, { freq: 2790, peak: 0.22 * level, decay: 0.022 });
  burst(ctx, dest, time, { filter: 'bandpass', freq: 4200, q: 1.2, peak: 0.3 * level, decay: 0.008 });
}

// Two layers: the falling sweep is the beater hitting the skin, the steady low
// sine under it is the shell ringing on. The sweep alone reads as a tom.
function synthKick(ctx, dest, time, level) {
  tone(ctx, dest, time, { freq: 118, to: 40, peak: 0.52 * level, decay: 0.34 });
  tone(ctx, dest, time, { freq: 52, peak: 0.36 * level, decay: 0.42 });
  burst(ctx, dest, time, { filter: 'bandpass', freq: 2600, peak: 0.1 * level, decay: 0.007 });
}
// The skin starts downwards, against the kick's first push: in step, the two add
// up to half as much again.
function synthSnare(ctx, dest, time, level) {
  burst(ctx, dest, time, { filter: 'highpass', freq: 1500, peak: 0.5 * level, decay: 0.15 });
  tone(ctx, dest, time, { freq: 215, to: 160, type: 'triangle', peak: -0.4 * level, decay: 0.09 });
}
function synthHat(ctx, dest, time, level) {
  burst(ctx, dest, time, { filter: 'highpass', freq: 7600, peak: 0.34 * level, decay: 0.04 });
}

// Wood on the rim: two short, clashing tones and the tap of the stick.
function synthStick(ctx, dest, time, level) {
  tone(ctx, dest, time, { freq: 1700, type: 'triangle', peak: 0.66 * level, decay: 0.035 });
  tone(ctx, dest, time, { freq: 480, type: 'triangle', peak: -0.48 * level, decay: 0.045 });
  burst(ctx, dest, time, { filter: 'bandpass', freq: 3200, q: 1, peak: 0.4 * level, decay: 0.01 });
}

// A shaker's beads roll before they hit the end of the egg: the noise swells
// in, and the swell starts early so that the hit, not the roll, is on time.
function shake(ctx, dest, time, { freq, swell, peak, decay }) {
  const start = Math.max(ctx.currentTime, time - swell);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const shape = ctx.createBiquadFilter();
  shape.type = 'bandpass';
  shape.frequency.value = freq;
  shape.Q.value = 0.9;
  const gain = quietGain(ctx);
  gain.gain.setValueAtTime(SILENT, start);
  gain.gain.exponentialRampToValueAtTime(peak, Math.max(time, start + ATTACK));
  gain.gain.exponentialRampToValueAtTime(SILENT, Math.max(time, start + ATTACK) + decay);
  src.connect(shape);
  shape.connect(gain);
  gain.connect(dest);
  src.start(start, Math.random() * 0.5);
  src.stop(time + decay + STOP_TAIL);
}
// The stroke away from the body is crisp; the one back rolls longer and darker.
function synthShaker(ctx, dest, time, level) {
  shake(ctx, dest, time, { freq: 6800, swell: 0.012, peak: 0.42 * level, decay: 0.05 });
}
function synthShakerBack(ctx, dest, time, level) {
  shake(ctx, dest, time, { freq: 5200, swell: 0.035, peak: 0.36 * level, decay: 0.06 });
}

// The drum kit's recorded hits, one per drum, from SM Drums, the shaker's two
// strokes from the Versilian Community Sample Library and the cross-stick from
// Virtuosity Drums (all public domain).
// WAV, not a compressed format: those start with encoder padding that browsers
// don't reliably strip, and every hit would land late. Until a hit has arrived
// and decoded, or if it never does, its synthesized drum plays. `gain` brings
// each recording level with the synthesized drum it stands in for; `lead` is
// how far into the recording its hit comes, and it starts that much early. A
// negative gain turns a recording over, so that it doesn't peak with the kick.
// A phone's speaker plays hardly any bass, so the kick's file has the knock of
// its beater raised: +9 dB around 450 Hz (Q 0.8), then a 4 dB shelf above 900 Hz.
const SAMPLES = {
  kick: { file: 'kick.wav', gain: 1.16, synth: synthKick },
  snare: { file: 'snare.wav', gain: -0.45, synth: synthSnare },
  hat: { file: 'hat.wav', gain: 0.46, synth: synthHat },
  // played softly, and kept a little under the snare
  stick: { file: 'cross-stick.wav', gain: -0.46, synth: synthStick },
  shaker: { file: 'shaker.wav', gain: -0.4, lead: 0.005, synth: synthShaker },
  shakerBack: { file: 'shaker-back.wav', gain: -0.4, lead: 0.016, synth: synthShakerBack },
};
const IDS = Object.keys(SAMPLES);
const buffers = {};
let fetched = null;
let decoded = null;

// Only the bytes: there may be no AudioContext yet, and the first hit
// shouldn't wait on the network once there is.
export function fetchSamples() {
  fetched ??= Promise.all(IDS.map((id) =>
    fetch(new URL(`../sounds/${SAMPLES[id].file}`, import.meta.url))
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null)));
  return fetched;
}

export function decodeSamples(ctx) {
  decoded ??= fetchSamples().then((list) => Promise.all(list.map(async (bytes, i) => {
    if (!bytes) return false;
    try {
      buffers[IDS[i]] = await ctx.decodeAudioData(bytes);
      return true;
    } catch (e) { return false; }
  }))).then((ok) => {
    // offline on a first visit: try again on the next start
    if (ok.includes(false)) { fetched = null; decoded = null; }
  });
  return decoded;
}

function drum(id) {
  const { gain, lead = 0, synth } = SAMPLES[id];
  return (ctx, dest, time, level) => {
    const buffer = buffers[id];
    if (!buffer) { synth(ctx, dest, time, level); return; }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const amp = ctx.createGain();
    amp.gain.value = gain * level;
    src.connect(amp);
    amp.connect(dest);
    // too late to start early: skip into the recording instead, hit still on time
    const now = ctx.currentTime;
    if (time - lead < now) src.start(now, Math.min(lead, now - (time - lead)));
    else src.start(time - lead);
  };
}
const RECORDED = Object.fromEntries(IDS.map((id) => [id, drum(id)]));
const ELECTRONIC = Object.fromEntries(IDS.map((id) => [id, SAMPLES[id].synth]));
const kitFor = (step) => (step.electronic ? ELECTRONIC : RECORDED);

function clave(ctx, dest, time, freq, level) {
  tone(ctx, dest, time, { freq, peak: 0.75 * level, decay: 0.06 });
  tone(ctx, dest, time, { freq: freq * 2.71, peak: 0.12 * level, decay: 0.02 });
  burst(ctx, dest, time, { filter: 'bandpass', freq: freq * 1.5, q: 2, peak: 0.25 * level, decay: 0.006 });
}

// How much of full scale each instrument takes at level 1 in a step with a kick,
// a snare or a cross-stick; without one there is room for the rest. Mostly noise,
// they add up by power; past full scale the whole step comes down together, which
// keeps its balance. Fitted to measured peaks, with room for the last kick's tail.
const SYNTH_PEAKS = { kick: 1, snare: 1.1, hat: 0.6, shaker: 0.5, shakerBack: 0.5, clave: 1.9, stick: 1.7 };
const PEAKS = { kick: 1, snare: 0.72, hat: 0.3, shaker: 0.38, shakerBack: 0.38, clave: 1.14, stick: 0.72 };

// levels: instrument -> level, for everything that hits on this step.
function playKit(ctx, dest, time, step, levels) {
  const kit = kitFor(step);
  const hits = Object.entries(levels).filter(([, level]) => level);
  const synthesised = step.electronic || !IDS.every((id) => buffers[id]);
  const peaks = synthesised ? SYNTH_PEAKS : PEAKS;
  const sum = Math.hypot(...hits.map(([id, level]) => peaks[id] * level));
  const room = levels.kick || levels.snare || levels.stick ? 1 / Math.max(1, sum) : 1;
  hits.forEach(([id, level]) => {
    if (id === 'clave') clave(ctx, dest, time, 2480, level * room);
    else kit[id](ctx, dest, time, level * room);
  });
}

// A rhythm's kit: bit i of a step's hits is INSTRUMENTS[i] of groove.js.
function kitHits(ctx, dest, time, step) {
  const [kickOn, snareOn, hatOn, claveOn, shakerOn, stickOn] = [1, 2, 4, 8, 16, 32].map((b) => step.hits & b);
  const drumOn = kickOn || snareOn || stickOn;
  playKit(ctx, dest, time, step, {
    kick: kickOn && 1,
    snare: snareOn && 0.9,
    stick: stickOn && 0.9,
    // the same balance the kit keeps on its own: down under a drum, the off-beats
    // below the beats
    hat: hatOn && (drumOn ? 0.5 : step.offbeat ? 0.7 : 1),
    clave: claveOn && (drumOn ? 0.45 : 0.6),
    // away on the even eighths, back on the odd ones, as the hand goes
    [step.backstroke ? 'shakerBack' : 'shaker']: shakerOn && (step.offbeat ? 0.75 : 1),
  });
}

// The off-beat eighths sit under the beats, never level with them.
const OFFBEAT = 0.4;

// The start of a later group has a sound of its own, between the one's and the other beats'.
const startsGroup = (step) => step.role === 'a' && step.grouped;

const VOICES = {
  click(ctx, dest, time, step) {
    if (step.offbeat) tic(ctx, dest, time, OFFBEAT);
    else if (step.role === 'A') toc(ctx, dest, time, 0.97);
    // where the groups are heard, their starts are the pulse you count along to
    else if (startsGroup(step)) tac(ctx, dest, time, 0.92);
    else tic(ctx, dest, time, 0.8);
  },

  drums(ctx, dest, time, step) {
    if (step.hits !== undefined) { kitHits(ctx, dest, time, step); return; }
    // The shaker in the hi-hat's place, but at its own levels: the drums don't
    // mask it, so it is not kept down under them; the beat leads the eighths.
    const weak = step.offbeat || (step.grouped && step.role === '.');
    const eighth = (level) => (step.shaker
      ? { [step.backstroke ? 'shakerBack' : 'shaker']: weak ? 0.75 : 1 }
      : { hat: level });
    const play = (levels) => playKit(ctx, dest, time, step, levels);
    if (step.offbeat) { play(eighth(0.7)); return; }
    // The kick is the one, and only the one: a second kick inside the bar
    // (beat 3 of 4/4) makes the bar sound half as long as it is.
    if (step.grouped) {
      // Eighth-note meters and custom ones: the snare answers from each later group and the
      // hi-hat carries every eighth, so 6/8 and 12/8 come out as the shuffle
      // they are instead of a snare on every weak eighth.
      play({
        ...eighth(step.role === '.' ? 1 : 0.5),
        kick: step.role === 'A' && 1,
        snare: step.role === 'a' && 0.85,
      });
      return;
    }
    play({
      // on a beat the hat sits under a drum that masks it anyway
      ...(step.eighths && eighth(0.5)),
      ...(step.role === 'A' ? { kick: 1 } : { snare: 0.9 }),
    });
  },

  // Every voice marks the one the same way — with its LOW sound, as the click's
  // toc does — so switching sounds never flips which beat is the downbeat. The
  // ear hears 2–4 kHz far louder than 1 kHz, so the high voice is kept down for
  // the low one to stay the accent.
  claves(ctx, dest, time, step) {
    if (step.offbeat) clave(ctx, dest, time, 2480, OFFBEAT * 0.8);
    else if (step.role === 'A') clave(ctx, dest, time, 1900, 1);
    else if (startsGroup(step)) clave(ctx, dest, time, 2170, 0.82);
    else clave(ctx, dest, time, 2480, 0.65);
  },

  beep(ctx, dest, time, step) {
    if (step.offbeat) pip(ctx, dest, time, 1760, 0.16);
    else if (step.role === 'A') pip(ctx, dest, time, 880, 0.72, 0.06);
    else if (startsGroup(step)) pip(ctx, dest, time, 1320, 0.52, 0.05);
    else pip(ctx, dest, time, 1760, 0.36);
  },
};

// step: { sound, role, group, offbeat, grouped, eighths, shaker, electronic, hits?, backstroke? }
export function playStep(ctx, dest, time, step) {
  (VOICES[step.sound] || VOICES.click)(ctx, dest, time, step);
}

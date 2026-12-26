import { audioTuning } from '../data/audio';
import { loop, type NoiseBank } from './buffers';
import { proximityLevel, windLevel } from './mix';
import type { Recorded } from './recorded';

type Bird = 'kookaburra' | 'magpie';

export interface AmbienceFrame {
  dt: number;
  altitude: number;
  /** Distance (m) to the creek's water edge. */
  creekDistance: number;
  /** Distance (m) to the falls. */
  fallsDistance: number;
  /** 0..1 how hard it is raining. */
  rain: number;
  /** Heard from the driver's seat: the rain drums on the roof. */
  interior: boolean;
  /** Night: the birds are quiet and the crickets chirp. */
  night: boolean;
}

/** Wind by altitude, creek water near the creek, the falls, rain, and bird calls. */
export class Ambience {
  private readonly windGains: GainNode[] = [];
  private readonly windBands: BiquadFilterNode[] = [];
  private readonly whistle: GainNode;
  private readonly whistleBand: BiquadFilterNode;
  private readonly creek: GainNode;
  private readonly babble: GainNode;
  private readonly babbleBand: BiquadFilterNode;
  private readonly falls: GainNode;
  /** Light rain and a downpour, outside and on the roof. */
  private readonly rain: Record<'light' | 'heavy' | 'roof' | 'roofHeavy', GainNode>;
  private readonly rainMuffle: BiquadFilterNode;
  private readonly cricket: GainNode;
  private readonly cricketTone: OscillatorNode;
  private nextTrill = 0;
  private gust = 0.5;
  private gustTarget = 0.5;
  private gustTimer = 0;
  private nextBabble = 0;
  private nextBird: number;
  wind = 0;
  water = 0;
  lastBird = '';

  constructor(
    private readonly ctx: AudioContext,
    private readonly bus: AudioNode,
    noise: NoiseBank,
    private readonly recorded: Recorded,
  ) {
    // Two wind beds, panned apart for width.
    for (const pan of [-0.6, 0.6]) {
      const src = loop(ctx, noise.brown);
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 400;
      band.Q.value = 0.6;
      const g = ctx.createGain();
      g.gain.value = 0;
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      src.connect(band).connect(g).connect(p).connect(bus);
      this.windGains.push(g);
      this.windBands.push(band);
    }
    const ws = loop(ctx, noise.white);
    this.whistleBand = ctx.createBiquadFilter();
    this.whistleBand.type = 'bandpass';
    this.whistleBand.Q.value = 12;
    this.whistleBand.frequency.value = 1100;
    this.whistle = ctx.createGain();
    this.whistle.gain.value = 0;
    ws.connect(this.whistleBand).connect(this.whistle).connect(bus);

    // Creek: a broad wash plus a "babble" band that jumps around.
    const cs = loop(ctx, noise.white);
    const cband = ctx.createBiquadFilter();
    cband.type = 'bandpass';
    cband.frequency.value = 1800;
    cband.Q.value = 0.5;
    this.creek = ctx.createGain();
    this.creek.gain.value = 0;
    cs.connect(cband).connect(this.creek).connect(bus);
    const bs = loop(ctx, noise.white);
    this.babbleBand = ctx.createBiquadFilter();
    this.babbleBand.type = 'bandpass';
    this.babbleBand.Q.value = 6;
    this.babbleBand.frequency.value = 1200;
    this.babble = ctx.createGain();
    this.babble.gain.value = 0;
    bs.connect(this.babbleBand).connect(this.babble).connect(bus);

    // The falls: a deep roar.
    const fs = loop(ctx, noise.brown);
    const flp = ctx.createBiquadFilter();
    flp.type = 'lowpass';
    flp.frequency.value = 900;
    this.falls = ctx.createGain();
    this.falls.gain.value = 0;
    fs.connect(flp).connect(this.falls).connect(bus);

    // Rain. Outside, each recording plays twice, to the left and the right and out of step, so it
    // surrounds the truck and never seems to repeat. The body muffles that from inside, where the
    // drops are heard hitting the roof.
    const quiet = () => {
      const g = ctx.createGain();
      g.gain.value = 0;
      return g;
    };
    this.rainMuffle = ctx.createBiquadFilter();
    this.rainMuffle.type = 'lowpass';
    this.rainMuffle.frequency.value = 20000;
    this.rainMuffle.connect(bus);
    const rainfall = (name: string, out: AudioNode, width: number) => {
      const g = quiet();
      for (const side of [-1, 1]) {
        const p = ctx.createStereoPanner();
        p.pan.value = side * width;
        const src = recorded.loop(name, p, side < 0 ? 0 : 0.5);
        src.playbackRate.value = side < 0 ? 1 : 0.94;
        p.connect(g);
      }
      g.connect(out);
      return g;
    };
    this.rain = {
      light: rainfall('rainLight', this.rainMuffle, 0.8),
      heavy: rainfall('rainHeavy', this.rainMuffle, 0.8),
      roof: rainfall('rainRoof', bus, 0.5),
      roofHeavy: rainfall('rainCab', bus, 0.5),
    };

    // Crickets: one high tone, pulsed in short trills.
    this.cricketTone = ctx.createOscillator();
    this.cricketTone.frequency.value = 4600;
    this.cricket = quiet();
    this.cricketTone.connect(this.cricket).connect(bus);
    this.cricketTone.start();

    const B = audioTuning.ambience.birds;
    this.nextBird = ctx.currentTime + B.minInterval * 0.5;
  }

  update(f: AmbienceFrame): void {
    const A = audioTuning.ambience;
    const t = this.ctx.currentTime;

    // Gusts: a slow random walk.
    this.gustTimer -= f.dt;
    if (this.gustTimer <= 0) {
      this.gustTarget = Math.random();
      this.gustTimer = 1.5 + Math.random() * 3;
    }
    this.gust += (this.gustTarget - this.gust) * Math.min(1, f.dt * 0.8);
    const alt = windLevel(f.altitude);
    this.wind = alt;
    const windGain = (A.wind.minGain + (A.wind.maxGain - A.wind.minGain) * alt) * (0.55 + 0.7 * this.gust);
    this.windGains.forEach((g, i) => {
      const wobble = i === 0 ? 1 : 0.85 + 0.3 * (1 - this.gust);
      g.gain.setTargetAtTime(windGain * wobble, t, 0.4);
      this.windBands[i].frequency.setTargetAtTime(220 + 420 * this.gust + 300 * alt, t, 0.5);
    });
    this.whistle.gain.setTargetAtTime(A.wind.whistleGain * alt * alt * this.gust, t, 0.5);
    this.whistleBand.frequency.setTargetAtTime(800 + 900 * this.gust, t, 0.6);

    // Creek and falls by distance.
    const creek = proximityLevel(f.creekDistance, A.creek.range);
    const falls = proximityLevel(f.fallsDistance, A.falls.range);
    this.water = Math.max(creek, falls);
    this.creek.gain.setTargetAtTime(creek * A.creek.gain, t, 0.3);
    this.babble.gain.setTargetAtTime(creek * A.creek.gain * 0.8, t, 0.3);
    this.falls.gain.setTargetAtTime(falls * A.falls.gain, t, 0.3);
    if (creek > 0) {
      // Schedule a little ahead so the babble doesn't depend on the frame rate.
      if (this.nextBabble < t) this.nextBabble = t;
      while (this.nextBabble < t + 0.25) {
        this.babbleBand.frequency.setTargetAtTime(700 + Math.random() * 2000, this.nextBabble, 0.02);
        this.nextBabble += 0.05 + Math.random() * 0.1;
      }
    }

    // Rain: the downpour comes in over the light rain as it gets heavier.
    const R = A.rain;
    const rain = Math.min(1, Math.max(0, f.rain));
    const pour = Math.max(0, (rain - 0.4) / 0.6);
    const outside = f.interior ? 0.3 : 1;
    const inside = f.interior ? 1 : 0;
    const wet = Math.min(1, rain / 0.4);
    this.rain.light.gain.setTargetAtTime(wet * R.light * (1 - 0.4 * pour) * outside, t, 0.3);
    this.rain.heavy.gain.setTargetAtTime(pour * R.heavy * outside, t, 0.3);
    this.rain.roof.gain.setTargetAtTime(wet * R.roof * (1 - 0.3 * pour) * inside, t, 0.2);
    this.rain.roofHeavy.gain.setTargetAtTime(pour * R.roofHeavy * inside, t, 0.2);
    this.rainMuffle.frequency.setTargetAtTime(f.interior ? 1400 : 20000, t, 0.12);

    // Crickets at night, scheduled a little ahead; not in the rain, and muffled in the cab.
    if (f.night && rain < 0.5) {
      const C = A.crickets;
      const level = C.gain * (f.interior ? 0.4 : 1) * (1 - 0.6 * alt);
      if (this.nextTrill < t) this.nextTrill = t + Math.random() * 0.3;
      while (this.nextTrill < t + 0.25) {
        const at = this.nextTrill;
        this.cricketTone.frequency.setValueAtTime(C.hz[0] + Math.random() * (C.hz[1] - C.hz[0]), at);
        const pulses = C.pulses[0] + Math.floor(Math.random() * (C.pulses[1] - C.pulses[0] + 1));
        for (let i = 0; i < pulses; i++) {
          const p = at + i * C.pulseSeconds * 2;
          this.cricket.gain.setValueAtTime(level, p);
          this.cricket.gain.setValueAtTime(0, p + C.pulseSeconds);
        }
        this.nextTrill =
          at +
          pulses * C.pulseSeconds * 2 +
          C.gapSeconds[0] +
          Math.random() * (C.gapSeconds[1] - C.gapSeconds[0]);
      }
    }

    // Birds at random intervals, quieter and rarer up high.
    // In rain and at night they keep quiet.
    if (rain > 0.5 || f.night) this.nextBird = Math.max(this.nextBird, t + 5);
    if (t >= this.nextBird) {
      const B = A.birds;
      const kind = Math.random() < B.kookaburraChance ? 'kookaburra' : 'magpie';
      const near = 0.5 + Math.random() * 0.5;
      const seconds = this.call(
        kind,
        near * (1 - 0.5 * alt) * (f.interior ? 0.5 : 1),
        Math.random() * 1.6 - 0.8,
        (2500 + near * 5000) * (f.interior ? 0.4 : 1),
      );
      this.nextBird = t + seconds + B.minInterval + Math.random() * (B.maxInterval - B.minInterval);
    }
  }

  /** Play a bird call now (debug and tests). */
  bird(kind: Bird): void {
    this.call(kind, 1, 0, 8000);
  }

  /** One recorded call, panned and slightly muffled by distance. Returns its length (s). */
  private call(kind: Bird, level: number, pan: number, muffleHz: number): number {
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = muffleHz;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = pan;
    lp.connect(panner).connect(this.bus);
    this.lastBird = kind;
    const rate = 0.96 + Math.random() * 0.08;
    return this.recorded.play(kind, lp, audioTuning.ambience.birds[kind] * level, rate);
  }
}

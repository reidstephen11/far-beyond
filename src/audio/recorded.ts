/**
 * Sounds cut from real recordings (recorded/SOURCES.md): the chassis on rock, rain and birds.
 * They load while the menu is up. Until one has, or if the browser can't read it, its sound is
 * simply missing.
 */
const urls = import.meta.glob<string>('./recorded/*.mp3', { eager: true, query: '?url', import: 'default' });

/** Loops carry this much of themselves (s) again at each end, so an MP3's padding can't make them click. */
const LAP = 0.1;

export class Recorded {
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly last = new Map<string, string>();
  private readonly loaded: Promise<void>;

  constructor(private readonly ctx: BaseAudioContext) {
    this.loaded = Promise.all(
      Object.entries(urls).map(async ([path, url]) => {
        const name = path.slice(path.lastIndexOf('/') + 1, -4);
        try {
          const file = await fetch(url);
          this.buffers.set(name, await ctx.decodeAudioData(await file.arrayBuffer()));
        } catch (err) {
          console.warn(`Sound ${name} did not load.`, err);
        }
      }),
    ).then(() => undefined);
  }

  /** A loop that starts once its recording has loaded. Silent until then. */
  loop(name: string, out: AudioNode, offset = Math.random()): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource();
    src.connect(out);
    void this.loaded.then(() => {
      const buffer = this.buffers.get(name);
      if (!buffer) return;
      src.buffer = buffer;
      src.loop = true;
      src.loopStart = LAP;
      src.loopEnd = buffer.duration - LAP;
      src.start(0, LAP + offset * (buffer.duration - 2 * LAP));
    });
    return src;
  }

  /** Play one of the takes whose names begin with `family`, never the same one twice running. */
  play(family: string, out: AudioNode, level: number, rate = 1, at = this.ctx.currentTime): number {
    const takes = [...this.buffers.keys()].filter((name) => name.startsWith(family));
    const fresh = takes.length > 1 ? takes.filter((name) => name !== this.last.get(family)) : takes;
    const name = fresh[Math.floor(Math.random() * fresh.length)];
    const buffer = this.buffers.get(name);
    if (!buffer) return 0;
    this.last.set(family, name);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = level;
    src.connect(g).connect(out);
    src.start(at);
    src.onended = () => g.disconnect();
    return buffer.duration / rate;
  }
}

import { audioTuning } from '../data/audio';
import type { GearChangeKind } from './driveline';
import down from './gearChange/down.wav?inline';
import up1 from './gearChange/up1.wav?inline';
import up2 from './gearChange/up2.wav?inline';

/**
 * The gear change: one short, deep click, made from recordings of steel because clunks
 * built from tones sounded toylike (Steve chose this one). The recordings and how they were
 * layered are in gearChange/SOURCES.md. They travel inside the script, so the click works
 * offline and on the first change.
 */

/** Read a mono 16-bit WAV with a plain 44-byte header, given as a base64 data URI. */
function read(ctx: BaseAudioContext, uri: string): AudioBuffer {
  const bytes = Uint8Array.from(atob(uri.slice(uri.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const buffer = ctx.createBuffer(1, (bytes.length - 44) / 2, view.getUint32(24, true));
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = view.getInt16(44 + 2 * i, true) / 32768;
  return buffer;
}

export class GearClick {
  private readonly ups: AudioBuffer[];
  private readonly down: AudioBuffer;
  private turn = 0;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly out: AudioNode,
  ) {
    this.ups = [up1, up2].map((uri) => read(ctx, uri));
    this.down = read(ctx, down);
  }

  play(kind: GearChangeKind): void {
    const { ctx } = this;
    const S = audioTuning.clunk.shift;
    const src = ctx.createBufferSource();
    // Up alternates between two takes; down, reverse and drive use the lower one.
    src.buffer = kind === 'up' || kind === 'neutral' ? this.ups[this.turn++ % 2] : this.down;
    src.playbackRate.value = 0.985 + Math.random() * 0.03;
    const g = ctx.createGain();
    g.gain.value = S.gain * (kind === 'neutral' ? S.neutral : 1);
    src.connect(g).connect(this.out);
    src.start();
  }
}

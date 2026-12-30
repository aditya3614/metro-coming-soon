/**
 * A real subway train, played by the scroll: it runs while the train moves,
 * gets louder and slightly quicker with speed, and falls silent when it stops.
 */
const FILE = "/metro/subway.mp3";
/** The file repeats itself every LOOP seconds, so any window this long loops without a seam. */
const LOOP = 584 / 75;
const START = 0.25;

export class TrainSound {
  private ctx = new AudioContext();
  private out = this.ctx.createGain();
  private tone = this.ctx.createBiquadFilter();
  private train: AudioBufferSourceNode | null = null;
  private on = true;

  constructor() {
    const { ctx, out, tone } = this;
    out.gain.value = 0;
    tone.type = "lowpass";
    tone.frequency.value = 1500;
    tone.Q.value = 0.4;
    tone.connect(out).connect(ctx.destination);
    void this.load().catch(() => console.warn("The metro sound could not be loaded."));
  }

  private async load() {
    const { ctx } = this;
    const file = await fetch(FILE);
    if (!file.ok) throw new Error(String(file.status));
    const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
    if (ctx.state === "closed") return;
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    s.loopStart = START;
    s.loopEnd = START + LOOP;
    s.connect(this.tone);
    s.start(0, START);
    this.train = s;
  }

  /** Call every frame with the train's speed in metres per second. */
  update(speed: number) {
    const { ctx, train } = this;
    if (ctx.state !== "running" || !train) return;
    const now = ctx.currentTime;
    const v = Math.min(1, Math.abs(speed) / 14);
    const moving = Math.min(1, v * 12);
    this.out.gain.setTargetAtTime(this.on ? moving * (0.5 + 0.45 * Math.sqrt(v)) : 0, now, v > 0.02 ? 0.05 : 0.08);
    // A narrow range on purpose: a wide one makes it rev like a car.
    train.playbackRate.setTargetAtTime(0.9 + 0.18 * v, now, 0.15);
    this.tone.frequency.setTargetAtTime(1500 + 14000 * Math.sqrt(v), now, 0.08);
  }

  /** Silence: nothing should be heard when nothing moves. */
  rest() {
    this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
  }

  enable(on: boolean) {
    this.on = on;
    if (on) this.unlock();
    else this.rest();
  }

  /** Browsers hold sound back until the first click, tap or key press. Returns whether it can play yet. */
  unlock() {
    if (this.ctx.state !== "running") void this.ctx.resume().catch(() => {});
    return this.ctx.state === "running";
  }

  close() {
    void this.ctx.close();
  }
}

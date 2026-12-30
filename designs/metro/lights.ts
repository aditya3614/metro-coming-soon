type Step = [level: number, ms: number];

/** A light that changes on its own once the train has gone, one step at a time. */
class Light {
  level = 1;
  private timer = 0;
  private queue: Step[] = [];
  private running = false;

  /**
   * @param calmLevel how bright it stays for people who prefer reduced motion
   * @param cycle the next run of steps
   */
  constructor(private changed: () => void, private calmLevel: number, private cycle: () => Step[]) {}

  watch(clear: boolean, calm: boolean) {
    if (calm) {
      this.stop();
      this.level = this.calmLevel;
    } else if (clear && !this.running) {
      this.running = true;
      this.timer = window.setTimeout(this.next, 350);
    } else if (!clear && this.running) {
      this.stop();
      this.level = 1;
    }
  }

  private next = () => {
    if (!this.queue.length) this.queue = this.cycle();
    const [level, ms] = this.queue.shift()!;
    this.level = level;
    this.timer = window.setTimeout(this.next, ms);
    this.changed();
  };

  stop() {
    clearTimeout(this.timer);
    this.queue = [];
    this.running = false;
  }
}

const FITS: Step[][] = [
  [[0.06, 90], [0.75, 70], [0.04, 420], [0.5, 60], [0.08, 380], [0.85, 120]],
  [[0.3, 110], [0.05, 640], [0.7, 70], [0.12, 330], [1, 300], [0.45, 90]],
  [[0.05, 1500], [0.35, 60], [0.05, 460], [0.6, 80], [0.2, 340]],
  [[0.55, 90], [0.9, 260], [0.35, 120]],
];

/** A ceiling tube on its way out: long steady spells, then it stutters and struggles back on. */
export function faultyTube(changed: () => void) {
  let last = -1;
  return new Light(changed, 0.3, () => {
    let i = Math.floor(Math.random() * FITS.length);
    if (i === last) i = (i + 1) % FITS.length;
    last = i;
    return [[0.94, 900 + Math.random() * 2200], ...FITS[i]];
  });
}

/** The neon sign: a steady blink. The gas catches dimly for a moment before it strikes. */
export function neonSign(changed: () => void) {
  return new Light(changed, 1, () => [[1, 1300], [0.18, 50], [0, 620], [0.4, 60]]);
}

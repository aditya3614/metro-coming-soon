import { GL, type Target } from "./gl";
import { BAKE_PANEL, BAKE_SET, BAKE_SHELL, COMPOSITE, DOWN, GRADE, LITTER, LITTER_VERT, TRAIN_PASS, UP } from "./shaders";
import { drawBillboard, drawNeon } from "./billboard";
import { litterArt } from "./litter-art";
import { Litter, type KindName } from "./litter";

const NEAR = 3.4;
const WALL = 6.95;
const TAN = 0.353; // half the vertical field of view
const WIDE = 1.35; // extra width rendered so motion blur has something to pull in
export const TRAIN_LENGTH = 21.2;

export class Scene {
  private g: GL;
  private pass;
  private shell: Target;
  private set: Target | null = null;
  private panel: Target | null = null;
  private train: Target | null = null;
  private hdr: Target | null = null;
  private down: Target[] = [];
  private up: Target[] = [];
  private ad: WebGLTexture | null = null;
  private neon: WebGLTexture;
  private neonShape: number;
  private sign = [0, 0, 1, 1];
  private cards: WebGLTexture;
  private stencil: WebGLTexture;
  private fov = [1, TAN];
  private board = [0, -0.07, 3.9, 0.98];
  private frame = 0;
  private bits: ReturnType<GL["layer"]> | null = null;
  private art: WebGLTexture;
  private shapes = new Map<KindName, () => void>();
  readonly litter = new Litter();
  /** Where the failing ceiling tube hangs, in metres along the wall. */
  badTube = 2.08;
  /** Right-hand end of the neon sign, in metres along the wall. */
  get signEnd() {
    return this.sign[0] + this.sign[2];
  }
  /** Half the width of the view at the train, in metres. */
  half = 2.1;

  constructor(
    private canvas: HTMLCanvasElement,
    private font: string,
    neonFont: string,
  ) {
    this.g = new GL(canvas);
    const g = this.g;
    this.pass = {
      set: g.program(BAKE_SET),
      panel: g.program(BAKE_PANEL),
      train: g.program(TRAIN_PASS),
      comp: g.program(COMPOSITE),
      down: g.program(DOWN),
      up: g.program(UP),
      grade: g.program(GRADE),
      litter: g.program(LITTER, LITTER_VERT),
    };
    this.shell = g.target(4096, 1856, 2, { mips: true, bytes: true, repeat: true });
    g.program(BAKE_SHELL)(this.shell, [4096, 1856], {});
    g.mip(this.shell);
    this.cards = g.image(this.blankCards());
    const neon = drawNeon(neonFont);
    this.neon = g.image(neon);
    this.neonShape = neon.width / neon.height;
    this.stencil = g.image(this.warning());
    this.art = g.image(litterArt());
  }

  private blankCards() {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 1024;
    const x = c.getContext("2d")!;
    for (let i = 0; i < 8; i++) {
      x.fillStyle = ["#8d8a80", "#7d8790", "#8f7f78", "#80867c"][i % 4];
      x.fillRect(0, i * 128, 1024, 128);
    }
    return c;
  }

  /** Platform lettering, read from the platform side. */
  private warning() {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 128;
    const x = c.getContext("2d")!;
    x.fillRect(0, 0, 1024, 128);
    x.fillStyle = "#fff";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.font = "700 122px 'Arial Narrow', Arial, sans-serif";
    x.fillText("MIND THE GAP", 512, 70, 1000);
    return c;
  }

  resize(cssW: number, cssH: number, dpr: number) {
    const g = this.g;
    // Keep the pixel count sane on very large or very dense screens.
    const scale = Math.min(dpr, 2, Math.sqrt(3.4e6 / (cssW * cssH)));
    const w = Math.max(2, Math.round(cssW * scale));
    const h = Math.max(2, Math.round(cssH * scale));
    if (w === this.canvas.width && h === this.canvas.height && this.set) return;
    this.canvas.width = w;
    this.canvas.height = h;
    this.fov = [(TAN * w) / h, TAN];
    this.half = this.fov[0] * NEAR;
    const view = this.fov[0] * WALL;
    this.board = view < 2.4 ? [0, 0.02, view * 0.86, Math.min(1.12, view * 1.15)] : [0, -0.07, view * 0.83, 0.93];

    // The neon sign hangs in the bottom right corner, on the same margins as the lettering.
    const [bx, by, hw, hh] = this.board;
    const portrait = hh > hw * 0.6;
    const pad = portrait ? hw * 0.16 : hh * 0.28;
    const sh = portrait ? hw * 0.112 : hh * 0.185;
    const sw = sh * this.neonShape;
    this.sign = [bx + hw - pad - sw, by - hh + pad + sh * 0.6, sw, sh];

    // Tubes hang every 1.04 m; pick one that is well inside the picture.
    this.badTube = view < 1.6 ? 0 : view < 2.8 ? 1.04 : 2.08;

    for (const t of [this.set, this.panel, this.train, this.hdr, ...this.down, ...this.up]) g.free(t);
    this.set = g.target(w, h, 2);
    this.panel = g.target(w, h);
    this.train = g.target(Math.round(w * WIDE), h);
    this.bits?.free();
    this.bits = g.layer(w, h);
    this.litter.layout(this.fov[0]);
    this.hdr = g.target(w, h);
    this.down = [];
    this.up = [];
    for (let i = 1; i <= 6; i++) {
      const s: [number, number] = [Math.max(2, w >> i), Math.max(2, h >> i)];
      this.down.push(g.target(...s));
      this.up.push(g.target(...s));
    }
    this.pass.set(this.set, [w, h], { fov: this.fov, board: this.board, stencil: this.stencil });
    const bw = Math.min(4096, Math.round((w * this.board[2]) / view));
    if (this.ad) g.gl.deleteTexture(this.ad);
    this.ad = g.image(drawBillboard(bw, Math.round((bw * this.board[3]) / this.board[2]), this.font));
    this.pass.panel(this.panel, [w, h], { ad: this.ad, fov: this.fov, board: this.board });
  }

  /**
   * @param tail left end of the train in metres
   * @param smear metres travelled while the shutter is open
   * @param tube brightness of the failing ceiling tube
   * @param neon brightness of the neon sign
   */
  draw(tail: number, smear: number, tube: number, neon: number) {
    const { pass, set, panel, train, hdr, ad, bits, litter } = this;
    if (!set || !panel || !train || !hdr || !ad || !bits) return;
    this.frame = (this.frame + 1) % 64;
    // A little plain light bounced about the station, so the wall and tracks don't fall to black.
    const glow = [0.15, 0.17, 0.18];
    const size: [number, number] = [hdr.w, hdr.h];
    const shared = {
      shell0: this.shell.tex[0], shell1: this.shell.tex[1], cards: this.cards,
      tail, len: TRAIN_LENGTH, glowA: glow, glowB: glow, cut: 0, cardRow: 0, fov: this.fov, wide: WIDE,
    };
    pass.train(train, [train.w, train.h], shared);
    bits.begin();
    const spots = new Array<number>(48).fill(0);
    litter.pieces.forEach((p, i) => {
      if (!this.shapes.has(p.kind)) this.shapes.set(p.kind, this.g.mesh(p.mesh));
      spots.splice(i * 4, 4, p.pos[0], p.pos[2], p.look.radius, p.height);
      const back = p.look.back;
      pass.litter(bits, size, {
        tail, len: TRAIN_LENGTH, glowA: glow, glowB: glow, cut: 0, fov: this.fov, board: this.board,
        art: this.art, at: p.pos, turn: p.turn, flap: p.flap, clock: litter.clock + p.seed,
        shine: p.look.shine, behind: back === undefined ? [0, 0] : [0.25, 0],
      }, this.shapes.get(p.kind));
    });
    bits.finish();
    pass.comp(hdr, size, {
      ...shared, set0: set.tex[0], set1: set.tex[1], trainTex: train.tex[0], ad,
      panel: panel.tex[0], neon: this.neon, plate: this.sign, lit: neon,
      board: this.board, smear, seed: this.frame / 7, bad: [this.badTube, tube], spots, litter: bits.out.tex[0],
    });
    let src = hdr;
    this.down.forEach((t, i) => {
      pass.down(t, [t.w, t.h], { src: src.tex[0], px: [1 / src.w, 1 / src.h], first: i === 0 ? 1 : 0 });
      src = t;
    });
    for (let i = this.down.length - 2; i >= 0; i--) {
      const t = this.up[i];
      pass.up(t, [t.w, t.h], { src: src.tex[0], add: this.down[i].tex[0], px: [1 / src.w, 1 / src.h] });
      src = t;
    }
    pass.grade(null, size, { src: hdr.tex[0], bloom: src.tex[0], seed: this.frame, res: size });
  }

  dispose() {
    this.g.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

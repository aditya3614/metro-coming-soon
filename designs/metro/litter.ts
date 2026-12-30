import { CELL, ball, can, crisps, cup, leaf, news, peel, ticket, type Mesh } from "./litter-shapes";

const FLOOR = -1;
type V3 = [number, number, number];
type Quat = [number, number, number, number];

type Kind = {
  mesh: () => Mesh;
  /** How heavy it falls, and how hard the wind holds it. */
  fall: number;
  grab: number;
  /** Flat things settle on a face, round things on their side. */
  rest: "flat" | "face" | "side" | "any";
  radius: number;
  /** 0 matt paper, 1 waxy, 2 metal */
  shine: number;
  floppy: number;
  back?: number;
};

const KINDS = {
  peel: { mesh: peel, fall: 4.4, grab: 4.2, rest: "flat", radius: 0.12, shine: 1, floppy: 0.35, back: CELL.pith },
  news: { mesh: news, fall: 2.6, grab: 4.2, rest: "face", radius: 0.15, shine: 0, floppy: 1 },
  cup: { mesh: cup, fall: 5, grab: 3.6, rest: "side", radius: 0.055, shine: 0.6, floppy: 0 },
  can: { mesh: can, fall: 7, grab: 3.1, rest: "side", radius: 0.055, shine: 2, floppy: 0 },
  crisps: { mesh: crisps, fall: 3.2, grab: 4, rest: "face", radius: 0.08, shine: 1.6, floppy: 0.25 },
  ticket: { mesh: ticket, fall: 3, grab: 4.6, rest: "face", radius: 0.045, shine: 0.3, floppy: 0.1 },
  ball: { mesh: ball, fall: 5, grab: 3.6, rest: "any", radius: 0.045, shine: 0, floppy: 0 },
  leaf: { mesh: leaf, fall: 2.2, grab: 5, rest: "face", radius: 0.04, shine: 0.3, floppy: 0.3 },
} satisfies Record<string, Kind>;
export type KindName = keyof typeof KINDS;

/** x is a fraction of the visible half width, so the arrangement fits any screen. `narrow` keeps it on phones. */
const LAYOUT: { kind: KindName; x: number; z: number; yaw: number; narrow?: number }[] = [
  { kind: "peel", x: 0.30, z: -2.68, yaw: 0.5, narrow: 0.28 },
  { kind: "news", x: -0.60, z: -2.78, yaw: 0.35 },
  { kind: "cup", x: -0.26, z: -2.92, yaw: 0.5, narrow: -0.42 },
  { kind: "can", x: 0.70, z: -2.9, yaw: 2.7 },
  { kind: "crisps", x: 0.52, z: -3.0, yaw: -0.5 },
  { kind: "ticket", x: 0.06, z: -2.62, yaw: 0.3, narrow: -0.15 },
  { kind: "ticket", x: -0.80, z: -2.95, yaw: -0.7 },
  { kind: "ball", x: -0.42, z: -2.66, yaw: 1 },
  { kind: "leaf", x: 0.14, z: -2.98, yaw: 2.1, narrow: 0.5 },
  { kind: "leaf", x: -0.12, z: -2.72, yaw: 0.9 },
  { kind: "leaf", x: 0.88, z: -2.74, yaw: 4 },
];

const mul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const unit = (q: Quat): Quat => {
  const l = Math.hypot(...q) || 1;
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
};
const spin = (v: V3): Quat => {
  const a = Math.hypot(...v);
  if (a < 1e-6) return [0, 0, 0, 1];
  const s = Math.sin(a / 2) / a;
  return [v[0] * s, v[1] * s, v[2] * s, Math.cos(a / 2)];
};
/** Where the item's own up axis points. */
const upOf = (q: Quat): V3 => [2 * (q[0] * q[1] - q[3] * q[2]), 1 - 2 * (q[0] * q[0] + q[2] * q[2]), 2 * (q[1] * q[2] + q[3] * q[0])];

export type Piece = {
  kind: KindName;
  look: Kind;
  mesh: Mesh;
  pos: V3;
  vel: V3;
  turn: Quat;
  rate: V3;
  seed: number;
  height: number;
  /** How much the sheet is billowing. */
  flap: number;
};

export class Litter {
  pieces: Piece[] = [];
  clock = 0;
  private wind = 0;
  private wide = 0;
  private meshes = new Map<KindName, Mesh>();

  mesh(kind: KindName) {
    let m = this.meshes.get(kind);
    if (!m) this.meshes.set(kind, (m = KINDS[kind].mesh()));
    return m;
  }

  /** @param spread half the visible width one metre from the camera */
  layout(spread: number) {
    if (spread === this.wide) return;
    const before = this.wide;
    this.wide = spread;
    const phone = spread < 0.35;
    if (before && phone === before < 0.35) {
      // Same arrangement, new width: slide things rather than resetting them.
      for (const p of this.pieces) p.pos[0] *= spread / before;
      return;
    }
    this.pieces = LAYOUT.filter((l) => !phone || l.narrow !== undefined).map((l, i) => {
      const look: Kind = KINDS[l.kind];
      const yaw = spin([0, l.yaw, 0]);
      const p: Piece = {
        kind: l.kind, look, mesh: this.mesh(l.kind), seed: i * 7.31 + 1, height: 0, flap: 0,
        pos: [(phone ? l.narrow! : l.x) * spread * -l.z, 0, l.z],
        vel: [0, 0, 0], rate: [0, 0, 0],
        turn: look.rest === "side" ? mul(yaw, spin([0, 0, Math.PI / 2])) : yaw,
      };
      p.pos[1] = FLOOR + this.reach(p);
      return p;
    });
  }

  /** Distance from the centre down to the lowest point, as it is turned now. */
  private reach(p: Piece) {
    const [x, y, z, w] = p.turn;
    const a = 2 * (x * y + w * z);
    const b = 1 - 2 * (x * x + z * z);
    const c = 2 * (y * z - w * x);
    const d = p.mesh.data;
    let low = 0;
    for (let i = 0; i < d.length; i += 8) low = Math.min(low, a * d[i] + b * d[i + 1] + c * d[i + 2]);
    return -low;
  }

  /** Blows everything about. Returns true while anything is still moving. */
  step(dt: number, speed: number) {
    // Air is dragged up to speed quickly and keeps swirling after the train has gone.
    this.wind += (speed - this.wind) * (1 - Math.exp(-dt * (Math.abs(speed) > Math.abs(this.wind) ? 9 : 2.2)));
    if (Math.abs(this.wind) < 0.05) this.wind = 0;
    const blow = Math.max(-13, Math.min(13, this.wind));
    const force = Math.abs(blow);
    this.clock += dt * (0.4 + force * 0.25);
    let moving = this.wind !== 0;
    const t = this.clock;
    for (const p of this.pieces) {
      const { look, pos, vel, rate, seed: s } = p;
      const near = Math.min(1, Math.max(0.45, 1 - (pos[2] + 3.2) * 0.75));
      const gust = 0.5 + 0.5 * Math.sin(t * 2.1 + s * 3 + pos[0] * 1.7) * Math.sin(t * 1.3 - s);
      const swirl = Math.sin(t * 3.1 + s * 5 + pos[0] * 2.4);
      const height = pos[1] - FLOOR;
      const air: V3 = [
        blow * near * (0.28 + 0.42 * gust),
        force * near * Math.max(0, 0.10 + 0.46 * gust * (0.6 + 0.4 * swirl)) * Math.max(-0.2, 1 - height / 1.5),
        force * near * 0.13 * Math.sin(t * 1.7 + s * 2) - (pos[2] + 2.82) * force * 0.35,
      ];
      const hold = look.grab * dt;
      for (let i = 0; i < 3; i++) vel[i] += (air[i] - vel[i] * (force > 0.3 || height > 0.2 ? 1 : 0.4)) * Math.min(1, hold);
      vel[1] -= look.fall * dt;
      const toss = force * look.grab * 0.55;
      rate[0] += (Math.sin(t * 4.3 + s) * toss * 1.0 - rate[0] * 1.6) * dt;
      rate[1] += (Math.sin(t * 2.7 + s * 2) * toss * 0.7 - rate[1] * 1.6) * dt;
      rate[2] += ((-Math.sign(blow) * 0.7 + Math.sin(t * 3.7 + s * 3)) * toss * 0.9 - rate[2] * 1.6) * dt;

      for (let i = 0; i < 3; i++) pos[i] += vel[i] * dt;
      const low = FLOOR + this.reach(p);
      const grounded = pos[1] <= low + 0.004;
      if (grounded) this.settle(p, dt, low);
      p.turn = unit(mul(spin([rate[0] * dt, rate[1] * dt, rate[2] * dt]), p.turn));
      const floor = FLOOR + this.reach(p);
      if (pos[1] < floor || (grounded && vel[1] <= 0)) pos[1] = floor;
      p.height = pos[1] - floor;

      // The platform edge and the near side of the view keep it on the tiles.
      if (pos[2] < -3.1) { pos[2] = -3.1; vel[2] = Math.abs(vel[2]) * 0.4; }
      if (pos[2] > -2.56) { pos[2] = -2.56; vel[2] = -Math.abs(vel[2]) * 0.4; }
      // Blown out of one side, something much like it blows in from the other.
      const edge = this.wide * -pos[2] + 0.24;
      if (Math.abs(pos[0]) > edge) pos[0] = -Math.sign(pos[0]) * (edge - 0.01);

      p.flap += (Math.min(1, force * 0.12 * near + (p.height > 0.02 ? 0.35 : 0)) * look.floppy - p.flap) * Math.min(1, dt * 5);
      if (p.height > 0.002 || p.flap > 0.01 || Math.hypot(...vel) > 0.012 || Math.hypot(...rate) > 0.03) moving = true;
    }
    return moving;
  }

  /** On the floor: a small bounce, friction, rolling, and tipping over to a natural pose. */
  private settle(p: Piece, dt: number, low: number) {
    const { look, pos, vel, rate } = p;
    pos[1] = Math.max(pos[1], low);
    if (vel[1] < 0) vel[1] = vel[1] < -0.7 ? -vel[1] * (look.rest === "side" ? 0.32 : 0.12) : 0;
    const up = upOf(p.turn);
    const round = look.rest === "side" || look.rest === "any";
    const drag = Math.exp(-dt * (round ? 2.4 : 7));
    vel[0] *= drag;
    vel[2] *= drag;
    const damp = Math.exp(-dt * 11);
    rate[0] *= damp;
    rate[1] *= Math.exp(-dt * 5);
    rate[2] *= damp;
    let want: V3 = [0, 1, 0];
    if (look.rest === "any") {
      rate[0] += (vel[2] / 0.04) * (1 - damp);
      rate[2] -= (vel[0] / 0.04) * (1 - damp);
      return;
    }
    if (look.rest === "face" && up[1] < 0) want = [0, -1, 0];
    if (look.rest === "side") {
      const l = Math.hypot(up[0], up[2]);
      want = l > 0.05 ? [up[0] / l, 0, up[2] / l] : [1, 0, 0];
      // Rolls about its own axis, as fast as it travels.
      const across = (vel[2] * up[0] - vel[0] * up[2]) / 0.034;
      rate[0] += up[0] * across * (1 - damp);
      rate[2] += up[2] * across * (1 - damp);
    }
    const pull = Math.min(1, dt * 9);
    const tip: V3 = [up[1] * want[2] - up[2] * want[1], up[2] * want[0] - up[0] * want[2], up[0] * want[1] - up[1] * want[0]];
    // Exactly upside down has no shortest way back, so give it one.
    if (want[1] * up[1] < -0.98) tip[0] += 0.3;
    p.turn = unit(mul(spin([tip[0] * pull, tip[1] * pull, tip[2] * pull]), p.turn));
  }
}

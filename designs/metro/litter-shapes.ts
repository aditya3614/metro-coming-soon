/** Meshes for the rubbish on the platform, in metres. Vertex layout: position, normal, uv. */
export type Mesh = { data: Float32Array; index: Uint16Array };
type V3 = [number, number, number];

/** Cells of the 4 x 2 texture atlas. */
export const CELL = { news: 0, peel: 1, pith: 2, cup: 3, can: 4, crisps: 5, ticket: 6, leaf: 7 };
const inCell = (cell: number, u: number, v: number): [number, number] => {
  const m = 0.012;
  const c = (t: number) => m + Math.min(1, Math.max(0, t)) * (1 - 2 * m);
  return [((cell % 4) + c(u)) / 4, (Math.floor(cell / 4) + c(v)) / 2];
};

class Builder {
  p: V3[] = [];
  uv: [number, number][] = [];
  tri: number[] = [];

  /** A bent sheet of (nu+1) x (nv+1) points. */
  grid(nu: number, nv: number, cell: number, at: (u: number, v: number) => V3, tex = (u: number, v: number): [number, number] => [u, v]) {
    const base = this.p.length;
    for (let j = 0; j <= nv; j++)
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        const v = j / nv;
        this.p.push(at(u, v));
        this.uv.push(inCell(cell, ...tex(u, v)));
      }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i;
        this.tri.push(a, a + nu + 1, a + 1, a + 1, a + nu + 1, a + nu + 2);
      }
    return this;
  }

  /** Centres the mesh and works out smooth normals; points in the same place share one. */
  done(): Mesh {
    const mid = [0, 1, 2].map((k) => {
      const all = this.p.map((q) => q[k]);
      return (Math.min(...all) + Math.max(...all)) / 2;
    });
    const key = (q: V3) => q.map((c) => Math.round(c * 2e4)).join();
    const sum = new Map<string, V3>();
    for (let i = 0; i < this.tri.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => this.p[this.tri[i + k]]);
      const e = [0, 1, 2].map((k) => b[k] - a[k]);
      const f = [0, 1, 2].map((k) => c[k] - a[k]);
      const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
      for (const q of [a, b, c]) {
        const s = sum.get(key(q)) ?? [0, 0, 0];
        sum.set(key(q), [s[0] + n[0], s[1] + n[1], s[2] + n[2]]);
      }
    }
    const data = new Float32Array(this.p.length * 8);
    this.p.forEach((q, i) => {
      const n = sum.get(key(q))!;
      const l = Math.hypot(...n) || 1;
      data.set([q[0] - mid[0], q[1] - mid[1], q[2] - mid[2], n[0] / l, n[1] / l, n[2] / l, ...this.uv[i]], i * 8);
    });
    return { data, index: new Uint16Array(this.tri) };
  }
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bump = (x: number, y: number, s: number) =>
  Math.sin(x * 1.7 + s) * Math.cos(y * 2.3 - s * 1.3) + 0.5 * Math.sin(x * 4.1 - y * 3.3 + s * 2.1) + 0.25 * Math.sin(x * 8.7 + y * 7.9 + s);

/** Four strips of skin splayed from the stem, one of them flopped over to show the pale inside. */
export function peel() {
  const BIG = 1.15;
  const b = new Builder();
  const strips = [
    { turn: 0.25, len: 0.165, curl: 0.02, roll: 0 },
    { turn: 1.75, len: 0.135, curl: 0.034, roll: 0.5 },
    { turn: 3.2, len: 0.175, curl: 0.012, roll: 0 },
    { turn: 4.75, len: 0.145, curl: 0.028, roll: 2.7 },
  ];
  for (const { turn, len, curl, roll } of strips)
    b.grid(8, 26, CELL.peel, (u, v) => {
      const side = u * 2 - 1;
      // Out of the crown, over a soft shoulder, down to the floor, and a curl at the tip.
      const out = 0.008 + len * (v - 0.10 * Math.sin(v * Math.PI));
      const up = 0.054 * Math.pow(1 - ease(0, 0.52, v), 1.1) + 0.014 * Math.sin(ease(0.0, 0.4, v) * Math.PI) + curl * ease(0.62, 1, v) ** 2;
      const half = mix(0.0125, 0.024, ease(0, 0.4, v)) * Math.pow(Math.max(0, 1 - Math.pow(v, 5)), 0.8) + 0.0015;
      const a = roll * ease(0.3, 0.8, v);
      const cup = -0.010 * side * side * (1 - 0.35 * v);
      const across = -side * half;
      const x = across * Math.cos(a) - cup * Math.sin(a);
      const y = across * Math.sin(a) + cup * Math.cos(a) + Math.sin(a) * half * 0.9;
      const bend = 0.022 * Math.sin(v * 2.6 + turn * 3) * v;
      const c = Math.cos(turn);
      const s = Math.sin(turn);
      return [c * out - s * (x + bend), up + y + 0.01, s * out + c * (x + bend)].map((k) => k * BIG) as V3;
    });
  // The stem, bent over and cut off dark at the end.
  b.grid(10, 9, CELL.peel, (u, v) => {
    const a = u * Math.PI * 2;
    const r = v > 0.97 ? 0.0005 : mix(0.0135, 0.0062, ease(0, 0.6, v)) + 0.0016 * ease(0.75, 0.9, v);
    const h = Math.min(v, 0.9) / 0.9;
    return [Math.cos(a) * r + 0.016 * h * h, 0.056 + 0.040 * h, Math.sin(a) * r + 0.006 * h].map((k) => k * BIG) as V3;
  }, (u, v) => [0.3 + u * 0.4, 0.06 - v * 0.06]);
  return b.done();
}

/** Half a page of newspaper: a centre fold, creases, corners lifting. */
export function news() {
  const w = 0.30;
  const h = 0.215;
  return new Builder()
    .grid(30, 22, CELL.news, (u, v) => {
      const x = (u - 0.5) * w;
      const z = (v - 0.5) * h;
      const fold = 0.016 * Math.exp(-Math.abs(x) * 34);
      const lift = 0.055 * Math.pow(Math.max(0, u + v - 1.35) / 0.65, 2) + 0.03 * Math.pow(Math.max(0, 0.45 - u - (1 - v)) / 0.45, 2);
      return [x * 0.97, fold + lift + 0.0036 * bump(x * 34, z * 34, 1.2), z];
    })
    .done();
}

function lathe(b: Builder, cell: number, rings: [r: number, y: number, v: number][], dent: (a: number, y: number) => number = () => 1) {
  b.grid(36, rings.length - 1, cell, (u, v) => {
    const [r, y] = rings[Math.round(v * (rings.length - 1))];
    const a = u * Math.PI * 2;
    const d = r * dent(a, y);
    return [Math.cos(a) * d, y, Math.sin(a) * d];
  }, (u, v) => [u, rings[Math.round(v * (rings.length - 1))][2]]);
}

/** Paper coffee cup with its sleeve and lid. */
export function cup() {
  const b = new Builder();
  lathe(b, CELL.cup, [
    [0.0005, 0.004, 0.99], [0.027, 0.004, 0.98], [0.0285, 0, 0.96], [0.0305, 0.02, 0.8], [0.0318, 0.03, 0.72], [0.0332, 0.031, 0.7],
    [0.0375, 0.075, 0.35], [0.0365, 0.0765, 0.33], [0.0395, 0.104, 0.16], [0.0425, 0.105, 0.14], [0.0425, 0.111, 0.1],
    [0.039, 0.112, 0.08], [0.0375, 0.119, 0.05], [0.034, 0.12, 0.03], [0.033, 0.1165, 0.02], [0.0005, 0.1165, 0.0],
  ], (a, y) => 1 - 0.10 * Math.exp(-Math.pow((y - 0.055) / 0.025, 2)) * Math.max(0, Math.cos(a - 1)) ** 3);
  return b.done();
}

/** Drinks can, stepped on once. */
export function can() {
  const b = new Builder();
  const rings: [number, number, number][] = [[0.0005, 0.006, 1], [0.022, 0.004, 0.97], [0.025, 0, 0.95], [0.0315, 0.010, 0.9]];
  for (let i = 1; i < 12; i++) rings.push([0.0325, 0.010 + 0.092 * (i / 12), 0.9 - 0.78 * (i / 12)]);
  rings.push([0.0325, 0.102, 0.12], [0.0275, 0.113, 0.07], [0.0278, 0.116, 0.05], [0.0255, 0.116, 0.04], [0.025, 0.112, 0.03], [0.0005, 0.112, 0]);
  lathe(b, CELL.can, rings, (a, y) => {
    const m = Math.exp(-Math.pow((y - 0.058 - 0.008 * Math.sin(a * 2)) / 0.02, 2));
    return 1 - m * (0.34 * Math.max(0, Math.cos(a)) ** 2 + 0.05 * Math.abs(Math.sin(a * 5)));
  });
  return b.done();
}

/** Empty crisp packet: two crinkled skins of foil, torn open at one end. */
export function crisps() {
  const b = new Builder();
  const w = 0.135;
  const h = 0.185;
  for (const s of [1, -1])
    b.grid(18, 24, CELL.crisps, (u, v) => {
      const uu = s > 0 ? u : 1 - u;
      const x = (uu - 0.5) * w;
      const z = (v - 0.5) * h;
      const belly = Math.pow(Math.sin(uu * Math.PI), 0.6) * (Math.pow(Math.max(0, Math.sin(v * Math.PI)), 0.6) + 0.55 * ease(0.8, 1, v));
      const c = Math.sin(uu * Math.PI);
      return [x * (1 - 0.07 * Math.sin(v * Math.PI)), s * belly * (0.017 + 0.0045 * bump(x * 52, z * 44, s)) + 0.007 * bump(x * 18, z * 20, 3) * c, z];
    });
  return b.done();
}

export function ticket() {
  return new Builder()
    .grid(12, 6, CELL.ticket, (u, v) => {
      const x = (u - 0.5) * 0.088;
      return [x, 0.014 * Math.pow(Math.abs(u - 0.42) * 1.7, 2) + 0.002 * v, (v - 0.5) * 0.054];
    })
    .done();
}

/** A page screwed up into a ball. */
export function ball() {
  return new Builder()
    .grid(26, 18, CELL.news, (u, v) => {
      const a = -u * Math.PI * 2;
      const t = v * Math.PI;
      const d: V3 = [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)];
      let r = 1;
      for (let i = 0; i < 9; i++) {
        const q = Math.sin(i * 12.9) * 3 + i;
        const k = d[0] * Math.sin(q) + d[1] * Math.cos(q * 1.7) + d[2] * Math.sin(q * 2.3 + 1);
        r -= 0.05 * Math.abs(Math.sin(k * 3.1 + i));
      }
      return [d[0] * r * 0.044, d[1] * r * 0.037, d[2] * r * 0.042];
    }, (u, v) => [u * 1.0, v])
    .done();
}

/** Dry plane-tree leaf, blown down the stairs from the street. */
export function leaf() {
  return new Builder()
    .grid(14, 18, CELL.leaf, (u, v) => {
      const side = u * 2 - 1;
      const lobes = 1 + 0.26 * Math.cos(v * 19) * (1 - v * 0.6);
      const half = 0.034 * Math.pow(Math.sin(Math.pow(v, 0.62) * Math.PI), 0.8) * lobes + 0.0009;
      return [side * half, 0.013 * side * side + 0.018 * (v - 0.45) ** 2 * 3 + 0.0015 * bump(side * 5, v * 9, 2), (v - 0.5) * 0.092];
    })
    .done();
}

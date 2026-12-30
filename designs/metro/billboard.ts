import { BILLBOARD } from "./content";

/** The printed panel: a flat colour, one line set as large as it will go, and a name. */
export function drawBillboard(w: number, h: number, font: string) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const x = c.getContext("2d")!;
  x.fillStyle = BILLBOARD.color;
  x.fillRect(0, 0, w, h);
  x.fillStyle = BILLBOARD.ink;
  const portrait = h > w * 0.6;
  const pad = portrait ? w * 0.08 : h * 0.14;
  const lines = portrait ? BILLBOARD.narrow : [BILLBOARD.headline];
  const set = (size: number) => (x.font = `400 ${size}px ${font}`);
  set(100);
  const size = ((w - pad * 2) * 100) / Math.max(...lines.map((l) => x.measureText(l).width));
  set(size);
  lines.forEach((l, i) => x.fillText(l, pad, portrait ? pad + size * (0.8 + i * 1.04) : h * 0.54));
  set(portrait ? w * 0.06 : h * 0.09);
  x.fillText(BILLBOARD.note, pad, h - pad);
  return c;
}

/** The neon lettering, as light: red holds the glass tube, green its tight glow, blue its wide one. */
export function drawNeon(font: string) {
  const c = document.createElement("canvas");
  const x = c.getContext("2d")!;
  const face = `400 150px ${font}`;
  x.font = face;
  c.width = Math.ceil(x.measureText(BILLBOARD.neon).width + 230);
  c.height = 300; // resizing clears the font, so it is set again below
  x.fillStyle = "#000";
  x.fillRect(0, 0, c.width, c.height);
  x.font = face;
  x.globalCompositeOperation = "lighter";
  const left = 115;
  const base = 196;
  x.fillStyle = "#f00";
  x.fillText(BILLBOARD.neon, left, base);
  // Shadows of letters parked off the canvas: a blur that works in every browser.
  x.fillStyle = "#fff";
  x.shadowOffsetX = c.width * 2;
  for (const [color, blur] of [["#0f0", 13], ["#00f", 80]] as const) {
    x.shadowColor = color;
    x.shadowBlur = blur;
    x.fillText(BILLBOARD.neon, left - c.width * 2, base);
  }
  return c;
}

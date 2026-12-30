/** Paints the 4 x 2 atlas the litter meshes are wrapped in. Order matches CELL. */
export function litterArt() {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = S * 4;
  c.height = S * 2;
  const x = c.getContext("2d")!;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const cell = (i: number, paint: () => void) => {
    x.save();
    x.translate((i % 4) * S, Math.floor(i / 4) * S);
    x.beginPath();
    x.rect(0, 0, S, S);
    x.clip();
    paint();
    x.restore();
  };
  const fill = (color: string | CanvasGradient) => {
    x.fillStyle = color;
    x.fillRect(0, 0, S, S);
  };
  const specks = (n: number, color: string, size: number, stretch = 1) => {
    x.fillStyle = color;
    for (let i = 0; i < n; i++) {
      x.globalAlpha = 0.15 + rnd() * 0.6;
      x.beginPath();
      const r = size * (0.2 + rnd() * rnd());
      x.ellipse(rnd() * S, rnd() * S, r, r * stretch * (0.6 + rnd()), rnd() * 0.4, 0, 7);
      x.fill();
    }
    x.globalAlpha = 1;
  };
  const down = (...stops: [number, string][]) => {
    const g = x.createLinearGradient(0, 0, 0, S);
    stops.forEach(([t, s]) => g.addColorStop(t, s));
    return g;
  };

  cell(0, () => {
    fill("#c9c5b8");
    x.fillStyle = "#1d1c1b";
    x.font = "700 62px Georgia, serif";
    x.fillText("The Evening Line", 18, 62, 476);
    x.fillRect(18, 76, 476, 3);
    x.font = "700 33px Georgia, serif";
    x.fillText("Last train leaves early", 18, 116, 300);
    x.fillStyle = "#55534f";
    x.fillRect(18, 132, 300, 170);
    for (let i = 0; i < 420; i++) {
      x.fillStyle = `rgba(${rnd() < 0.5 ? "20,20,20" : "190,186,176"},${rnd() * 0.35})`;
      x.fillRect(18 + rnd() * 280, 132 + rnd() * 150, 4 + rnd() * 34, 3 + rnd() * 20);
    }
    x.fillStyle = "#3b3a38";
    for (let col = 0; col < 4; col++)
      for (let y = col > 2 ? 104 : 318; y < 500; y += 8) x.fillRect(18 + col * 121, y, 108 * (rnd() < 0.12 ? 0.5 : 0.93 + rnd() * 0.07), 3.4);
    specks(60, "#8b7a58", 26);
  });

  cell(1, () => {
    fill(down([0, "#6a5a22"], [0.05, "#93902f"], [0.14, "#d9ab1f"], [0.6, "#e2ae1c"], [0.9, "#b98a1d"], [1, "#2e2010"]));
    for (let i = 0; i < 34; i++) {
      x.strokeStyle = `rgba(120,78,14,${0.05 + rnd() * 0.16})`;
      x.lineWidth = 1 + rnd() * 5;
      const u = rnd() * S;
      x.beginPath();
      x.moveTo(u, 0);
      x.bezierCurveTo(u + 14, S * 0.3, u - 14, S * 0.6, u + rnd() * 20, S);
      x.stroke();
    }
    specks(210, "#4a2c0c", 9, 1.8);
    specks(16, "#2f1c0a", 30, 1.5);
  });

  cell(2, () => {
    fill(down([0, "#a89a62"], [0.15, "#d8cc9f"], [0.8, "#cfbf8b"], [1, "#6d5730"]));
    for (let i = 0; i < 46; i++) {
      x.strokeStyle = `rgba(${rnd() < 0.5 ? "250,242,212" : "140,112,60"},${0.1 + rnd() * 0.25})`;
      x.lineWidth = 2 + rnd() * 6;
      const u = rnd() * S;
      x.beginPath();
      x.moveTo(u, 0);
      x.lineTo(u + (rnd() - 0.5) * 30, S);
      x.stroke();
    }
    specks(50, "#7a5a2c", 18, 1.6);
  });

  cell(3, () => {
    fill("#d5d2c9");
    x.fillStyle = "#17181a";
    x.fillRect(0, 0, S, S * 0.15);
    x.fillStyle = "#8a6440";
    x.fillRect(0, S * 0.34, S, S * 0.37);
    for (let i = 0; i < 90; i++) {
      x.fillStyle = `rgba(50,30,12,${rnd() * 0.14})`;
      x.fillRect((i / 90) * S, S * 0.34, 2.6, S * 0.37);
    }
    x.fillStyle = "#2c1c10";
    x.textAlign = "center";
    x.font = "700 60px Georgia, serif";
    for (const u of [0.25, 0.75]) x.fillText("Platform 2", S * u, S * 0.55, 210);
    x.strokeStyle = "rgba(74,42,18,.75)";
    x.lineWidth = 7;
    x.beginPath();
    x.moveTo(120, S * 0.14);
    x.bezierCurveTo(128, S * 0.22, 112, S * 0.26, 122, S * 0.34);
    x.stroke();
    x.textAlign = "left";
  });

  cell(4, () => {
    fill("#a9adb0");
    const g = x.createLinearGradient(0, S * 0.12, 0, S * 0.9);
    g.addColorStop(0, "#0e5c62");
    g.addColorStop(1, "#0a3a47");
    x.fillStyle = g;
    x.fillRect(0, S * 0.12, S, S * 0.78);
    x.fillStyle = "#e9e4d6";
    x.save();
    x.translate(0, S * 0.5);
    x.font = "italic 700 104px Georgia, serif";
    for (const u of [0.04, 0.54]) x.fillText("Fizz", S * u, 28, 230);
    x.restore();
    x.fillStyle = "#e07a2c";
    x.fillRect(0, S * 0.62, S, 16);
    x.fillRect(0, S * 0.66, S, 5);
    specks(70, "#c9ced0", 7);
  });

  cell(5, () => {
    fill(down([0, "#c5cacd"], [0.05, "#c5cacd"], [0.055, "#1d4f9c"], [0.94, "#143a78"], [0.945, "#c5cacd"], [1, "#c5cacd"]));
    x.fillStyle = "#e8c33a";
    x.beginPath();
    x.ellipse(S / 2, S * 0.36, 185, 92, -0.12, 0, 7);
    x.fill();
    x.fillStyle = "#7c1717";
    x.textAlign = "center";
    x.font = "italic 900 96px Georgia, serif";
    x.save();
    x.translate(S / 2, S * 0.4);
    x.rotate(-0.12);
    x.fillText("Crisps", 0, 0, 320);
    x.restore();
    x.fillStyle = "#e4dfd0";
    x.font = "700 34px Arial, sans-serif";
    x.fillText("SEA SALT", S / 2, S * 0.62);
    for (let i = 0; i < 6; i++) {
      x.fillStyle = "#d9a441";
      x.beginPath();
      x.ellipse(110 + i * 58, S * 0.77 + (i % 2) * 22, 42, 30, i, 0, 7);
      x.fill();
    }
    x.textAlign = "left";
  });

  cell(6, () => {
    fill("#d8cfae");
    x.fillStyle = "#c4591f";
    x.fillRect(0, 0, S, 118);
    x.fillStyle = "#f3ead2";
    x.font = "700 84px Arial, sans-serif";
    x.fillText("METRO", 28, 90);
    x.fillStyle = "#2a2723";
    x.font = "700 64px 'Courier New', monospace";
    x.fillText("SINGLE", 28, 210);
    x.font = "400 44px 'Courier New', monospace";
    x.fillText("ZONE 1  30 DEC", 28, 274, 450);
    x.fillStyle = "#1c1a18";
    x.fillRect(0, 372, S, 86);
    specks(36, "#6b5c3a", 16);
  });

  cell(7, () => {
    fill(down([0, "#6b4219"], [0.5, "#8a5520"], [1, "#4b2b10"]));
    specks(130, "#33200d", 20);
    x.strokeStyle = "rgba(206,152,86,.7)";
    x.lineWidth = 9;
    x.beginPath();
    x.moveTo(S / 2, 0);
    x.lineTo(S / 2, S);
    x.stroke();
    x.lineWidth = 4;
    for (let y = 40; y < S; y += 62)
      for (const s of [-1, 1]) {
        x.beginPath();
        x.moveTo(S / 2, y + 60);
        x.lineTo(S / 2 + s * 240, y - 40);
        x.stroke();
      }
  });
  return c;
}

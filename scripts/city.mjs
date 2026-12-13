// Draw a fictional isometric street grid. No geographic data is used.
let seed = 19;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let out =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 610"><rect width="700" height="610" fill="#e7e9e2"/>';
const xy = (x, y, h = 0) => [350 + x - y, 305 + 0.55 * (x + y) - h];
function poly(points, color) {
  out +=
    '<polygon fill="' +
    color +
    '" points="' +
    points
      .map((p) =>
        xy(...p)
          .map((n) => n.toFixed(1))
          .join(","),
      )
      .join(" ") +
    '"/>';
}
function rect(x, y, w, d, c, h = 0) {
  poly(
    [
      [x, y, h],
      [x + w, y, h],
      [x + w, y + d, h],
      [x, y + d, h],
    ],
    c,
  );
}
function box(
  x,
  y,
  w,
  d,
  h,
  top = "#fffef7",
  left = "#d7dcd5",
  right = "#bdc9c6",
  z = 0,
) {
  poly(
    [
      [x, y + d, z],
      [x + w, y + d, z],
      [x + w, y + d, z + h],
      [x, y + d, z + h],
    ],
    left,
  );
  poly(
    [
      [x + w, y, z],
      [x + w, y + d, z],
      [x + w, y + d, z + h],
      [x + w, y, z + h],
    ],
    right,
  );
  rect(x, y, w, d, top, h + z);
}
function tree(x, y) {
  const [cx, cy] = xy(x, y);
  out +=
    '<ellipse cx="' +
    (cx + 4) +
    '" cy="' +
    cy +
    '" rx="8" ry="3" fill="#799c88" opacity=".22"/><path d="M' +
    cx +
    " " +
    cy +
    'v-11" stroke="#818979" stroke-width="2"/><ellipse cx="' +
    cx +
    '" cy="' +
    (cy - 11) +
    '" rx="6" ry="9" fill="' +
    (rand() > 0.5 ? "#76ac8d" : "#92c197") +
    '"/><ellipse cx="' +
    (cx - 1.8) +
    '" cy="' +
    (cy - 13) +
    '" rx="4" ry="6" fill="#c2daaa" opacity=".63"/>';
}
function building(x, y, w, d, h) {
  rect(x + 5, y + 6, w, d, "#b9c9bf");
  const glass = rand() < 0.25;
  box(
    x,
    y,
    w,
    d,
    h,
    "#fffcf4",
    glass ? "#b9d3ce" : "#dce1db",
    glass ? "#91b6b8" : "#b5c2be",
  );
  for (let i = 6; i < h - 3; i += 8) {
    for (let j = 4; j < w - 3; j += 7)
      poly(
        [
          [x + j, y + d, i],
          [x + j + 4, y + d, i],
          [x + j + 4, y + d, i + 4],
          [x + j, y + d, i + 4],
        ],
        glass ? "#e2eeea" : "#b7c9c5",
      );
    for (let j = 4; j < d - 3; j += 7)
      poly(
        [
          [x + w, y + j, i],
          [x + w, y + j + 4, i],
          [x + w, y + j + 4, i + 4],
          [x + w, y + j, i + 4],
        ],
        glass ? "#c1dbd8" : "#97adae",
      );
  }
  rect(x + 3, y + 3, w - 6, d - 6, "#e8ede6", h);
  if (rand() > 0.3)
    box(x + 6, y + 6, w * 0.4, d * 0.4, 4, undefined, undefined, undefined, h);
}
rect(-2, -950, 127, 1900, "#aedbdc");
for (let i = 0; i < 270; i++)
  rect(2 + rand() * 112, rand() * 1550 - 800, 0.9, rand() * 35, "#c9ebea");
for (let j = -6; j <= 6; j++)
  for (let i = -6; i <= 6; i++) {
    const x = i * 120,
      y = j * 120;
    if (i === 0) continue;
    rect(x, y, 120, 120, "#fcfcf6");
    rect(x + 4, y + 4, 112, 112, "#d3dbd5");
    rect(x + 18, y + 18, 84, 84, "#edf0e9");
    for (let k = 0; k < 6; k++) {
      rect(x + 8, y + k * 20, 1.3, 10, "white");
      rect(x + k * 20, y + 8, 10, 1.3, "white");
    }
    if (rand() > 0.5) rect(x + 10, y + 45, 4, 10, "#94aaa8");
  }
for (const y of [-240, 0, 240]) {
  box(-2, y - 2, 144, 23, 7, "#fafbf3");
  rect(-2, y + 1, 144, 16, "#c7d4d0", 7);
  for (let i = 0; i < 9; i++) rect(i * 16, y + 9, 9, 1, "white", 7);
}
for (let s = -10; s < 10; s++)
  for (let i = -6; i <= 6; i++) {
    const j = s - i,
      x = i * 120 + 21,
      y = j * 120 + 21;
    const [u, v] = xy(x, y);
    if (i === 0 || u < -110 || u > 810 || v < -120 || v > 740) continue;
    const park = rand() < 0.25 || (i === -1 && j === 0);
    if (park) {
      rect(x, y, 78, 78, "#c6dfbb");
      rect(x + 31, y, 6, 78, "#f7f4dc");
      rect(x, y + 36, 78, 5, "#f7f4dc");
    }
    for (let a = 0; a < 2; a++)
      for (let b = 0; b < 2; b++) {
        const xx = x + a * 40,
          yy = y + b * 40;
        if (park || rand() < 0.19) {
          for (let k = 0; k < 5; k++) tree(xx + rand() * 28, yy + rand() * 29);
        } else
          building(
            xx,
            yy,
            23 + rand() * 12,
            23 + rand() * 12,
            14 + Math.floor(rand() ** 2 * 7) * 9,
          );
      }
    for (let k = 0; k < 4; k++) tree(x + k * 21, y + 79);
  }
out += "</svg>";
import { writeFileSync } from "node:fs";
writeFileSync("public/city.svg", out);

// Illustrative campus models in metres, Y up. Colours are linear RGB.
import { model } from "./model.mjs";
const palette = {
  hospital: [0.96, 0.025, 0.04, 1],
  police: [0.025, 0.21, 0.95, 1],
  fire: [1, 0.21, 0.01, 1],
  shelter: [0.01, 0.62, 0.29, 1],
};
for (const [kind, accent] of Object.entries(palette)) {
  model(
    "public/" + kind + ".gltf",
    [
      [0.98, 0.97, 0.9, 1],
      [0.035, 0.095, 0.15, 1],
      accent,
      [0.34, 0.44, 0.49, 1],
      [0.08, 0.32, 0.13, 1],
      [0.04, 0.06, 0.08, 1],
    ],
    (box) => {
      box(3, 0, 0.55, 0, 44, 1.1, 34);
      box(5, 0, 1.14, 12, 43, 0.2, 7);
      function wing(x, z, w, d, floors) {
        for (let i = 0; i < floors; i++) {
          const y = i * 3.9 + 1.25;
          box(1, x, y + 1.55, z, w, 3.1, d);
          box(0, x, y + 3.45, z, w + 0.8, 0.8, d + 0.8);
        }
        const roof = 1.25 + floors * 3.9;
        box(2, x, roof, z, w + 0.85, 0.6, d + 0.85);
        box(0, x, roof + 0.6, z, w - 0.4, 0.8, d - 0.4);
        box(3, x - 3, roof + 1.8, z - 3, 4, 2, 3);
        return roof + 1;
      }
      const top = wing(
        -5,
        -3,
        20,
        17,
        kind === "hospital" ? 9 : kind === "police" ? 6 : 3,
      );
      wing(11, -6, 11, 14, kind === "shelter" ? 3 : 2);
      box(0, 0, 4, 6, 13, 6, 4);
      box(1, 0, 3, 8, 7, 4, 0.5);
      box(2, 0, 7, 7, 16, 1, 7);
      if (kind === "hospital") {
        box(2, -5, top + 0.25, -2, 12, 0.5, 3);
        box(2, -5, top + 0.25, -2, 3, 0.5, 12);
        box(0, -5, top - 6, 5.9, 10, 10, 1);
        box(2, -5, top - 6, 6.5, 7, 2, 0.5);
        box(2, -5, top - 6, 6.5, 2, 7, 0.5);
      } else if (kind === "fire") {
        for (const x of [8, 12, 16]) box(2, x, 4, 2, 3, 6, 3);
        box(0, 13, 14, -6, 5, 16, 6);
        box(2, 13, 22, -6, 6, 2, 7);
      } else if (kind === "shelter") {
        for (let i = 0; i < 5; i++) box(2, -5, top + i, -3, 22 - i * 4, 1, 19);
      } else {
        box(3, 0, top + 5, -6, 0.6, 10, 0.6);
        box(2, 2, top + 9, -6, 4, 2, 0.6);
      }
      for (const x of [-19, 19])
        for (const z of [-12, 0, 7]) {
          box(5, x, 3, z, 1.1, 4, 1.1);
          box(4, x, 6, z, 4, 5, 4);
        }
      for (const x of [-15, -10, 10, 15]) {
        box(0, x, 2, 12, 2.5, 1.5, 4.2);
        box(1, x, 3, 12, 2, 1, 2.5);
      }
    },
  );
}

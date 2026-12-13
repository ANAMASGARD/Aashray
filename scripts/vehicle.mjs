// Original low-poly rescue van. Dimensions in metres, Y up.
import { writeFileSync } from "node:fs";
const corners = [
  -1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1,
  1, 1,
];
const indices = [
  0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3,
  7, 2, 7, 6, 3, 0, 4, 3, 4, 7,
];
const bytes = Buffer.concat([
  Buffer.from(new Float32Array(corners).buffer),
  Buffer.from(indices),
]);
const nodes = [];
function part(mesh, x, y, z, w, h, d) {
  nodes.push({ mesh, translation: [x, y, z], scale: [w / 2, h / 2, d / 2] });
}
part(0, 0, 1.45, -0.65, 2.2, 2.1, 3.6);
part(0, 0, 1, 1.8, 2, 1.1, 1.6);
part(1, 0, 1.85, 1.6, 1.93, 0.7, 1.08);
part(0, 0, 2.23, 1.6, 2, 0.1, 1.14);
part(2, 0, 2.37, 1.6, 1.53, 0.19, 0.35);
part(2, 0, 0.98, -0.65, 2.23, 0.35, 3.62);
part(2, 0, 2.52, -0.65, 1.5, 0.07, 0.42);
part(2, 0, 2.52, -0.65, 0.42, 0.07, 1.5);
for (const x of [-1, 1]) {
  for (const z of [-1.45, 1.65]) part(1, x, 0.4, z, 0.34, 0.8, 0.8);
  part(3, x * 0.7, 1.15, 2.62, 0.45, 0.2, 0.06);
  part(4, x * 0.78, 2.37, 1.6, 0.34, 0.2, 0.37);
}
const materials = [
  [1, 0.99, 0.95, 1],
  [0.05, 0.09, 0.13, 1],
  [0.92, 0.06, 0.03, 1],
  [1, 0.8, 0.2, 1],
  [0.03, 0.22, 0.85, 1],
].map((baseColorFactor) => ({
  doubleSided: true,
  pbrMetallicRoughness: {
    baseColorFactor,
    metallicFactor: 0,
    roughnessFactor: 0.8,
  },
}));
writeFileSync(
  "public/rescue.gltf",
  JSON.stringify({
    asset: { version: "2.0", generator: "Aashray" },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    materials,
    meshes: materials.map((_, material) => ({
      primitives: [{ attributes: { POSITION: 0 }, indices: 1, material }],
    })),
    buffers: [
      {
        uri: "data:application/octet-stream;base64," + bytes.toString("base64"),
        byteLength: bytes.length,
      },
    ],
    bufferViews: [
      { buffer: 0, byteLength: 96, target: 34962 },
      { buffer: 0, byteOffset: 96, byteLength: 36, target: 34963 },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 8,
        type: "VEC3",
        min: [-1, -1, -1],
        max: [1, 1, 1],
      },
      { bufferView: 1, componentType: 5121, count: 36, type: "SCALAR" },
    ],
  }),
);

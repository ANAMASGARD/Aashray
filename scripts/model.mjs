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
export function model(path, palette, build) {
  const nodes = [];
  function part(mesh, x, y, z, w, h, d) {
    nodes.push({ mesh, translation: [x, y, z], scale: [w / 2, h / 2, d / 2] });
  }
  build(part);
  const materials = palette.map((baseColorFactor) => ({
    doubleSided: true,
    pbrMetallicRoughness: {
      baseColorFactor,
      metallicFactor: 0,
      roughnessFactor: 0.8,
    },
  }));
  writeFileSync(
    path,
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
          uri:
            "data:application/octet-stream;base64," + bytes.toString("base64"),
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
}

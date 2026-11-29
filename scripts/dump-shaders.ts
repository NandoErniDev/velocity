/** Writes every shader used by the game to /tmp/pw/shaders for offline validation. */
import fs from "node:fs";
import * as THREE from "three";
import { makeFloorMaterial, makePadMaterial, makeRailMaterial, makeSkyMaterial, makeSurfaceMaterial, GradeShader } from "../src/game/materials";
import { TRACKS } from "../src/game/tracks";
import { buildCraft } from "../src/game/craft";

const dir = "/tmp/pw/shaders";
fs.mkdirSync(dir, { recursive: true });
const write = (name: string, vert: string, frag: string) => {
  fs.writeFileSync(`${dir}/${name}.vert`, vert);
  fs.writeFileSync(`${dir}/${name}.frag`, frag);
};

const p = TRACKS[0].palette;
write("surface", makeSurfaceMaterial(p, 0.001).vertexShader, makeSurfaceMaterial(p, 0.001).fragmentShader);
write("rail", makeRailMaterial(0xffffff, 0.001, 0x000000).vertexShader, makeRailMaterial(0xffffff, 0.001, 0x000000).fragmentShader);
write("pad", makePadMaterial(0xffffff).vertexShader, makePadMaterial(0xffffff).fragmentShader);
write("sky", makeSkyMaterial("cloudline", p).vertexShader, makeSkyMaterial("cloudline", p).fragmentShader);
write("floor", makeFloorMaterial("cloudline", p, 0.001).vertexShader, makeFloorMaterial("cloudline", p, 0.001).fragmentShader);
write("grade", GradeShader.vertexShader, GradeShader.fragmentShader);

const craft = buildCraft({
  id: "x",
  name: "X",
  klass: "",
  tag: "",
  blurb: "",
  accel: 1,
  topSpeed: 1,
  handling: 1,
  grip: 1,
  boost: 1,
  boostPower: 1,
  driftCharge: 1,
  mass: 1,
  stats: { speed: 1, accel: 1, boost: 1, handling: 1 },
  colors: { hull: 0xffffff, accent: 0xffffff, glow: 0xffffff, trim: 0xffffff },
  shape: { length: 6, width: 3, height: 1, nose: 1, fins: 2, engines: 1, wings: true },
  unlock: { kind: "default" },
});
craft.group.traverse((o) => {
  const m = o as THREE.Mesh;
  if (m.isMesh && (m.material as THREE.ShaderMaterial).isShaderMaterial) {
    const mat = m.material as THREE.ShaderMaterial;
    write("underglow", mat.vertexShader, mat.fragmentShader);
  }
});

console.log("wrote shaders to", dir);

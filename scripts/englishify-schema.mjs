// Genera los tipos en INGLÉS de la v2 a partir del mapa autoritativo del backend
// (cmr-be/src/core/api-ingles/campos.ts). NO es un parche: reescribe las CLAVES de
// propiedad de lib/api/schema.d.ts al inglés que la v2 devuelve de verdad, para que
// tsc avise de cada campo mal leído. Reutilizable tras `gen:api`.
import fs from "node:fs";
import path from "node:path";

// The backend's field dictionary. Default: the first `cmr-be/` found walking up from this repo (so it
// also works from a worktree, e.g. cmr-fe/.worktrees/x); override with CMR_BE_CAMPOS=<path to campos.ts>
// (e.g. `git -C ../cmr-be show origin/main:src/core/api-ingles/campos.ts > …`, when the local cmr-be is
// on a branch that does not match the API the types are generated from).
const CAMPOS = "cmr-be/src/core/api-ingles/campos.ts";
function findCampos() {
  for (let dir = path.resolve(import.meta.dirname, ".."); ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, CAMPOS);
    if (fs.existsSync(candidate)) return candidate;
    if (path.dirname(dir) === dir)
      throw new Error(`${CAMPOS} not found above ${import.meta.dirname}: set CMR_BE_CAMPOS`);
  }
}
const BE = process.env.CMR_BE_CAMPOS ?? findCampos();
const SCHEMA = "lib/api/schema.d.ts";

const src = fs.readFileSync(BE, "utf8");
// Extraer el objeto CAMPOS_EN_INGLES { es: 'en', ... }
const block = src.slice(src.indexOf("CAMPOS_EN_INGLES"));
const body = block.slice(block.indexOf("{") + 1, block.indexOf("\n};"));
const MAP = {};
for (const m of body.matchAll(/^\s*([A-Za-z0-9_]+):\s*'([^']+)'/gm)) MAP[m[1]] = m[2];
console.log("campos en el mapa:", Object.keys(MAP).length);

let schema = fs.readFileSync(SCHEMA, "utf8");
let hits = 0;
// Renombrar SOLO líneas de clave de propiedad: `    <clave>?: ` o `    "<clave>"?: `.
// Las claves españolas solo aparecen como campos reales (las claves estructurales de
// openapi son inglesas), así que el renombre global por el mapa es seguro.
schema = schema.replace(
  /^(\s*)(["']?)([A-Za-z0-9_]+)\2(\??):/gm,
  (full, indent, q, key, opt) => {
    if (Object.prototype.hasOwnProperty.call(MAP, key)) {
      hits++;
      return `${indent}${q}${MAP[key]}${q}${opt}:`;
    }
    return full;
  },
);
console.log("claves de propiedad renombradas:", hits);
fs.writeFileSync(SCHEMA, schema);

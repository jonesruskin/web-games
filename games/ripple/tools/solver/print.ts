/** Print an island's history as ASCII maps, for designing islands and commissions. */
import { THIMBLE } from "../../src/content/islands";
import { computeHistory, snapshotAt, type Snapshot } from "../../src/sim/history";
import { Building, Terrain, type Nudge } from "../../src/sim/types";
import { parseIsland } from "../../src/sim/world";

const island = parseIsland(THIMBLE);
const nudges = JSON.parse(process.argv[2] ?? "[]") as Nudge[];
const years = (process.argv[3] ?? "1900,1920,1940,1960,1980,2000,2050,2100").split(",").map(Number);
const h = computeHistory(island, nudges);

function glyph(s: Snapshot, i: number): string {
  const b = s.building[i];
  if (b === Building.Dock) return "D";
  if (b === Building.House) return "H";
  if (b === Building.Farm) return "=";
  if (b === Building.Mill) return "M";
  if (b === Building.Bakery) return "B";
  if (b === Building.Ruin) return "x";
  if (s.boulder[i]) return "o";
  if (s.dam[i]) return "#";
  const t = s.terrain[i];
  if (t === Terrain.Forest) return (s.forestAge[i] ?? 0) >= 6 ? "f" : "'";
  return ["~", ".", "f", "k", "s", "r", "p"][t ?? 0] ?? "?";
}
for (const y of years) {
  const s = snapshotAt(h, y);
  console.info(`--- ${y}  families: ${s.families.join(",")}  households: ${s.households}`);
  for (let r = 0; r < island.grid.height; r++) {
    let line = r % 2 ? " " : "";
    for (let c = 0; c < island.grid.width; c++) line += glyph(s, r * island.grid.width + c) + " ";
    console.info(line);
  }
}
const keep = new Set(["dam", "arrive", "sailOn", "leave", "flood", "mill", "bakery", "fizzle", "plant", "move"]);
console.info(h.events.filter((e) => keep.has(e.kind)).map((e) => `${e.year} ${e.kind} ${e.tile} ${e.family ?? ""} ${e.building ?? ""}`).join("\n"));

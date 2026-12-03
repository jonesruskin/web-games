/** Usage: npx tsx tools/solver/cli.ts [commissionId] [yearStep] */
import { COMMISSIONS } from "../../src/content/commissions";
import { ISLANDS } from "../../src/content/islands";
import { computeHistory } from "../../src/sim/history";
import { judge } from "../../src/sim/commission";
import { parseIsland } from "../../src/sim/world";
import { searchSingles } from "./search";

const only = process.argv[2];
const step = Number(process.argv[3] ?? 5);
for (const def of COMMISSIONS) {
  if (only && only !== "all" && def.id !== only) continue;
  const islandDef = ISLANDS[def.island];
  if (!islandDef) throw new Error(`Unknown island ${def.island}`);
  const island = parseIsland(islandDef);
  const zero = judge(def, computeHistory(island)).complete;
  const t0 = performance.now();
  const r = searchSingles(island, def, step);
  const ms = Math.round(performance.now() - t0);
  console.info(`${def.id}: zero-nudge ${zero ? "SOLVES (bad)" : "fails (good)"}; ${r.solutions.length}/${r.tried} single nudges solve (${ms} ms)`);
  for (const [n] of r.solutions.slice(0, 40)) console.info("   ", JSON.stringify(n));
}

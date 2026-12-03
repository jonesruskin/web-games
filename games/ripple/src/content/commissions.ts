import type { CommissionDef } from "../sim/commission";

/**
 * Commissions (GDD Section 7). M0 has three on Thimble Isle, checked by the solver
 * (`tools/solver`): none completes untouched, each has solutions within its charges.
 */
export const COMMISSIONS: readonly CommissionDef[] = [
  {
    id: "thimble-hale",
    island: "thimble",
    from: { name: "otto", family: "hale" },
    wishes: [],
    charges: 1,
    par: 1,
    verbs: ["plant"],
  },
  {
    id: "thimble-tamsin",
    island: "thimble",
    from: { name: "ida", family: "tamsin" },
    wishes: [{ kind: "building", building: "mill", min: 1 }],
    charges: 2,
    par: 1,
    verbs: ["plant", "move"],
  },
  {
    id: "thimble-pell",
    island: "thimble",
    from: { name: "ada", family: "pell" },
    wishes: [{ kind: "households", min: 6 }],
    charges: 2,
    par: 1,
    verbs: ["plant", "move"],
  },
];

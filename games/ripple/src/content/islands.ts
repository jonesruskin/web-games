import type { IslandDef } from "../sim/types";

/**
 * Islands (GDD Section 6). Map key: `~` sea, `.` meadow, `f` forest, `k` rock, `s` sand,
 * `r` river, `R` river source, `D` dock, `o` boulder. Odd rows sit half a tile to the right.
 */
export const THIMBLE: IslandDef = {
  id: "thimble",
  seed: 1907,
  map: [
    "~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~",
    "~ ~ ~ k k R . f f ~ ~ ~ ~",
    "~ ~ k k o r . f f f ~ ~ ~",
    "~ ~ . . . r . . f . . ~ ~",
    "~ . . . . r . . . . . ~ ~",
    "~ . f . . r . . . f . s ~",
    "~ s . . . . r . . f . s ~",
    "~ s . . . . r . . . s ~ ~",
    "~ ~ s . . . r . . s D ~ ~",
    "~ ~ ~ s s s r s s s ~ ~ ~",
    "~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~",
  ],
  arrivals: [
    { family: "hale", year: 1903 },
    { family: "orr", year: 1909 },
    { family: "finch", year: 1916 },
    { family: "brook", year: 1924 },
    { family: "pell", year: 1934 },
    { family: "moss", year: 1947 },
    { family: "tamsin", year: 1961 },
    { family: "ivey", year: 1978 },
    { family: "quill", year: 1996 },
    { family: "lark", year: 2018 },
    { family: "voss", year: 2044 },
  ],
  floodYears: [1931, 1957, 1983, 2009, 2041, 2072],
};

export const ISLANDS: Readonly<Record<string, IslandDef>> = { thimble: THIMBLE };

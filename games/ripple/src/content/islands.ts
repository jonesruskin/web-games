import type { IslandDef } from "../sim/types";

/**
 * Islands (GDD Section 6). Map key: `~` sea, `.` meadow, `f` forest, `k` rock, `s` sand,
 * `r` river, `R` river source, `D` dock. Odd rows are shifted half a tile right.
 */
export const THIMBLE: IslandDef = {
  id: "thimble",
  seed: 1907,
  map: [
    "~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~",
    "~ ~ ~ ~ ~ ~ k k k k f f f ~ ~ ~ ~ ~ ~",
    "~ ~ ~ ~ k k k k R . f f f f f ~ ~ ~ ~",
    "~ ~ ~ f f k k . r . . f f f f f ~ ~ ~",
    "~ ~ f f f f . . r . . . . f f f . ~ ~",
    "~ ~ f f f . . . r . . . . . f . . ~ ~",
    "~ s f f . . . . . r . . . . . . . s ~",
    "~ s f . . . . . . r . . . . . f f s ~",
    "~ s . . . . . . . r . . . . f f f s ~",
    "~ ~ s . . . f . . r . . . . f f s ~ ~",
    "~ ~ s . . f f . . r . . . . . s ~ ~ ~",
    "~ ~ ~ s . . . . . r . . . . s s ~ ~ ~",
    "~ ~ ~ s s . . . . r . . D s ~ ~ ~ ~ ~",
    "~ ~ ~ ~ ~ s s s s r s s ~ ~ ~ ~ ~ ~ ~",
    "~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~",
  ],
  // The future grows rougher after 2000: more disasters, closer together, so late rewinds matter.
  floodYears: [1931, 1957, 1984, 2012, 2046, 2079, 2094],
  harshWinters: [1912, 1947, 1969, 1998, 2021, 2033, 2052, 2066, 2088],
  stormYears: [1938, 1976, 2003, 2027, 2058, 2084, 2097],
  fireYears: [1952, 1991, 2017, 2041, 2071],
  blightYears: [1964, 2008, 2037, 2062, 2091],
  families: ["hale", "orr", "finch", "brook", "pell", "moss", "tamsin", "ivey", "quill", "lark", "voss", "reed", "ashby", "cole", "dunn", "frost", "gray", "holt", "keane", "marsh"],
};

export const ISLANDS: Readonly<Record<string, IslandDef>> = { thimble: THIMBLE };

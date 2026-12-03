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

/**
 * Fernholm: a long green island of old woods and a winding river. Plenty of timber and farmland,
 * but bitter winters and a flood-prone valley. Unlocked after the first finished timeline.
 */
export const FERNHOLM: IslandDef = {
  id: "fernholm",
  seed: 2213,
  map: [
    "~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~",
    "~ ~ ~ f f f f f ~ ~ ~ k k k R ~ ~ ~ ~",
    "~ ~ f f f f f f f . . k k . r ~ ~ ~ ~",
    "~ f f f f . . f f . . . . r . f ~ ~ ~",
    "~ f f f . . . . . . . . . r . f f ~ ~",
    "~ s f . . . . . . . . . r . . f f s ~",
    "~ s . . . . f f . . . . r . . . f s ~",
    "~ ~ s . . f f f . . . . r . . . . s ~",
    "~ ~ s . . . f . . . . . r . f f . s ~",
    "~ s f f . . . . . . . r . f f f s ~ ~",
    "~ s f f f . . . . . . r . f f s ~ ~ ~",
    "~ ~ s f f . . . . . . r . . s ~ ~ ~ ~",
    "~ ~ ~ . D . . . . . . r s s ~ ~ ~ ~ ~",
    "~ ~ ~ ~ ~ s s s . s r ~ ~ ~ ~ ~ ~ ~ ~",
    "~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~",
  ],
  floodYears: [1926, 1951, 1977, 2003, 2030, 2058, 2084],
  harshWinters: [1918, 1936, 1955, 1974, 1995, 2014, 2032, 2050, 2069, 2087],
  stormYears: [1941, 1983, 2019, 2049, 2068, 2096],
  fireYears: [1957, 1999, 2035, 2081],
  blightYears: [1972, 2024, 2059, 2086],
  families: ["hale", "orr", "finch", "brook", "pell", "moss", "tamsin", "ivey", "quill", "lark", "voss", "reed", "ashby", "cole", "dunn", "frost", "gray", "holt", "keane", "marsh"],
};

/**
 * Cinder Key: a stony volcanic islet in the gale belt. Little timber, a short river, rich stone,
 * and storms and fires far more often. Unlocked by reaching the City era.
 */
export const CINDER: IslandDef = {
  id: "cinder",
  seed: 3301,
  map: [
    "~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~",
    "~ ~ ~ ~ ~ ~ ~ k k k k ~ ~ ~ ~ ~ ~ ~ ~",
    "~ ~ ~ ~ ~ k k k k R k k k ~ ~ ~ ~ ~ ~",
    "~ ~ ~ ~ k k k k . r . k k k ~ ~ ~ ~ ~",
    "~ ~ ~ s k k . . . r . . k k s ~ ~ ~ ~",
    "~ ~ s . . . . f . r . . . . . s ~ ~ ~",
    "~ ~ s . . . f f . . r . . . f . s ~ ~",
    "~ s . . . . f . . . r . . f f . s ~ ~",
    "~ s . . k . . . . . r . . . . . s ~ ~",
    "~ ~ s . k k . . . r . . . k . s ~ ~ ~",
    "~ ~ s . . . . . . r . . k k . s ~ ~ ~",
    "~ ~ ~ s . f f . r . . . . s s ~ ~ ~ ~",
    "~ ~ ~ ~ s s . . r . D s ~ ~ ~ ~ ~ ~ ~",
    "~ ~ ~ ~ ~ ~ s s r s ~ ~ ~ ~ ~ ~ ~ ~ ~",
    "~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~ ~",
  ],
  floodYears: [1936, 1971, 2006, 2044, 2083],
  harshWinters: [1915, 1940, 1966, 1993, 2018, 2039, 2064, 2087],
  stormYears: [1918, 1933, 1949, 1962, 1979, 1994, 2009, 2022, 2034, 2047, 2061, 2075, 2090, 2099],
  fireYears: [1928, 1946, 1967, 1985, 2004, 2025, 2042, 2057, 2073, 2092],
  blightYears: [1958, 2013, 2068],
  families: ["hale", "orr", "finch", "brook", "pell", "moss", "tamsin", "ivey", "quill", "lark", "voss", "reed", "ashby", "cole", "dunn", "frost", "gray", "holt", "keane", "marsh"],
};

export const ISLANDS: Readonly<Record<string, IslandDef>> = { thimble: THIMBLE, fernholm: FERNHOLM, cinder: CINDER };
/** The order islands appear in the picker. */
export const ISLAND_ORDER: readonly string[] = ["thimble", "fernholm", "cinder"];

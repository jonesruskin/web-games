/**
 * Odd-r offset hex grid: odd rows are shifted half a tile to the right.
 * Tiles are numbered row by row: index = row * width + col.
 */
export interface HexGrid {
  readonly width: number;
  readonly height: number;
  readonly size: number;
  /** Neighbour indices of every tile (up to 6, in a fixed order). */
  readonly neighbors: readonly (readonly number[])[];
  col(index: number): number;
  row(index: number): number;
  distance(a: number, b: number): number;
}

const EVEN_ROW: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [-1, 1],
  [0, 1],
];
const ODD_ROW: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, -1],
  [1, -1],
  [0, 1],
  [1, 1],
];

export function createGrid(width: number, height: number): HexGrid {
  const size = width * height;
  const col = (i: number) => i % width;
  const row = (i: number) => Math.floor(i / width);
  const neighbors: number[][] = [];
  for (let i = 0; i < size; i++) {
    const c = col(i);
    const r = row(i);
    const offsets = (r & 1) === 0 ? EVEN_ROW : ODD_ROW;
    const list: number[] = [];
    for (const [dc, dr] of offsets) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc >= 0 && nc < width && nr >= 0 && nr < height) list.push(nr * width + nc);
    }
    neighbors.push(list);
  }
  // Cube coordinates for distance: x = col - (row - (row & 1)) / 2, z = row, y = -x - z.
  const cubeX = (i: number) => col(i) - ((row(i) - (row(i) & 1)) >> 1);
  const distance = (a: number, b: number) => {
    const dx = cubeX(a) - cubeX(b);
    const dz = row(a) - row(b);
    const dy = -dx - dz;
    return Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz));
  };
  return { width, height, size, neighbors, col, row, distance };
}

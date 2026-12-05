/**
 * Uniform spatial hash over the square table. Stores indices into a caller-owned array.
 * Rebuilt every step for moving things; queries are by circle.
 */
export class Grid {
  private readonly cells: number[][];
  private readonly cols: number;

  constructor(
    private readonly halfSize: number,
    private readonly cellSize: number,
  ) {
    this.cols = Math.ceil((halfSize + halfSize) / cellSize) + 1;
    this.cells = Array.from({ length: this.cols * this.cols }, () => []);
  }

  clear(): void {
    for (const c of this.cells) c.length = 0;
  }

  private col(v: number): number {
    const c = Math.floor((v + this.halfSize) / this.cellSize);
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  insert(index: number, x: number, y: number): void {
    this.cells[this.col(y) * this.cols + this.col(x)]?.push(index);
  }

  /** Calls `fn` for every index whose cell overlaps the circle. May call for items outside it: check distance. */
  query(x: number, y: number, r: number, fn: (index: number) => void): void {
    const c0 = this.col(x - r);
    const c1 = this.col(x + r);
    const r0 = this.col(y - r);
    const r1 = this.col(y + r);
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const cell = this.cells[row * this.cols + col];
        if (!cell) continue;
        for (const i of cell) fn(i);
      }
    }
  }
}

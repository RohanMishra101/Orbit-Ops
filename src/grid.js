/**
 * Uniform grid over the play area (plus a margin for enemies that are still
 * outside the screen). Rebuilt every step; a bullet then only tests the
 * enemies in its own cell instead of every enemy.
 */
export class Grid {
  constructor(cell = 96, margin = 240) {
    this.cell = cell;
    this.margin = margin;
    this.cols = 0;
    this.rows = 0;
    this.cells = [];
    this.used = []; // cells that hold something, so clear() can skip the empty ones
  }

  resize(w, h) {
    this.cols = Math.ceil((w + this.margin * 2) / this.cell);
    this.rows = Math.ceil((h + this.margin * 2) / this.cell);
    const count = this.cols * this.rows;
    while (this.cells.length < count) this.cells.push([]);
    this.cells.length = count;
    for (const c of this.cells) c.length = 0;
    this.used.length = 0;
  }

  clear() {
    for (const c of this.used) c.length = 0;
    this.used.length = 0;
  }

  col(x) {
    const c = Math.floor((x + this.margin) / this.cell);
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  row(y) {
    const r = Math.floor((y + this.margin) / this.cell);
    return r < 0 ? 0 : r >= this.rows ? this.rows - 1 : r;
  }

  /** Add an item to every cell its circle (grown by `pad`) touches. */
  insert(item, pad) {
    const r = item.radius + pad;
    const c0 = this.col(item.x - r);
    const c1 = this.col(item.x + r);
    const r0 = this.row(item.y - r);
    const r1 = this.row(item.y + r);
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const cell = this.cells[row * this.cols + col];
        if (cell.length === 0) this.used.push(cell);
        cell.push(item);
      }
    }
  }

  /** Items whose padded circle may contain the point. */
  at(x, y) {
    return this.cells[this.row(y) * this.cols + this.col(x)];
  }
}

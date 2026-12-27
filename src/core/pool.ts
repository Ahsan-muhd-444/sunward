/**
 * Fixed-size object pool with dense storage.
 *
 * Live items always sit in `items[0 .. count)`, so looping over them is a plain array walk.
 * Nothing is allocated while playing, which keeps the garbage collector from causing stutter.
 */
export class Pool<T> {
  readonly items: T[];
  readonly capacity: number;
  count = 0;

  constructor(capacity: number, create: (index: number) => T) {
    this.capacity = capacity;
    this.items = Array.from({ length: capacity }, (_, i) => create(i));
  }

  /** Takes a free item, or null when the pool is full. The caller must reset every field. */
  spawn(): T | null {
    if (this.count >= this.capacity) return null;
    return this.items[this.count++] as T;
  }

  /**
   * Frees the item at `index` by swapping it with the last live one.
   * Loop backwards when freeing items inside a loop.
   */
  free(index: number): void {
    const last = --this.count;
    const items = this.items;
    const freed = items[index] as T;
    items[index] = items[last] as T;
    items[last] = freed;
  }

  clear(): void {
    this.count = 0;
  }

  forEach(fn: (item: T, index: number) => void): void {
    for (let i = this.count - 1; i >= 0; i--) fn(this.items[i] as T, i);
  }

  find(test: (item: T) => boolean): T | null {
    for (let i = 0; i < this.count; i++) {
      const item = this.items[i] as T;
      if (test(item)) return item;
    }
    return null;
  }
}

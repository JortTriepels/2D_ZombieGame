export interface Poolable {
  active: boolean;
}

export class ObjectPool<T extends Poolable> {
  readonly items: T[];
  private cursor = 0;

  constructor(capacity: number, factory: () => T) {
    this.items = new Array<T>(capacity);
    for (let i = 0; i < capacity; i++) {
      this.items[i] = factory();
      this.items[i].active = false;
    }
  }

  acquire(): T {
    const len = this.items.length;
    for (let i = 0; i < len; i++) {
      const idx = (this.cursor + i) % len;
      if (!this.items[idx].active) {
        this.cursor = (idx + 1) % len;
        this.items[idx].active = true;
        return this.items[idx];
      }
    }
    // Ring-buffer fallback: recycle oldest slot so we never allocate or crash
    const item = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % len;
    item.active = true;
    return item;
  }

  resetAll(): void {
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
    }
    this.cursor = 0;
  }
}

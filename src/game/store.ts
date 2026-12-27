import { useSyncExternalStore } from 'react';

/** A small observable value. The game writes to it, React components read from it. */
export class Store<T extends object> {
  private readonly listeners = new Set<() => void>();

  constructor(private value: T) {}

  get = (): T => this.value;

  /** Changes some fields. Listeners only hear about it when something is really different. */
  set(patch: Partial<T>): void {
    let changed = false;
    for (const key in patch) {
      if (!Object.is(patch[key], this.value[key])) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    this.value = { ...this.value, ...patch };
    for (const l of this.listeners) l();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
}

/** Reads one part of a store. The component only draws again when that part changes. */
export const useStore = <T extends object, R>(store: Store<T>, pick: (value: T) => R): R =>
  useSyncExternalStore(store.subscribe, () => pick(store.get()));

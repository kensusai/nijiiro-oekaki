export type HistoryOptions<T> = {
  /** Most steps kept for undo. Older steps are forgotten. */
  maxEntries: number;
  /** Most memory the kept steps may use, in bytes. Older steps are forgotten to stay under it. */
  maxBytes: number;
  sizeOf: (entry: T) => number;
};

export type History<T> = {
  /** Records a finished step. Anything that was undone and not redone is dropped. */
  push: (entry: T) => void;
  /** Returns the step to revert, or null when there is nothing to undo. */
  undo: () => T | null;
  /** Returns the step to re-apply, or null when there is nothing to redo. */
  redo: () => T | null;
  canUndo: () => boolean;
  canRedo: () => boolean;
};

/** Undo/redo bookkeeping. It stores steps; applying them is the caller's job. */
export function createHistory<T>(options: HistoryOptions<T>): History<T> {
  const done: T[] = [];
  const undone: T[] = [];
  let bytes = 0;

  return {
    push: (entry) => {
      undone.length = 0;
      done.push(entry);
      bytes += options.sizeOf(entry);
      // Always keep the newest step, even if it alone exceeds the budget.
      while (
        done.length > 1 &&
        (done.length > options.maxEntries || bytes > options.maxBytes)
      ) {
        const dropped = done.shift();
        if (dropped !== undefined) bytes -= options.sizeOf(dropped);
      }
    },
    undo: () => {
      const entry = done.pop();
      if (entry === undefined) return null;
      bytes -= options.sizeOf(entry);
      undone.push(entry);
      return entry;
    },
    redo: () => {
      const entry = undone.pop();
      if (entry === undefined) return null;
      done.push(entry);
      bytes += options.sizeOf(entry);
      return entry;
    },
    canUndo: () => done.length > 0,
    canRedo: () => undone.length > 0,
  };
}

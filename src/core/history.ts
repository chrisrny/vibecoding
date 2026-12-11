export type History<T> = { past: T[]; present: T; future: T[]; limit: number };

export const DEFAULT_HISTORY_LIMIT = 100;

export function createHistory<T>(initial: T, limit = DEFAULT_HISTORY_LIMIT): History<T> {
  return { past: [], present: initial, future: [], limit };
}

export function pushHistory<T>(history: History<T>, next: T): History<T> {
  return {
    ...history,
    past: [...history.past, history.present].slice(-history.limit),
    present: next,
    future: [],
  };
}

export function undoHistory<T>(history: History<T>): History<T> {
  if (!canUndo(history)) return history;
  const present = history.past[history.past.length - 1];
  return { ...history, past: history.past.slice(0, -1), present, future: [history.present, ...history.future] };
}

export function redoHistory<T>(history: History<T>): History<T> {
  if (!canRedo(history)) return history;
  const [present, ...future] = history.future;
  return { ...history, past: [...history.past, history.present].slice(-history.limit), present, future };
}

export function canUndo<T>(history: History<T>): boolean {
  return history.past.length > 0;
}

export function canRedo<T>(history: History<T>): boolean {
  return history.future.length > 0;
}

export function resetHistory<T>(initial: T, limit = DEFAULT_HISTORY_LIMIT): History<T> {
  return createHistory(initial, limit);
}

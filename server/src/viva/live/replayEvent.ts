export type Subscribe<T> = (listener: (value: T) => void) => () => void;

// A speculative run can finish before its consumer receives it at commit.
export function replayEvent<T>() {
  const history: T[] = [];
  const listeners = new Set<(value: T) => void>();
  return {
    subscribe(listener: (value: T) => void) {
      for (const value of history) listener(value);
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    emit(value: T) {
      history.push(value);
      for (const listener of [...listeners]) listener(value);
    },
  };
}

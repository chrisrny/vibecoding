import { describe, expect, it } from "vitest";
import { canRedo, canUndo, createHistory, pushHistory, redoHistory, resetHistory, undoHistory } from "../src/core/history";

describe("history", () => {
  it("creates and resets an empty history", () => {
    expect(createHistory(1)).toEqual({ past: [], present: 1, future: [], limit: 100 });
    expect(resetHistory("initial", 3)).toEqual({ past: [], present: "initial", future: [], limit: 3 });
  });

  it("pushes immutable snapshots and supports undo and redo to both bounds", () => {
    const initial = createHistory([1]);
    const second = pushHistory(initial, [1, 2]);
    const third = pushHistory(second, [1, 2, 3]);

    expect(initial).toEqual({ past: [], present: [1], future: [], limit: 100 });
    expect(second).toEqual({ past: [[1]], present: [1, 2], future: [], limit: 100 });
    expect(undoHistory(third)).toEqual({ past: [[1]], present: [1, 2], future: [[1, 2, 3]], limit: 100 });
    expect(undoHistory(undoHistory(third))).toEqual({ past: [], present: [1], future: [[1, 2], [1, 2, 3]], limit: 100 });
    const earliest = undoHistory(undoHistory(third));
    expect(undoHistory(earliest)).toBe(earliest);
    expect(redoHistory(redoHistory(third))).toEqual(third);
    expect(canUndo(initial)).toBe(false);
    expect(canRedo(initial)).toBe(false);
    expect(canUndo(third)).toBe(true);
    expect(canRedo(undoHistory(third))).toBe(true);
  });

  it("keeps only the latest limit snapshots", () => {
    let history = createHistory(0, 100);
    for (let value = 1; value <= 101; value += 1) history = pushHistory(history, value);

    expect(history.past).toHaveLength(100);
    expect(history.past[0]).toBe(1);
    expect(history.past.at(-1)).toBe(100);
    expect(history.present).toBe(101);
  });

  it("drops the redo branch after a new push", () => {
    const history = pushHistory(undoHistory(pushHistory(pushHistory(createHistory("a"), "b"), "c")), "new");

    expect(history).toEqual({ past: ["a", "b"], present: "new", future: [], limit: 100 });
    expect(canRedo(history)).toBe(false);
  });
});

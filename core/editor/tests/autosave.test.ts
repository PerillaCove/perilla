import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AutosaveScheduler, type AutosaveOutcome } from "../autosave";

describe("AutosaveScheduler", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces saves until editing settles", async () => {
    const save = vi.fn<() => Promise<AutosaveOutcome>>(async () => "saved");
    const scheduler = new AutosaveScheduler({ delayMs: 1200, save });

    scheduler.markDirty();
    await vi.advanceTimersByTimeAsync(1199);
    expect(save).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("flushes immediately and clears the pending timer", async () => {
    const save = vi.fn<() => Promise<AutosaveOutcome>>(async () => "saved");
    const scheduler = new AutosaveScheduler({ delayMs: 1200, save });

    scheduler.markDirty();
    await expect(scheduler.flush()).resolves.toBe("saved");
    await vi.advanceTimersByTimeAsync(1200);

    expect(save).toHaveBeenCalledTimes(1);
    expect(scheduler.hasPendingChanges()).toBe(false);
  });

  it("runs a follow-up save when edits happen during an in-flight save", async () => {
    const resolvers: Array<(outcome: AutosaveOutcome) => void> = [];
    const save = vi.fn<() => Promise<AutosaveOutcome>>(
      () =>
        new Promise((resolve) => {
          resolvers.push(resolve);
        }),
    );
    const scheduler = new AutosaveScheduler({ delayMs: 1200, save });

    scheduler.markDirty();
    const flush = scheduler.flush();
    expect(save).toHaveBeenCalledTimes(1);

    scheduler.markDirty();
    resolvers[0]?.("saved");
    await Promise.resolve();
    await Promise.resolve();

    expect(save).toHaveBeenCalledTimes(2);
    resolvers[1]?.("saved");
    await expect(flush).resolves.toBe("saved");
    expect(scheduler.hasPendingChanges()).toBe(false);
  });

  it("pauses future saves after a conflict", async () => {
    const save = vi.fn<() => Promise<AutosaveOutcome>>(async () => "conflict");
    const scheduler = new AutosaveScheduler({ delayMs: 1200, save });

    scheduler.markDirty();
    await expect(scheduler.flush()).resolves.toBe("conflict");
    scheduler.markDirty();
    await expect(scheduler.flush()).resolves.toBe("conflict");

    expect(save).toHaveBeenCalledTimes(1);
  });

  it("lets an explicit flush finish pending work behind an automatic save even while deferred", async () => {
    let complete!: (outcome: AutosaveOutcome) => void;
    const save = vi
      .fn<() => Promise<AutosaveOutcome>>()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            complete = resolve;
          }),
      )
      .mockResolvedValue("saved");
    const scheduler = new AutosaveScheduler({ delayMs: 1200, save });
    scheduler.markDirty();
    await vi.advanceTimersByTimeAsync(1200);
    expect(save).toHaveBeenCalledTimes(1);
    scheduler.setDeferred(true);
    scheduler.markDirty();
    const flushed = scheduler.flush();
    complete("saved");
    await expect(flushed).resolves.toBe("saved");
    expect(save).toHaveBeenCalledTimes(2);
    scheduler.setDeferred(false);
    await vi.advanceTimersByTimeAsync(1200);
    expect(save).toHaveBeenCalledTimes(2);
    expect(scheduler.hasPendingChanges()).toBe(false);
  });

  it("keeps changes pending after a normal save error", async () => {
    const save = vi
      .fn<() => Promise<AutosaveOutcome>>()
      .mockResolvedValueOnce("error")
      .mockResolvedValueOnce("saved");
    const scheduler = new AutosaveScheduler({ delayMs: 1200, save });

    scheduler.markDirty();
    await expect(scheduler.flush()).resolves.toBe("error");
    expect(scheduler.hasPendingChanges()).toBe(true);

    await expect(scheduler.flush()).resolves.toBe("saved");
    expect(save).toHaveBeenCalledTimes(2);
  });
});

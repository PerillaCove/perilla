export type AutosaveOutcome = "saved" | "clean" | "error" | "conflict";

type Timer = ReturnType<typeof setTimeout>;

type AutosaveSchedulerOptions = {
  delayMs: number;
  save(): Promise<AutosaveOutcome>;
  setTimer?: (handler: () => void, timeout: number) => Timer;
  clearTimer?: (timer: Timer) => void;
};

export class AutosaveScheduler {
  private readonly delayMs: number;
  private readonly save: () => Promise<AutosaveOutcome>;
  private readonly setTimer: (handler: () => void, timeout: number) => Timer;
  private readonly clearTimer: (timer: Timer) => void;
  private timer: Timer | null = null;
  private dirty = false;
  private blocked = false;
  private deferred = false;
  private flushRequested = false;
  private inFlight: Promise<AutosaveOutcome> | null = null;
  private flushing: Promise<AutosaveOutcome> | null = null;

  constructor({
    delayMs,
    save,
    setTimer = (handler, timeout) => globalThis.setTimeout(handler, timeout),
    clearTimer = (timer) => globalThis.clearTimeout(timer),
  }: AutosaveSchedulerOptions) {
    this.delayMs = delayMs;
    this.save = save;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
  }

  markDirty() {
    if (this.blocked) return;
    this.dirty = true;
    this.schedule();
  }

  hasPendingChanges() {
    return this.dirty || this.timer !== null || this.inFlight !== null;
  }

  setDeferred(deferred: boolean) {
    if (this.deferred === deferred) return;
    this.deferred = deferred;
    this.clearScheduledSave();
    if (!deferred && this.dirty && !this.blocked) this.schedule();
  }

  pause() {
    this.blocked = true;
    this.dirty = false;
    this.clearScheduledSave();
  }

  dispose() {
    this.clearScheduledSave();
  }

  flush(): Promise<AutosaveOutcome> {
    this.clearScheduledSave();
    this.flushRequested = true;
    return this.run();
  }

  private run(): Promise<AutosaveOutcome> {
    if (!this.flushing) {
      this.flushing = this.runUntilSettled().finally(() => {
        this.flushing = null;
        this.flushRequested = false;
      });
    }
    return this.flushing;
  }

  private schedule() {
    this.clearScheduledSave();
    if (this.deferred) return;
    this.timer = this.setTimer(() => {
      this.timer = null;
      void this.run();
    }, this.delayMs);
  }

  private clearScheduledSave() {
    if (this.timer === null) return;
    this.clearTimer(this.timer);
    this.timer = null;
  }

  private async runUntilSettled(): Promise<AutosaveOutcome> {
    for (;;) {
      if (this.blocked) return "conflict";

      // Automatic follow-ups wait for gestures and the latest debounce;
      // an explicit flush still drains all committed changes immediately.
      if (!this.flushRequested && (this.deferred || this.timer !== null))
        return "clean";

      if (this.inFlight) {
        const result = await this.inFlight;
        if (result !== "saved") return result;
        if (!this.dirty) return "clean";
        continue;
      }

      if (!this.dirty) return "clean";

      this.clearScheduledSave();
      this.dirty = false;
      this.inFlight = this.save().catch(() => "error");
      const result = await this.inFlight;
      this.inFlight = null;

      if (result === "saved") {
        if (this.dirty) continue;
        return "saved";
      }

      if (result === "conflict") {
        this.pause();
        return "conflict";
      }

      this.dirty = true;
      return "error";
    }
  }
}

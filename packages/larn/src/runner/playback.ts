/**
 * Playback controller
 * Controls playback speed and turn stepping for run result replay.
 * Supports streaming mode: log entries can be appended incrementally via appendLog().
 */

import { TurnLogEntry, RunResult } from '../engine/types.js';

type TurnCallback = (entry: TurnLogEntry, turnIndex: number) => void;
type FinishCallback = (result: RunResult) => void;

/**
 * PlaybackController manages stepping through a run's turn log at configurable speed
 */
export class PlaybackController {
  private result: RunResult;
  private currentTurnIndex: number = 0;
  private playing: boolean = false;
  private playbackSpeed: number = 500; // milliseconds per turn
  private playbackTimer: NodeJS.Timeout | null = null;

  private turnCallbacks: TurnCallback[] = [];
  private finishCallbacks: FinishCallback[] = [];

  /** True when the simulation is complete and all chunks have been received */
  private simulationComplete: boolean = false;
  /** The final result with aggregate stats (set when simulation completes) */
  private finalResult: RunResult | null = null;
  /** True when playback ran out of data and is waiting for more */
  private waitingForData: boolean = false;

  constructor(result: RunResult) {
    this.result = result;
    // If log is already populated, simulation is complete (non-streaming mode)
    if (result.log.length > 0) {
      this.simulationComplete = true;
      this.finalResult = result;
    }
  }

  /**
   * Append log entries from a simulation chunk (streaming mode).
   * If playback was waiting for data, it auto-resumes.
   */
  appendLog(entries: TurnLogEntry[]): void {
    this.result.log.push(...entries);

    // If playback was waiting for data, resume
    if (this.waitingForData && this.playing) {
      this.waitingForData = false;
      this.scheduleNextTurn();
    }
  }

  /**
   * Mark the simulation as complete with the final aggregate result.
   * Playback will fire finish callbacks when it reaches the end of the log.
   */
  markComplete(result: RunResult): void {
    this.simulationComplete = true;
    this.finalResult = result;

    // If playback already consumed everything, fire finish now
    if (this.currentTurnIndex >= this.result.log.length) {
      this.fireFinishCallbacks();
    }
  }

  /**
   * Get the current turn number (0-indexed)
   */
  getCurrentTurn(): number {
    return this.currentTurnIndex;
  }

  /**
   * Get the total number of turns in the run
   */
  getTotalTurns(): number {
    return this.result.log.length;
  }

  /**
   * Check if playback is currently running
   */
  isPlaying(): boolean {
    return this.playing;
  }

  /**
   * Check if playback has finished (all data consumed AND simulation complete)
   */
  isFinished(): boolean {
    return this.simulationComplete && this.currentTurnIndex >= this.result.log.length;
  }

  /**
   * Start or resume playback at the configured speed
   */
  play(speed?: number): void {
    if (speed !== undefined) {
      this.playbackSpeed = speed;
    }

    if (this.isFinished()) {
      this.currentTurnIndex = 0; // Reset if at end
    }

    this.playing = true;
    this.waitingForData = false;
    this.scheduleNextTurn();
  }

  /**
   * Pause playback
   */
  pause(): void {
    this.playing = false;
    this.waitingForData = false;
    if (this.playbackTimer !== null) {
      clearTimeout(this.playbackTimer);
      this.playbackTimer = null;
    }
  }

  /**
   * Advance one turn manually
   */
  step(): TurnLogEntry | null {
    if (this.currentTurnIndex >= this.result.log.length) {
      return null;
    }

    const entry = this.result.log[this.currentTurnIndex];
    this.currentTurnIndex++;

    this.fireTurnCallbacks(entry, this.currentTurnIndex - 1);

    if (this.isFinished()) {
      this.fireFinishCallbacks();
    }

    return entry;
  }

  /**
   * Set the playback speed in milliseconds per turn
   */
  setSpeed(ms: number): void {
    this.playbackSpeed = ms;

    // If playing, reschedule with new speed
    if (this.playing) {
      this.pause();
      this.play();
    }
  }

  /**
   * Register a callback to fire on each turn
   */
  onTurn(callback: TurnCallback): void {
    this.turnCallbacks.push(callback);
  }

  /**
   * Register a callback to fire when playback finishes
   */
  onFinish(callback: FinishCallback): void {
    this.finishCallbacks.push(callback);
  }

  /**
   * Reset playback to the beginning
   */
  reset(): void {
    this.pause();
    this.currentTurnIndex = 0;
  }

  /**
   * Jump to a specific turn (0-indexed)
   */
  jumpToTurn(turnIndex: number): void {
    this.currentTurnIndex = Math.max(0, Math.min(turnIndex, this.result.log.length));
  }

  // Private helpers

  private scheduleNextTurn(): void {
    if (!this.playing) {
      return;
    }

    // If we've consumed all available data
    if (this.currentTurnIndex >= this.result.log.length) {
      if (this.simulationComplete) {
        // Simulation is done and we've played everything
        this.playing = false;
        this.fireFinishCallbacks();
      } else {
        // Waiting for more data from simulation — don't stop playing, just pause scheduling
        this.waitingForData = true;
      }
      return;
    }

    this.playbackTimer = setTimeout(() => {
      this.step();
      this.scheduleNextTurn();
    }, this.playbackSpeed);
  }

  private fireTurnCallbacks(entry: TurnLogEntry, turnIndex: number): void {
    for (const callback of this.turnCallbacks) {
      callback(entry, turnIndex);
    }
  }

  private fireFinishCallbacks(): void {
    const result = this.finalResult ?? this.result;
    for (const callback of this.finishCallbacks) {
      callback(result);
    }
  }
}

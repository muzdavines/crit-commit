/**
 * Playback controller
 * Controls playback speed and turn stepping for run result replay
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

  constructor(result: RunResult) {
    this.result = result;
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
   * Check if playback has finished
   */
  isFinished(): boolean {
    return this.currentTurnIndex >= this.result.log.length;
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
    this.scheduleNextTurn();
  }

  /**
   * Pause playback
   */
  pause(): void {
    this.playing = false;
    if (this.playbackTimer !== null) {
      clearTimeout(this.playbackTimer);
      this.playbackTimer = null;
    }
  }

  /**
   * Advance one turn manually
   */
  step(): TurnLogEntry | null {
    if (this.isFinished()) {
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
    if (!this.playing || this.isFinished()) {
      this.playing = false;
      if (this.isFinished()) {
        this.fireFinishCallbacks();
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
    for (const callback of this.finishCallbacks) {
      callback(this.result);
    }
  }
}

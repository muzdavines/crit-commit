/**
 * Simple but effective seeded RNG using a Park-Miller LCG.
 * Deterministic: same seed produces same sequence.
 */
export class RNG {
  private state: number;

  constructor(seed: number) {
    // Use a simple multiplicative congruential generator
    // Ensures state is never 0 to maintain randomness
    this.state = ((seed >>> 0) || 1) >>> 0;
  }

  /**
   * Returns integer 1..max (inclusive), matching Larn's rnd(x).
   */
  rnd(max: number): number {
    if (max < 1) return 1;
    return (this.rnd0(max) + 1) | 0;
  }

  /**
   * Returns integer 0..max-1 (inclusive).
   */
  rnd0(max: number): number {
    if (max < 1) return 0;
    return (Math.floor(this._next() * max)) | 0;
  }

  /**
   * Get raw float in [0, 1).
   * Uses Park and Miller's "minimal standard" generator.
   */
  private _next(): number {
    // Constants for the generator
    const A = 16807;
    const M = 2147483647; // 2^31 - 1
    const Q = 127773;
    const R = 2836;

    const hi = Math.floor(this.state / Q);
    const lo = this.state % Q;

    this.state = A * lo - R * hi;
    if (this.state <= 0) {
      this.state += M;
    }

    return (this.state >>> 0) / M;
  }

  /**
   * Get current state for save/restore.
   */
  getState(): number {
    return this.state >>> 0;
  }

  /**
   * Restore state.
   */
  setState(state: number): void {
    this.state = ((state >>> 0) || 1) >>> 0;
  }
}

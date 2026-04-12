/**
 * Event log renderer
 * Accumulates and displays combat messages, status updates, etc.
 */

/**
 * EventLog accumulates game events and renders them as a scrolling log
 */
export class EventLog {
  private events: string[] = [];

  /**
   * Add one or more events to the log
   */
  addEvents(newEvents: string[]): void {
    this.events.push(...newEvents);
    // Keep the log from growing unbounded (max 1000 events)
    if (this.events.length > 1000) {
      this.events = this.events.slice(-1000);
    }
  }

  /**
   * Add a single event
   */
  addEvent(event: string): void {
    this.addEvents([event]);
  }

  /**
   * Render the last N lines of the event log
   * Each line is wrapped to a reasonable width
   */
  render(maxLines: number = 10): string[] {
    const lines: string[] = [];
    const width = 80; // Width to wrap at

    // Convert events to wrapped lines
    for (const event of this.events) {
      const wrapped = this.wrapText(event, width);
      lines.push(...wrapped);
    }

    // Return the last maxLines
    if (lines.length > maxLines) {
      return lines.slice(-maxLines);
    }
    return lines;
  }

  /**
   * Get all events
   */
  getAll(): string[] {
    return [...this.events];
  }

  /**
   * Clear the log
   */
  clear(): void {
    this.events = [];
  }

  /**
   * Wrap text to fit within a given width
   */
  private wrapText(text: string, width: number): string[] {
    const words = text.split(' ');
    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
      if (!currentLine) {
        currentLine = word;
      } else if ((currentLine + ' ' + word).length <= width) {
        currentLine += ' ' + word;
      } else {
        if (currentLine) {
          lines.push(currentLine);
        }
        currentLine = word;
      }
    }

    if (currentLine) {
      lines.push(currentLine);
    }

    return lines;
  }
}

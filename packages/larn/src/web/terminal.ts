/**
 * Terminal renderer for the web browser
 * Renders ASCII game output to an HTML terminal element
 */

/**
 * CSS class mapping for colored output
 */
export interface ColorMapping {
  wall: string;
  floor: string;
  player: string;
  monster: string;
  monsterBoss: string;
  itemCommon: string;
  itemUncommon: string;
  itemRare: string;
  itemLegendary: string;
  gold: string;
  damage: string;
  heal: string;
  levelUp: string;
  spell: string;
  status: string;
  stairs: string;
}

/**
 * TerminalRenderer displays ASCII game output in an HTML container
 */
export class TerminalRenderer {
  private container: HTMLElement;
  private pre: HTMLPreElement;

  constructor(container: HTMLElement) {
    this.container = container;

    // Create or get the terminal element
    let pre = container.querySelector('pre');
    if (!pre) {
      pre = document.createElement('pre');
      container.appendChild(pre);
    }
    this.pre = pre;

    // Set up styling
    this.pre.style.margin = '0';
    this.pre.style.padding = '10px';
    this.pre.style.backgroundColor = '#000';
    this.pre.style.color = '#ccc';
    this.pre.style.fontFamily = '"Courier New", monospace';
    this.pre.style.fontSize = '14px';
    this.pre.style.lineHeight = '1.2';
    this.pre.style.whiteSpace = 'pre';
    this.pre.style.overflow = 'auto';
    this.pre.style.border = '1px solid #333';
  }

  /**
   * Render a complete frame (map + HUD + log)
   * mapLines: array of strings for the dungeon map (67 chars wide)
   * hudLines: array of strings for the HUD (status bars)
   * logLines: array of strings for the event log
   */
  renderFrame(mapLines: string[], hudLines: string[], logLines: string[]): void {
    // Clear the terminal
    this.pre.innerHTML = '';

    // Add map
    for (const line of mapLines) {
      const lineDiv = document.createElement('div');
      lineDiv.textContent = line;
      this.pre.appendChild(lineDiv);
    }

    // Add separator and HUD
    const separator = document.createElement('div');
    separator.textContent = '─'.repeat(80);
    separator.style.color = '#666';
    this.pre.appendChild(separator);

    for (const line of hudLines) {
      const lineDiv = document.createElement('div');
      lineDiv.textContent = line;
      lineDiv.style.color = '#888';
      this.pre.appendChild(lineDiv);
    }

    // Add log separator
    if (logLines.length > 0) {
      const logSep = document.createElement('div');
      logSep.textContent = '─'.repeat(80);
      logSep.style.color = '#666';
      this.pre.appendChild(logSep);
    }

    // Add log
    for (const line of logLines) {
      const lineDiv = document.createElement('div');
      lineDiv.textContent = line;
      lineDiv.style.color = '#aaa';
      lineDiv.style.fontSize = '12px';
      this.pre.appendChild(lineDiv);
    }

    // Scroll to bottom
    this.pre.scrollTop = this.pre.scrollHeight;
  }

  /**
   * Apply simple coloring based on character/content
   * Returns the text with HTML formatting applied (if needed)
   * For now, we'll keep it simple with CSS classes applied to the pre element
   */
  colorize(text: string, colorClass: string): string {
    // Return as-is for now; coloring can be enhanced with span elements later
    return text;
  }

  /**
   * Clear the terminal display
   */
  clear(): void {
    this.pre.innerHTML = '';
  }

  /**
   * Set the terminal height in pixels
   */
  setHeight(height: number): void {
    this.pre.style.height = `${height}px`;
  }

  /**
   * Get the terminal element
   */
  getElement(): HTMLPreElement {
    return this.pre;
  }
}

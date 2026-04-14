/**
 * Town entry point — boots the BBS-style town interface.
 */

import { TownUI } from './town/town-ui.js';

const terminalEl = document.getElementById('terminal');
if (!terminalEl) {
  throw new Error('Terminal element not found');
}

// Boot the town UI (async — fetches state from server)
TownUI.create(terminalEl).then(() => {
  // Update footer with "connection" time
  const footer = document.getElementById('footer');
  if (footer) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-US', { hour12: false });
    footer.textContent = `═══ Caverns of Larn — Town Hub ═══ Connected ${timeStr} at 2400 baud ═══`;
  }
});

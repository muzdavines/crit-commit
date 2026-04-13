/**
 * Town UI Controller
 * Manages screen navigation, rendering, and keyboard input.
 * This is the "state machine" that drives the BBS town interface.
 */

import { TownState, AgentStatus, UpgradeId } from '../../engine/types.js';
import { loadTownState, saveTownState, resetTownState, purchaseUpgrade, buyShopItem } from './town-state.js';
import { renderTownHub } from './screens/town-hub.js';
import { renderAgentList, renderAgentDetail } from './screens/manage-agents.js';
import { renderShop } from './screens/shop.js';
import { renderTavern } from './screens/tavern.js';
import { renderHallOfRecords } from './screens/hall-of-records.js';
import { renderVillageUpgrades } from './screens/village-upgrades.js';
import { span } from './ansi-builder.js';

// ============================================================================
// SCREEN STATE MACHINE
// ============================================================================

type Screen =
  | { id: 'hub' }
  | { id: 'agents' }
  | { id: 'agent-detail'; agentIndex: number }
  | { id: 'shop'; category: 'weapons' | 'armor' | 'potions' | 'scrolls' | 'rings' | 'misc' }
  | { id: 'tavern' }
  | { id: 'records'; tab: 'leaderboards' | 'history' | 'deaths' }
  | { id: 'upgrades' }
  | { id: 'dungeon-select' }
  | { id: 'confirm-reset' };

export class TownUI {
  private state: TownState;
  private screen: Screen = { id: 'hub' };
  private terminal: HTMLElement;
  private messageTimeout: any = null;

  constructor(terminalEl: HTMLElement) {
    this.terminal = terminalEl;
    this.state = loadTownState();
    this.render();
    this.bindInput();
  }

  // ============================================================================
  // RENDERING
  // ============================================================================

  private render(): void {
    let lines: string[];

    switch (this.screen.id) {
      case 'hub':
        lines = renderTownHub(this.state);
        break;
      case 'agents':
        lines = renderAgentList(this.state);
        break;
      case 'agent-detail':
        lines = renderAgentDetail(this.state, this.screen.agentIndex);
        break;
      case 'shop':
        lines = renderShop(this.state, this.screen.category);
        break;
      case 'tavern':
        lines = renderTavern(this.state);
        break;
      case 'records':
        lines = renderHallOfRecords(this.state, this.screen.tab);
        break;
      case 'upgrades':
        lines = renderVillageUpgrades(this.state);
        break;
      case 'dungeon-select':
        lines = this.renderDungeonSelect();
        break;
      case 'confirm-reset':
        lines = this.renderConfirmReset();
        break;
      default:
        lines = [span('  Unknown screen', 'red')];
    }

    this.terminal.innerHTML = lines.map(l => `<div>${l || '&nbsp;'}</div>`).join('');
  }

  private showMessage(text: string, color: 'green' | 'red' | 'yellow' = 'green'): void {
    if (this.messageTimeout) clearTimeout(this.messageTimeout);
    const msgEl = document.getElementById('town-message');
    if (msgEl) {
      msgEl.innerHTML = span(`  ${text}`, `bright-${color}` as any);
      this.messageTimeout = setTimeout(() => {
        msgEl.innerHTML = '';
      }, 3000);
    }
  }

  // ============================================================================
  // INPUT HANDLING
  // ============================================================================

  private bindInput(): void {
    document.addEventListener('keydown', (e) => {
      const key = e.key.toUpperCase();
      this.handleInput(key);
    });
  }

  handleInput(key: string): void {
    switch (this.screen.id) {
      case 'hub':
        this.handleHubInput(key);
        break;
      case 'agents':
        this.handleAgentListInput(key);
        break;
      case 'agent-detail':
        this.handleAgentDetailInput(key);
        break;
      case 'shop':
        this.handleShopInput(key);
        break;
      case 'tavern':
        this.handleTavernInput(key);
        break;
      case 'records':
        this.handleRecordsInput(key);
        break;
      case 'upgrades':
        this.handleUpgradesInput(key);
        break;
      case 'dungeon-select':
        this.handleDungeonSelectInput(key);
        break;
      case 'confirm-reset':
        this.handleConfirmResetInput(key);
        break;
    }
  }

  private handleHubInput(key: string): void {
    switch (key) {
      case '1':
        this.screen = { id: 'agents' };
        break;
      case '2':
        this.screen = { id: 'shop', category: 'weapons' };
        break;
      case '3':
        this.screen = { id: 'tavern' };
        break;
      case '4':
        this.screen = { id: 'records', tab: 'leaderboards' };
        break;
      case '5':
        this.screen = { id: 'upgrades' };
        break;
      case 'D':
        this.screen = { id: 'dungeon-select' };
        break;
      case 'R':
        this.screen = { id: 'confirm-reset' };
        break;
      default:
        return;
    }
    this.render();
  }

  private handleAgentListInput(key: string): void {
    if (key === 'B') {
      this.screen = { id: 'hub' };
      this.render();
      return;
    }
    const idx = parseInt(key) - 1;
    if (idx >= 0 && idx < this.state.agents.length) {
      this.screen = { id: 'agent-detail', agentIndex: idx };
      this.render();
    }
  }

  private handleAgentDetailInput(key: string): void {
    if (key === 'B') {
      this.screen = { id: 'agents' };
      this.render();
      return;
    }
    if (key === 'S') {
      const agent = this.state.agents[(this.screen as any).agentIndex];
      if (agent && agent.status === AgentStatus.IDLE) {
        // Navigate to dungeon with this agent selected
        agent.status = AgentStatus.IN_DUNGEON;
        agent.lastRunTime = Date.now();
        saveTownState(this.state);
        // In a real integration, this would launch the dungeon auto-sim
        window.location.href = `index.html?agent=${agent.id}`;
        return;
      }
      this.showMessage('Agent is not available!', 'red');
    }
  }

  private handleShopInput(key: string): void {
    if (key === 'B') {
      this.screen = { id: 'hub' };
      this.render();
      return;
    }
    // Category switching
    const catMap: Record<string, 'weapons' | 'armor' | 'potions' | 'scrolls' | 'rings' | 'misc'> = {
      'W': 'weapons', 'A': 'armor', 'P': 'potions',
      'S': 'scrolls', 'R': 'rings', 'M': 'misc',
    };
    if (catMap[key]) {
      this.screen = { id: 'shop', category: catMap[key] };
      this.render();
      return;
    }
    // Item purchase (1-9)
    const idx = parseInt(key) - 1;
    if (idx >= 0 && idx < 9) {
      // Find the first idle agent to buy for
      const idleAgent = this.state.agents.find(a => a.status === AgentStatus.IDLE);
      if (!idleAgent) {
        this.showMessage('No idle agent to equip!', 'red');
        return;
      }
      const result = buyShopItem(this.state, idleAgent.id, idx);
      if (result) {
        this.showMessage(result, 'red');
      } else {
        this.showMessage(`Purchased for ${idleAgent.name}!`, 'green');
        this.render();
      }
    }
  }

  private handleTavernInput(key: string): void {
    if (key === 'B') {
      this.screen = { id: 'hub' };
      this.render();
      return;
    }
    const idx = parseInt(key) - 1;
    const activeQuests = this.state.quests.filter(q => !q.completed && !q.assignedAgent);
    if (idx >= 0 && idx < activeQuests.length) {
      const idleAgent = this.state.agents.find(a => a.status === AgentStatus.IDLE);
      if (!idleAgent) {
        this.showMessage('No idle agent available!', 'red');
        return;
      }
      activeQuests[idx].assignedAgent = idleAgent.id;
      saveTownState(this.state);
      this.showMessage(`${idleAgent.name} assigned to: ${activeQuests[idx].title}`, 'green');
      this.render();
    }
  }

  private handleRecordsInput(key: string): void {
    if (key === 'B') {
      this.screen = { id: 'hub' };
      this.render();
      return;
    }
    const tabMap: Record<string, 'leaderboards' | 'history' | 'deaths'> = {
      '1': 'leaderboards', '2': 'history', '3': 'deaths',
    };
    if (tabMap[key]) {
      this.screen = { id: 'records', tab: tabMap[key] };
      this.render();
    }
  }

  private handleUpgradesInput(key: string): void {
    if (key === 'B') {
      this.screen = { id: 'hub' };
      this.render();
      return;
    }
    const idx = parseInt(key) - 1;
    if (idx >= 0 && idx < this.state.upgrades.length) {
      const upgrade = this.state.upgrades[idx];
      const result = purchaseUpgrade(this.state, upgrade.id);
      if (result) {
        this.showMessage(result, 'red');
      } else {
        this.showMessage(`${upgrade.name} upgraded to level ${upgrade.currentLevel}!`, 'green');
        this.render();
      }
    }
  }

  private handleDungeonSelectInput(key: string): void {
    if (key === 'B') {
      this.screen = { id: 'hub' };
      this.render();
      return;
    }
    const idx = parseInt(key) - 1;
    const idleAgents = this.state.agents.filter(a => a.status === AgentStatus.IDLE);
    if (idx >= 0 && idx < idleAgents.length) {
      const agent = idleAgents[idx];
      agent.status = AgentStatus.IN_DUNGEON;
      agent.lastRunTime = Date.now();
      saveTownState(this.state);
      window.location.href = `index.html?agent=${agent.id}`;
    }
  }

  private handleConfirmResetInput(key: string): void {
    if (key === 'Y') {
      this.state = resetTownState();
      this.screen = { id: 'hub' };
      this.showMessage('Town has been reset!', 'yellow');
      this.render();
    } else {
      this.screen = { id: 'hub' };
      this.render();
    }
  }

  // ============================================================================
  // SPECIAL SCREENS (rendered inline)
  // ============================================================================

  private renderDungeonSelect(): string[] {
    const lines: string[] = [];
    const idleAgents = this.state.agents.filter(a => a.status === AgentStatus.IDLE);

    lines.push(span('', 'dark'));
    lines.push(span('  ╔══════════════════════════════════════╗', 'bright-cyan'));
    lines.push(span('  ║', 'bright-cyan') + span('     SELECT AGENT FOR DUNGEON RUN     ', 'bright-white', true) + span('║', 'bright-cyan'));
    lines.push(span('  ╚══════════════════════════════════════╝', 'bright-cyan'));
    lines.push('');

    if (idleAgents.length === 0) {
      lines.push(span('  No agents available! They are all deployed or recovering.', 'bright-red'));
    } else {
      idleAgents.forEach((agent, i) => {
        lines.push(span(`    [`, 'gray') + span(String(i + 1), 'bright-yellow', true) + span(`] `, 'gray')
          + span(agent.name, 'bright-white', true) + span(` — ${agent.class} Lv.${agent.level}`, 'cyan'));
      });
    }

    lines.push('');
    lines.push(span('  [', 'gray') + span('B', 'bright-yellow', true) + span('] Back to town', 'gray'));
    lines.push('');
    lines.push(span('  ► ', 'bright-green') + span('Choose an agent...', 'bright-white'));

    return lines;
  }

  private renderConfirmReset(): string[] {
    return [
      span('', 'dark'),
      span('  ╔══════════════════════════════════════╗', 'bright-red'),
      span('  ║', 'bright-red') + span('           ⚠  WARNING  ⚠              ', 'bright-yellow', true) + span('║', 'bright-red'),
      span('  ╠══════════════════════════════════════╣', 'bright-red'),
      span('  ║', 'bright-red') + span('  This will delete ALL progress:      ', 'white') + span('║', 'bright-red'),
      span('  ║', 'bright-red') + span('  • Agents, equipment, gold           ', 'gray') + span('║', 'bright-red'),
      span('  ║', 'bright-red') + span('  • Village upgrades                  ', 'gray') + span('║', 'bright-red'),
      span('  ║', 'bright-red') + span('  • Quest progress                    ', 'gray') + span('║', 'bright-red'),
      span('  ║', 'bright-red') + span('  • Hall of records                   ', 'gray') + span('║', 'bright-red'),
      span('  ╠══════════════════════════════════════╣', 'bright-red'),
      span('  ║', 'bright-red') + span('  Are you sure? [Y]es / [N]o          ', 'bright-white', true) + span('║', 'bright-red'),
      span('  ╚══════════════════════════════════════╝', 'bright-red'),
    ];
  }
}

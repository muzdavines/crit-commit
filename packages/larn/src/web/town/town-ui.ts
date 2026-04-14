/**
 * Town UI Controller
 * Manages screen navigation, rendering, and keyboard input.
 * This is the "state machine" that drives the BBS town interface.
 */

import { TownState, AgentStatus, UpgradeId, ObjectType } from '../../engine/types.js';
import { loadTownState, saveTownState, resetTownState, purchaseUpgrade, buyShopItem, fetchTownState } from './town-state.js';
import { renderTownHub } from './screens/town-hub.js';
import { renderAgentList, renderAgentDetail } from './screens/manage-agents.js';
import { renderShop, categorize } from './screens/shop.js';
import { renderTavern } from './screens/tavern.js';
import { renderHallOfRecords } from './screens/hall-of-records.js';
import { renderVillageUpgrades } from './screens/village-upgrades.js';
import { renderEncounter, renderEncounterOutcome } from './screens/encounter.js';
import { renderJournal, JournalTab } from './screens/journal.js';
import { resolveEncounter, applyOutcome, appendEncounterLog } from './encounter-engine.js';
import { span } from './ansi-builder.js';

// ============================================================================
// SCREEN STATE MACHINE
// ============================================================================

type Screen =
  | { id: 'hub' }
  | { id: 'agents' }
  | { id: 'agent-detail'; agentIndex: number }
  | { id: 'shop'; category: 'weapons' | 'armor' | 'potions' | 'scrolls' | 'rings' | 'misc'; agentIndex: number }
  | { id: 'tavern' }
  | { id: 'records'; tab: 'leaderboards' | 'history' | 'deaths' }
  | { id: 'upgrades' }
  | { id: 'dungeon-select'; selectedIds: Set<string> }
  | { id: 'confirm-reset' }
  | { id: 'encounter'; agentIndex: number }
  | { id: 'encounter-outcome'; agentIndex: number; outcomeText: string; rewards: string[] }
  | { id: 'journal'; agentIndex: number; tab: JournalTab; talePage: number };

export class TownUI {
  private state: TownState;
  private screen: Screen = { id: 'hub' };
  private terminal: HTMLElement;
  private messageTimeout: any = null;

  constructor(terminalEl: HTMLElement, state: TownState) {
    this.terminal = terminalEl;
    this.state = state;
    this.render();
    this.bindInput();
  }

  /**
   * Async factory — fetches state from server before constructing.
   */
  static async create(terminalEl: HTMLElement): Promise<TownUI> {
    const state = await fetchTownState();
    return new TownUI(terminalEl, state);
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
        lines = renderShop(this.state, this.screen.category, this.screen.agentIndex);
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
      case 'encounter':
        lines = renderEncounter(this.state, this.screen.agentIndex);
        break;
      case 'encounter-outcome':
        lines = renderEncounterOutcome(
          this.state.agents[this.screen.agentIndex],
          this.screen.outcomeText,
          this.screen.rewards,
        );
        break;
      case 'journal':
        lines = renderJournal(
          this.state.agents[this.screen.agentIndex],
          this.screen.tab,
          this.screen.talePage,
        );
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
      case 'encounter':
        this.handleEncounterInput(key);
        break;
      case 'journal':
        this.handleJournalInput(key);
        break;
      case 'encounter-outcome':
        // Any key returns to agent detail
        this.screen = { id: 'agent-detail', agentIndex: (this.screen as any).agentIndex };
        this.render();
        break;
    }
  }

  private handleHubInput(key: string): void {
    switch (key) {
      case '1':
        this.screen = { id: 'agents' };
        break;
      case '2':
        this.screen = { id: 'shop', category: 'weapons', agentIndex: 0 };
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
        this.screen = { id: 'dungeon-select', selectedIds: new Set() };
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
    const agentIndex = (this.screen as any).agentIndex as number;
    if (key === 'B') {
      this.screen = { id: 'agents' };
      this.render();
      return;
    }
    if (key === 'T') {
      // View pending story encounter
      const agent = this.state.agents[agentIndex];
      if (agent?.pendingEncounter) {
        this.screen = { id: 'encounter', agentIndex };
        this.render();
      } else {
        this.showMessage('No tale to tell right now.', 'dark' as any);
      }
      return;
    }
    if (key === 'J') {
      // Open journal for this agent
      this.screen = { id: 'journal', agentIndex, tab: 'people', talePage: 0 };
      this.render();
      return;
    }
    if (key === 'E') {
      // Go to shop with this agent pre-selected
      this.screen = { id: 'shop', category: 'weapons', agentIndex };
      this.render();
      return;
    }
    // Equip item from inventory (a-z keys)
    const invIdx = key.length === 1 ? key.toLowerCase().charCodeAt(0) - 97 : -1;
    if (invIdx >= 0 && invIdx < 26) {
      const agent = this.state.agents[agentIndex];
      if (!agent) return;
      const item = agent.inventory[invIdx];
      if (!item) {
        this.showMessage('No item in that slot.', 'red');
        return;
      }
      const result = this.equipItem(agent, invIdx);
      if (result) {
        this.showMessage(result, 'red');
      } else {
        saveTownState(this.state);
        this.render();
      }
      return;
    }
    if (key === 'S') {
      const agent = this.state.agents[agentIndex];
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

  /** Equip an inventory item into the appropriate equipment slot. Returns error string or null on success. */
  private equipItem(agent: TownState['agents'][0], invIdx: number): string | null {
    const item = agent.inventory[invIdx];
    if (!item) return 'No item in that slot';

    const weapons = [ObjectType.ODAGGER, ObjectType.OSPEAR, ObjectType.OBATTLEAXE,
      ObjectType.OLONGSWORD, ObjectType.O2SWORD, ObjectType.OSWORD,
      ObjectType.OSWORDofSLASHING, ObjectType.OHAMMER, ObjectType.OLANCE];
    const armors = [ObjectType.OLEATHER, ObjectType.OSTUDLEATHER, ObjectType.ORING,
      ObjectType.OCHAIN, ObjectType.OSPLINT, ObjectType.OPLATE,
      ObjectType.OPLATEARMOR, ObjectType.OSSPLATE, ObjectType.OELVENCHAIN];
    const shields = [ObjectType.OSHIELD];
    const rings = [ObjectType.OPROTRING, ObjectType.OSTRRING, ObjectType.ODEXRING,
      ObjectType.OCLEVERRING, ObjectType.OENERGYRING, ObjectType.ODAMRING,
      ObjectType.OREGENRING, ObjectType.ORINGOFEXTRA];

    let slot: 'weapon' | 'armor' | 'shield' | 'ring' | null = null;
    if (weapons.includes(item.type)) slot = 'weapon';
    else if (armors.includes(item.type)) slot = 'armor';
    else if (shields.includes(item.type)) slot = 'shield';
    else if (rings.includes(item.type)) slot = 'ring';

    if (!slot) return 'This item cannot be equipped';

    // Swap: put currently equipped item back into inventory
    const oldEquip = agent.equipment[slot];
    agent.equipment[slot] = { type: item.type, enchantment: item.enchantment || 0 };
    if (oldEquip) {
      agent.inventory[invIdx] = { type: oldEquip.type, enchantment: oldEquip.enchantment };
      this.showMessage(`Swapped — old gear moved to inventory.`, 'yellow');
    } else {
      agent.inventory[invIdx] = null as any;
      this.showMessage(`Equipped!`, 'green');
    }
    return null;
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
      this.screen = { id: 'shop', category: catMap[key], agentIndex: (this.screen as any).agentIndex || 0 };
      this.render();
      return;
    }
    // Agent cycling with < > or Tab
    const shopScreen = this.screen as { id: 'shop'; category: any; agentIndex: number };
    if (key === 'TAB' || key === '>' || key === '.') {
      const agents = this.state.agents;
      if (agents.length > 0) {
        shopScreen.agentIndex = (shopScreen.agentIndex + 1) % agents.length;
        this.showMessage(`Selected: ${agents[shopScreen.agentIndex].name}`, 'yellow');
        this.render();
      }
      return;
    }
    if (key === '<' || key === ',') {
      const agents = this.state.agents;
      if (agents.length > 0) {
        shopScreen.agentIndex = (shopScreen.agentIndex - 1 + agents.length) % agents.length;
        this.showMessage(`Selected: ${agents[shopScreen.agentIndex].name}`, 'yellow');
        this.render();
      }
      return;
    }
    // Item purchase (1-9) — map visual index to real shopInventory index
    const visualIdx = parseInt(key) - 1;
    if (visualIdx >= 0 && visualIdx < 9) {
      const selectedAgent = this.state.agents[shopScreen.agentIndex];
      if (!selectedAgent) {
        this.showMessage('No agent selected!', 'red');
        return;
      }
      // Rebuild the same filtered list the renderer uses, to get the real index
      const filteredItems = this.state.shopInventory
        .map((item, realIdx) => ({ ...item, realIdx }))
        .filter(item => categorize(item.type) === shopScreen.category);
      const target = filteredItems[visualIdx];
      if (!target) {
        this.showMessage('Invalid item number.', 'red');
        return;
      }
      const result = buyShopItem(this.state, selectedAgent.id, target.realIdx);
      if (result) {
        this.showMessage(result, 'red');
      } else {
        this.showMessage(`Purchased for ${selectedAgent.name}!`, 'green');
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

  private handleEncounterInput(key: string): void {
    const agentIndex = (this.screen as any).agentIndex as number;
    if (key === 'B') {
      this.screen = { id: 'agent-detail', agentIndex };
      this.render();
      return;
    }
    const choiceIdx = parseInt(key) - 1;
    const agent = this.state.agents[agentIndex];
    if (!agent?.pendingEncounter) return;

    const encounter = agent.pendingEncounter;
    if (choiceIdx >= 0 && choiceIdx < encounter.choices.length) {
      const choice = encounter.choices[choiceIdx];

      // Resolve the encounter
      const { outcome, logEntry } = resolveEncounter(encounter, choice.id, agent);

      // Apply mechanical effects
      const treasury = { value: this.state.treasury };
      applyOutcome(outcome, agent, treasury);
      this.state.treasury = treasury.value;

      // Log it
      appendEncounterLog(agent, logEntry);

      // Clear the pending encounter
      agent.pendingEncounter = null;

      // Build rewards list for display
      const rewards: string[] = [];
      if (outcome.xp) rewards.push(`+${outcome.xp} XP`);
      if (outcome.gold && outcome.gold > 0) rewards.push(`+${outcome.gold} gold`);
      if (outcome.gold && outcome.gold < 0) rewards.push(`${outcome.gold} gold`);
      if (outcome.hpBonus) rewards.push(`+${outcome.hpBonus} max HP`);
      if (outcome.manaBonus) rewards.push(`+${outcome.manaBonus} max Mana`);
      if (outcome.statBonus) rewards.push(`+${outcome.statBonus.amount} ${outcome.statBonus.stat.toUpperCase()}`);
      if (outcome.runModifier) rewards.push(`${outcome.runModifier.type === 'blessing' ? '✨' : '💀'} ${outcome.runModifier.name}: ${outcome.runModifier.description}`);
      if (outcome.introduces) rewards.push(`Met: ${outcome.introduces}`);

      saveTownState(this.state);

      // Show outcome screen
      this.screen = {
        id: 'encounter-outcome',
        agentIndex,
        outcomeText: outcome.text,
        rewards,
      };
      this.render();
    }
  }

  private handleJournalInput(key: string): void {
    const journalScreen = this.screen as { id: 'journal'; agentIndex: number; tab: JournalTab; talePage: number };
    if (key === 'B') {
      this.screen = { id: 'agent-detail', agentIndex: journalScreen.agentIndex };
      this.render();
      return;
    }
    if (key === '1') {
      journalScreen.tab = 'people';
      journalScreen.talePage = 0;
      this.render();
      return;
    }
    if (key === '2') {
      journalScreen.tab = 'tales';
      journalScreen.talePage = 0;
      this.render();
      return;
    }
    // Paging for tales tab
    if (journalScreen.tab === 'tales') {
      const agent = this.state.agents[journalScreen.agentIndex];
      const maxPages = Math.max(1, Math.ceil((agent?.encounterLog?.length || 0) / 5));
      if ((key === '>' || key === '.' || key === 'ARROWRIGHT') && journalScreen.talePage < maxPages - 1) {
        journalScreen.talePage++;
        this.render();
        return;
      }
      if ((key === '<' || key === ',' || key === 'ARROWLEFT') && journalScreen.talePage > 0) {
        journalScreen.talePage--;
        this.render();
        return;
      }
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
    const dungeonScreen = this.screen as { id: 'dungeon-select'; selectedIds: Set<string> };
    if (key === 'B') {
      this.screen = { id: 'hub' };
      this.render();
      return;
    }

    const idleAgents = this.state.agents.filter(a => a.status === AgentStatus.IDLE);

    // Toggle agent selection (1-9)
    const idx = parseInt(key) - 1;
    if (idx >= 0 && idx < idleAgents.length) {
      const agent = idleAgents[idx];
      if (dungeonScreen.selectedIds.has(agent.id)) {
        dungeonScreen.selectedIds.delete(agent.id);
      } else if (dungeonScreen.selectedIds.size < 3) {
        dungeonScreen.selectedIds.add(agent.id);
      } else {
        this.showMessage('Maximum party size is 3!', 'red');
      }
      this.render();
      return;
    }

    // G = GO! Launch the run with selected agents
    if (key === 'G' && dungeonScreen.selectedIds.size > 0) {
      const selectedAgents = this.state.agents.filter(a => dungeonScreen.selectedIds.has(a.id));
      for (const agent of selectedAgents) {
        agent.status = AgentStatus.IN_DUNGEON;
        agent.lastRunTime = Date.now();
      }
      saveTownState(this.state);

      // Build URL with all agent IDs
      const params = selectedAgents.map(a => `agent=${a.id}`).join('&');
      window.location.href = `index.html?${params}`;
      return;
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
    const dungeonScreen = this.screen as { id: 'dungeon-select'; selectedIds: Set<string> };
    const idleAgents = this.state.agents.filter(a => a.status === AgentStatus.IDLE);
    const selected = dungeonScreen.selectedIds;

    lines.push(span('', 'dark'));
    lines.push(span('  ╔══════════════════════════════════════════╗', 'bright-cyan'));
    lines.push(span('  ║', 'bright-cyan') + span('      ASSEMBLE YOUR DUNGEON PARTY        ', 'bright-white', true) + span('║', 'bright-cyan'));
    lines.push(span('  ║', 'bright-cyan') + span('     Toggle agents (1-9) then [G]o!      ', 'gray') + span('║', 'bright-cyan'));
    lines.push(span('  ╚══════════════════════════════════════════╝', 'bright-cyan'));
    lines.push('');

    if (idleAgents.length === 0) {
      lines.push(span('  No agents available! They are all deployed or recovering.', 'bright-red'));
    } else {
      idleAgents.forEach((agent, i) => {
        const isSelected = selected.has(agent.id);
        const check = isSelected ? '✓' : ' ';
        const nameColor = isSelected ? 'bright-green' : 'bright-white';
        const checkColor = isSelected ? 'bright-green' : 'dark';
        lines.push(
          span(`    [`, 'gray') + span(String(i + 1), 'bright-yellow', true) + span(`] `, 'gray')
          + span(`[${check}] `, checkColor as any)
          + span(agent.name, nameColor as any, isSelected)
          + span(` — ${agent.class} Lv.${agent.level}`, 'cyan')
        );
      });
    }

    lines.push('');
    if (selected.size > 0) {
      const names = this.state.agents.filter(a => selected.has(a.id)).map(a => a.name);
      lines.push(span(`  Party (${selected.size}/3): `, 'gray') + span(names.join(', '), 'bright-green', true));
      lines.push('');
      lines.push(span('  [', 'gray') + span('G', 'bright-green', true) + span('] GO! — Enter the Caverns', 'bright-green'));
    } else {
      lines.push(span('  Select 1-3 agents to form a party.', 'dark'));
    }
    lines.push(span('  [', 'gray') + span('B', 'bright-yellow', true) + span('] Back to town', 'gray'));
    lines.push('');
    lines.push(span('  ► ', 'bright-green') + span('Toggle agents with 1-9, then G to go...', 'bright-white'));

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

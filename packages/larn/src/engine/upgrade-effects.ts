/**
 * Village upgrade effects — translates upgrade levels into
 * concrete mechanical bonuses applied to agents entering the dungeon.
 */

import { VillageUpgrade, UpgradeId, PlayerState, ObjectType, SpellId, MAXX, MAXY, Level } from './types.js';
import { RNG } from './rng.js';

export interface UpgradeBonuses {
  /** Blacksmith: bonus weapon enchantment */
  weaponEnchantBonus: number;
  /** Apothecary: number of free healing potions */
  freeHealingPotions: number;
  /** Training Grounds: bonus starting HP */
  bonusHP: number;
  /** Watchtower: radius of pre-revealed cells on floor 1 */
  revealRadius: number;
  /** Library: number of bonus known spells */
  bonusSpells: number;
  /** Tavern Expansion: extra quest slots (used by town, not dungeon) */
  extraQuestSlots: number;
  /** Treasury Vault: gold multiplier (1.0 = no bonus) */
  goldMultiplier: number;
  /** Shrine: number of random stat +1 boosts */
  statBoosts: number;
}

/**
 * Compute bonuses from the current set of village upgrades.
 */
export function computeUpgradeBonuses(upgrades: VillageUpgrade[]): UpgradeBonuses {
  const getLevel = (id: UpgradeId): number => {
    const u = upgrades.find(u => u.id === id);
    return u ? u.currentLevel : 0;
  };

  return {
    weaponEnchantBonus: getLevel(UpgradeId.BLACKSMITH),
    freeHealingPotions: getLevel(UpgradeId.APOTHECARY),
    bonusHP: getLevel(UpgradeId.TRAINING_GROUNDS) * 5,
    revealRadius: 3 + getLevel(UpgradeId.WATCHTOWER) * 3,
    bonusSpells: getLevel(UpgradeId.LIBRARY),
    extraQuestSlots: getLevel(UpgradeId.TAVERN_EXPANSION),
    goldMultiplier: 1 + getLevel(UpgradeId.TREASURY_VAULT) * 0.10,
    statBoosts: getLevel(UpgradeId.SHRINE),
  };
}

/**
 * Apply upgrade bonuses to a freshly created player.
 */
export function applyUpgradeBonuses(player: PlayerState, bonuses: UpgradeBonuses, rng: RNG): string[] {
  const events: string[] = [];

  // Blacksmith: give starting dagger with enchantment bonus
  if (bonuses.weaponEnchantBonus > 0) {
    if (player.weapon) {
      player.weapon.enchantment += bonuses.weaponEnchantBonus;
    } else {
      // Give a dagger with the enchantment
      player.weapon = { type: ObjectType.ODAGGER, enchantment: bonuses.weaponEnchantBonus };
    }
    events.push(`[EQUIP] Blacksmith: weapon +${bonuses.weaponEnchantBonus}`);
  }

  // Apothecary: add healing potions to inventory
  for (let i = 0; i < bonuses.freeHealingPotions; i++) {
    const emptySlot = player.inventory.findIndex(s => !s);
    if (emptySlot !== -1) {
      // Potion index 1 = healing
      player.inventory[emptySlot] = { type: ObjectType.OPOTION, enchantment: 1 };
    }
  }
  if (bonuses.freeHealingPotions > 0) {
    events.push(`[LOOT] Apothecary: ${bonuses.freeHealingPotions} healing potion(s)`);
  }

  // Training Grounds: bonus HP
  if (bonuses.bonusHP > 0) {
    player.hp += bonuses.bonusHP;
    player.hpMax += bonuses.bonusHP;
    events.push(`[LEVEL] Training Grounds: +${bonuses.bonusHP} HP`);
  }

  // Library: grant bonus spells (pick useful ones in order)
  if (bonuses.bonusSpells > 0) {
    const spellOrder = [
      SpellId.MAGICMISSILE, SpellId.PROTECTION, SpellId.HEALING,
      SpellId.FIREBALL, SpellId.STRENGTH, SpellId.DEXTERITY,
      SpellId.HASTESELF, SpellId.COLD, SpellId.LIGHTNING,
      SpellId.CLOUDKILL, SpellId.INVISIBILITY, SpellId.INVULNERABILITY,
    ];
    let granted = 0;
    for (const spell of spellOrder) {
      if (granted >= bonuses.bonusSpells) break;
      if (!player.spellKnowledge[spell]) {
        player.spellKnowledge[spell] = true;
        granted++;
      }
    }
    if (granted > 0) {
      events.push(`[LEVEL] Library: learned ${granted} spell(s)`);
    }
  }

  // Shrine: random stat boosts
  if (bonuses.statBoosts > 0) {
    const stats = ['strength', 'intelligence', 'wisdom', 'constitution', 'dexterity', 'charisma'] as const;
    for (let i = 0; i < bonuses.statBoosts; i++) {
      const stat = stats[rng.rnd0(6)];
      (player as any)[stat] = Math.min(18, (player as any)[stat] + 1);
    }
    events.push(`[LEVEL] Shrine: +${bonuses.statBoosts} random stat(s)`);
  }

  return events;
}

/**
 * Apply watchtower reveal bonus — reveal cells around the player
 * with an extended radius on the starting floor.
 */
export function applyWatchtowerReveal(level: Level, px: number, py: number, radius: number): void {
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dy = -radius; dy <= radius; dy++) {
      const nx = px + dx;
      const ny = py + dy;
      if (nx >= 0 && nx < MAXX && ny >= 0 && ny < MAXY) {
        level.cells[nx][ny].known = true;
      }
    }
  }
}

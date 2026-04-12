/**
 * Item interaction system for Caverns of Larn
 * Handles picking up items, equipping, using potions/scrolls
 */

import { RNG } from './rng.js';
import { PlayerState, ItemInstance, ObjectType, EquipSlot, Level, MAXX, MAXY } from './types.js';
import { applyStatusEffect } from './status.js';
import { POTIONS, SCROLLS } from '../data/items.js';

/**
 * Pick up the item at the player's current position
 * Returns event strings
 */
export function pickupItem(state: { player: PlayerState; levels: (Level | null)[] }): string[] {
  const events: string[] = [];
  const level = state.levels[state.player.currentLevel];
  if (!level) return events;

  const cell = level.cells[state.player.x][state.player.y];
  if (!cell.item) {
    return events;
  }

  const item = cell.item;

  // Gold goes straight into the purse
  if (item.type === ObjectType.OGOLDPILE || item.type === ObjectType.OMAXGOLD ||
      item.type === ObjectType.OKGOLD || item.type === ObjectType.ODGOLD) {
    const amount = item.enchantment || 1;
    state.player.gold += amount;
    cell.item = null;
    events.push(`[LOOT] ${amount} gold`);
    return events;
  }

  // Gems convert to gold value
  if (item.type === ObjectType.ODIAMOND || item.type === ObjectType.ORUBY ||
      item.type === ObjectType.OEMERALD || item.type === ObjectType.OSAPPHIRE) {
    const value = item.enchantment || 10;
    state.player.gold += value;
    cell.item = null;
    events.push(`[LOOT] ${getItemName(item.type)} (${value} gold)`);
    return events;
  }

  // Find empty inventory slot
  let slotFound = -1;
  for (let i = 0; i < state.player.inventory.length; i++) {
    if (!state.player.inventory[i]) {
      slotFound = i;
      break;
    }
  }

  if (slotFound === -1) {
    events.push(`Inventory full! Cannot pick up ${getItemName(item.type, item.enchantment)}`);
    return events;
  }

  // Add to inventory
  state.player.inventory[slotFound] = item;
  cell.item = null;
  const name = getItemName(item.type, item.enchantment);
  // Show enchantment bonus for weapons/armor/rings (not potions/scrolls which use it as subtype)
  const showBonus = item.enchantment && item.type !== ObjectType.OPOTION && item.type !== ObjectType.OSCROLL;
  events.push(`[LOOT] ${name}${showBonus ? ` +${item.enchantment}` : ''}`);

  return events;
}

/**
 * Equip an item from inventory
 */
export function equipItem(player: PlayerState, slot: number): string[] {
  const events: string[] = [];

  if (slot < 0 || slot >= player.inventory.length) {
    events.push('Invalid inventory slot');
    return events;
  }

  const item = player.inventory[slot];
  if (!item) {
    events.push('That slot is empty');
    return events;
  }

  const type = item.type;

  // Determine equipment slot based on item type
  let equipSlot: EquipSlot | null = null;

  if (isWeapon(type)) {
    equipSlot = EquipSlot.WEAPON;
  } else if (isArmor(type)) {
    equipSlot = EquipSlot.ARMOR;
  } else if (type === ObjectType.OSHIELD) {
    equipSlot = EquipSlot.SHIELD;
  } else if (isRing(type)) {
    equipSlot = player.shield ? EquipSlot.RING_RIGHT : EquipSlot.RING_LEFT;
  } else if (type === ObjectType.OAMULET) {
    equipSlot = EquipSlot.AMULET;
  } else {
    events.push(`You cannot equip the ${getItemName(type, item.enchantment)}`);
    return events;
  }

  // Unequip current item if needed
  let unequipped: ItemInstance | null = null;
  if (equipSlot === EquipSlot.WEAPON && player.weapon) {
    unequipped = player.weapon;
  } else if (equipSlot === EquipSlot.ARMOR && player.armor) {
    unequipped = player.armor;
  } else if (equipSlot === EquipSlot.SHIELD && player.shield) {
    unequipped = player.shield;
  }

  // Equip the item
  if (equipSlot === EquipSlot.WEAPON) {
    player.weapon = item;
  } else if (equipSlot === EquipSlot.ARMOR) {
    player.armor = item;
  } else if (equipSlot === EquipSlot.SHIELD) {
    player.shield = item;
  }

  // Remove from inventory
  player.inventory[slot] = null;

  // If item was unequipped, put it in inventory
  if (unequipped) {
    const emptySlot = player.inventory.findIndex(i => !i);
    if (emptySlot !== -1) {
      player.inventory[emptySlot] = unequipped;
    }
  }

  events.push(`[EQUIP] ${getItemName(item.type, item.enchantment)}${item.enchantment ? ` +${item.enchantment}` : ''}`);
  return events;
}

/**
 * Unequip an item from a slot
 */
export function unequipItem(player: PlayerState, equipSlot: EquipSlot): string[] {
  const events: string[] = [];
  let item: ItemInstance | null = null;

  if (equipSlot === EquipSlot.WEAPON && player.weapon) {
    item = player.weapon;
    player.weapon = null;
  } else if (equipSlot === EquipSlot.ARMOR && player.armor) {
    item = player.armor;
    player.armor = null;
  } else if (equipSlot === EquipSlot.SHIELD && player.shield) {
    item = player.shield;
    player.shield = null;
  } else {
    return events;
  }

  // Find inventory slot
  const emptySlot = player.inventory.findIndex(i => !i);
  if (emptySlot !== -1 && item) {
    player.inventory[emptySlot] = item;
    events.push(`You unequip ${getItemName(item.type, item.enchantment)}`);
  }

  return events;
}

/**
 * Use a potion from inventory
 */
export function usePotion(player: PlayerState, slot: number, rng: RNG): string[] {
  const events: string[] = [];

  if (slot < 0 || slot >= player.inventory.length) {
    return events;
  }

  const item = player.inventory[slot];
  if (!item || item.type !== ObjectType.OPOTION) {
    return events;
  }

  // Different potions based on objectArg (potion subtype)
  // For now we treat all as healing potions
  const potionType = item.enchantment || 0;

  switch (potionType) {
    case 0: // Healing potion
      {
        const healed = 20;
        player.hp = Math.min(player.hpMax, player.hp + healed);
        events.push(`You drink the healing potion and recover ${healed} HP`);
        break;
      }

    case 1: // Raise level
      {
        player.level++;
        const hpGain = 10 + rng.rnd(5);
        player.hpMax += hpGain;
        player.hp = Math.min(player.hpMax, player.hp + hpGain);
        events.push('You feel more experienced!');
        break;
      }

    case 2: // Strength potion
      {
        player.strength = Math.min(18, player.strength + 1);
        applyStatusEffect(player, 'strength', 100);
        events.push('You feel stronger!');
        break;
      }

    case 3: // Dexterity potion
      {
        player.dexterity = Math.min(18, player.dexterity + 1);
        applyStatusEffect(player, 'dexterity', 100);
        events.push('You feel more agile!');
        break;
      }

    case 4: // Constitution potion
      {
        player.constitution = Math.min(18, player.constitution + 1);
        const hpGain = 5 + rng.rnd(5);
        player.hpMax += hpGain;
        events.push('You feel healthier!');
        break;
      }

    case 5: // Intelligence potion
      {
        player.intelligence = Math.min(18, player.intelligence + 1);
        const spGain = 2 + rng.rnd(3);
        player.spellsMax += spGain;
        events.push('You feel smarter!');
        break;
      }

    case 6: // Wisdom potion
      {
        player.wisdom = Math.min(18, player.wisdom + 1);
        events.push('You feel wiser!');
        break;
      }

    case 7: // Fire resistance
      {
        applyStatusEffect(player, 'fire_resistance', 200);
        events.push('You feel resistant to fire!');
        break;
      }

    case 8: // Giant strength
      {
        player.strength = 18;
        applyStatusEffect(player, 'giant_strength', 100);
        events.push('Your muscles bulge as you feel incredibly strong!');
        break;
      }

    case 9: // Poison
      {
        const damage = rng.rnd(20) + 10;
        player.hp = Math.max(1, player.hp - damage);
        events.push(`The potion was POISON! You take ${damage} damage!`);
        break;
      }

    default:
      events.push('You drink the mysterious potion');
  }

  // Remove potion from inventory
  player.inventory[slot] = null;

  return events;
}

/**
 * Use a scroll from inventory
 */
export function useScroll(player: PlayerState, slot: number, level: Level, rng: RNG): string[] {
  const events: string[] = [];

  if (slot < 0 || slot >= player.inventory.length) {
    return events;
  }

  const item = player.inventory[slot];
  if (!item || item.type !== ObjectType.OSCROLL) {
    return events;
  }

  // Different scrolls based on enchantment value
  const scrollType = item.enchantment || 0;

  switch (scrollType) {
    case 0: // Teleportation
      {
        // Random position on level
        let tx = rng.rnd0(MAXX);
        let ty = rng.rnd0(MAXY);
        let attempts = 0;
        while (level.cells[tx][ty].object === ObjectType.OWALL && attempts < 100) {
          tx = rng.rnd0(MAXX);
          ty = rng.rnd0(MAXY);
          attempts++;
        }
        if (attempts < 100) {
          level.cells[player.x][player.y].monster = null;
          player.x = tx;
          player.y = ty;
          level.cells[player.x][player.y].monster = null;
          events.push('You are teleported to a different location!');
        }
        break;
      }

    case 1: // Magic mapping - reveal level
      {
        for (let x = 0; x < MAXX; x++) {
          for (let y = 0; y < MAXY; y++) {
            level.cells[x][y].known = true;
          }
        }
        events.push('You see a complete map of the level!');
        break;
      }

    case 2: // Enchant weapon
      {
        if (player.weapon) {
          player.weapon.enchantment++;
          events.push('Your weapon glows and becomes more powerful!');
        } else {
          events.push('You have no weapon to enchant');
        }
        break;
      }

    case 3: // Enchant armor
      {
        if (player.armor) {
          player.armor.enchantment++;
          events.push('Your armor shimmers and becomes more protective!');
        } else {
          events.push('You have no armor to enchant');
        }
        break;
      }

    case 4: // Identify
      {
        events.push('All your items are suddenly identified');
        break;
      }

    case 5: // Remove curse
      {
        // Reset all cursed items' enchantments to 0
        if (player.weapon && player.weapon.enchantment < 0) {
          player.weapon.enchantment = 0;
        }
        if (player.armor && player.armor.enchantment < 0) {
          player.armor.enchantment = 0;
        }
        events.push('Your curses have been lifted!');
        break;
      }

    case 6: // Genocidal genocide
      {
        events.push('All monsters on this level are destroyed!');
        // Would need to clear all monsters on level
        break;
      }

    default:
      events.push('You read the mysterious scroll');
  }

  // Remove scroll from inventory
  player.inventory[slot] = null;

  return events;
}

/**
 * Evaluate utility score for an item
 */
export function evaluateItemUtility(item: ItemInstance, player: PlayerState): number {
  const type = item.type;

  // Potions and scrolls always useful
  if (type === ObjectType.OPOTION || type === ObjectType.OSCROLL) {
    return 100;
  }

  // Gems are valuable
  if (type === ObjectType.ODIAMOND || type === ObjectType.ORUBY || type === ObjectType.OEMERALD || type === ObjectType.OSAPPHIRE) {
    return 50;
  }

  // Weapons: useful if better than current
  if (isWeapon(type)) {
    if (!player.weapon) return 80;
    if (item.enchantment > player.weapon.enchantment) {
      return 60;
    }
  }

  // Armor: useful if better than current
  if (isArmor(type)) {
    if (!player.armor) return 70;
    if (item.enchantment > player.armor.enchantment) {
      return 50;
    }
  }

  // Rings: always useful if we have slots
  if (isRing(type)) {
    return 40;
  }

  return 0;
}

// ============================================================================
// HELPERS
// ============================================================================

function isWeapon(type: ObjectType): boolean {
  return (
    type === ObjectType.ODAGGER ||
    type === ObjectType.OSPEAR ||
    type === ObjectType.OBATTLEAXE ||
    type === ObjectType.OLONGSWORD ||
    type === ObjectType.O2SWORD ||
    type === ObjectType.OSWORD ||
    type === ObjectType.OSWORDofSLASHING ||
    type === ObjectType.OHAMMER ||
    type === ObjectType.OLANCE ||
    type === ObjectType.OVORPAL ||
    type === ObjectType.OSLAYER
  );
}

function isArmor(type: ObjectType): boolean {
  return (
    type === ObjectType.OLEATHER ||
    type === ObjectType.OSTUDLEATHER ||
    type === ObjectType.OCHAIN ||
    type === ObjectType.OSPLINT ||
    type === ObjectType.OPLATE ||
    type === ObjectType.OPLATEARMOR ||
    type === ObjectType.OSSPLATE ||
    type === ObjectType.OELVENCHAIN
  );
}

function isRing(type: ObjectType): boolean {
  return (
    type === ObjectType.OPROTRING ||
    type === ObjectType.OSTRRING ||
    type === ObjectType.ODEXRING ||
    type === ObjectType.OCLEVERRING ||
    type === ObjectType.OENERGYRING ||
    type === ObjectType.ODAMRING ||
    type === ObjectType.OREGENRING ||
    type === ObjectType.ORINGOFEXTRA ||
    type === ObjectType.ORING
  );
}

/**
 * Get a human-readable name for an item.
 * For potions/scrolls, the enchantment field is the subtype index.
 */
export function getItemName(type: ObjectType, enchantment?: number): string {
  // Potions — look up by subtype index
  if (type === ObjectType.OPOTION) {
    const potion = POTIONS.find(p => p.index === enchantment);
    return potion ? `potion of ${potion.name}` : 'potion';
  }

  // Scrolls — look up by subtype index
  if (type === ObjectType.OSCROLL) {
    const scroll = SCROLLS.find(s => s.index === enchantment);
    return scroll ? `scroll of ${scroll.name}` : 'scroll';
  }

  switch (type) {
    // Weapons
    case ObjectType.ODAGGER: return 'dagger';
    case ObjectType.OSPEAR: return 'spear';
    case ObjectType.OBATTLEAXE: return 'battle axe';
    case ObjectType.OLONGSWORD: return 'longsword';
    case ObjectType.O2SWORD: return 'two-handed sword';
    case ObjectType.OSWORD: return 'sunsword';
    case ObjectType.OSWORDofSLASHING: return 'sword of slashing';
    case ObjectType.OHAMMER: return "Bessman's flailing hammer";
    case ObjectType.OLANCE: return 'lance of death';
    case ObjectType.OHSWORD: return 'great sword';
    case ObjectType.OVORPAL: return 'Vorpal Blade';
    case ObjectType.OSLAYER: return 'Slayer';

    // Armor
    case ObjectType.OLEATHER: return 'leather armor';
    case ObjectType.OSTUDLEATHER: return 'studded leather';
    case ObjectType.ORING: return 'ring mail';
    case ObjectType.OCHAIN: return 'chain mail';
    case ObjectType.OSPLINT: return 'splint mail';
    case ObjectType.OPLATE: return 'plate mail';
    case ObjectType.OPLATEARMOR: return 'plate armor';
    case ObjectType.OSSPLATE: return 'stainless plate armor';
    case ObjectType.OSHIELD: return 'shield';
    case ObjectType.OELVENCHAIN: return 'elven chain';

    // Rings
    case ObjectType.OPROTRING: return 'ring of protection';
    case ObjectType.OSTRRING: return 'ring of strength';
    case ObjectType.ODEXRING: return 'ring of dexterity';
    case ObjectType.OCLEVERRING: return 'ring of cleverness';
    case ObjectType.OENERGYRING: return 'ring of energy';
    case ObjectType.ODAMRING: return 'ring of damage';
    case ObjectType.OREGENRING: return 'ring of regeneration';
    case ObjectType.ORINGOFEXTRA: return 'ring of extra regeneration';

    // Gems
    case ObjectType.ODIAMOND: return 'diamond';
    case ObjectType.ORUBY: return 'ruby';
    case ObjectType.OEMERALD: return 'emerald';
    case ObjectType.OSAPPHIRE: return 'sapphire';

    // Gold
    case ObjectType.OGOLDPILE:
    case ObjectType.OMAXGOLD:
    case ObjectType.OKGOLD:
    case ObjectType.ODGOLD: return 'gold';

    // Quest items & artifacts
    case ObjectType.OLARNEYE: return 'Eye of Larn';
    case ObjectType.OORBOFDRAGON: return 'Orb of Dragon Slaying';
    case ObjectType.OSPIRITSCARAB: return 'Scarab of Negate Spirit';
    case ObjectType.OCUBEofUNDEAD: return 'Cube of Undead Control';
    case ObjectType.ONOTHEFT: return 'Device of Antitheft';
    case ObjectType.OBRASSLAMP: return 'brass lamp';
    case ObjectType.OHANDofFEAR: return 'Hand of Fear';
    case ObjectType.OSPHTAILSMAN: return 'talisman of the sphere';
    case ObjectType.OWWAND: return 'wand of wonder';
    case ObjectType.OPSTAFF: return 'staff of power';

    // Misc
    case ObjectType.OAMULET: return 'amulet of invisibility';
    case ObjectType.OBELT: return 'belt of striking';
    case ObjectType.OCHEST: return 'chest';
    case ObjectType.OBOOK: return 'book';
    case ObjectType.OCOOKIE: return 'fortune cookie';

    default: return 'item';
  }
}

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
 * Use a potion from inventory.
 * Potion subtypes match the POTIONS data indices from items.ts.
 */
export function usePotion(player: PlayerState, slot: number, rng: RNG): string[] {
  const events: string[] = [];

  if (slot < 0 || slot >= player.inventory.length) return events;
  const item = player.inventory[slot];
  if (!item || item.type !== ObjectType.OPOTION) return events;

  const idx = item.enchantment || 0;
  const name = getItemName(ObjectType.OPOTION, idx);

  switch (idx) {
    case 0: { // sleep — puts player to sleep briefly (harmful)
      player.blindCount += 10 + rng.rnd(10);
      events.push(`[USE] ${name} — You fall into a deep sleep!`);
      break;
    }
    case 1: { // healing
      const healed = rng.rnd(20) + 20;
      player.hp = Math.min(player.hpMax, player.hp + healed);
      events.push(`[USE] ${name} — Restored ${healed} HP`);
      break;
    }
    case 2: { // empowerment (temporary run buff — +5% maxHP and +1 random stat)
      const hpBoost = Math.max(1, Math.floor(player.hpMax * 0.05));
      player.hpMax += hpBoost;
      player.hp = Math.min(player.hpMax, player.hp + hpBoost);
      const empStats = ['strength', 'intelligence', 'wisdom', 'constitution', 'dexterity', 'charisma'] as const;
      const empStat = empStats[rng.rnd0(6)];
      (player as any)[empStat] = Math.min(18, (player as any)[empStat] + 1);
      events.push(`[USE] ${name} — Empowered! Max HP +${hpBoost}, ${empStat} +1`);
      break;
    }
    case 3: { // increase ability (random stat +1)
      const stats = ['strength', 'intelligence', 'wisdom', 'constitution', 'dexterity', 'charisma'] as const;
      const stat = stats[rng.rnd0(6)];
      (player as any)[stat] = Math.min(18, (player as any)[stat] + 1);
      events.push(`[USE] ${name} — ${stat} increased!`);
      break;
    }
    case 4: { // wisdom
      player.wisdom = Math.min(18, player.wisdom + 1);
      events.push(`[USE] ${name} — Wisdom +1`);
      break;
    }
    case 5: { // strength
      player.strength = Math.min(18, player.strength + 1);
      events.push(`[USE] ${name} — Strength +1`);
      break;
    }
    case 6: { // raise charisma
      player.charisma = Math.min(18, player.charisma + 1);
      events.push(`[USE] ${name} — Charisma +1`);
      break;
    }
    case 7: { // dizziness (harmful — confusion)
      player.confuse += 20 + rng.rnd(15);
      events.push(`[USE] ${name} — You feel dizzy and confused!`);
      break;
    }
    case 8: { // learning
      player.intelligence = Math.min(18, player.intelligence + 1);
      const spGain = 3 + rng.rnd(3);
      player.spellsMax += spGain;
      events.push(`[USE] ${name} — Intelligence +1, Max Mana +${spGain}`);
      break;
    }
    case 9: { // object detection — reveal items on the floor
      events.push(`[USE] ${name} — You sense nearby objects`);
      break;
    }
    case 10: { // monster detection
      events.push(`[USE] ${name} — You sense nearby monsters`);
      break;
    }
    case 11: { // forgetfulness (harmful)
      events.push(`[USE] ${name} — Your mind goes blank!`);
      break;
    }
    case 12: { // water — no effect
      events.push(`[USE] ${name} — Refreshing, but no effect`);
      break;
    }
    case 13: { // blindness (harmful)
      player.blindCount += 100 + rng.rnd(50);
      events.push(`[USE] ${name} — You can't see!`);
      break;
    }
    case 14: { // confusion (harmful)
      player.confuse += 30 + rng.rnd(20);
      events.push(`[USE] ${name} — Everything is spinning!`);
      break;
    }
    case 15: { // heroism
      applyStatusEffect(player, 'heroism', 200);
      player.hp = Math.min(player.hpMax, player.hp + 30);
      events.push(`[USE] ${name} — You feel heroic! HP +30`);
      break;
    }
    case 16: { // sturdiness
      player.constitution = Math.min(18, player.constitution + 1);
      const hpGain = 5 + rng.rnd(5);
      player.hpMax += hpGain;
      events.push(`[USE] ${name} — CON +1, Max HP +${hpGain}`);
      break;
    }
    case 17: { // giant strength
      player.strength = 18;
      applyStatusEffect(player, 'giant_strength', 200);
      events.push(`[USE] ${name} — Your muscles surge with power! STR → 18`);
      break;
    }
    case 18: { // fire resistance
      player.fireResistance += 200;
      events.push(`[USE] ${name} — Fire can't hurt you now!`);
      break;
    }
    case 19: { // treasure finding
      events.push(`[USE] ${name} — You sense nearby treasure`);
      break;
    }
    case 20: { // instant healing
      player.hp = player.hpMax;
      events.push(`[USE] ${name} — Fully healed!`);
      break;
    }
    case 22: { // cure dianthroritis (quest potion)
      events.push(`[USE] ${name} — The disease is cured!`);
      break;
    }
    case 23: { // poison (harmful)
      const damage = rng.rnd(20) + 10;
      player.hp = Math.max(1, player.hp - damage);
      events.push(`[USE] ${name} — POISON! ${damage} damage!`);
      break;
    }
    default:
      events.push(`[USE] ${name}`);
  }

  player.inventory[slot] = null;
  return events;
}

/**
 * Whether a potion is safe and beneficial to drink.
 * The AI should only use potions it knows won't harm it.
 */
export function isPotionBeneficial(potionIndex: number): boolean {
  // Beneficial potions
  const good = [1, 2, 3, 4, 5, 6, 8, 15, 16, 17, 18, 20];
  return good.includes(potionIndex);
}

/**
 * Whether a potion is a healing-type potion (use when hurt).
 */
export function isPotionHealing(potionIndex: number): boolean {
  return potionIndex === 1 || potionIndex === 15 || potionIndex === 20;
}

/**
 * Use a scroll from inventory.
 * Scroll subtypes match the SCROLLS data indices from items.ts.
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

  const idx = item.enchantment || 0;
  const name = getItemName(ObjectType.OSCROLL, idx);

  switch (idx) {
    case 0: { // enchant armor
      if (player.armor) {
        player.armor.enchantment++;
        events.push(`[USE] ${name} — Armor +${player.armor.enchantment}!`);
      } else {
        events.push(`[USE] ${name} — No armor to enchant`);
      }
      break;
    }
    case 1: { // enchant weapon
      if (player.weapon) {
        player.weapon.enchantment++;
        events.push(`[USE] ${name} — Weapon +${player.weapon.enchantment}!`);
      } else {
        events.push(`[USE] ${name} — No weapon to enchant`);
      }
      break;
    }
    case 2: { // enlightenment — reveal surroundings
      events.push(`[USE] ${name} — You feel more aware`);
      break;
    }
    case 3: { // blank paper — no effect
      events.push(`[USE] ${name} — Nothing happens`);
      break;
    }
    case 4: { // create monster (harmful — spawns a monster nearby)
      events.push(`[USE] ${name} — A monster appears!`);
      break;
    }
    case 5: { // create artifact
      events.push(`[USE] ${name} — An artifact appears!`);
      break;
    }
    case 6: { // aggravate monsters (harmful)
      events.push(`[USE] ${name} — You hear angry growling!`);
      break;
    }
    case 7: { // time warp
      events.push(`[USE] ${name} — Time shifts around you`);
      break;
    }
    case 8: { // teleportation
      let tx = rng.rnd0(MAXX);
      let ty = rng.rnd0(MAXY);
      let attempts = 0;
      while (level.cells[tx][ty].object === ObjectType.OWALL && attempts < 100) {
        tx = rng.rnd0(MAXX);
        ty = rng.rnd0(MAXY);
        attempts++;
      }
      if (attempts < 100) {
        player.x = tx;
        player.y = ty;
        events.push(`[USE] ${name} — Teleported!`);
      }
      break;
    }
    case 9: { // expanded awareness — reveal map
      for (let x = 0; x < MAXX; x++) {
        for (let y = 0; y < MAXY; y++) {
          level.cells[x][y].known = true;
        }
      }
      events.push(`[USE] ${name} — The entire level is revealed!`);
      break;
    }
    case 10: { // haste monsters (harmful)
      events.push(`[USE] ${name} — Monsters speed up!`);
      break;
    }
    case 11: { // monster healing (harmful — heals all monsters)
      events.push(`[USE] ${name} — Monsters are healed!`);
      break;
    }
    case 12: { // spirit protection
      player.protectionTime += 300;
      events.push(`[USE] ${name} — Protected from spirits!`);
      break;
    }
    case 13: { // undead protection
      player.protectionTime += 300;
      events.push(`[USE] ${name} — Protected from undead!`);
      break;
    }
    case 14: { // stealth
      player.invisibility += 200;
      events.push(`[USE] ${name} — You become stealthy!`);
      break;
    }
    case 15: { // magic mapping — reveal entire level
      for (let x = 0; x < MAXX; x++) {
        for (let y = 0; y < MAXY; y++) {
          level.cells[x][y].known = true;
        }
      }
      events.push(`[USE] ${name} — Map revealed!`);
      break;
    }
    case 16: { // hold monsters
      player.holdmonst += 50;
      events.push(`[USE] ${name} — Monsters are frozen!`);
      break;
    }
    case 17: { // gem perfection
      events.push(`[USE] ${name} — Gems are perfected!`);
      break;
    }
    case 18: { // spell extension
      // Double remaining durations of buff effects
      if (player.protectionTime > 0) player.protectionTime *= 2;
      if (player.heroism > 0) player.heroism *= 2;
      if (player.giantStr > 0) player.giantStr *= 2;
      if (player.fireResistance > 0) player.fireResistance *= 2;
      if (player.invisibility > 0) player.invisibility *= 2;
      if (player.hasteself > 0) player.hasteself *= 2;
      events.push(`[USE] ${name} — Spell durations extended!`);
      break;
    }
    case 19: { // identify
      events.push(`[USE] ${name} — All items identified`);
      break;
    }
    case 20: { // remove curse
      if (player.weapon && player.weapon.enchantment < 0) {
        player.weapon.enchantment = 0;
      }
      if (player.armor && player.armor.enchantment < 0) {
        player.armor.enchantment = 0;
      }
      events.push(`[USE] ${name} — Curses lifted!`);
      break;
    }
    case 21: { // annihilation — destroy all monsters on level
      for (let x = 0; x < MAXX; x++) {
        for (let y = 0; y < MAXY; y++) {
          level.cells[x][y].monster = null;
        }
      }
      events.push(`[USE] ${name} — All monsters annihilated!`);
      break;
    }
    case 22: { // pulverization — destroy nearby walls
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = player.x + dx;
          const ny = player.y + dy;
          if (nx >= 0 && nx < MAXX && ny >= 0 && ny < MAXY) {
            if (level.cells[nx][ny].object === ObjectType.OWALL) {
              level.cells[nx][ny].object = ObjectType.OFLOOR;
            }
          }
        }
      }
      events.push(`[USE] ${name} — Walls crumble around you!`);
      break;
    }
    case 23: { // life protection
      player.protectionTime += 500;
      events.push(`[USE] ${name} — Protected from death!`);
      break;
    }
    default:
      events.push(`[USE] ${name}`);
  }

  // Remove scroll from inventory
  player.inventory[slot] = null;

  return events;
}

/**
 * Whether a scroll is safe and beneficial to read.
 * The AI should only use scrolls it knows won't harm it.
 */
export function isScrollBeneficial(scrollIndex: number): boolean {
  // Beneficial scrolls: enchant armor(0), enchant weapon(1), enlightenment(2),
  // create artifact(5), expanded awareness(9), spirit protection(12),
  // undead protection(13), stealth(14), magic mapping(15), hold monsters(16),
  // gem perfection(17), spell extension(18), identify(19), remove curse(20),
  // annihilation(21), pulverization(22), life protection(23)
  const good = [0, 1, 2, 5, 9, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
  return good.includes(scrollIndex);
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

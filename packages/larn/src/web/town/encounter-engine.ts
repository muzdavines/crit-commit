/**
 * Encounter Generation Engine
 * Creates story encounters focused on town life and character interactions.
 * Encounters fire between runs — agents interact with townspeople, rivals,
 * merchants, children, priests, and each other.
 *
 * Future: Claude-generated encounters via API endpoint will replace/supplement
 * the template pool, using the agent's encounterLog for narrative continuity.
 */

import {
  StoryEncounter, EncounterSeed, EncounterChoice, EncounterOutcome,
  EncounterLogEntry, AgentRecord,
} from '../../engine/types.js';

// ============================================================================
// ENCOUNTER TEMPLATES
// ============================================================================

interface EncounterTemplate {
  id: string;
  title: string;
  /** When this template can fire */
  condition: (seed: EncounterSeed, agent: AgentRecord) => boolean;
  /** Weight for random selection (higher = more likely) */
  weight: number;
  /** Generate story text — can reference seed data */
  storyText: (seed: EncounterSeed, agent: AgentRecord) => string;
  /** Generate choices */
  choices: (seed: EncounterSeed, agent: AgentRecord) => EncounterChoice[];
}

const TEMPLATES: EncounterTemplate[] = [

  // ── THE BARKEEP ──────────────────────────────────────────────
  {
    id: 'barkeep-margrave',
    title: 'A Word with Old Margrave',
    condition: () => true, // Always eligible
    weight: 8,
    storyText: (_seed, agent) =>
      `Old Margrave, the tavern keeper, waved ${agent.name} over as they passed the Rusty Flagon. ` +
      `"Sit down, sit down. You look like you could use a drink." He poured something amber ` +
      `without asking and leaned on the bar. "I've been hearing things, friend. Rumors. ` +
      `People are talking about you."`,
    choices: (_seed, agent) => [
      {
        id: 'ask-rumors',
        label: 'Ask what people are saying',
        approach: 'clever',
        successOutcome: {
          text: `Margrave lowered his voice. "The merchant caravans have stopped coming from the east road. Something's spooked them. The mayor won't talk about it, but I think there's coin in it for someone brave enough to investigate." He slid a hand-drawn map across the bar.`,
          xp: 15,
          introduces: 'Old Margrave',
        },
      },
      {
        id: 'buy-round',
        label: 'Buy a round for the whole tavern',
        approach: 'charismatic',
        successOutcome: {
          text: `The room erupted in cheers. An old miner clapped ${agent.name} on the back and whispered the location of a hidden cache he'd found years ago. "Never had the nerve to go back for it myself." The goodwill was worth more than the gold spent.`,
          gold: -30,
          xp: 20,
          introduces: 'Old Margrave',
          runModifier: { type: 'blessing', name: 'Tavern Hero', description: 'Townsfolk morale boost — shop prices reduced' },
        },
      },
      {
        id: 'drink-quietly',
        label: 'Just drink in silence',
        approach: 'cautious',
        successOutcome: {
          text: `${agent.name} drank slowly, listening. Margrave respected the silence. Sometimes the best thing an adventurer can do is rest. By the time the glass was empty, the weight of the last run had lifted a little.`,
          xp: 10,
          hpBonus: 2,
        },
      },
    ],
  },

  // ── THE BLACKSMITH'S DAUGHTER ────────────────────────────────
  {
    id: 'blacksmith-daughter',
    title: 'Kira at the Forge',
    condition: () => true,
    weight: 8,
    storyText: (_seed, agent) =>
      `The rhythmic clang of hammer on steel drew ${agent.name} to the smithy. But it wasn't old Haldric ` +
      `at the anvil — it was his daughter Kira, barely sixteen, working a piece of metal with surprising skill. ` +
      `She looked up, sweat-streaked, and grinned. "Father's back is acting up again. Don't tell him I'm ` +
      `taking orders. He'd have a fit." She held up the half-finished blade. "What do you think?"`,
    choices: (_seed, agent) => [
      {
        id: 'encourage-kira',
        label: 'Tell her the work is excellent',
        approach: 'charismatic',
        successOutcome: {
          text: `Kira beamed. "You really think so? Here — take this. I made it last week but Father said it wasn't good enough to sell. I think he's wrong." She pressed a small, finely made dagger into ${agent.name}'s hands. It was, in fact, exceptional work.`,
          xp: 15,
          introduces: 'Kira the Smith',
          statBonus: { stat: 'dexterity', amount: 1 },
        },
      },
      {
        id: 'offer-help',
        label: 'Offer to help at the forge',
        approach: 'brave',
        skillCheck: { stat: 'strength', difficulty: 11 },
        successOutcome: {
          text: `They worked side by side for an hour, ${agent.name} handling the heavy lifting while Kira did the fine work. By the end, she'd finished a shield boss with an intricate design. "You should come by more often," she said. "It's nice to have someone who doesn't treat me like a child."`,
          xp: 20,
          statBonus: { stat: 'strength', amount: 1 },
          introduces: 'Kira the Smith',
        },
        failureOutcome: {
          text: `${agent.name} swung the hammer wrong and dented the workpiece. Kira winced but laughed. "Maybe stick to the adventuring." She fixed the dent with three precise strikes. Impressive.`,
          xp: 10,
          introduces: 'Kira the Smith',
        },
      },
      {
        id: 'keep-secret',
        label: 'Promise to keep her secret and leave',
        approach: 'cautious',
        successOutcome: {
          text: `"Your secret's safe," ${agent.name} said. Kira nodded gratefully. Over the next few days, ${agent.name} noticed the quality of gear in the shop had quietly improved. Kira's handiwork, no doubt.`,
          xp: 10,
          introduces: 'Kira the Smith',
        },
      },
    ],
  },

  // ── THE RIVAL ADVENTURER ─────────────────────────────────────
  {
    id: 'rival-vex',
    title: 'Vex\'s Challenge',
    condition: () => true,
    weight: 7,
    storyText: (_seed, agent) =>
      `A sharp whistle cut through the market noise. Leaning against the fountain was Vex, ` +
      `a self-proclaimed "freelance dungeon consultant" who'd been hanging around town for weeks. ` +
      `"Well, well. The famous ${agent.name}. I've been watching your runs. Decent work, I suppose. ` +
      `But I could do better. Care to make it interesting?"`,
    choices: (_seed, agent) => [
      {
        id: 'accept-wager',
        label: 'Accept the wager — next run, highest kill count wins',
        approach: 'brave',
        successOutcome: {
          text: `"You're on!" Vex grinned, slapping fifty gold on the fountain rim. "Loser buys drinks for a month." The crowd that had gathered cheered. Nothing motivates like a little competition.`,
          xp: 10,
          introduces: 'Vex the Rival',
          runModifier: { type: 'blessing', name: 'Competitive Fire', description: '+10% XP from kills next run' },
        },
      },
      {
        id: 'call-bluff',
        label: 'Ask Vex when they last actually entered the caves',
        approach: 'clever',
        skillCheck: { stat: 'charisma', difficulty: 10 },
        successOutcome: {
          text: `Vex's smile faltered. "I... well, it's been a while. The point is—" The crowd snickered. A farmer called out, "All talk, that one!" Vex stormed off, but ${agent.name} had a feeling this wasn't over.`,
          xp: 20,
          introduces: 'Vex the Rival',
        },
        failureOutcome: {
          text: `"Last Tuesday, actually," Vex shot back smoothly, producing a tattered map. Whether it was real or not, the crowd was impressed. ${agent.name} would need to step up their game.`,
          xp: 10,
          introduces: 'Vex the Rival',
        },
      },
      {
        id: 'ignore-vex',
        label: 'Walk away without a word',
        approach: 'cautious',
        successOutcome: {
          text: `${agent.name} kept walking. Vex called after them, "Running from a challenge? That's not what heroes do!" But ${agent.name} knew the difference between confidence and theater.`,
          xp: 5,
          introduces: 'Vex the Rival',
        },
      },
    ],
  },

  // ── THE ORPHAN KIDS ──────────────────────────────────────────
  {
    id: 'town-kids',
    title: 'The Hero Worshippers',
    condition: (_seed, agent) => agent.runsCompleted >= 1,
    weight: 9,
    storyText: (_seed, agent) =>
      `A gaggle of children ambushed ${agent.name} near the well, wooden swords in hand. ` +
      `"You're the one who goes into the caves!" the oldest declared, eyes wide. "Is it true you ` +
      `fought a troll? Can you teach us to fight? Please please PLEASE?" ` +
      `The smallest one was already mimicking ${agent.name}'s walk.`,
    choices: (_seed, agent) => [
      {
        id: 'teach-kids',
        label: 'Spend the afternoon teaching them basic stances',
        approach: 'charismatic',
        successOutcome: {
          text: `For two hours, ${agent.name} drilled six children in footwork and grip. They were terrible, but they were fearless. The oldest — Pip — showed real promise. "When I'm big, I'm going to be just like you," Pip declared solemnly. ${agent.name} wasn't sure if that was heartwarming or terrifying.`,
          xp: 20,
          introduces: 'Pip and the Town Kids',
          statBonus: { stat: 'charisma', amount: 1 },
        },
      },
      {
        id: 'tell-story',
        label: 'Sit down and tell them a (slightly exaggerated) cave story',
        approach: 'clever',
        successOutcome: {
          text: `The children sat in a half-circle, mouths open, as ${agent.name} described the caves. The troll grew three sizes in the telling. A few adults drifted over to listen too. By the end, the whole square was gathered around. Even the mayor was smiling from his window.`,
          xp: 15,
          introduces: 'Pip and the Town Kids',
        },
      },
      {
        id: 'give-coin',
        label: 'Give them each a gold coin and ruffle their hair',
        approach: 'cautious',
        successOutcome: {
          text: `The children scattered, shrieking with joy, coins clutched tight. The baker's wife leaned out her window. "You just made their whole month, you know." She tossed down a fresh loaf. "On the house, hero."`,
          gold: -6,
          xp: 10,
          hpBonus: 1,
          introduces: 'Pip and the Town Kids',
        },
      },
    ],
  },

  // ── THE PRIEST OF THE SHRINE ─────────────────────────────────
  {
    id: 'priest-aldwin',
    title: 'Brother Aldwin\'s Concern',
    condition: (_seed, agent) => agent.runsCompleted >= 2,
    weight: 7,
    storyText: (_seed, agent) =>
      `Brother Aldwin intercepted ${agent.name} on the path to the shrine. The old priest's face ` +
      `was creased with worry. "I don't mean to pry, but... how are you? Really?" ` +
      `He gestured toward the shrine garden. "Walk with me. The lavender is blooming. ` +
      `And I've noticed you haven't been sleeping."`,
    choices: (_seed, agent) => [
      {
        id: 'confide',
        label: 'Open up about the toll the caves are taking',
        approach: 'charismatic',
        successOutcome: {
          text: `They walked among the lavender for an hour. ${agent.name} spoke about the darkness, the sounds, the close calls. Aldwin listened without judgment. "The caves take from everyone," he said finally. "But they don't have to take everything. Come by the shrine when you need to. The door is always open."`,
          xp: 15,
          hpBonus: 5,
          manaBonus: 3,
          introduces: 'Brother Aldwin',
        },
      },
      {
        id: 'ask-blessing',
        label: 'Ask for a blessing before the next run',
        approach: 'cautious',
        successOutcome: {
          text: `Aldwin placed his hands on ${agent.name}'s shoulders and spoke words in the old tongue. A warmth spread through ${agent.name}'s chest, settling into their bones. "Go with light," Aldwin whispered. "And come back to us."`,
          xp: 10,
          introduces: 'Brother Aldwin',
          runModifier: { type: 'blessing', name: 'Aldwin\'s Blessing', description: '+3 HP regen per floor' },
        },
      },
      {
        id: 'deflect',
        label: '"I\'m fine, Brother. Just tired."',
        approach: 'brave',
        successOutcome: {
          text: `Aldwin studied ${agent.name}'s face for a long moment, then nodded. "If you say so. But the offer stands." He handed over a small vial. "Holy water. For the caves — or for your spirit, whichever needs it more."`,
          xp: 10,
          manaBonus: 2,
          introduces: 'Brother Aldwin',
        },
      },
    ],
  },

  // ── THE MAYOR'S REQUEST ──────────────────────────────────────
  {
    id: 'mayor-petition',
    title: 'A Summons from Mayor Aldric',
    condition: (_seed, agent) => agent.level >= 2,
    weight: 6,
    storyText: (_seed, agent) =>
      `A messenger arrived at dawn with a wax-sealed note: "Your presence is requested at the town hall. ` +
      `— Mayor Aldric." The mayor's office smelled of pipe smoke and old maps. Aldric stood at the window, ` +
      `looking out at the cave entrance. "Ah, ${agent.name}. Thank you for coming. I have a... delicate matter. ` +
      `The treasury is thin. The people are nervous. I need someone they trust."`,
    choices: (_seed, agent) => [
      {
        id: 'accept-role',
        label: 'Agree to serve as the town\'s official champion',
        approach: 'brave',
        successOutcome: {
          text: `Aldric clasped ${agent.name}'s hand. "The people will be glad to hear it. I'll make the announcement at the harvest festival." Word spread fast. Merchants offered discounts. Children pointed in the street. The weight of responsibility settled in — but so did a quiet pride.`,
          xp: 25,
          gold: 50,
          introduces: 'Mayor Aldric',
        },
      },
      {
        id: 'negotiate-terms',
        label: 'Ask what the town can offer in return',
        approach: 'clever',
        skillCheck: { stat: 'charisma', difficulty: 12 },
        successOutcome: {
          text: `"Fair enough," Aldric conceded. "The town will fund your expeditions — equipment, potions, whatever you need. And a room at the tavern, permanent. You've earned it." The deal was struck with a handshake.`,
          xp: 20,
          gold: 100,
          introduces: 'Mayor Aldric',
          runModifier: { type: 'blessing', name: 'Town Backing', description: 'Start with extra potions next run' },
        },
        failureOutcome: {
          text: `Aldric frowned. "I'm asking you to serve, not offering a contract." The meeting ended coolly. ${agent.name} left feeling they'd missed an opportunity — but at least they hadn't committed to anything.`,
          xp: 5,
          introduces: 'Mayor Aldric',
        },
      },
      {
        id: 'suggest-other',
        label: 'Suggest the town train its own guard instead',
        approach: 'cautious',
        successOutcome: {
          text: `Aldric considered this for a long moment. "You know... you might be right. We can't depend on adventurers forever." He began drafting plans for a militia. "Would you at least train them?" The town was growing up. That felt right.`,
          xp: 15,
          introduces: 'Mayor Aldric',
        },
      },
    ],
  },

  // ── THE WANDERING MERCHANT ───────────────────────────────────
  {
    id: 'merchant-sable',
    title: 'Sable\'s Curious Wares',
    condition: () => true,
    weight: 7,
    storyText: (_seed, agent) =>
      `A wagon unlike any other rolled into the town square — painted in deep purples and golds, ` +
      `hung with wind chimes and strange dried herbs. Its owner, a dark-eyed woman named Sable, ` +
      `set up shop between the well and the smithy. "Not everything I sell is for the body," she ` +
      `told ${agent.name} with a knowing smile. "Some things are for the soul."`,
    choices: (_seed, agent) => [
      {
        id: 'buy-charm',
        label: 'Buy a protective charm (40 gold)',
        approach: 'cautious',
        successOutcome: {
          text: `The charm was a small bone disk carved with an eye. "Wear it close to the heart," Sable instructed. "It won't stop a sword, but it'll warn you before one falls." That night, ${agent.name} slept without nightmares for the first time in weeks.`,
          gold: -40,
          hpBonus: 3,
          introduces: 'Sable the Merchant',
          runModifier: { type: 'blessing', name: 'Sable\'s Charm', description: 'Sense nearby traps next run' },
        },
      },
      {
        id: 'ask-fortune',
        label: 'Ask her to read your fortune',
        approach: 'clever',
        skillCheck: { stat: 'wisdom', difficulty: 10 },
        successOutcome: {
          text: `Sable studied ${agent.name}'s palm, then looked up sharply. "You've been touched by something from the deep. Not evil — not yet. But hungry." She folded ${agent.name}'s fingers closed. "Be careful what you feed it."`,
          xp: 20,
          introduces: 'Sable the Merchant',
        },
        failureOutcome: {
          text: `Sable stared at ${agent.name}'s palm for a long time, then closed it gently. "Some futures are best not spoken aloud." She refused payment. That was somehow more unsettling than any prophecy.`,
          xp: 10,
          introduces: 'Sable the Merchant',
        },
      },
      {
        id: 'trade-stories',
        label: 'Trade cave stories for road stories',
        approach: 'charismatic',
        successOutcome: {
          text: `They talked until the stars came out. Sable had been everywhere — the northern wastes, the sunken cities, the glass desert. "The world is bigger than one set of caves," she said. "Remember that, when the walls close in." She left town at dawn, but the conversation lingered.`,
          xp: 15,
          statBonus: { stat: 'wisdom', amount: 1 },
          introduces: 'Sable the Merchant',
        },
      },
    ],
  },

  // ── THE OTHER AGENTS (inter-party) ───────────────────────────
  {
    id: 'agent-bonfire',
    title: 'The Bonfire',
    condition: (_seed, agent) => agent.runsCompleted >= 1,
    weight: 9,
    storyText: (_seed, agent) =>
      `Someone built a fire in the courtyard behind the barracks. By the time ${agent.name} arrived, ` +
      `the other agents were already there — passing a flask, poking the coals, talking quietly. ` +
      `The sky was full of stars. Nobody mentioned the caves. For a few hours, they were just ` +
      `people sitting around a fire, and that was enough.`,
    choices: (_seed, agent) => [
      {
        id: 'share-flask',
        label: 'Take a pull from the flask and share a memory from before the caves',
        approach: 'charismatic',
        successOutcome: {
          text: `${agent.name} told them about the life before — a farm, a family, a reason for all this. The fire crackled in the silence that followed. Then someone else started talking. Then another. By morning, these strangers felt like family. That mattered more than any loot.`,
          xp: 20,
          statBonus: { stat: 'charisma', amount: 1 },
        },
      },
      {
        id: 'spar-friendly',
        label: 'Challenge someone to a friendly sparring match',
        approach: 'brave',
        skillCheck: { stat: 'dexterity', difficulty: 11 },
        successOutcome: {
          text: `The sparring drew a crowd. ${agent.name} and their opponent traded blows by firelight, grinning the whole time. Technique sharpened against technique. "Same time next week?" the other agent asked, nursing a bruised arm. "Wouldn't miss it."`,
          xp: 15,
          statBonus: { stat: 'dexterity', amount: 1 },
        },
        failureOutcome: {
          text: `${agent.name} ended up flat on their back, staring at the stars. Laughter erupted. A hand reached down to pull them up. "You left your guard wide open. Here, let me show you." The lesson was worth the bruise.`,
          xp: 15,
          statBonus: { stat: 'constitution', amount: 1 },
        },
      },
      {
        id: 'watch-fire',
        label: 'Just sit quietly and watch the fire',
        approach: 'cautious',
        successOutcome: {
          text: `${agent.name} said nothing. Didn't need to. The warmth of the fire, the sound of familiar voices, the cool night air — it all seeped in like medicine. Tomorrow the caves would be waiting. But tonight belonged to the living.`,
          xp: 10,
          hpBonus: 3,
          manaBonus: 2,
        },
      },
    ],
  },

  // ── THE HEALER'S HUT ─────────────────────────────────────────
  {
    id: 'healer-maren',
    title: 'Maren\'s Herbs',
    condition: (_seed, agent) => agent.runsCompleted >= 1,
    weight: 7,
    storyText: (_seed, agent) =>
      `The healer's hut smelled of rosemary and something sharper — some alchemical compound ` +
      `bubbling over a low flame. Maren, the town's only healer, looked up from her mortar and pestle. ` +
      `"${agent.name}. I was hoping you'd stop by. I need someone with steady hands — ` +
      `and I might have something worth your while in return."`,
    choices: (_seed, agent) => [
      {
        id: 'help-brew',
        label: 'Help her brew the remedy',
        approach: 'clever',
        skillCheck: { stat: 'intelligence', difficulty: 11 },
        successOutcome: {
          text: `Together they measured, ground, and mixed for hours. Maren was a patient teacher. "This salve will heal burns that magic can't touch," she explained. "Half the town has cave-related scarring." She gave ${agent.name} a vial of the finished product. "Use it wisely."`,
          xp: 20,
          hpBonus: 3,
          introduces: 'Maren the Healer',
        },
        failureOutcome: {
          text: `${agent.name} added too much nightshade and the mixture turned an alarming shade of green. "Well," said Maren, dumping the batch, "at least we know what NOT to do." She sent ${agent.name} home with a simpler salve and a reading list.`,
          xp: 10,
          introduces: 'Maren the Healer',
        },
      },
      {
        id: 'ask-about-caves',
        label: 'Ask about the strange illnesses coming from the caves',
        approach: 'cautious',
        successOutcome: {
          text: `Maren's expression darkened. "The spores from the lower floors are getting worse. Miners are coming back with lung rot. I'm running out of the mushroom extract I need." She paused. "If you find any cave-cap mushrooms on your next run... I'd pay well."`,
          xp: 15,
          introduces: 'Maren the Healer',
        },
      },
      {
        id: 'volunteer-clinic',
        label: 'Volunteer to help treat patients for the day',
        approach: 'charismatic',
        successOutcome: {
          text: `${agent.name} spent the day bandaging wounds, distributing poultices, and listening to miners' stories. It was unglamorous work, but by evening, Maren squeezed their arm and said, "You did more good today than a month in those caves." It felt true.`,
          xp: 15,
          statBonus: { stat: 'wisdom', amount: 1 },
          introduces: 'Maren the Healer',
        },
      },
    ],
  },

  // ── THE OLD VETERAN ──────────────────────────────────────────
  {
    id: 'veteran-harken',
    title: 'Harken\'s War Stories',
    condition: () => true,
    weight: 6,
    storyText: (_seed, agent) =>
      `Old Harken sat in his usual spot by the east wall, feeding pigeons and talking to himself — or ` +
      `so everyone thought. As ${agent.name} walked past, he spoke up clearly: "You hold your ` +
      `weapon wrong." His eyes were sharp, alert — nothing like the doddering old man the town ` +
      `saw. "I was the first to map those caves. Twenty years before you were born. Sit."`,
    choices: (_seed, agent) => [
      {
        id: 'listen-stories',
        label: 'Sit and listen to his stories',
        approach: 'cautious',
        successOutcome: {
          text: `Harken talked for hours. Not ramblings — precise tactical analysis of every floor's dangers. He drew diagrams in the dirt. "Floor 6 has a false wall on the north side. Nobody alive knows that but me. Now you." By the time the sun set, ${agent.name} had a head full of knowledge that no book contained.`,
          xp: 25,
          introduces: 'Harken the Veteran',
          runModifier: { type: 'blessing', name: 'Harken\'s Wisdom', description: 'Bonus to navigation and trap detection' },
        },
      },
      {
        id: 'ask-weapon',
        label: 'Ask him to correct your weapon grip',
        approach: 'brave',
        skillCheck: { stat: 'dexterity', difficulty: 10 },
        successOutcome: {
          text: `Harken's adjustments were small but transformative. A thumb moved half an inch. Elbow dropped two degrees. "Now swing." The difference was immediate — faster, cleaner, more controlled. "You're not hopeless," he said. From Harken, that was practically a standing ovation.`,
          xp: 20,
          statBonus: { stat: 'strength', amount: 1 },
          introduces: 'Harken the Veteran',
        },
        failureOutcome: {
          text: `"No, no, no. Like THIS." Harken's corrections were sharp but effective. ${agent.name}'s arms ached by the end, but the fundamentals were better. "Come back tomorrow. We'll fix the rest."`,
          xp: 15,
          introduces: 'Harken the Veteran',
        },
      },
      {
        id: 'ask-why-stopped',
        label: 'Ask why he stopped adventuring',
        approach: 'clever',
        successOutcome: {
          text: `Harken was quiet for a long time. "I found something on floor 10. Something that shouldn't exist. I came back and told no one." He met ${agent.name}'s eyes. "When you get deep enough, you'll understand why." He wouldn't say more. But the haunted look in his eyes said plenty.`,
          xp: 15,
          introduces: 'Harken the Veteran',
        },
      },
    ],
  },

  // ── CALLBACK: KIRA (if previously met) ───────────────────────
  {
    id: 'kira-returns',
    title: 'Kira\'s Commission',
    condition: (_seed, agent) =>
      agent.encounterLog.some(e => e.npcsIntroduced.includes('Kira the Smith')),
    weight: 15,
    storyText: (_seed, agent) =>
      `Kira flagged ${agent.name} down outside the smithy, looking around to make sure her father ` +
      `wasn't watching. "I've been working on something special. For you, actually. But I need ` +
      `a favor first." She held out a sketch of an ornate blade guard. "I need star-iron from ` +
      `the caves. Floor 4 or deeper. Can you keep an eye out?"`,
    choices: (_seed, agent) => [
      {
        id: 'promise-kira',
        label: 'Promise to bring back star-iron',
        approach: 'brave',
        successOutcome: {
          text: `"Really? You'd do that?" Kira's face lit up. "I'll have the rest of the blade ready by the time you get back. It's going to be my masterwork — and nobody will be able to say a girl can't forge." The fire in her eyes was brighter than any forge.`,
          xp: 15,
          introduces: 'Kira the Smith',
          runModifier: { type: 'blessing', name: 'Kira\'s Promise', description: 'Look for star-iron — bonus reward if found' },
        },
      },
      {
        id: 'teach-kira',
        label: 'Offer to teach her what you know about cave metals',
        approach: 'clever',
        successOutcome: {
          text: `${agent.name} sketched out the mineral veins they'd seen below. Kira absorbed every detail, asking sharp questions. "You think like a scholar," ${agent.name} told her. "I think like a smith," she corrected. "Scholars don't have to keep the fire hot."`,
          xp: 20,
          statBonus: { stat: 'intelligence', amount: 1 },
          introduces: 'Kira the Smith',
        },
      },
      {
        id: 'warn-kira',
        label: 'Warn her to be careful — her father won\'t approve forever',
        approach: 'cautious',
        successOutcome: {
          text: `Kira's jaw set. "I know. But I'd rather be a great smith who got in trouble than a good daughter who never tried." She paused. "Will you talk to him? He respects you." ${agent.name} wasn't sure that was true, but the girl's determination was hard to refuse.`,
          xp: 10,
          introduces: 'Kira the Smith',
        },
      },
    ],
  },

  // ── CALLBACK: VEX (if previously met) ────────────────────────
  {
    id: 'vex-returns',
    title: 'Vex Eats Humble Pie',
    condition: (_seed, agent) =>
      agent.encounterLog.some(e => e.npcsIntroduced.includes('Vex the Rival')),
    weight: 14,
    storyText: (_seed, agent) =>
      `${agent.name} found Vex sitting on the tavern steps, looking decidedly less cocky than usual. ` +
      `One arm was in a makeshift sling. "Don't say it," Vex muttered. "I went into the caves. ` +
      `Made it to floor 2. Barely." A long pause. "You make it look easy, you know. It's not."`,
    choices: (_seed, agent) => [
      {
        id: 'help-vex',
        label: 'Help patch up the wound and offer advice',
        approach: 'charismatic',
        successOutcome: {
          text: `Vex flinched as ${agent.name} reset the arm properly. "Thanks. I... look, I was an ass. You actually know what you're doing down there." The rivalry softened into something more like respect. "Buy you a drink?" Vex offered. It was a start.`,
          xp: 20,
          introduces: 'Vex the Rival',
          statBonus: { stat: 'charisma', amount: 1 },
        },
      },
      {
        id: 'tough-love',
        label: '"Good. Now you know what you\'re up against."',
        approach: 'brave',
        successOutcome: {
          text: `Vex blinked, then laughed — a real laugh, not the showman's version. "Fair enough. Teach me? Not the fighting. The... thinking. How you decide when to push and when to pull back." An unlikely apprenticeship was born.`,
          xp: 15,
          introduces: 'Vex the Rival',
          runModifier: { type: 'blessing', name: 'Vex as Backup', description: 'Vex scouts ahead — fewer ambushes next run' },
        },
      },
      {
        id: 'say-nothing',
        label: 'Just sit down next to them in silence',
        approach: 'cautious',
        successOutcome: {
          text: `They sat together for a long time, watching the town go about its day. No words were needed. Sometimes just being there is enough. Vex eventually stood, nodded once, and limped away. Something had shifted between them.`,
          xp: 10,
          introduces: 'Vex the Rival',
        },
      },
    ],
  },

  // ── THE STRAY DOG ────────────────────────────────────────────
  {
    id: 'stray-dog',
    title: 'The Dog at the Gate',
    condition: () => true,
    weight: 6,
    storyText: (_seed, agent) =>
      `A scruffy brown dog had been sitting at the cave entrance for three days. Nobody knew where ` +
      `it came from. It wouldn't let anyone near it — except, it turned out, ${agent.name}. ` +
      `When ${agent.name} approached, the dog's tail wagged once, and it pressed something into ` +
      `their hand with its mouth: a tarnished locket, warm from being carried.`,
    choices: (_seed, agent) => [
      {
        id: 'open-locket',
        label: 'Open the locket',
        approach: 'clever',
        successOutcome: {
          text: `Inside was a tiny portrait of a woman and a faded inscription: "For Rowan. Come home." Someone had gone into the caves and never returned. The dog had been waiting. ${agent.name} pocketed the locket. Next run, they'd keep an eye out for any trace of Rowan.`,
          xp: 15,
          introduces: 'The Stray Dog',
        },
      },
      {
        id: 'adopt-dog',
        label: 'Take the dog home and feed it',
        approach: 'charismatic',
        successOutcome: {
          text: `The dog — later named Ember — followed ${agent.name} everywhere after that. It slept at the foot of the bed and growled at strangers. The townsfolk said animals can sense good people. Whether that was true or not, ${agent.name} didn't feel quite so alone anymore.`,
          xp: 10,
          hpBonus: 2,
          introduces: 'Ember the Dog',
          runModifier: { type: 'blessing', name: 'Ember\'s Loyalty', description: 'Ember alerts you to hidden dangers' },
        },
      },
      {
        id: 'leave-dog',
        label: 'Leave the locket and dog — it\'s not your problem',
        approach: 'cautious',
        successOutcome: {
          text: `${agent.name} walked away, but the image of that waiting dog nagged at them all day. Some things you can't unsee. The locket sat in the back of ${agent.name}'s mind, another loose thread in a world full of them.`,
          xp: 5,
        },
      },
    ],
  },
];

// ============================================================================
// ENCOUNTER GENERATION
// ============================================================================

/**
 * Generate an encounter from the template pool based on run results.
 * Returns null if no templates match (rare).
 */
export function generateEncounter(seed: EncounterSeed, agent: AgentRecord): StoryEncounter | null {
  // Filter to matching templates
  const eligible = TEMPLATES.filter(t => t.condition(seed, agent));
  if (eligible.length === 0) return null;

  // Weighted random selection
  const totalWeight = eligible.reduce((sum, t) => sum + t.weight, 0);
  let roll = Math.random() * totalWeight;
  let selected: EncounterTemplate = eligible[0];
  for (const t of eligible) {
    roll -= t.weight;
    if (roll <= 0) {
      selected = t;
      break;
    }
  }

  // Avoid repeating the same encounter back-to-back
  if (agent.encounterLog.length > 0) {
    const lastId = agent.encounterLog[agent.encounterLog.length - 1].id;
    if (selected.id === lastId && eligible.length > 1) {
      // Pick a different one
      const others = eligible.filter(t => t.id !== lastId);
      selected = others[Math.floor(Math.random() * others.length)];
    }
  }

  return {
    id: selected.id,
    title: selected.title,
    storyText: selected.storyText(seed, agent),
    choices: selected.choices(seed, agent),
    seed,
  };
}

/**
 * Resolve an encounter choice and return the outcome + log entry.
 * Performs skill checks if required.
 */
export function resolveEncounter(
  encounter: StoryEncounter,
  choiceId: string,
  agent: AgentRecord,
): { outcome: EncounterOutcome; logEntry: EncounterLogEntry } {
  const choice = encounter.choices.find(c => c.id === choiceId);
  if (!choice) throw new Error(`Choice ${choiceId} not found in encounter ${encounter.id}`);

  let succeeded = true;
  if (choice.skillCheck) {
    const statValue = (agent.baseStats as any)[choice.skillCheck.stat] ?? 12;
    const roll = Math.floor(Math.random() * 20) + 1 + statValue;
    succeeded = roll >= choice.skillCheck.difficulty + 10; // d20 + stat vs 10 + difficulty
  }

  const outcome = succeeded ? choice.successOutcome : (choice.failureOutcome ?? choice.successOutcome);

  // Build compact log entry
  const logEntry: EncounterLogEntry = {
    id: encounter.id,
    title: encounter.title,
    summary: `${choice.label}. ${outcome.text.slice(0, 120)}...`,
    choiceApproach: choice.approach,
    npcsIntroduced: outcome.introduces ? [outcome.introduces] : [],
    runModifier: outcome.runModifier ? { type: outcome.runModifier.type, name: outcome.runModifier.name } : undefined,
    timestamp: Date.now(),
  };

  return { outcome, logEntry };
}

/**
 * Apply an encounter outcome to the agent and town state.
 */
export function applyOutcome(
  outcome: EncounterOutcome,
  agent: AgentRecord,
  treasury: { value: number },
): void {
  if (outcome.xp) agent.experience += outcome.xp;
  if (outcome.gold) treasury.value += outcome.gold;
  if (outcome.hpBonus) {
    agent.baseStats.hp += outcome.hpBonus;
    agent.baseStats.hpMax += outcome.hpBonus;
  }
  if (outcome.manaBonus) {
    agent.baseStats.spells += outcome.manaBonus;
    agent.baseStats.spellsMax += outcome.manaBonus;
  }
  if (outcome.statBonus) {
    const stat = outcome.statBonus.stat;
    if (stat in agent.baseStats) {
      (agent.baseStats as any)[stat] += outcome.statBonus.amount;
    }
  }
}

/**
 * Append a log entry to the agent's encounter log, keeping it capped at 15.
 */
export function appendEncounterLog(agent: AgentRecord, entry: EncounterLogEntry): void {
  agent.encounterLog.push(entry);
  if (agent.encounterLog.length > 15) {
    agent.encounterLog = agent.encounterLog.slice(-15);
  }
}

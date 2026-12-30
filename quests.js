// Quests, items catalog and progression definitions for Valombre

export const ITEMS = {
  // Weapons
  w_starter: { id: 'w_starter', name: "Épée d'Apprenti", type: 'weapon', atk: 6, cost: 0, desc: 'Lame légère forgée au village.' },
  w_cyan:    { id: 'w_cyan',    name: 'Lame de Silex Cyan', type: 'weapon', atk: 12, cost: 70, desc: 'Tranchant infusé de cristal bioluminescent.' },
  w_runic:   { id: 'w_runic',   name: 'Lame Runique', type: 'weapon', atk: 18, cost: 140, desc: 'Gravée de sceaux anciens du sanctuaire.' },
  w_ember:   { id: 'w_ember',   name: "Épée des Braises d'Éther", type: 'weapon', atk: 28, cost: 0, legendary: true, desc: 'Relique légendaire arrachée à Malakor.' },

  // Armors
  a_starter: { id: 'a_starter', name: 'Tunique du Voyageur', type: 'armor', def: 2, cost: 0, desc: 'Protection souple et légère.' },
  a_moss:    { id: 'a_moss',    name: 'Armure de Mousse Runique', type: 'armor', def: 6, cost: 80, desc: 'Tissée d’écorce et de runes protectrices.' },
  a_obsidian:{ id: 'a_obsidian',name: "Cuirasse d'Obsidienne", type: 'armor', def: 12, cost: 160, desc: 'Forgée dans la pierre volcanique du gouffre.' },
};

export const POTION_COST = 25;

export const INITIAL_QUESTS = () => ({
  main_boss: {
    id: 'main_boss',
    title: 'Le Gardien des Braises',
    giver: 'Sage Élaria',
    type: 'main',
    status: 'active', // locked | active | ready | done
    progress: 0,
    goal: 1,
    objectiveText: "Vaincre Malakor dans l'arène du donjon",
    rewardText: 'Épée légendaire, 250 XP, 150 Or',
    target: { x: 0, z: -82, label: 'Malakor' },
  },
  hunt_shadows: {
    id: 'hunt_shadows',
    title: 'Chasse aux Ombres',
    giver: 'Mara la Cueilleuse',
    type: 'side',
    status: 'available',
    progress: 0,
    goal: 3,
    objectiveText: 'Éliminer 3 ennemis du donjon',
    rewardText: '90 XP, 60 Or, 2 Potions',
    target: { x: 0, z: -10, label: 'Donjon' },
  },
  collect_relics: {
    id: 'collect_relics',
    title: "Les 3 Reliques d'Éther",
    giver: 'Sage Élaria',
    type: 'side',
    status: 'available',
    progress: 0,
    goal: 3,
    objectiveText: 'Retrouver 3 reliques lumineuses dans le donjon',
    rewardText: '130 XP, 90 Or, Armure Runique',
    target: { x: 0, z: -8, label: 'Relique' },
  },
  altar_choice: {
    id: 'altar_choice',
    title: "L'Autel de l'Aube",
    giver: 'Mara la Cueilleuse',
    type: 'side',
    status: 'available',
    progress: 0,
    goal: 1,
    choice: null, // 'purify' | 'absorb'
    objectiveText: "Activer l'autel dans la salle des leviers",
    rewardText: 'Bénédiction permanente + 80 XP',
    target: { x: -10, z: -27, label: 'Autel' },
  },
});

export function getActiveQuestTarget(quests, relics = []) {
  // Prioritize ready side quests to return to NPC
  for (const id of ['hunt_shadows', 'altar_choice']) {
    if (quests[id] && quests[id].status === 'ready') {
      return { x: 9, z: 17, label: 'Mara' };
    }
  }
  if (quests.collect_relics && quests.collect_relics.status === 'ready') {
    return { x: 0, z: 13, label: 'Élaria' };
  }
  if (quests.collect_relics && quests.collect_relics.status === 'active') {
    const nextRelic = relics.find(r => !r.collected);
    if (nextRelic) return { x: nextRelic.x, z: nextRelic.z, label: 'Relique' };
  }
  if (quests.altar_choice && quests.altar_choice.status === 'active') {
    return { x: -10, z: -27, label: 'Autel' };
  }
  if (quests.hunt_shadows && quests.hunt_shadows.status === 'active') {
    return { x: 0, z: -26, label: 'Ennemis' };
  }
  if (quests.main_boss && quests.main_boss.status === 'active') {
    return { x: 0, z: -82, label: 'Malakor' };
  }
  return { x: 0, z: 13, label: 'Village' };
}

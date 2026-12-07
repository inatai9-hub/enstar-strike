export const defaults = {
  name: '新人冒険者', job: '見習い冒険者', level: 1, hp: 100, maxHp: 100, mp: 30, maxMp: 30,
  gold: 100, exp: 0, kills: 0, freeGachaUsed: false, inventory: [], currentArea: 'forest',
  stats: { atk: 12, def: 8, matk: 10, mdef: 8, speed: 10, accuracy: 90, evasion: 5 }
};

export const areas = {
  forest: { name: 'はじまりの森', ground: '#284c3b', accent: '#83b86a', enemy: { name: '森のウルフ', emoji: '🐺', hp: 48, atk: 9, exp: 35, gold: 20 }, decor: 'forest' },
  cave: { name: '水晶の洞窟', ground: '#273b59', accent: '#76c8e8', enemy: { name: '洞窟のスライム', emoji: '🟣', hp: 72, atk: 13, exp: 55, gold: 32 }, decor: 'cave' },
  desert: { name: '灼熱の砂漠', ground: '#80613c', accent: '#f2c46f', enemy: { name: '砂漠のサソリ', emoji: '🦂', hp: 100, atk: 17, exp: 85, gold: 48 }, decor: 'desert' },
  castle: { name: '古城の外縁', ground: '#37354d', accent: '#b2a4dd', enemy: { name: '城跡の亡霊', emoji: '👻', hp: 140, atk: 22, exp: 120, gold: 70 }, decor: 'castle' }
};

export const gachaItems = [
  { name: '旅人の薬草', rarity: 'N', kind: '消耗品', amount: 3 },
  { name: '小さな魔石', rarity: 'N', kind: '素材', amount: 2 },
  { name: '森の木片', rarity: 'N', kind: '素材', amount: 4 },
  { name: '回復薬', rarity: 'R', kind: '消耗品', amount: 2 },
  { name: '魔力回復薬', rarity: 'R', kind: '消耗品', amount: 2 },
  { name: '風切りの護符', rarity: 'SR', kind: '装飾品', amount: 1 },
  { name: '星読みの秘石', rarity: 'SSR', kind: '強化素材', amount: 1 },
  { name: '復活の証', rarity: 'UR', kind: '特殊アイテム', amount: 1 }
];

export function gainExp(state, amount) {
  state.exp += amount;
  let levelUps = 0;
  while (state.exp >= state.level * 100 && state.level < 100) {
    state.exp -= state.level * 100;
    state.level++;
    state.maxHp += 12; state.maxMp += 4;
    state.hp = state.maxHp; state.mp = state.maxMp;
    state.stats.atk += 2; state.stats.def += 1; state.stats.matk += 1;
    levelUps++;
  }
  return levelUps;
}

export function rollRarity() {
  const n = Math.random() * 100;
  if (n < 56) return 'N';
  if (n < 86) return 'R';
  if (n < 96) return 'SR';
  if (n < 99) return 'SSR';
  return 'UR';
}

export function rollItem() {
  const rarity = rollRarity();
  const candidates = gachaItems.filter(x => x.rarity === rarity);
  if (candidates.length) return { ...candidates[Math.floor(Math.random() * candidates.length)] };
  const lower = ({ R: 'N', SR: 'R', SSR: 'SR', UR: 'SSR' })[rarity];
  return { ...gachaItems.filter(x => x.rarity === lower)[0], rarity };
}

export function rollGuaranteedItem() {
  const n = Math.random() * 100;
  const rarity = n < 80 ? 'SR' : n < 98 ? 'SSR' : 'UR';
  const candidates = gachaItems.filter(x => x.rarity === rarity);
  return { ...candidates[Math.floor(Math.random() * candidates.length)] };
}

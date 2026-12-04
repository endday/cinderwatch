// 主线任务链（V1.3 第 1 期：前两章共 9 环；必须活着撤离才算完成）
export const QUESTS = [
  // 第一章 引路（前 3 局）
  {
    id: 'q1', chapter: 1, title: '初次搜刮',
    desc: '打开任意 1 个容器，并活着撤离',
    stat: 'boxes', target: 1, inRaid: true,
    rewards: { gold: 100, consumables: [{ id: 'potion', qty: 3 }, { id: 'torch', qty: 2 }] },
  },
  {
    id: 'q2', chapter: 1, title: '勘探地形',
    desc: '发现 3 个地标，并活着撤离',
    stat: 'pois', target: 3, inRaid: true,
    rewards: { gold: 150 },
  },
  {
    id: 'q3', chapter: 1, title: '清理外围',
    desc: '击杀 4 只拾荒者，并活着撤离',
    stat: 'scavengers', target: 4, inRaid: true,
    rewards: { gold: 200, consumables: [{ id: 'arrow', qty: 40 }], skillBook: 'fan' },
  },
  {
    id: 'q4', chapter: 1, title: '打磨利刃',
    desc: '在基地铁砧强化任意 1 件装备',
    stat: 'enhance', target: 1, inRaid: false,
    rewards: { gold: 250 },
  },

  // 第二章 深入
  {
    id: 'q5', chapter: 2, title: '稀有战利品',
    desc: '带回 1 件稀有或以上品质装备',
    stat: 'rareGear', target: 1, inRaid: true,
    rewards: { gold: 250, skillBook: 'storm' },
  },
  {
    id: 'q6', chapter: 2, title: '踏入黑暗',
    desc: '进入深区，并活着撤离',
    stat: 'visitedRed', target: 1, inRaid: true,
    rewards: { gold: 300, consumables: [{ id: 'torch', qty: 4 }, { id: 'potion', qty: 3 }], key: 1 },
  },
  {
    id: 'q7', chapter: 2, title: '破盾之道',
    desc: '击杀 2 只驻守者，并活着撤离',
    stat: 'guardians', target: 2, inRaid: true,
    rewards: { gold: 400, skillBook: 'shadowstep' },
  },
  {
    id: 'q8', chapter: 2, title: '近道撤离',
    desc: '使用裂隙钥匙从钥匙裂隙撤离 1 次',
    stat: 'keyExit', target: 1, inRaid: true,
    rewards: { gold: 450, rareWeapon: true },
  },
  {
    id: 'q9', chapter: 2, title: '裂隙领主',
    desc: '击败灰烬边陲首领骸骨巨像，并活着带回首领核心',
    stat: 'bossCore', target: 1, inRaid: true,
    rewards: { gold: 600, legendaryGear: true },
  },
];

export const getQuest = idx => (idx >= 0 && idx < QUESTS.length ? QUESTS[idx] : null);

// 固定布局的搜打撤地图数据（灰烬边陲、白骨王陵、熔火深渊 + 裂隙乱流）
// 坐标落在 [-BH, BH] = [-128, 128] 内，有效游玩区约 220m 见方。

export const RAID_MAPS = {
  ashen_edge: {
    id: 'ashen_edge',
    name: '灰烬边陲',
    biomeIndex: 0, // Ashen Pass
    riskMul: 1.0,
    deepMul: 1.15,
    tierLevel: 0,
    ilvlRange: [1, 10],
    bossType: 'giant',
    bossName: '骸骨巨像',
    riskLabel: '低风险',
    riskCol: '#8ff2b8',
    desc: '新手与稳健搜刮首选 · 雾林掩体交错',
    ambushPool: ['rat', 'ghoul', 'skel', 'knight'],

    // 风险三层区域判定：北侧 z <= -46 为深区(red)，中部 -46 < z <= 38 为腹地(yellow)，南侧 z > 38 为外围(green)
    zoneAt(x, z) {
      if (z <= -46) return 'red';
      if (z <= 38) return 'yellow';
      return 'green';
    },

    // 首领竞技场范围（深区唯一天然有火光的地方）
    arenaCenter: [-52, -76],
    arenaLightR: 15,

    // 深区边界石墙（仅留三条路口的城门出入口）
    deepBorder: {
      z: -46,
      halfThick: 2.0,
      gates: [
        { x: -63.4, halfW: 5.2, name: '深区西门' },
        { x: 0.0,   halfW: 5.2, name: '深区中门' },
        { x: 63.4,  halfW: 5.2, name: '深区东门' },
      ],
    },

    // 9 个固定地标（使用现有 POI_BUILDERS）
    pois: [
      { type: 'keep',       x: 0,   z: 92,  zone: 'green'  }, // 南侧中央：北境堡垒（回响之门）
      { type: 'crossroads', x: -68, z: 66,  zone: 'green'  }, // 西南：荒野驿站
      { type: 'courtyard',  x: 68,  z: 66,  zone: 'green'  }, // 东南：废弃哨所
      { type: 'graveyard',  x: -80, z: -2,  zone: 'yellow' }, // 西侧：古代陵墓（深区西入口）
      { type: 'ruinTower',  x: 80,  z: -2,  zone: 'yellow' }, // 东侧：残破高塔（深区东入口）
      { type: 'cave',       x: 0,   z: 8,   zone: 'yellow' }, // 中部：幽暗洞窟（深区暗道）
      { type: 'cathedral',  x: 0,   z: -78, zone: 'red'    }, // 北中：破败教堂（圣物匣）
      { type: 'arena',      x: -52, z: -76, zone: 'red'    }, // 北西：仪式竞技场（首领）
      { type: 'sanctum',    x: 52,  z: -76, zone: 'red'    }, // 北东：远古圣坛（深区宝藏）
    ],

    // 连通道路（按 pois 索引连线：每个降落点有多路线，深区三个咽喉入口）
    links: [
      [0, 1], [0, 2], [0, 5],
      [1, 3], [1, 5],
      [2, 4], [2, 5],
      [3, 5], [4, 5],
      [3, 7], [5, 6], [4, 8],
      [7, 6], [6, 8],
    ],

    // 4 个降落点（外围南侧，离北境堡垒 70m 以上）；引导局固定用第 0 个（最近且安全）
    drops: [
      { x: -86, z: 90, name: '西南荒道' },
      { x: 86,  z: 90, name: '东南残壁' },
      { x: -96, z: 54, name: '西林边缘' },
      { x: 96,  z: 54, name: '东岭废墟' },
    ],

    // 引导局降落点（离堡垒更近、只跑 2 组拾荒者）
    tutorialDrop: { x: -34, z: 86 },

    // 回响之门固定在北境堡垒北侧门洞前
    gateExit: { x: 0, z: 98.5 },

    // 3 选 2 钥匙裂隙（腹地外侧靠近深区）
    keyExits: [
      { x: -94, z: -26, name: '西侧钥匙裂隙' },
      { x: 94,  z: -26, name: '东侧钥匙裂隙' },
      { x: 0,   z: 36,  name: '中道钥匙裂隙' },
    ],

    // 2 选 1 封印祭坛（免费守点撤离点，奖励封印碎片）
    sealCandidates: [
      { x: 76, z: -20, name: '高塔封印祭坛' },
      { x: 44, z: -60, name: '圣坛封印祭坛' },
    ],

    // 4 选 1~2 警报保险箱（至少 1 个在深区，全部紧邻首领/精英守卫）
    safeCandidates: [
      { x: 0,   z: -69, zone: 'red',    name: '教堂保险箱' },
      { x: -45, z: -76, zone: 'red',    name: '竞技场保险箱' },
      { x: -76, z: -8,  zone: 'yellow', name: '陵墓深处保险箱' },
      { x: 75,  z: -4,  zone: 'yellow', name: '高塔宝库保险箱' },
    ],

    // 自然掩体结构（围出巷道和拐角，挡视线与弹道）：kind = 'forest' | 'rocks' | 'boulder'
    // 每个障碍圆心与半径刻意避开地标广场与主干道中心
    covers: [
      // 外围与腹地分隔密林带（形成三条咽喉走廊）
      { kind: 'forest',  x: -40, z: 46, r: 9.5 },
      { kind: 'forest',  x: 40,  z: 46, r: 9.5 },
      { kind: 'rocks',   x: -18, z: 54, r: 5.5 },
      { kind: 'rocks',   x: 18,  z: 54, r: 5.5 },
      { kind: 'boulder', x: -56, z: 84, r: 3.8 },
      { kind: 'boulder', x: 56,  z: 84, r: 3.8 },
      { kind: 'rocks',   x: -88, z: 32, r: 6.2 },
      { kind: 'rocks',   x: 88,  z: 32, r: 6.2 },
      // 腹地街区掩体（每 40~60m 形成明确拐角）
      { kind: 'forest',  x: -44, z: 18, r: 8.5 },
      { kind: 'forest',  x: 44,  z: 18, r: 8.5 },
      { kind: 'rocks',   x: -36, z: -18, r: 6.5 },
      { kind: 'rocks',   x: 36,  z: -18, r: 6.5 },
      { kind: 'boulder', x: -16, z: 22, r: 3.5 },
      { kind: 'boulder', x: 16,  z: 22, r: 3.5 },
      { kind: 'boulder', x: -58, z: 34, r: 3.6 },
      { kind: 'boulder', x: 58,  z: 34, r: 3.6 },
      { kind: 'boulder', x: -64, z: -26, r: 4.0 },
      { kind: 'boulder', x: 64,  z: -26, r: 4.0 },
      // 深区入口咽喉（断墙/巨岩/密林收窄）
      { kind: 'forest',  x: -28, z: -48, r: 8.5 },
      { kind: 'forest',  x: 28,  z: -48, r: 8.5 },
      { kind: 'rocks',   x: -80, z: -50, r: 7.0 },
      { kind: 'rocks',   x: 80,  z: -50, r: 7.0 },
      { kind: 'boulder', x: -12, z: -42, r: 3.6 },
      { kind: 'boulder', x: 12,  z: -42, r: 3.6 },
      // 深区内部拐角
      { kind: 'rocks',   x: -26, z: -86, r: 5.5 },
      { kind: 'rocks',   x: 26,  z: -86, r: 5.5 },
      { kind: 'boulder', x: -24, z: -64, r: 3.4 },
      { kind: 'boulder', x: 24,  z: -64, r: 3.4 },
    ],

    // 41 只固定布防的怪物：拾荒者 16、游荡者 8、驻守者 12、守箱精英 4、首领 1
    spawns: [
      // 拾荒者（8 组 × 2 = 16，外围）
      { role: 'scavenger', types: ['rat', 'rat'],     x: -54, z: 72 },
      { role: 'scavenger', types: ['rat', 'ghoul'],   x: -74, z: 54 },
      { role: 'scavenger', types: ['rat', 'rat'],     x: 54,  z: 72 },
      { role: 'scavenger', types: ['rat', 'ghoul'],   x: 74,  z: 54 },
      { role: 'scavenger', types: ['ghoul', 'rat'],   x: -26, z: 68 },
      { role: 'scavenger', types: ['ghoul', 'rat'],   x: 26,  z: 68 },
      { role: 'scavenger', types: ['rat', 'ghoul'],   x: -64, z: 42 },
      { role: 'scavenger', types: ['rat', 'ghoul'],   x: 64,  z: 42 },

      // 游荡者（4 组 × 2 = 8，沿腹地巡逻路线）
      { role: 'roamer', types: ['skel', 'skel'],   x: -48, z: 28, patrol: [[-48, 28], [-64, 12], [-56, -14], [-30, 8]] },
      { role: 'roamer', types: ['skel', 'skel'],   x: 48,  z: 28, patrol: [[48, 28], [64, 12], [56, -14], [30, 8]] },
      { role: 'roamer', types: ['skel', 'bomber'], x: -20, z: -8, patrol: [[-20, -8], [20, -8], [16, 26], [-16, 26]] },
      { role: 'roamer', types: ['skel', 'ghoul'],  x: 0,   z: -32, patrol: [[-42, -32], [0, -32], [42, -32]] },

      // 驻守者（12 只，守在地标拐角与深区入口）
      { role: 'guardian', types: ['knight'], x: -72, z: 6,   yaw: 0.4 },
      { role: 'guardian', types: ['wraith'], x: -84, z: -12, yaw: 0.0 },
      { role: 'guardian', types: ['knight'], x: 72,  z: 6,   yaw: -0.4 },
      { role: 'guardian', types: ['necro'],  x: 84,  z: -12, yaw: 0.0 },
      { role: 'guardian', types: ['knight'], x: -8,  z: 14,  yaw: 0.2 },
      { role: 'guardian', types: ['wraith'], x: 8,   z: 2,   yaw: -0.2 },
      { role: 'guardian', types: ['knight'], x: -63, z: -50, yaw: 0.0 },
      { role: 'guardian', types: ['knight'], x: 63,  z: -50, yaw: 0.0 },
      { role: 'guardian', types: ['wraith'], x: 0,   z: -51, yaw: 0.0 },
      { role: 'guardian', types: ['necro'],  x: 10,  z: -72, yaw: -0.3 },
      { role: 'guardian', types: ['knight'], x: -12, z: -74, yaw: 0.3 },
      { role: 'guardian', types: ['wraith'], x: 46,  z: -68, yaw: -0.5 },

      // 守箱精英（4 只，2 只在腹地高危点、2 只在深区）
      { role: 'elite', types: ['knight'], x: -80, z: -6,  zone: 'yellow', yaw: 0.0 },
      { role: 'elite', types: ['ghoul'],  x: 78,  z: -6,  zone: 'yellow', yaw: 0.0 },
      { role: 'elite', types: ['knight'], x: 0,   z: -72, zone: 'red',    yaw: 0.0 },
      { role: 'elite', types: ['knight'], x: 52,  z: -72, zone: 'red',    yaw: 0.0 },

      // 驻区首领（1 只，固定在仪式竞技场）
      { role: 'boss', types: ['giant'], x: -52, z: -76, zone: 'red', yaw: 0.0 },
    ],

    // 容器位分布（外围/腹地约 80%，深区约 20%）
    containerCounts: {
      green:  { crate: 14, bones: 10 },
      yellow: { crate: 2,  bones: 6, coffin: 6 },
      red:    { coffin: 4, relic: 5 },
    },
  },

  bone_tomb: {
    id: 'bone_tomb',
    name: '白骨王陵',
    biomeIndex: 4, // Duskmesa
    riskMul: 1.45,
    deepMul: 1.18,
    tierLevel: 4,
    ilvlRange: [8, 20],
    bossType: 'king',
    bossName: '沉眠法老王',
    riskLabel: '中风险',
    riskCol: '#f2cf78',
    unlockDesc: '成功撤离 1 次或开拓者 Lv.2 解锁',
    desc: '沙海古陵 · 圣甲虫与木乃伊成群，高阶古董丰厚',
    ambushPool: ['scarab', 'ghoul', 'skel', 'mummy'],

    zoneAt(x, z) {
      if (z <= -44) return 'red';
      if (z <= 36) return 'yellow';
      return 'green';
    },

    arenaCenter: [54, -76],
    arenaLightR: 15,

    deepBorder: {
      z: -44,
      halfThick: 2.0,
      gates: [
        { x: -64.0, halfW: 5.4, name: '王陵西阙' },
        { x: 0.0,   halfW: 5.4, name: '王陵正门' },
        { x: 64.0,  halfW: 5.4, name: '王陵东阙' },
      ],
    },

    pois: [
      { type: 'keep',       x: 0,   z: 92,  zone: 'green'  },
      { type: 'courtyard',  x: -72, z: 64,  zone: 'green'  },
      { type: 'crossroads', x: 72,  z: 64,  zone: 'green'  },
      { type: 'ruinTower',  x: -80, z: 2,   zone: 'yellow' },
      { type: 'graveyard',  x: 80,  z: 2,   zone: 'yellow' },
      { type: 'cave',       x: 0,   z: 10,  zone: 'yellow' },
      { type: 'sanctum',    x: -54, z: -76, zone: 'red'    },
      { type: 'cathedral',  x: 0,   z: -78, zone: 'red'    },
      { type: 'arena',      x: 54,  z: -76, zone: 'red'    },
    ],

    links: [
      [0, 1], [0, 2], [0, 5],
      [1, 3], [1, 5],
      [2, 4], [2, 5],
      [3, 5], [4, 5],
      [3, 6], [5, 7], [4, 8],
      [6, 7], [7, 8],
    ],

    drops: [
      { x: -88, z: 88, name: '西南沙道' },
      { x: 88,  z: 88, name: '东南古碑' },
      { x: -96, z: 50, name: '西风沙丘' },
      { x: 96,  z: 50, name: '东翼石柱' },
    ],
    tutorialDrop: { x: -34, z: 86 },
    gateExit: { x: 0, z: 98.5 },

    keyExits: [
      { x: -92, z: -24, name: '西侧沙陵裂隙' },
      { x: 92,  z: -24, name: '东侧王座裂隙' },
      { x: 0,   z: 36,  name: '中道风蚀裂隙' },
    ],

    sealCandidates: [
      { x: -74, z: -22, name: '古塔封印祭坛' },
      { x: -42, z: -60, name: '圣坛封印祭坛' },
    ],

    safeCandidates: [
      { x: 0,   z: -69, zone: 'red',    name: '冥殿保险箱' },
      { x: 46,  z: -76, zone: 'red',    name: '法老王陵保险箱' },
      { x: 76,  z: -6,  zone: 'yellow', name: '古墓深处保险箱' },
      { x: -74, z: -4,  zone: 'yellow', name: '石塔密室保险箱' },
    ],

    covers: [
      { kind: 'rocks',   x: -38, z: 46, r: 8.5 },
      { kind: 'rocks',   x: 38,  z: 46, r: 8.5 },
      { kind: 'boulder', x: -18, z: 54, r: 4.5 },
      { kind: 'boulder', x: 18,  z: 54, r: 4.5 },
      { kind: 'boulder', x: -54, z: 84, r: 3.8 },
      { kind: 'boulder', x: 54,  z: 84, r: 3.8 },
      { kind: 'rocks',   x: -44, z: 18, r: 7.5 },
      { kind: 'rocks',   x: 44,  z: 18, r: 7.5 },
      { kind: 'boulder', x: -24, z: -18, r: 4.5 },
      { kind: 'boulder', x: 24,  z: -18, r: 4.5 },
      { kind: 'rocks',   x: -28, z: -48, r: 7.5 },
      { kind: 'rocks',   x: 28,  z: -48, r: 7.5 },
      { kind: 'boulder', x: -24, z: -66, r: 3.6 },
      { kind: 'boulder', x: 24,  z: -66, r: 3.6 },
    ],

    spawns: [
      { role: 'scavenger', types: ['scarab', 'scarab'], x: -54, z: 72 },
      { role: 'scavenger', types: ['scarab', 'ghoul'],  x: -74, z: 54 },
      { role: 'scavenger', types: ['scarab', 'scarab'], x: 54,  z: 72 },
      { role: 'scavenger', types: ['scarab', 'ghoul'],  x: 74,  z: 54 },
      { role: 'scavenger', types: ['ghoul', 'scarab'],  x: -26, z: 68 },
      { role: 'scavenger', types: ['ghoul', 'scarab'],  x: 26,  z: 68 },
      { role: 'scavenger', types: ['scarab', 'skel'],   x: -64, z: 42 },
      { role: 'scavenger', types: ['scarab', 'skel'],   x: 64,  z: 42 },

      { role: 'roamer', types: ['skel', 'scarab'],  x: -48, z: 26, patrol: [[-48, 26], [-64, 12], [-54, -14], [-28, 8]] },
      { role: 'roamer', types: ['skel', 'scarab'],  x: 48,  z: 26, patrol: [[48, 26], [64, 12], [54, -14], [28, 8]] },
      { role: 'roamer', types: ['skel', 'bomber'],  x: -20, z: -8, patrol: [[-20, -8], [20, -8], [16, 26], [-16, 26]] },
      { role: 'roamer', types: ['mummy', 'scarab'], x: 0,   z: -30, patrol: [[-40, -30], [0, -30], [40, -30]] },

      { role: 'guardian', types: ['mummy'],  x: -72, z: 8,   yaw: 0.4 },
      { role: 'guardian', types: ['necro'],  x: -84, z: -10, yaw: 0.0 },
      { role: 'guardian', types: ['mummy'],  x: 72,  z: 8,   yaw: -0.4 },
      { role: 'guardian', types: ['knight'], x: 84,  z: -10, yaw: 0.0 },
      { role: 'guardian', types: ['mummy'],  x: -8,  z: 14,  yaw: 0.2 },
      { role: 'guardian', types: ['necro'],  x: 8,   z: 2,   yaw: -0.2 },
      { role: 'guardian', types: ['mummy'],  x: -64, z: -50, yaw: 0.0 },
      { role: 'guardian', types: ['knight'], x: 64,  z: -50, yaw: 0.0 },
      { role: 'guardian', types: ['mummy'],  x: 0,   z: -50, yaw: 0.0 },
      { role: 'guardian', types: ['necro'],  x: 10,  z: -72, yaw: -0.3 },
      { role: 'guardian', types: ['mummy'],  x: -12, z: -74, yaw: 0.3 },
      { role: 'guardian', types: ['mummy'],  x: -46, z: -68, yaw: 0.4 },
      { role: 'guardian', types: ['knight'], x: 42,  z: -70, yaw: -0.4 },

      { role: 'elite', types: ['mummy'],  x: -78, z: -4,  zone: 'yellow', yaw: 0.0 },
      { role: 'elite', types: ['necro'],  x: 78,  z: -4,  zone: 'yellow', yaw: 0.0 },
      { role: 'elite', types: ['mummy'],  x: 0,   z: -72, zone: 'red',    yaw: 0.0 },
      { role: 'elite', types: ['knight'], x: -54, z: -72, zone: 'red',    yaw: 0.0 },
      { role: 'elite', types: ['mummy'],  x: 46,  z: -72, zone: 'red',    yaw: 0.0 },

      { role: 'boss', types: ['king'], x: 54, z: -76, zone: 'red', yaw: 0.0 },
    ],

    containerCounts: {
      green:  { crate: 12, bones: 10 },
      yellow: { crate: 2,  bones: 6, coffin: 8 },
      red:    { coffin: 5, relic: 6 },
    },
  },

  molten_abyss: {
    id: 'molten_abyss',
    name: '熔火深渊',
    biomeIndex: 3, // Emberscar
    riskMul: 2.0,
    deepMul: 1.20,
    tierLevel: 9,
    ilvlRange: [16, 30],
    bossType: 'colossus',
    bossName: '熔岩巨神',
    riskLabel: '高风险',
    riskCol: '#ff7a6a',
    unlockDesc: '成功撤离 3 次或开拓者 Lv.4 解锁',
    desc: '焦土熔岩 · 重甲石魔与狂暴巨魔镇守，暗金掉率极高',
    ambushPool: ['skel', 'wisp', 'bomber', 'knight'],

    zoneAt(x, z) {
      if (z <= -42) return 'red';
      if (z <= 36) return 'yellow';
      return 'green';
    },

    arenaCenter: [0, -78],
    arenaLightR: 16,

    deepBorder: {
      z: -42,
      halfThick: 2.0,
      gates: [
        { x: -62.0, halfW: 5.2, name: '熔炉西门' },
        { x: 0.0,   halfW: 5.6, name: '焦土正门' },
        { x: 62.0,  halfW: 5.2, name: '熔炉东门' },
      ],
    },

    pois: [
      { type: 'keep',       x: 0,   z: 92,  zone: 'green'  },
      { type: 'crossroads', x: -68, z: 64,  zone: 'green'  },
      { type: 'courtyard',  x: 68,  z: 64,  zone: 'green'  },
      { type: 'graveyard',  x: -82, z: 0,   zone: 'yellow' },
      { type: 'ruinTower',  x: 82,  z: 0,   zone: 'yellow' },
      { type: 'cave',       x: 0,   z: 10,  zone: 'yellow' },
      { type: 'cathedral',  x: -54, z: -76, zone: 'red'    },
      { type: 'arena',      x: 0,   z: -78, zone: 'red'    },
      { type: 'sanctum',    x: 54,  z: -76, zone: 'red'    },
    ],

    links: [
      [0, 1], [0, 2], [0, 5],
      [1, 3], [1, 5],
      [2, 4], [2, 5],
      [3, 5], [4, 5],
      [3, 6], [5, 7], [4, 8],
      [6, 7], [7, 8],
    ],

    drops: [
      { x: -86, z: 88, name: '西南熔岸' },
      { x: 86,  z: 88, name: '东南灰坡' },
      { x: -96, z: 52, name: '西焦林带' },
      { x: 96,  z: 52, name: '东裂隙口' },
    ],
    tutorialDrop: { x: -34, z: 86 },
    gateExit: { x: 0, z: 98.5 },

    keyExits: [
      { x: -92, z: -22, name: '西侧熔岩裂隙' },
      { x: 92,  z: -22, name: '东侧焦痕裂隙' },
      { x: 0,   z: 36,  name: '中道余烬裂隙' },
    ],

    sealCandidates: [
      { x: 74,  z: -22, name: '东熔封印祭坛' },
      { x: -74, z: -22, name: '西熔封印祭坛' },
    ],

    safeCandidates: [
      { x: -54, z: -69, zone: 'red',    name: '焦土教堂保险箱' },
      { x: 0,   z: -69, zone: 'red',    name: '巨神祭坛保险箱' },
      { x: -78, z: -6,  zone: 'yellow', name: '灰冢保险箱' },
      { x: 78,  z: -6,  zone: 'yellow', name: '黑塔保险箱' },
    ],

    covers: [
      { kind: 'forest',  x: -40, z: 46, r: 9.0 },
      { kind: 'forest',  x: 40,  z: 46, r: 9.0 },
      { kind: 'rocks',   x: -18, z: 54, r: 5.5 },
      { kind: 'rocks',   x: 18,  z: 54, r: 5.5 },
      { kind: 'boulder', x: -56, z: 84, r: 3.8 },
      { kind: 'boulder', x: 56,  z: 84, r: 3.8 },
      { kind: 'rocks',   x: -44, z: 18, r: 7.5 },
      { kind: 'rocks',   x: 44,  z: 18, r: 7.5 },
      { kind: 'rocks',   x: -32, z: -18, r: 6.2 },
      { kind: 'rocks',   x: 32,  z: -18, r: 6.2 },
      { kind: 'forest',  x: -28, z: -46, r: 8.2 },
      { kind: 'forest',  x: 28,  z: -46, r: 8.2 },
      { kind: 'boulder', x: -24, z: -64, r: 3.6 },
      { kind: 'boulder', x: 24,  z: -64, r: 3.6 },
    ],

    spawns: [
      { role: 'scavenger', types: ['skel', 'skel'],   x: -54, z: 72 },
      { role: 'scavenger', types: ['skel', 'wisp'],   x: -74, z: 54 },
      { role: 'scavenger', types: ['skel', 'skel'],   x: 54,  z: 72 },
      { role: 'scavenger', types: ['skel', 'wisp'],   x: 74,  z: 54 },
      { role: 'scavenger', types: ['skel', 'bomber'], x: -26, z: 68 },
      { role: 'scavenger', types: ['skel', 'bomber'], x: 26,  z: 68 },
      { role: 'scavenger', types: ['skel', 'wisp'],   x: -64, z: 42 },
      { role: 'scavenger', types: ['skel', 'wisp'],   x: 64,  z: 42 },

      { role: 'roamer', types: ['wisp', 'bomber'],  x: -48, z: 26, patrol: [[-48, 26], [-64, 12], [-54, -14], [-28, 8]] },
      { role: 'roamer', types: ['wisp', 'bomber'],  x: 48,  z: 26, patrol: [[48, 26], [64, 12], [54, -14], [28, 8]] },
      { role: 'roamer', types: ['knight', 'wisp'],  x: -20, z: -8, patrol: [[-20, -8], [20, -8], [16, 26], [-16, 26]] },
      { role: 'roamer', types: ['bomber', 'knight'], x: 0,  z: -30, patrol: [[-40, -30], [0, -30], [40, -30]] },

      { role: 'guardian', types: ['golem'],  x: -74, z: 8,   yaw: 0.4 },
      { role: 'guardian', types: ['brute'],  x: -86, z: -10, yaw: 0.0 },
      { role: 'guardian', types: ['golem'],  x: 74,  z: 8,   yaw: -0.4 },
      { role: 'guardian', types: ['knight'], x: 86,  z: -10, yaw: 0.0 },
      { role: 'guardian', types: ['golem'],  x: -8,  z: 14,  yaw: 0.2 },
      { role: 'guardian', types: ['knight'], x: 8,   z: 2,   yaw: -0.2 },
      { role: 'guardian', types: ['golem'],  x: -62, z: -48, yaw: 0.0 },
      { role: 'guardian', types: ['golem'],  x: 62,  z: -48, yaw: 0.0 },
      { role: 'guardian', types: ['brute'],  x: 0,   z: -48, yaw: 0.0 },
      { role: 'guardian', types: ['knight'], x: -46, z: -68, yaw: 0.3 },
      { role: 'guardian', types: ['golem'],  x: 46,  z: -68, yaw: -0.3 },
      { role: 'guardian', types: ['brute'],  x: -12, z: -72, yaw: 0.2 },
      { role: 'guardian', types: ['golem'],  x: 12,  z: -72, yaw: -0.2 },

      { role: 'elite', types: ['golem'], x: -78, z: -4,  zone: 'yellow', yaw: 0.0 },
      { role: 'elite', types: ['brute'], x: 78,  z: -4,  zone: 'yellow', yaw: 0.0 },
      { role: 'elite', types: ['golem'], x: -54, z: -72, zone: 'red',    yaw: 0.0 },
      { role: 'elite', types: ['brute'], x: 54,  z: -72, zone: 'red',    yaw: 0.0 },
      { role: 'elite', types: ['golem'], x: 0,   z: -71, zone: 'red',    yaw: 0.0 },

      { role: 'boss', types: ['colossus'], x: 0, z: -78, zone: 'red', yaw: 0.0 },
    ],

    containerCounts: {
      green:  { crate: 10, bones: 10 },
      yellow: { crate: 2,  bones: 6, coffin: 8 },
      red:    { coffin: 6, relic: 7 },
    },
  },
};

export const TURBULENCE_META = {
  id: 'turbulence',
  name: '裂隙乱流',
  riskLabel: '随机异变',
  riskCol: '#c69cff',
  ilvlRange: [6, 28],
  bossName: '约顿 / 蛛后',
  unlockDesc: '成功撤离 2 次或集齐 3 枚封印碎片解锁',
  desc: '霜原 / 腐沼随机地形 · 含远古圣坛与随机宝箱',
};

export const RAID_MAP_ORDER = ['ashen_edge', 'bone_tomb', 'molten_abyss', 'turbulence'];

export function isMapUnlocked(mapId, camp = null) {
  if (!mapId || mapId === 'ashen_edge') return true;
  const c = camp || {};
  const unlocked = Array.isArray(c.unlockedMaps) ? c.unlockedMaps : [];
  if (unlocked.includes(mapId)) return true;
  const ex = c.extracts || 0;
  const lv = c.lvl || 1;
  const shards = c.sealShards || 0;
  if (mapId === 'bone_tomb') return ex >= 1 || lv >= 2;
  if (mapId === 'turbulence') return ex >= 2 || shards >= 3;
  if (mapId === 'molten_abyss') return ex >= 3 || lv >= 4;
  return false;
}

export const DEFAULT_MAP_ID = 'ashen_edge';
export const getRaidMap = (id = DEFAULT_MAP_ID) => RAID_MAPS[id] || RAID_MAPS[DEFAULT_MAP_ID];

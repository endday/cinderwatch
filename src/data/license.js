// 开放许可数据源与署名声明（随单文件构建打包并展示在灰烬营地「许可」界面）
export const OPEN_DATA_META = {
  fetchedAt: '2026-12-07T06:47:57Z',
  sources: [
    {
      id: 'srd51',
      name: 'D&D System Reference Document 5.1 (SRD 5.1)',
      repo: '5e-bits/5e-srd-api · 5e-bits/5e-database',
      commit: 'a6212beb4b278917c2cff41c2b04c4ef4f3e0d6f',
      apiCommit: 'a2a71c47850b401b1b125c3fddae12aa1e83e4f9',
      license: 'CC-BY-4.0 (内容) / MIT (工具库)',
      usage: '武器、护甲、冒险装备与魔法物品基底参考（自译中文，已做实时动作制与 2D 网格占格换算）',
    },
    {
      id: 'pf2e',
      name: 'Pathfinder Second Edition (Player Core / Core Rules)',
      repo: 'foundryvtt/pf2e (v6.12.4)',
      commit: '4cbdaa37d6c33e9519561bae2c59a23e0288cbce',
      license: 'ORC License (TX 9-307-067) / Apache-2.0 (代码)',
      usage: '武器特性（敏捷、背刺、致命、横扫、推撞、格挡、重击）与符文词缀分类灵感（自拟实时数值）',
    },
  ],
};

export const OPEN_DATA_LICENSES = [
  {
    title: 'D&D SRD 5.1 署名声明 (CC-BY 4.0)',
    body: 'This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.',
  },
  {
    title: '修改与实时换算说明',
    body: '本项目对 SRD 5.1 中的部分武器、护甲、宝石、杂物与魔法物品进行了机制重构与数值换算：回合制伤害骰期望、护甲等级 AC、重量（磅）与金币价格均按“即时动作制 + 6×4 空间背包占格”模型重新映射，所有中文名称与风味描述均根据英文条目原创自译，未照抄任何官方或第三方中文译本。',
  },
  {
    title: '5e-bits/5e-srd-api & 5e-database (MIT License)',
    body: 'JSON seed data tooling © 5e-bits contributors (commit a2a71c47 / a6212beb). Licensed under the MIT License: Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files, to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software.',
  },
  {
    title: 'Pathfinder 2e / Open RPG Creative (ORC) 许可声明',
    body: 'This product is licensed under the ORC License held in the Library of Congress at TX 9-307-067 and available online at www.azoralaw.com/orclicense and paizo.com/orclicense. All warranties are disclaimed as set forth therein. Based on Licensed Material mechanics from Pathfinder Player Core (© 2023 Paizo Inc.; Designers: Logan Bonner, Jason Bulmahn, Stephen Radney-MacFarland, Mark Seifter). 部分 foundryvtt/pf2e 系统底层亦参考 Open Game License v1.0a (OGL 1.0a) 与 Apache-2.0（代码），本项目仅借鉴通用机制分类而未照搬任何文本。',
  },
  {
    title: '保留内容与商标声明 / 数据边界',
    body: 'Reserved Material: Cinderwatch 源代码、3D 渲染、UI 面板、地图布局、词缀数值、套装与原创任务属本项目保留内容。Licensed Material: 借鉴自 ORC 的通用武器特性机制归入开放游戏规则分类。Pathfinder is a registered trademark of Paizo Inc.; 本作品未经 Paizo Inc. 出版、背书或特别批准。且本项目严格排除一切专有网游或冲突许可（GPL/CC-BY-SA/非商用）数据源。',
  },
];

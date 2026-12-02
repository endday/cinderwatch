export const SKILLS = {
  whirlwind: {
    id: 'whirlwind', name: '旋风烈斩', icon: 'skWhirl', mana: 22, cd: 3.4, col: '#ffb55a',
    desc: r => '360° 狂暴旋转，触发 ' + (2 + Math.floor((r - 1) / 2)) + ' 段斩击，每段造成 ' + Math.round(132 + (r - 1) * 26) + '% 伤害',
  },
  storm: {
    id: 'storm', name: '风暴连锁', icon: 'skBolt', mana: 28, cd: 4.8, col: '#7fd0ff',
    desc: r => '释放高压连锁闪电弹射至多 ' + (4 + r) + ' 个敌人，造成 ' + Math.round(175 + (r - 1) * 32) + '% 雷伤并缓速',
  },
  fireball: {
    id: 'fireball', name: '爆裂火球', icon: 'skFire', mana: 32, cd: 4.4, col: '#ff7a38',
    desc: r => '投掷重型爆裂火球，轰击 ' + (3.0 + r * 0.35).toFixed(1) + ' 米范围造成 ' + Math.round(245 + (r - 1) * 40) + '% 火焰伤害',
  },
  frostnova: {
    id: 'frostnova', name: '极寒新星', icon: 'skFrost', mana: 26, cd: 5.4, col: '#9ee4ff',
    desc: r => '爆发环形霜冻冲击波，半径 ' + (4.5 + r * 0.45).toFixed(1) + ' 米造成 ' + Math.round(165 + (r - 1) * 30) + '% 冰伤并重度冰缓',
  },
  charge: {
    id: 'charge', name: '灰烬冲锋', icon: 'skCharge', mana: 20, cd: 4.0, col: '#ffaa58',
    desc: r => '无敌姿态向前猛冲，击退沿途敌人并留下炽焰尾迹，造成 ' + Math.round(190 + (r - 1) * 34) + '% 伤害',
  },
  warcry: {
    id: 'warcry', name: '战吼统御', icon: 'skCry', mana: 24, cd: 8.5, col: '#f4c842',
    desc: r => '震退周围敌人并回血 ' + (14 + r * 3) + '%，获得 +38% 攻击与 +18% 暴击持续 ' + (5 + r) + ' 秒',
  },
  fan: {
    id: 'fan', name: '暗影飞刃', icon: 'skFan', mana: 24, cd: 3.6, col: '#d8b4ff',
    desc: r => '扇形投掷 ' + (3 + r * 2) + ' 把穿透飞刃（+25% 暴击率），每刃造成 ' + Math.round(88 + (r - 1) * 16) + '% 伤害',
  },
  meteor: {
    id: 'meteor', name: '天坠陨石', icon: 'skMeteor', mana: 42, cd: 7.0, col: '#ff5d38',
    desc: r => '召唤陨石砸落指针位置（0.65s 后坠地），造成 ' + Math.round(345 + (r - 1) * 55) + '% 毁灭性火焰爆炸',
  },
};

export const SKILL_IDS = Object.keys(SKILLS);

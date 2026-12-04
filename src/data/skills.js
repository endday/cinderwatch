// V1.3 技能表：第 1 期直接开放 13 个技能（7 个武器独立武技 + 6 个高趣味主动/法术技能）
// type: 'melee'（耗耐力+冷却）| 'ranged'（冷却）| 'util'（耗耐力+冷却）| 'spell'（记忆次数+冷却）
export const SKILLS = {
  // ---- 7 个第 1 期武器独立武技 ----
  whirlwind: {
    id: 'whirlwind', name: '旋风烈斩', icon: 'skWhirl', type: 'melee', weaponSkill: true,
    stamina: 20, mana: 20, cd: 3.4, noise: 22, col: '#ffb55a',
    desc: r => '360° 狂暴旋转，触发 ' + (2 + Math.floor((r - 1) / 2)) + ' 段斩击，每段造成 ' + Math.round(130 + (r - 1) * 24) + '% 伤害（耐力 20）',
  },
  cleave: {
    id: 'cleave', name: '裂地斩', icon: 'skSword', type: 'melee', weaponSkill: true,
    stamina: 20, mana: 20, cd: 5.0, noise: 22, col: '#ff9642',
    desc: r => '向前劈出 6 米冲击波，造成 ' + Math.round(220 + (r - 1) * 32) + '% 斩击伤害并击退敌人（耐力 20）',
  },
  charge: {
    id: 'charge', name: '灰烬冲锋', icon: 'skCharge', type: 'melee', weaponSkill: true,
    stamina: 20, mana: 20, cd: 4.0, noise: 18, col: '#ffaa58',
    desc: r => '无敌姿态向前猛冲，击退沿途敌人并留下炽焰，造成 ' + Math.round(190 + (r - 1) * 30) + '% 伤害（耐力 20）',
  },
  skullcrush: {
    id: 'skullcrush', name: '碎骨重击', icon: 'skHammer', type: 'melee', weaponSkill: true,
    stamina: 20, mana: 20, cd: 6.0, noise: 20, col: '#f2c260',
    desc: r => '全力猛砸前方敌人，造成 ' + Math.round(250 + (r - 1) * 35) + '% 伤害，眩晕 1.5 秒并破盾（耐力 20）',
  },
  frostnova: {
    id: 'frostnova', name: '极寒新星', icon: 'skFrost', type: 'melee', weaponSkill: true,
    stamina: 20, mana: 20, cd: 5.4, noise: 22, col: '#9ee4ff',
    desc: r => '爆发环形霜冻冲击波，半径 ' + (4.5 + r * 0.4).toFixed(1) + ' 米造成 ' + Math.round(165 + (r - 1) * 28) + '% 冰伤并重度冰缓（耐力 20）',
  },
  arrowrain: {
    id: 'arrowrain', name: '箭雨', icon: 'skFan', type: 'ranged', weaponSkill: true,
    stamina: 0, mana: 0, cd: 7.0, noise: 18, col: '#8ee6a8',
    desc: r => '指针处 3.5 米范围落下 ' + (6 + r) + ' 支箭，每支造成 ' + Math.round(70 + (r - 1) * 14) + '% 伤害（不额外耗箭矢）',
  },
  fireball: {
    id: 'fireball', name: '爆裂火球', icon: 'skFire', type: 'spell', weaponSkill: true,
    stamina: 0, mana: 0, charges: 4, cd: 4.4, noise: 18, col: '#ff7a38',
    desc: r => '投掷高威爆裂火球，轰击 ' + (3.2 + r * 0.35).toFixed(1) + ' 米造成 ' + Math.round(300 + (r - 1) * 45) + '% 火焰伤害（记忆 ' + skillMaxCharges('fireball', r) + ' 次）',
  },

  // ---- 6 个第 1 期可装备的主动/通用/法术技能 ----
  warcry: {
    id: 'warcry', name: '战吼统御', icon: 'skCry', type: 'melee', learnable: true,
    stamina: 15, mana: 15, cd: 8.5, noise: 24, col: '#f4c842',
    desc: r => '震退周围敌人并回血 ' + (14 + r * 3) + '%，获得 +35% 攻击与 +18% 暴击持续 ' + (5 + r) + ' 秒（耐力 15）',
  },
  fan: {
    id: 'fan', name: '暗影飞刃', icon: 'skFan', type: 'util', learnable: true,
    stamina: 15, mana: 15, cd: 3.6, noise: 14, col: '#d8b4ff',
    desc: r => '扇形投掷 ' + (3 + r * 2) + ' 把穿透飞刃（+25% 暴击率），每刃造成 ' + Math.round(88 + (r - 1) * 16) + '% 伤害（耐力 15）',
  },
  shadowstep: {
    id: 'shadowstep', name: '影步', icon: 'skCharge', type: 'util', learnable: true,
    stamina: 15, mana: 15, cd: 8.0, noise: 6, col: '#b88cff',
    desc: r => '向指针方向瞬移 6 米，2 秒内下一击伤害额外 +' + (50 + (r - 1) * 10) + '%（耐力 15）',
  },
  storm: {
    id: 'storm', name: '风暴连锁', icon: 'skBolt', type: 'spell', learnable: true,
    stamina: 0, mana: 0, charges: 4, cd: 4.8, noise: 18, col: '#7fd0ff',
    desc: r => '释放高压连锁闪电弹射至多 ' + (4 + r) + ' 个敌人，造成 ' + Math.round(230 + (r - 1) * 35) + '% 雷伤并缓速（记忆 ' + skillMaxCharges('storm', r) + ' 次）',
  },
  meteor: {
    id: 'meteor', name: '天坠陨石', icon: 'skMeteor', type: 'spell', learnable: true,
    stamina: 0, mana: 0, charges: 3, cd: 7.0, noise: 24, col: '#ff5d38',
    desc: r => '0.65 秒后陨石砸落指针处，造成 ' + Math.round(400 + (r - 1) * 60) + '% 毁灭性火焰爆炸（记忆 ' + skillMaxCharges('meteor', r) + ' 次）',
  },
  barrier: {
    id: 'barrier', name: '奥术屏障', icon: 'skShield', type: 'spell', learnable: true,
    stamina: 0, mana: 0, charges: 3, cd: 12.0, noise: 12, col: '#80e0ff',
    desc: r => '展开 3 秒奥术护盾，吸收 ' + Math.round(120 + (r - 1) * 25) + '% 攻击力的伤害（记忆 ' + skillMaxCharges('barrier', r) + ' 次）',
  },
};

export const SKILL_IDS = Object.keys(SKILLS);
export const LEARNABLE_SKILL_IDS = SKILL_IDS.filter(id => SKILLS[id].learnable);

// 记忆次数公式：基础次数 + ceil((rank - 1) / 2)，1级按表(3或4次)，3级+1，5级+2
export function skillMaxCharges(skillId, rank = 1) {
  const def = SKILLS[skillId];
  if (!def || def.type !== 'spell') return 0;
  const base = def.charges || 4;
  return base + Math.ceil(Math.max(0, (rank || 1) - 1) / 2);
}

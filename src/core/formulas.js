/**
 * Pure ARPG math formulas and shared constants (single source of truth).
 */
export const SKILL_KEY_LABELS = ['RMB/1', 'Q/2', 'F/3'];

export function calcSalvageGold(item) {
  return Math.max(10, Math.round(((item && item.power) || 0) * 0.35));
}

export function calcSkillCooldown(skillDef, rank = 1, cdr = 1) {
  const baseCd = (skillDef && skillDef.cd) || 5;
  const rankFactor = 1 - ((rank || 1) - 1) * 0.05;
  return Math.max(0.5, baseCd * (cdr || 1) * rankFactor);
}

export function calcArmorMitigation(armor) {
  return 100 / (100 + (armor || 0) * 1.9);
}

export function calcGambleCost(floor) {
  return 80 + (floor || 0) * 35;
}

export function calcEnhanceCost(enhance) {
  return 60 + (enhance || 0) * 55;
}

export function calcXpNext(lvl) {
  return Math.round(45 * Math.pow(1.38, Math.max(0, (lvl || 1) - 1)));
}

export function calcItemPower(it) {
  if (!it) return 0;
  return Math.round(
    (it.dmg || 0) * 3.2 +
    (it.armor || 0) * 2.1 +
    (it.hp || 0) * 0.65 +
    (it.mana || 0) * 0.4 +
    (it.manaRegen || 0) * 5 +
    (it.crit || 0) * 140 +
    (it.spd || 0) * 75 +
    (it.lifesteal || 0) * 180 +
    ((it.fireDmg || 0) + (it.shockDmg || 0) + (it.frostDmg || 0)) * 45 +
    (it.skillBonus || 0) * 60 +
    (it.legendaryPower ? 35 : 0)
  );
}

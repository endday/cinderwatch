// 主线任务链逻辑（V1.3 第 1 期：前两章共 9 环）
import { BUS } from '../core/bus.js';
import { QUESTS, getQuest } from '../data/quests.js';
import { SKILLS } from '../data/skills.js';
import { RIFT_KEY } from '../data/camp.js';
import { G, CAMP } from './state.js';
import { rollItem, rollJunk, rollConsumable } from './inventory.js';

export function currentQuest() {
  if (CAMP.questDone) return null;
  return getQuest(CAMP.questIdx || 0);
}

export function questLiveProgress(q, log, hero) {
  if (!q) return 0;
  const L = log || {};
  const bagAndSafe = hero ? (hero.bag || []).concat(hero.safe || []).filter(Boolean) : [];
  if (q.stat === 'boxes') return L.boxes || 0;
  if (q.stat === 'pois') return L.pois || 0;
  if (q.stat === 'scavengers') return L.scavengers || 0;
  if (q.stat === 'guardians') return L.guardians || 0;
  if (q.stat === 'visitedRed') return L.visitedRed || 0;
  if (q.stat === 'keyExit') return L.keyExit || 0;
  if (q.stat === 'rareGear') {
    return bagAndSafe.filter(it => (it.slot === 'weapon' || it.slot === 'shield' || it.slot === 'armor' || it.slot === 'helm') && (it.rarity === 'rare' || it.rarity === 'legendary')).length;
  }
  if (q.stat === 'bossCore') {
    return bagAndSafe.filter(it => it.slot === 'quest' && it.questId === 'bossCore').length;
  }
  return 0;
}

function grantQuestRewards(q, storeFn, learnFn) {
  const r = q.rewards || {};
  const notes = [];
  if (r.gold) {
    CAMP.gold += r.gold;
    notes.push('+' + r.gold + ' 金');
  }
  if (Array.isArray(r.consumables)) {
    for (const c of r.consumables) {
      const it = rollConsumable(c.id, c.qty);
      if (it && storeFn) storeFn(it);
      if (it) notes.push(it.name + '×' + it.qty);
    }
  }
  if (r.key) {
    const it = rollJunk(RIFT_KEY.id, 0);
    if (it && storeFn) storeFn(it);
    notes.push('裂隙钥匙×1');
  }
  if (r.skillBook && SKILLS[r.skillBook]) {
    if (learnFn) learnFn(r.skillBook);
    notes.push('学会技能：' + SKILLS[r.skillBook].name);
  }
  if (r.rareWeapon) {
    const wp = rollItem(1, 'rare', 'weapon');
    if (wp && storeFn) storeFn(wp);
    notes.push('稀有武器：' + wp.name);
  }
  if (r.legendaryGear) {
    const lg = rollItem(2, 'legendary');
    if (lg && storeFn) storeFn(lg);
    notes.push('暗金装备：' + lg.name);
  }
  return notes;
}

function advanceQuest(q, storeFn, learnFn) {
  const notes = grantQuestRewards(q, storeFn, learnFn);
  CAMP.questIdx = (CAMP.questIdx || 0) + 1;
  if (CAMP.questIdx >= QUESTS.length) CAMP.questDone = true;
  return { id: q.id, title: q.title, notes };
}

// 基地内完成的任务（如第 4 环：铁砧强化任意 1 件装备）
export function checkCampQuest(stat, storeFn, learnFn, saveFn) {
  const q = currentQuest();
  if (!q || q.inRaid || q.stat !== stat) return null;
  const done = advanceQuest(q, storeFn, learnFn);
  if (saveFn) saveFn();
  BUS.emit('ui:banner', { title: '主线完成 · ' + done.title + ' (' + done.notes.join('，') + ')', dur: 3.4, danger: false });
  return done;
}

// 成功撤离后判定局内主线任务
export function checkRaidQuestOnExtract(log, hero, storeFn, learnFn) {
  const q = currentQuest();
  if (!q || !q.inRaid) return null;
  const prog = questLiveProgress(q, log, hero);
  if (prog < q.target) return null;
  return advanceQuest(q, storeFn, learnFn);
}

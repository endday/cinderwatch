import { rnd } from '../core/util.js';
import { BUS } from '../core/bus.js';
import { SKILLS, SKILL_IDS } from '../data/skills.js';
import { G } from './state.js';
import { addFloater } from './combat-text.js';

export function openSkillChoice() {
  const h = G.hero;
  if (!h || h.skillChoice) return;
  const upgradeCands = [];
  const newCands = [];

  for (const id of SKILL_IDS) {
    const slotIdx = h.skillSlots.findIndex(s => s && s.id === id);
    if (slotIdx >= 0) {
      const rank = h.skillSlots[slotIdx].rank;
      if (rank < 5) upgradeCands.push({ id, isUpgrade: true, slotIdx, nextRank: rank + 1 });
    } else {
      newCands.push({ id, isUpgrade: false, slotIdx: -1, nextRank: 1 });
    }
  }

  const shuf = arr => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };
  shuf(upgradeCands);
  shuf(newCands);

  const ownedCount = h.skillSlots.filter(Boolean).length;
  const cards = [];
  if (ownedCount === 0) {
    for (let i = 0; i < 3 && i < newCands.length; i++) cards.push(newCands[i]);
  } else {
    if (upgradeCands.length) cards.push(upgradeCands.shift());
    if (newCands.length) cards.push(newCands.shift());
    const rest = shuf(upgradeCands.concat(newCands));
    while (cards.length < 3 && rest.length) cards.push(rest.shift());
  }

  if (!cards.length) return;
  h.pendingPicks = Math.max(0, h.pendingPicks - 1);
  h.skillChoice = {
    cards,
    replaceCard: null,
    selectedIdx: -1,
    replaceIdx: -1,
    openGrace: 0.28,
  };
  h.lmbMode = null;
  BUS.emit('ui:dropTouches');
  BUS.emit('sfx', { name: 'horn', x: h.x, z: h.z, gain: 0.75 });
}

export function chooseSkillCard(idx) {
  const h = G.hero;
  if (!h || !h.skillChoice) return;
  const card = h.skillChoice.cards[idx];
  if (!card) return;

  if (card.isUpgrade) {
    h.skillSlots[card.slotIdx].rank = card.nextRank;
    BUS.emit('sfx', { name: 'buildDone', x: h.x, z: h.z, gain: 0.85, p: 0.5 });
    addFloater(h.x, h.y + 2.0, h.z, SKILLS[card.id].name + ' Lv.' + card.nextRank, '#f4c842', 1.25);
    h.invuln = Math.max(h.invuln || 0, 0.45);
    h.skillChoice = null;
    if (h.pendingPicks > 0) openSkillChoice();
    return;
  }

  const empty = h.skillSlots.findIndex(s => !s);
  if (empty >= 0) {
    h.skillSlots[empty] = { id: card.id, rank: 1 };
    h.skillCds[empty] = 0;
    BUS.emit('sfx', { name: 'ignite', x: h.x, z: h.z, gain: 0.8, p: 0.4 });
    addFloater(h.x, h.y + 2.0, h.z, '习得 ' + SKILLS[card.id].name, '#ffd98e', 1.25);
    h.invuln = Math.max(h.invuln || 0, 0.45);
    h.skillChoice = null;
    if (h.pendingPicks > 0) openSkillChoice();
  } else {
    h.skillChoice.replaceCard = card;
    h.skillChoice.selectedIdx = -1;
    h.skillChoice.replaceIdx = -1;
    h.skillChoice.openGrace = 0.16;
    BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.65 });
  }
}

export function replaceSkillSlot(slotIdx) {
  const h = G.hero;
  if (!h || !h.skillChoice || !h.skillChoice.replaceCard) return;
  if (slotIdx < 0 || slotIdx > 2) return;
  const card = h.skillChoice.replaceCard;
  h.skillSlots[slotIdx] = { id: card.id, rank: 1 };
  h.skillCds[slotIdx] = 0;
  BUS.emit('sfx', { name: 'ignite', x: h.x, z: h.z, gain: 0.85, p: 0.5 });
  addFloater(h.x, h.y + 2.0, h.z, '替换槽位 ' + (slotIdx + 1) + ': ' + SKILLS[card.id].name, '#ffd98e', 1.25);
  h.invuln = Math.max(h.invuln || 0, 0.45);
  h.skillChoice = null;
  if (h.pendingPicks > 0) openSkillChoice();
}

export function cancelReplaceSkill() {
  const h = G.hero;
  if (h && h.skillChoice) {
    h.skillChoice.replaceCard = null;
    h.skillChoice.replaceIdx = -1;
    h.skillChoice.selectedIdx = -1;
    BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.5 });
  }
}

export function selectOrConfirmSkillCard(idx) {
  const h = G.hero;
  if (!h || !h.skillChoice || h.skillChoice.replaceCard) return false;
  const ch = h.skillChoice;
  if ((ch.openGrace || 0) > 0) return false;
  if (!ch.cards || !ch.cards[idx]) return false;
  if (ch.selectedIdx === idx) {
    chooseSkillCard(idx);
    return true;
  }
  ch.selectedIdx = idx;
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.55 });
  return false;
}

export function selectOrConfirmReplaceSlot(slotIdx) {
  const h = G.hero;
  if (!h || !h.skillChoice || !h.skillChoice.replaceCard) return false;
  const ch = h.skillChoice;
  if ((ch.openGrace || 0) > 0) return false;
  if (slotIdx < 0 || slotIdx > 2) return false;
  if (ch.replaceIdx === slotIdx) {
    replaceSkillSlot(slotIdx);
    return true;
  }
  ch.replaceIdx = slotIdx;
  BUS.emit('sfx', { name: 'uiClick', x: h.x, z: h.z, gain: 0.55 });
  return false;
}

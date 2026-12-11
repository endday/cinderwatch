// 一件东西现在能做什么。右键菜单和详情区的按钮都用这一份，可用与否的规则只写在这里。
// 这里只给出清单，真正动手的是界面层（ui/item-menu.js）按 id 调用对应的函数。
import { G, CAMP } from './state.js';
import { insuranceCost } from '../data/camp.js';
import { OIL_IDS } from '../data/items.js';
import { SKILLS } from '../data/skills.js';
import { isGearSlot, canFitInBag, itemDisplayName, salvageValue } from './inventory.js';
import { stashFree } from './camp.js';

// target 是 { where: 'equip', slot }、{ where: 'bag' | 'safe', idx, uid } 或 { where: 'stash', uid }。
// 带 uid 的按 uid 重新找，背包的下标变了也不会操作错东西。
function resolve(target) {
  const h = G.hero;
  if (!h || !target) return null;
  const byUid = (list, uid) => (Array.isArray(list) ? list.findIndex(x => x && x.uid === uid) : -1);
  if (target.where === 'equip') {
    const it = h.equip ? h.equip[target.slot] : null;
    return it ? { item: it, slot: target.slot, idx: -1 } : null;
  }
  if (target.where === 'bag' || target.where === 'safe') {
    const list = target.where === 'bag' ? h.bag : h.safe;
    if (G.scene !== 'raid' || !list) return null;
    const idx = target.uid !== undefined ? byUid(list, target.uid) : target.idx;
    const it = idx >= 0 ? list[idx] : null;
    return it ? { item: it, slot: null, idx } : null;
  }
  if (target.where === 'stash') {
    const idx = byUid(CAMP.stash, target.uid);
    const it = idx >= 0 ? CAMP.stash[idx] : null;
    return it ? { item: it, slot: null, idx } : null;
  }
  return null;
}

// 返回 null（东西已经不在了），或者
// { item, where, slot, idx, list }，list 是 [{ id, label, sub, tone, enabled, reason }]：
//   id       界面层据此调用函数
//   label    菜单项或按钮上的字
//   sub      悬停时的说明，可以是空串
//   tone     normal | primary | safe | danger
//   enabled  false 时置灰，reason 说明原因
export function itemActions(target) {
  const r = resolve(target);
  if (!r) return null;
  const h = G.hero, it = r.item;
  const inRaid = G.scene === 'raid';
  const gear = isGearSlot(it.slot);
  const noSafe = !!it.noSafe;
  const questItem = !!it.questItem;
  const bagCantFit = !canFitInBag(h.bag, it);
  const safeFull = !h.safe || h.safe.indexOf(null) < 0;
  const list = [];
  const add = (id, label, o = {}) => list.push({
    id, label,
    sub: o.sub || '',
    tone: o.tone || 'normal',
    enabled: o.enabled !== false,
    reason: o.enabled === false ? (o.reason || '') : '',
  });
  const curSlot = target.where === 'equip' && target.slot === 'weapon2' ? 'weapon2' : it.slot;
  const cur = gear && h.equip ? h.equip[curSlot] : null;

  if (target.where === 'equip') {
    if (inRaid) {
      add('unequip', '卸下到背包', { sub: '放到背包里，阵亡会丢', enabled: !bagCantFit, reason: '背包已满' });
      add('safeEquip', '放进保险箱', { sub: '阵亡也能带回，想再穿要先取回', tone: 'safe', enabled: !safeFull, reason: '保险箱已满' });
    } else {
      add('unstash', '放回仓库', { enabled: stashFree() > 0, reason: '仓库已满' });
      if (it.insured) add('insure', '已投保', { sub: '这一局阵亡会赔回', tone: 'safe', enabled: false });
      else {
        const ic = insuranceCost(it, CAMP.lvl);
        add('insure', '投保 ' + ic + ' 金', { sub: '阵亡后赔回，只管一局', tone: 'safe', enabled: CAMP.gold >= ic, reason: '金币不够' });
      }
    }
  } else if (target.where === 'bag') {
    if (it.slot === 'consumable' && (it.cid === 'potion' || it.cid === 'torch' || OIL_IDS.includes(it.cid))) {
      add('use', '使用', { sub: '立即生效或开始读条', tone: 'primary' });
    }
    if (gear) add('equip', cur ? '替换穿戴' : '穿戴装备', { sub: cur ? '换下：' + itemDisplayName(cur) : '', tone: 'primary' });
    add('safe', '放进保险箱', { sub: noSafe ? '任务核心必须活着带出' : '阵亡也能带回', tone: 'safe', enabled: !safeFull && !noSafe, reason: noSafe ? '任务核心不可放入保险箱' : '保险箱已满' });
    if (!questItem) add('drop', '丢弃到地面', { sub: '留在脚下，可再次拾取', tone: 'danger' });
  } else if (target.where === 'safe') {
    add('take', '取回背包', { sub: '取出后阵亡会丢', enabled: !bagCantFit, reason: '背包已满' });
  } else if (target.where === 'stash') {
    if (it.slot === 'skillbook') {
      const sid = it.skillId;
      const learned = Array.isArray(CAMP.learnedSkills) && CAMP.learnedSkills.includes(sid);
      const rank = (CAMP.skillRanks && CAMP.skillRanks[sid]) || (learned ? 1 : 0);
      if (!learned) {
        add('wear', '学习技能', { sub: '永久学会该技能', tone: 'primary' });
      } else if (rank < 5 && SKILLS[sid]) {
        add('wear', '升级 Lv.' + rank + '→' + (rank + 1), { sub: '强化技能伤害与冷却', tone: 'primary' });
      } else {
        add('wear', '技能已满级', { sub: '已达 Lv.5 上限', enabled: false, reason: '已达 Lv.5' });
      }
    } else if (gear) {
      add('wear', cur ? '换到身上' : '带在身上', { sub: cur ? '换下的留在仓库' : '', tone: 'primary' });
    }
    if (!questItem) add('sell', '卖出 +' + salvageValue(it) + ' 金', { sub: '不可撤销', tone: 'danger' });
  }
  if (!list.length) return null;
  return { item: it, where: target.where, slot: r.slot, idx: r.idx, list };
}

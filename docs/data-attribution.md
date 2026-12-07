# 开放数据来源登记与许可声明 (D10 / 第 20 章)

> 拉取与核验时间：`2026-12-07T06:47:57.616Z` · 复现校验命令：`node tools/import-srd.mjs --verify --raw-dir /home/administrator/.gemini/antigravity-cli/brain/c5f3df7d-ae71-46d3-ab23-4a6cce29c3fb/scratch/srd-raw`

## 1. 上游仓库与实测版本

| 数据来源 | 仓库 / 链接 | 实测 Commit SHA / 版本 | 许可协议 | 用途范围 |
| :--- | :--- | :--- | :--- | :--- |
| 5e-bits/5e-srd-api | https://github.com/5e-bits/5e-srd-api/commit/a2a71c47850b401b1b125c3fddae12aa1e83e4f9 | `a2a71c47850b401b1b125c3fddae12aa1e83e4f9` (2026-12-04T17:53:04Z) | CC-BY-4.0 (SRD 5.1 content) / MIT (tooling) | 装备、武器、护甲与魔法物品英文 JSON |
| 5e-bits/5e-database | https://github.com/5e-bits/5e-database/commit/a6212beb4b278917c2cff41c2b04c4ef4f3e0d6f | `a6212beb4b278917c2cff41c2b04c4ef4f3e0d6f` (2026-10-02T21:40:55Z) | CC-BY-4.0 (SRD 5.1 content) / MIT (tooling) | 装备、武器、护甲与魔法物品英文 JSON |
| foundryvtt/pf2e | https://github.com/foundryvtt/pf2e/commit/4cbdaa37d6c33e9519561bae2c59a23e0288cbce | `4cbdaa37d6c33e9519561bae2c59a23e0288cbce` (2025-05-31T17:49:04Z) | ORC License (TX 9-307-067) / Apache-2.0 (code) | v6.12.4 · 武器特性与符文词缀分类灵感 |

## 2. 回合制 TTRPG → 即时动作制换算模型

- **武器伤害**：取 SRD `damage.damage_dice`（双手武器取 `two_handed_damage`）期望均值 $E$，经 `round(9 + E × 1.55)` 映射到 Cinderwatch 第 1/2 期基底区段 `12..22`；并结合武器类别 `dmgScale`（`0.80..1.50`）、`interval`（`0.55..1.00s`）与线性物品等级成长（`+4%/级`，1~30 级）保持数值收敛。
- **护甲与生命**：由 SRD 基础 `AC`（11~18）与灵巧加值上限换算为实时 `armor`（4~15）及 `hp`（16~42），重甲/潜行劣势反映于占格 `[2,3]` 或减噪属性分配。
- **重量（磅）→ 6×4 空间背包占格 `[w, h]`**：轻型/首饰 `[1,1]`（1 格）、短刀/药瓶/卷轴 `[1,2]`（2 格）、长剑/长杖/长棍 `[1,3]`（3 格）、头盔/轻甲/重盾 `[2,2]`（4 格）、巨剑/板甲/重弩/大琴 `[2,3]`（6 格）。
- **桌游币制（`cp/sp/ep/gp/pp`）→ 局内金价**：先统一折算为 `gp`，再按非线性压缩曲线 `clamp(12, 620, round(12 + sqrt(gp)×14 + log10(1+gp)×18))` 映射，并对高价值宝石/秘宝按搜打撤单格收益博弈校准。
- **中文翻译原则**：全部中文名称与描述均据英文原词条原创自译，严禁照抄官方中文译本；严格排除 Diablo、Path of Exile、Flare (CC-BY-SA)、DCSS (GPL)、Angband (非商用)、NetHack 等来源。

## 3. 装备基底登记表（共 71 种，覆盖 9 部位）

| ID | 中文名（自译） | 部位 | 来源 | 原始索引 (`srcRef`) | 许可 | 占格 | 数值与机制摘要 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `blade` | 骑士长剑 | 武器 | D&D SRD 5.1 | `longsword` (Longsword) | CC-BY-4.0 | 1×3 | 攻14, 特性:versatile |
| `ash_broadsword` | 灰烬阔剑 | 武器 | Cinderwatch 原创 | — | Original | 1×3 | 攻15, 特性:sweep |
| `rapier` | 细身刺剑 | 武器 | D&D SRD 5.1 | `rapier` (Rapier) | CC-BY-4.0 | 1×3 | 攻15, 特性:finesse/deadly |
| `battleaxe` | 铁脊战斧 | 武器 | D&D SRD 5.1 | `battleaxe` (Battleaxe) | CC-BY-4.0 | 2×2 | 攻16, 特性:sweep |
| `fortress_sword` | 要塞长剑 | 武器 | Cinderwatch 原创 | — | Original | 1×3 | 攻17, 特性:parry |
| `north_blade` | 北境骑士剑 | 武器 | Cinderwatch 原创 | — | Original | 1×3 | 攻18, 特性:versatile/parry |
| `greatsword` | 处刑巨剑 | 武器 | D&D SRD 5.1 | `greatsword` (Greatsword) | CC-BY-4.0 | 2×3 | 攻20, 特性:two-handed/heavy |
| `earth_gs` | 裂地巨剑 | 武器 | Cinderwatch 原创 | — | Original | 2×3 | 攻21, 特性:heavy/shove |
| `greataxe` | 断颅巨斧 | 武器 | D&D SRD 5.1 | `greataxe` (Greataxe) | CC-BY-4.0 | 2×3 | 攻19, 特性:heavy/forceful |
| `tyrant_gs` | 暴君巨剑 | 武器 | Cinderwatch 原创 | — | Original | 2×3 | 攻22, 特性:heavy/forceful |
| `sword` | 余烬短刃 | 武器 | Cinderwatch 原创 | — | Original | 1×2 | 攻12, 特性:agile/backstabber |
| `shadow_dagger` | 影牙匕首 | 武器 | D&D SRD 5.1 | `dagger` (Dagger) | CC-BY-4.0 | 1×1 | 攻12, 特性:finesse/agile/backstabber |
| `sentinel_shortsword` | 哨兵短剑 | 武器 | D&D SRD 5.1 | `shortsword` (Shortsword) | CC-BY-4.0 | 1×2 | 攻14, 特性:finesse/light |
| `khopesh` | 蚀日弯刀 | 武器 | Cinderwatch 原创 | — | Original | 1×2 | 攻15, 特性:finesse/sweep |
| `dune_scimitar` | 沙丘弯刀 | 武器 | D&D SRD 5.1 | `scimitar` (Scimitar) | CC-BY-4.0 | 1×2 | 攻16, 特性:finesse/sweep |
| `club` | 碎骨战锤 | 武器 | D&D SRD 5.1 | `greatclub` (Greatclub) | CC-BY-4.0 | 1×3 | 攻18, 特性:shove |
| `morningstar` | 铁棘晨星 | 武器 | D&D SRD 5.1 | `morningstar` (Morningstar) | CC-BY-4.0 | 1×2 | 攻16, 特性:shove |
| `siege_hammer` | 攻城战锤 | 武器 | D&D SRD 5.1 | `warhammer` (Warhammer) | CC-BY-4.0 | 2×2 | 攻19, 特性:shove/forceful |
| `storm_maul` | 暴风巨锤 | 武器 | D&D SRD 5.1 | `maul` (Maul) | CC-BY-4.0 | 2×3 | 攻20, 特性:heavy/shove |
| `iceclub` | 极霜战槌 | 武器 | Cinderwatch 原创 | — | Original | 1×3 | 攻17, 特性:frost |
| `frost_flail` | 霜铁链枷 | 武器 | D&D SRD 5.1 | `flail` (Flail) | CC-BY-4.0 | 1×2 | 攻16, 特性:sweep/frost |
| `winter_mace` | 永冬战槌 | 武器 | D&D SRD 5.1 | `mace` (Mace) | CC-BY-4.0 | 1×3 | 攻19, 特性:frost/shove |
| `shortbow` | 猎人短弓 | 武器 | D&D SRD 5.1 | `shortbow` (Shortbow) | CC-BY-4.0 | 2×2 | 攻14, 特性:ammunition/two-handed |
| `ranger_bow` | 游侠复合弓 | 武器 | Cinderwatch 原创 | — | Original | 2×2 | 攻15, 特性:ammunition |
| `yew_longbow` | 紫杉长弓 | 武器 | D&D SRD 5.1 | `longbow` (Longbow) | CC-BY-4.0 | 2×3 | 攻16, 特性:ammunition/heavy |
| `gale_longbow` | 风啸长弓 | 武器 | Cinderwatch 原创 | — | Original | 2×3 | 攻17, 特性:ammunition/propulsive |
| `hand_xbow` | 手弩 | 武器 | D&D SRD 5.1 | `crossbow-hand` (Crossbow, hand) | CC-BY-4.0 | 1×2 | 攻14, 特性:loading/light |
| `light_xbow` | 攻城轻弩 | 武器 | D&D SRD 5.1 | `crossbow-light` (Crossbow, light) | CC-BY-4.0 | 2×2 | 攻16, 特性:loading/ammunition |
| `heavy_xbow` | 穿刺重弩 | 武器 | D&D SRD 5.1 | `crossbow-heavy` (Crossbow, heavy) | CC-BY-4.0 | 2×3 | 攻18, 特性:heavy/loading/pierce |
| `staff` | 风暴权杖 | 武器 | D&D SRD 5.1 | `staff` (Staff) | CC-BY-4.0 | 1×3 | 攻15, 特性:focus |
| `emberstaff` | 余烬法杖 | 武器 | D&D SRD 5.1 | `wooden-staff` (Wooden staff) | CC-BY-4.0 | 1×3 | 攻15, 特性:focus |
| `frost_staff` | 寒冰法杖 | 武器 | Cinderwatch 原创 | — | Original | 1×3 | 攻15, 特性:focus/frost |
| `void_staff` | 虚空法杖 | 武器 | Cinderwatch 原创 | — | Original | 1×3 | 攻17, 特性:focus |
| `spell_tome` | 咒术书 | 武器 | D&D SRD 5.1 | `spellbook` (Spellbook) | CC-BY-4.0 | 1×2 | 攻14, 特性:tome |
| `forbidden_tome` | 禁忌典籍 | 武器 | Cinderwatch 原创 | — | Original | 2×2 | 攻16, 特性:tome |
| `astral_tome` | 星象魔典 | 武器 | Cinderwatch 原创 | — | Original | 2×2 | 攻17, 特性:tome |
| `shieldH` | 守望鸢盾 | 副手 | D&D SRD 5.1 | `shield` (Shield) | CC-BY-4.0 | 2×3 | 甲10, 血28, 特性:block |
| `shieldR` | 铁棘圆盾 | 副手 | Cinderwatch 原创 | — | Original | 2×2 | 攻3, 甲7, 血18, 特性:thorns |
| `buckler` | 刺甲小盾 | 副手 | Cinderwatch 原创 | — | Original | 1×2 | 攻4, 甲5, 血14, 特性:parry |
| `tower_shield` | 要塞塔盾 | 副手 | Cinderwatch 原创 | — | Original | 2×3 | 甲13, 血42, 特性:bulwark |
| `helm` | 灰烬铁盔 | 头盔 | Cinderwatch 原创 | — | Original | 2×2 | 甲8, 血24 |
| `crown` | 古王金冠 | 头盔 | Cinderwatch 原创 | — | Original | 1×1 | 攻5, 甲6, 血20 |
| `hood` | 幽影兜帽 | 头盔 | Cinderwatch 原创 | — | Original | 1×2 | 甲5, 血16 |
| `greathelm` | 铁面巨盔 | 头盔 | Cinderwatch 原创 | — | Original | 2×2 | 甲11, 血34 |
| `circlet` | 祭司头环 | 头盔 | Cinderwatch 原创 | — | Original | 1×1 | 甲4, 血18 |
| `plate` | 黑铁板甲 | 护甲 | D&D SRD 5.1 | `plate-armor` (Plate Armor) | CC-BY-4.0 | 2×3 | 甲14, 血42 |
| `robe` | 暗影战袍 | 护甲 | D&D SRD 5.1 | `padded-armor` (Padded Armor) | CC-BY-4.0 | 2×2 | 甲8, 血24 |
| `leather_armor` | 软皮护甲 | 护甲 | D&D SRD 5.1 | `leather-armor` (Leather Armor) | CC-BY-4.0 | 2×2 | 甲7, 血26 |
| `chain_mail` | 锁子甲 | 护甲 | D&D SRD 5.1 | `chain-mail` (Chain Mail) | CC-BY-4.0 | 2×3 | 甲12, 血38 |
| `scale_mail` | 锻鳞战甲 | 护甲 | D&D SRD 5.1 | `scale-mail` (Scale Mail) | CC-BY-4.0 | 2×2 | 甲11, 血34 |
| `priest_robe` | 祭司长袍 | 护甲 | Cinderwatch 原创 | — | Original | 2×2 | 甲6, 血22 |
| `leather_gloves` | 猎手皮手套 | 手套 | Cinderwatch 原创 | — | Original | 1×1 | 攻2 |
| `chain_gloves` | 锁甲护手 | 手套 | Cinderwatch 原创 | — | Original | 2×1 | 攻3 |
| `spiked_gauntlets` | 棘刺护手 | 手套 | Cinderwatch 原创 | — | Original | 2×1 | 攻4 |
| `war_gauntlets` | 征战重手甲 | 手套 | D&D SRD 5.1 | `gauntlets-of-ogre-power` (Gauntlets of Ogre Power) | CC-BY-4.0 | 2×1 | 攻5 |
| `cloth_boots` | 旅人布靴 | 靴子 | Cinderwatch 原创 | — | Original | 1×2 | 血10, 移速+3% |
| `leather_boots` | 潜行皮靴 | 靴子 | D&D SRD 5.1 | `boots-of-elvenkind` (Boots of Elvenkind) | CC-BY-4.0 | 1×2 | 血14, 移速+4% |
| `greaves` | 铁胫战靴 | 靴子 | D&D SRD 5.1 | `boots-of-striding-and-springing` (Boots of Striding and Springing) | CC-BY-4.0 | 2×2 | 血22, 移速+3% |
| `plate_boots` | 精钢重靴 | 靴子 | D&D SRD 5.1 | `boots-of-the-winterlands` (Boots of the Winterlands) | CC-BY-4.0 | 2×2 | 血28, 移速+4% |
| `rope_sash` | 粗麻束腰 | 腰带 | Cinderwatch 原创 | — | Original | 2×1 | 血12 |
| `leather_belt` | 斥候皮带 | 腰带 | Cinderwatch 原创 | — | Original | 2×1 | 血16 |
| `iron_buckle_belt` | 铁扣战带 | 腰带 | D&D SRD 5.1 | `belt-of-dwarvenkind` (Belt of Dwarvenkind) | CC-BY-4.0 | 2×1 | 血24 |
| `plated_girdle` | 泰坦板甲束带 | 腰带 | D&D SRD 5.1 | `belt-of-giant-strength-hill` (Belt of Hill Giant Strength) | CC-BY-4.0 | 2×1 | 血30 |
| `bone_pendant` | 刻骨护坠 | 项链 | D&D SRD 5.1 | `amulet` (Amulet) | CC-BY-4.0 | 1×1 | 基础件 |
| `silver_locket` | 银质挂坠 | 项链 | D&D SRD 5.1 | `brooch-of-shielding` (Brooch of Shielding) | CC-BY-4.0 | 1×1 | 基础件 |
| `rune_amulet` | 符文吊坠 | 项链 | D&D SRD 5.1 | `amulet-of-health` (Amulet of Health) | CC-BY-4.0 | 1×1 | 基础件 |
| `sun_medallion` | 烈日徽章 | 项链 | D&D SRD 5.1 | `medallion-of-thoughts` (Medallion of Thoughts) | CC-BY-4.0 | 1×1 | 基础件 |
| `copper_ring` | 暗铜素戒 | 戒指 | D&D SRD 5.1 | `ring-of-warmth` (Ring of Warmth) | CC-BY-4.0 | 1×1 | 基础件 |
| `signet_ring` | 骑士印戒 | 戒指 | D&D SRD 5.1 | `signet-ring` (Signet ring) | CC-BY-4.0 | 1×1 | 攻速+4% |
| `ruby_band` | 红晶指环 | 戒指 | D&D SRD 5.1 | `ring-of-protection` (Ring of Protection) | CC-BY-4.0 | 1×1 | 基础件 |
| `arcane_ring` | 秘法玺戒 | 戒指 | D&D SRD 5.1 | `ring-of-mind-shielding` (Ring of Mind Shielding) | CC-BY-4.0 | 1×1 | 基础件 |

## 4. 暗金装备登记表（共 45 件）

| 名称（自译） | 部位 | 来源 | 原始索引 (`srcRef`) | 许可 | 专属机制改动 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 唤雷之锋 | 武器 | Cinderwatch 原创 | — | Original | 每第 3 下轻击触发连锁闪电 |
| 守夜人的誓言 | 武器 | D&D SRD 5.1 | `sun-blade` (Sun Blade) | CC-BY-4.0 | 对未入战敌人无论从何方向攻击皆触发背刺 |
| 焚烬者 | 武器 | D&D SRD 5.1 | `flame-tongue` (Flame Tongue) | CC-BY-4.0 | 裂地斩路径留下持续 4 秒的灼烧火径 |
| 撕裂者 | 武器 | D&D SRD 5.1 | `vicious-weapon` (Vicious Weapon) | CC-BY-4.0 | 蓄力重击命中后令敌人流血 6 秒 |
| 猩红渴血 | 武器 | D&D SRD 5.1 | `scimitar-of-speed` (Scimitar of Speed) | CC-BY-4.0 | 暴击/吸血 +10%，背刺额外吸取 20% 伤害生命 |
| 月牙影刃 | 武器 | Cinderwatch 原创 | — | Original | 背刺击杀后立即回满全部耐力 |
| 处刑者 | 武器 | D&D SRD 5.1 | `hammer-of-thunderbolts` (Hammer of Thunderbolts) | CC-BY-4.0 | 对满血敌人第一击伤害额外 +100%（同区加算） |
| 圣光战锤 | 武器 | D&D SRD 5.1 | `mace-of-disruption` (Mace of Disruption) | CC-BY-4.0 | 击杀敌人回复 10% 最大生命 |
| 霜嚎破冰 | 武器 | D&D SRD 5.1 | `frost-brand` (Frost Brand) | CC-BY-4.0 | 攻击冰缓敌人并对其造成伤害 +40% |
| 永冻 | 武器 | Cinderwatch 原创 | — | Original | 击杀冰缓敌人时冻住周围 3 米其他敌人 2 秒 |
| 月影长弓 | 武器 | D&D SRD 5.1 | `oathbow` (Oathbow) | CC-BY-4.0 | 潜行时射出的第一箭伤害 ×2 且完全无声 |
| 夜幕之弓 | 武器 | Cinderwatch 原创 | — | Original | 所有射击产生的噪音减半 |
| 鹰喙 | 武器 | Cinderwatch 原创 | — | Original | 射程 +8 米，对 14 米外目标伤害 +30% |
| 雷霆连弩 | 武器 | Cinderwatch 原创 | — | Original | 装填间隔 -40%，单发伤害 -20% |
| 破城者 | 武器 | Cinderwatch 原创 | — | Original | 弩矢穿透所有目标，且无视驻守者正面举盾减伤 |
| 焚烬者·杖 | 武器 | D&D SRD 5.1 | `staff-of-fire` (Staff of Fire) | CC-BY-4.0 | 法术弹命中后点燃目标并引燃余烬 |
| 风暴权杖·真名 | 武器 | D&D SRD 5.1 | `staff-of-thunder-and-lightning` (Staff of Thunder and Lightning) | CC-BY-4.0 | 技能冷却时间 -20% |
| 寒渊 | 武器 | D&D SRD 5.1 | `staff-of-frost` (Staff of Frost) | CC-BY-4.0 | 法术弹冰缓目标；对已冰缓者有 20% 概率冻结 1 秒 |
| 虚空典籍 | 武器 | D&D SRD 5.1 | `tome-of-clear-thought` (Tome of Clear Thought) | CC-BY-4.0 | 法术弹额外弹射至 4.5 米内下一个目标 |
| 霜语典籍 | 武器 | Cinderwatch 原创 | — | Original | 所有法术记忆次数 +2，但法术弹伤害 -30% |
| 不灭壁垒 | 副手 | D&D SRD 5.1 | `animated-shield` (Animated Shield) | CC-BY-4.0 | 格挡与受击向周围释放连锁闪电，护甲大幅提高 |
| 余烬圣盾 | 副手 | D&D SRD 5.1 | `spellguard-shield` (Spellguard Shield) | CC-BY-4.0 | 每成功格挡 3 次放出一圈火焰冲击波 |
| 刺客斗篷 | 副手 | D&D SRD 5.1 | `cloak-of-elvenkind` (Cloak of Elvenkind) | CC-BY-4.0 | 副手不持盾，推撞伤害 ×3 并击晕 1 秒 |
| 永燃之冠 | 头盔 | D&D SRD 5.1 | `helm-of-brilliance` (Helm of Brilliance) | CC-BY-4.0 | 暴击时引爆并点燃目标周围敌人 |
| 猎魂之眸 | 头盔 | Cinderwatch 原创 | — | Original | 暴击率 +14%，击杀回复 6% 生命 |
| 夜行者兜帽 | 头盔 | D&D SRD 5.1 | `goggles-of-night` (Goggles of Night) | CC-BY-4.0 | 黑暗中视野半径 +4 米，潜行移速 +20% |
| 亡者面甲 | 头盔 | Cinderwatch 原创 | — | Original | 击杀后 4 秒内耐力回复翻倍 |
| 灰烬君王甲 | 护甲 | Cinderwatch 原创 | — | Original | 最大生命 +80，暴击伤害 +30% |
| 风暴织法衣 | 护甲 | Cinderwatch 原创 | — | Original | 技能冷却缩短 22% |
| 猎手皮甲 | 护甲 | Cinderwatch 原创 | — | Original | 站定 1 秒后远程伤害 +25% |
| 荆棘锁甲 | 护甲 | D&D SRD 5.1 | `adamantine-armor` (Adamantine Armor) | CC-BY-4.0 | 被近战击中时反弹 15% 伤害 |
| 铁壁护手 | 手套 | D&D SRD 5.1 | `gauntlets-of-ogre-power` (Gauntlets of Ogre Power) | CC-BY-4.0 | 推撞与蓄力重击的击退距离 +50% |
| 疾射手套 | 手套 | D&D SRD 5.1 | `bracers-of-archery` (Bracers of Archery) | CC-BY-4.0 | 远程攻击间隔 -15% |
| 奥术之手 | 手套 | Cinderwatch 原创 | — | Original | 所有法术记忆次数 +1 |
| 影步之靴 | 靴子 | D&D SRD 5.1 | `boots-of-striding-and-springing` (Boots of Striding and Springing) | CC-BY-4.0 | 翻滚距离 +30% |
| 稳固战靴 | 靴子 | Cinderwatch 原创 | — | Original | 后退不减速；蓄力重击不会被受击硬直打断 |
| 疾风长靴 | 靴子 | D&D SRD 5.1 | `boots-of-speed` (Boots of Speed) | CC-BY-4.0 | 移动速度 +12%（全暗金唯一移速） |
| 猎人腰带 | 腰带 | Cinderwatch 原创 | — | Original | 箭矢与弹药堆叠上限翻倍 |
| 巨力腰带 | 腰带 | D&D SRD 5.1 | `belt-of-giant-strength-hill` (Belt of Hill Giant Strength) | CC-BY-4.0 | 耐力上限 +40 |
| 药师腰带 | 腰带 | Cinderwatch 原创 | — | Original | 药水回复效果 +30%，喝药读条时间减半 |
| 守夜人护符 | 项链 | D&D SRD 5.1 | `lantern-of-revealing` (Lantern of Revealing) | CC-BY-4.0 | 黑暗中暴击率不受减半惩罚，火把燃烧时间 +50% |
| 掠夺者项链 | 项链 | D&D SRD 5.1 | `stone-of-good-luck-luckstone` (Stone of Good Luck (Luckstone)) | CC-BY-4.0 | 本局掉落金币 +15% |
| 血坠 | 项链 | D&D SRD 5.1 | `periapt-of-wound-closure` (Periapt of Wound Closure) | CC-BY-4.0 | 生命低于 30% 时，受到的所有伤害 -30% |
| 储法秘戒 | 戒指 | D&D SRD 5.1 | `ring-of-spell-storing` (Ring of Spell Storing) | CC-BY-4.0 | 技能冷却 -10%，法术记忆次数 +1 |
| 灵影之戒 | 戒指 | D&D SRD 5.1 | `ring-of-evasion` (Ring of Evasion) | CC-BY-4.0 | 翻滚冷却 -25%，翻滚后 2 秒内暴击率 +20% |

## 5. 材料、宝石与高价值杂物表（共 52 种）

| ID | 中文名（自译） | 分类 | 区域 | 占格 | 金价 / 单格金价 | 来源 & `srcRef` | 原 SRD 价格与重量 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `shard` | 灰烬残片 | material | green | 1×1 | 12 / 12 | Cinderwatch 原创 | — |
| `bone` | 古旧骸骨 | material | green | 1×1 | 16 / 16 | Cinderwatch 原创 | — |
| `ore` | 黯铁矿粒 | material | green | 1×1 | 24 / 24 | Cinderwatch 原创 | — |
| `talisman` | 破损护符 | material | yellow | 1×1 | 42 / 42 | Cinderwatch 原创 | — |
| `oldCoin` | 先王钱币 | material | yellow | 1×1 | 65 / 65 | Cinderwatch 原创 | — |
| `gem` | 幽蓝晶石 | gem | red | 1×1 | 110 / 110 | Cinderwatch 原创 | — |
| `heart` | 裂隙之心 | relic | red | 1×2 | 180 / 90 | Cinderwatch 原创 | — |
| `watch` | 旧王怀表 | art | yellow | 1×1 | 120 / 120 | Cinderwatch 原创 | — |
| `goblet` | 鎏金圣杯 | art | red | 1×2 | 260 / 130 | Cinderwatch 原创 | — |
| `antique` | 灰烬古董匣 | relic | red | 2×2 | 480 / 120 | Cinderwatch 原创 | — |
| `srd_candle` | 祭坛残烛 | gear | green | 1×1 | 14 / 14 | SRD `candle` (Candle) | 1cp · 0 lb |
| `srd_whetstone` | 粗磨刀石 | gear | green | 1×1 | 15 / 15 | SRD `whetstone` (Whetstone) | 1cp · 1 lb |
| `srd_piton` | 岩钉 | gear | green | 1×1 | 18 / 18 | SRD `piton` (Piton) | 5cp · 0.25 lb |
| `srd_tankard` | 锡制酒壶 | gear | green | 1×1 | 20 / 20 | SRD `flask-or-tankard` (Flask or tankard) | 2cp · 1 lb |
| `srd_oil` | 圣殿灯油 | gear | green | 1×1 | 22 / 22 | SRD `oil-flask` (Oil (flask)) | 1sp · 1 lb |
| `srd_parchment` | 古旧羊皮卷 | gear | green | 1×1 | 24 / 24 | SRD `parchment-one-sheet` (Parchment (one sheet)) | 1sp · 0 lb |
| `srd_wax` | 骑士火漆 | gear | green | 1×1 | 25 / 25 | SRD `sealing-wax` (Sealing wax) | 5sp · 0 lb |
| `srd_quiver` | 皮制箭袋 | gear | green | 1×2 | 32 / 16 | SRD `quiver` (Quiver) | 1gp · 1 lb |
| `srd_rope` | 麻编登山绳 | gear | green | 2×2 | 34 / 9 | SRD `rope-hempen-50-feet` (Rope, hempen (50 feet)) | 1gp · 10 lb |
| `srd_crowbar` | 撬锁铁棍 | gear | green | 1×3 | 42 / 14 | SRD `crowbar` (Crowbar) | 2gp · 5 lb |
| `srd_shovel` | 掘墓铁锹 | gear | green | 1×3 | 44 / 15 | SRD `shovel` (Shovel) | 2gp · 5 lb |
| `srd_hook` | 飞爪铁钩 | gear | green | 1×2 | 46 / 23 | SRD `grappling-hook` (Grappling hook) | 2gp · 4 lb |
| `srd_sledge` | 破门大锤 | gear | green | 2×2 | 48 / 12 | SRD `hammer-sledge` (Hammer, sledge) | 2gp · 10 lb |
| `srd_chain` | 淬铁锁链 | gear | green | 2×2 | 58 / 15 | SRD `chain-10-feet` (Chain (10 feet)) | 5gp · 10 lb |
| `srd_trap` | 锯齿捕兽夹 | gear | yellow | 2×2 | 62 / 16 | SRD `hunting-trap` (Hunting trap) | 5gp · 25 lb |
| `srd_emblem` | 圣堂鎏金徽 | art | yellow | 1×1 | 68 / 68 | SRD `emblem` (Emblem) | 5gp · 0 lb |
| `srd_lantern` | 铜制牛眼提灯 | gear | yellow | 1×2 | 76 / 38 | SRD `lantern-bullseye` (Lantern, bullseye) | 10gp · 2 lb |
| `srd_crystal` | 施法棱晶 | gem | yellow | 1×1 | 82 / 82 | SRD `crystal` (Crystal) | 10gp · 1 lb |
| `srd_finecloth` | 贵族丝绸礼袍 | art | yellow | 2×2 | 88 / 22 | SRD `clothes-fine` (Clothes, fine) | 15gp · 6 lb |
| `srd_horn` | 青铜号角 | art | yellow | 2×1 | 92 / 46 | SRD `horn` (Horn) | 3gp · 2 lb |
| `srd_reliquary` | 银嵌圣骨匣 | relic | yellow | 1×2 | 95 / 48 | SRD `reliquary` (Reliquary) | 5gp · 2 lb |
| `srd_orb` | 占星玻璃球 | relic | yellow | 2×2 | 108 / 27 | SRD `orb` (Orb) | 20gp · 3 lb |
| `srd_acid` | 炼金蚀酸瓶 | material | yellow | 1×1 | 108 / 108 | SRD `acid-vial` (Acid (vial)) | 25gp · 1 lb |
| `srd_holywater` | 圣殿净水瓶 | relic | yellow | 1×1 | 112 / 112 | SRD `holy-water-flask` (Holy water (flask)) | 25gp · 1 lb |
| `srd_hourglass` | 金砂计时漏 | art | yellow | 1×2 | 118 / 59 | SRD `hourglass` (Hourglass) | 25gp · 1 lb |
| `srd_pouch` | 施法材料囊 | gear | yellow | 1×2 | 122 / 61 | SRD `component-pouch` (Component pouch) | 25gp · 2 lb |
| `srd_sextant` | 古海图六分仪 | art | yellow | 2×1 | 126 / 63 | SRD `navigators-tools` (Navigator's Tools) | 25gp · 2 lb |
| `srd_lockpicks` | 精钢开锁器组 | gear | yellow | 2×1 | 132 / 66 | SRD `thieves-tools` (Thieves' Tools) | 25gp · 1 lb |
| `srd_jeweler` | 珠宝匠精雕钳 | gear | yellow | 2×1 | 135 / 68 | SRD `jewelers-tools` (Jeweler's Tools) | 25gp · 2 lb |
| `srd_alchfire` | 炼金烈火瓶 | material | yellow | 1×1 | 145 / 145 | SRD `alchemists-fire-flask` (Alchemist's fire (flask)) | 50gp · 1 lb |
| `srd_alchkit` | 炼金蒸馏器 | gear | yellow | 2×2 | 165 / 41 | SRD `alchemists-supplies` (Alchemist's Supplies) | 50gp · 8 lb |
| `srd_lyre` | 象牙竖琴 | art | yellow | 1×2 | 168 / 84 | SRD `lyre` (Lyre) | 30gp · 2 lb |
| `srd_poisonkit` | 黑市毒药匣 | gear | yellow | 2×2 | 172 / 43 | SRD `poisoners-kit` (Poisoner's Kit) | 50gp · 2 lb |
| `srd_loupe` | 水晶放大镜 | gem | yellow | 1×1 | 188 / 188 | SRD `magnifying-glass` (Magnifying glass) | 100gp · 0 lb |
| `srd_lute` | 古雅鲁特琴 | art | yellow | 2×3 | 210 / 35 | SRD `lute` (Lute) | 35gp · 2 lb |
| `srd_tinker` | 发条精密工具匣 | art | red | 2×2 | 220 / 55 | SRD `tinkers-tools` (Tinker's Tools) | 50gp · 10 lb |
| `srd_spellbook` | 残破奥术法典 | relic | red | 1×2 | 240 / 120 | SRD `spellbook` (Spellbook) | 50gp · 3 lb |
| `srd_luckstone` | 幸运玛瑙符石 | gem | red | 1×1 | 340 / 340 | SRD `stone-of-good-luck-luckstone` (Stone of Good Luck (Luckstone)) | Uncommon · — lb |
| `srd_pearl` | 盈能白珍珠 | gem | red | 1×1 | 390 / 390 | SRD `pearl-of-power` (Pearl of Power) | Uncommon · — lb |
| `srd_spyglass` | 秘银单筒望远镜 | art | red | 2×1 | 420 / 210 | SRD `spyglass` (Spyglass) | 1000gp · 1 lb |
| `srd_elemgem` | 元素封印宝玉 | gem | red | 1×1 | 450 / 450 | SRD `elemental-gem` (Elemental Gem) | Uncommon · — lb |
| `srd_cball` | 预言水晶球 | relic | red | 2×2 | 580 / 145 | SRD `crystal-ball` (Crystal Ball) | Very Rare · — lb |

## 6. 词缀与套装说明（71 条分部位前后缀 · 6 套 5 件套装）

- **Pathfinder 2e / ORC 参考**：武器与词缀的机制分类参考了 PF2e 特性（如 *Agile*, *Backstabber*, *Deadly*, *Sweep*, *Shove*, *Parry*, *Forceful*）及符文阶层思路，数值规则与前后缀互斥组（`group`）完全按 Cinderwatch 实时战斗模型自拟：移速随机词缀严格仅限靴子且 ≤10%，攻速随机词缀仅限戒指（近战）与远程武器且 ≤15%（全局硬上限 30%），元素抗性全身硬上限 60%。
- **6 套套装**：灰烬征服者（2件：蓄力重击伤害 +25%；4件：蓄力重击命中后回复 20 点耐力）；暗影猎手（2件：潜行时移速 +15%；4件：背刺伤害 +50%）；风暴之怒（2件：雷电增伤 +20%；4件：连锁闪电额外多弹射 2 次）；永燃之焰（2件：火焰增伤 +20%；4件：火焰攻击附加可叠加 2 层的灼热烙印）；铁壁守卫（2件：护甲 +15%；4件：成功正面格挡后，下次推撞不耗耐力）；鹰眼游侠（2件：远程攻击间隔 -10%；4件：蓄力箭蓄力时间 -35%，且额外穿透 1 个目标）。

## 7. 完整许可与署名正文（同时内置于单文件构建 `index.html`）

### D&D SRD 5.1 署名声明 (CC-BY 4.0)

This work includes material taken from the System Reference Document 5.1 (“SRD 5.1”) by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

### 修改与实时换算说明

本项目对 SRD 5.1 中的部分武器、护甲、宝石、杂物与魔法物品进行了机制重构与数值换算：回合制伤害骰期望、护甲等级 AC、重量（磅）与金币价格均按“即时动作制 + 6×4 空间背包占格”模型重新映射，所有中文名称与风味描述均根据英文条目原创自译，未照抄任何官方或第三方中文译本。

### 5e-bits/5e-srd-api & 5e-database (MIT License)

JSON seed data tooling © 5e-bits contributors (commit a2a71c47 / a6212beb). Licensed under the MIT License: Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files, to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software.

### Pathfinder 2e / Open RPG Creative (ORC) 许可声明

This product is licensed under the ORC License held in the Library of Congress at TX 9-307-067 and available online at www.azoralaw.com/orclicense and paizo.com/orclicense. All warranties are disclaimed as set forth therein. Based on Licensed Material mechanics from Pathfinder Player Core (© 2023 Paizo Inc.; Designers: Logan Bonner, Jason Bulmahn, Stephen Radney-MacFarland, Mark Seifter). 部分 foundryvtt/pf2e 系统底层亦参考 Open Game License v1.0a (OGL 1.0a) 与 Apache-2.0（代码），本项目仅借鉴通用机制分类而未照搬任何文本。

### 保留内容与商标声明 / 数据边界

Reserved Material: Cinderwatch 源代码、3D 渲染、UI 面板、地图布局、词缀数值、套装与原创任务属本项目保留内容。Licensed Material: 借鉴自 ORC 的通用武器特性机制归入开放游戏规则分类。Pathfinder is a registered trademark of Paizo Inc.; 本作品未经 Paizo Inc. 出版、背书或特别批准。且本项目严格排除一切专有网游或冲突许可（GPL/CC-BY-SA/非商用）数据源。

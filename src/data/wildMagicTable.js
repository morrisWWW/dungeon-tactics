/**
 * 術士狂野魔法起源：d100 狂野魔法浪湧表（Wild Magic Surge Table · PHB p.104 原文全 50 條）
 * 嚴格對照 docs/rules/07_roster_decisions.md 第 10 節附錄。
 */

export const WILD_MAGIC_SURGE_TABLE = [
  { min: 1, max: 2, effect: 'surge_every_turn', text: '接下來的 1 分鐘內，你在自己每個回合開始時重骰此表並無視此條結果。' },
  { min: 3, max: 4, effect: 'see_invisibility', text: '接下來的 1 分鐘內，你能看見 60 呎內任何隱形生物（只要你有視線）。' },
  { min: 5, max: 6, effect: 'summon_modron', text: '一個由 DM 控制的魔冢（Modron）出現在你 5 呎內無人空間，1 分鐘後消失。' },
  { min: 7, max: 8, effect: 'self_fireball', text: '你以自身為中心施放 3 環《火球術（Fireball）》。' },
  { min: 9, max: 10, effect: 'magic_missile_5', text: '你施放 5 環《魔法飛彈（Magic Missile）》。' },
  { min: 11, max: 12, effect: 'cosmetic_height', text: '擲 1d10，你的身高改變該數值的吋數（奇數變矮、偶數變高）。' },
  { min: 13, max: 14, effect: 'self_confusion', text: '你以自身為中心施放《困惑術（Confusion）》。' },
  { min: 15, max: 16, effect: 'regen_5', text: '接下來的 1 分鐘內，你在每個自己回合開始時恢復 5 點生命值。' },
  { min: 17, max: 18, effect: 'cosmetic_beard', text: '你長出一把由羽毛組成的長鬍鬚，直到你打噴嚏時羽毛爆炸飛散。' },
  { min: 19, max: 20, effect: 'self_grease', text: '你以自身為中心施放《油膩術（Grease）》。' },
  { min: 21, max: 22, effect: 'spell_attack_disadv', text: '接下來的 1 分鐘內，以你為目標的法術攻擊檢定承受劣勢。' },
  { min: 23, max: 24, effect: 'cosmetic_blue_skin', text: '你的皮膚變成鮮豔的藍色，《移除詛咒（Remove Curse）》可終止此效果。' },
  { min: 25, max: 26, effect: 'third_eye', text: '你額頭長出第三隻眼，接下來 1 分鐘內依賴視覺的感知（察覺）檢定獲得優勢。' },
  { min: 27, max: 28, effect: 'all_spells_bonus', text: '接下來的 1 分鐘內，你所有施法時間為 1 個動作的法術改為 1 個附贈動作施放。' },
  { min: 29, max: 30, effect: 'teleport_60', text: '你傳送最多 60 呎至你能看見的未被佔據空間。' },
  { min: 31, max: 32, effect: 'astral_banish', text: '你被傳送至星界位面直到你下回合結束，隨後返回原位（或最近空位）。' },
  { min: 33, max: 34, effect: 'maximize_next_spell', text: '你在接下來 1 分鐘內施放的下一個造成傷害的法術，其所有傷害骰直接取最大值。' },
  { min: 35, max: 36, effect: 'cosmetic_age', text: '擲 1d10，你的年齡改變該數值的年數（奇數變年輕、偶數變年老，最低 1 歲）。' },
  { min: 37, max: 38, effect: 'summon_flumph', text: '1d6 隻由 DM 控制的吸魔怪（Flumph）出現在你 60 呎內無人空間並對你心存恐懼，1 分鐘後消失。' },
  { min: 39, max: 40, effect: 'heal_2d10', text: '你恢復 2d10 點生命值。' },
  { min: 41, max: 42, effect: 'potted_plant', text: '你變形為一盆盆栽直到你下回合開始（盆栽狀態下陷入失能且對所有傷害易傷；若生命值降至 0 則花盆破碎變回原形）。' },
  { min: 43, max: 44, effect: 'bonus_teleport_20', text: '接下來的 1 分鐘內，你可用附贈動作傳送最多 20 呎至你能看見的未被佔據空間。' },
  { min: 45, max: 46, effect: 'self_levitate', text: '你對自身施放《浮空術（Levitate）》。' },
  { min: 47, max: 48, effect: 'summon_unicorn', text: '一隻由 DM 控制的獨角獸（Unicorn）出現在你 5 呎內無人空間，1 分鐘後消失。' },
  { min: 49, max: 50, effect: 'pink_bubbles', text: '接下來的 1 分鐘內你無法說話，張嘴時只會吐出粉紅色泡泡。' },
  { min: 51, max: 52, effect: 'spectral_shield', text: '一面虛靈盾牌漂浮在你身旁，接下來 1 分鐘內提供 +2 AC 並使你免疫《魔法飛彈》。' },
  { min: 53, max: 54, effect: 'cosmetic_alcohol', text: '你在接下來的 5d6 天內對酒精免疫。' },
  { min: 55, max: 56, effect: 'cosmetic_hair', text: '你的頭髮全部脫落，但在 24 小時內重新長回來。' },
  { min: 57, max: 58, effect: 'cosmetic_ignite', text: '接下來的 1 分鐘內，你觸碰的任何易燃物（非穿戴或攜帶中）都會起火燃燒。' },
  { min: 59, max: 60, effect: 'regain_lowest_slot', text: '你恢復一個已消耗的最低環階法術位。' },
  { min: 61, max: 62, effect: 'cosmetic_shout', text: '接下來的 1 分鐘內，你說話時必須大聲喊叫。' },
  { min: 63, max: 64, effect: 'self_fog_cloud', text: '你以自身為中心施放《雲霧術（Fog Cloud）》。' },
  { min: 65, max: 66, effect: 'lightning_3_targets', text: '你 30 呎內最多 3 名你選擇的生物受到 4d10 閃電傷害。' },
  { min: 67, max: 68, effect: 'frightened_nearest', text: '你對最近的生物產生恐懼，直到你下回合結束前陷入恐懼（Frightened）狀態。' },
  { min: 69, max: 70, effect: 'aoe_invisibility', text: '你 30 呎內每個生物變為隱形（Invisible）持續 1 分鐘（該生物發動攻擊或施法時隱形提前結束）。' },
  { min: 71, max: 72, effect: 'all_damage_resistance', text: '接下來的 1 分鐘內，你獲得對所有傷害的抗性。' },
  { min: 73, max: 74, effect: 'poison_random', text: '你 60 呎內一名隨機生物陷入中毒（Poisoned）狀態 1d4 小時。' },
  { min: 75, max: 76, effect: 'blinding_light', text: '你渾身散發 30 呎強光持續 1 分鐘；在你 5 呎內結束回合的任何生物陷入目盲（Blinded）直到其下回合結束。' },
  { min: 77, max: 78, effect: 'polymorph_sheep', text: '你對自身施放《變形術（Polymorph）》，若豁免失敗則變成一隻綿羊（Sheep）持續法術時間。' },
  { min: 79, max: 80, effect: 'cosmetic_butterflies', text: '虛幻蝴蝶與花瓣在你 10 呎內飛舞持續 1 分鐘。' },
  { min: 81, max: 82, effect: 'extra_action', text: '你立即獲得 1 個額外主要動作。' },
  { min: 83, max: 84, effect: 'necrotic_drain', text: '你 30 呎內每個生物受到 1d10 暗蝕傷害，你恢復等於總造成傷害的生命值。' },
  { min: 85, max: 86, effect: 'self_mirror_image', text: '你施放《鏡影術（Mirror Image）》。' },
  { min: 87, max: 88, effect: 'random_fly', text: '你對 60 呎內一名隨機生物施放《飛行術（Fly）》。' },
  { min: 89, max: 90, effect: 'silent_invisibility', text: '你變為隱形（Invisible）持續 1 分鐘；期間其他生物無法聽見你發出任何聲音（你攻擊或施法時隱形提前結束）。' },
  { min: 91, max: 92, effect: 'reincarnate_ward', text: '若你在接下來 1 分鐘內死亡，你立即復活如同受《轉生術（Reincarnate）》影響。' },
  { min: 93, max: 94, effect: 'enlarge_self', text: '你的體型增大一級持續 1 分鐘。' },
  { min: 95, max: 96, effect: 'piercing_vulnerability', text: '你與你 30 呎內所有生物獲得穿刺傷害易傷持續 1 分鐘。' },
  { min: 97, max: 98, effect: 'cosmetic_music', text: '你被微弱的虛靈音樂環繞持續 1 分鐘。' },
  { min: 99, max: 100, effect: 'regain_all_sp', text: '你恢復所有已消耗的術法點（Sorcery Points）。' }
];

export function lookupWildMagicSurge(d100) {
  const roll = Math.max(1, Math.min(100, Math.floor(d100)));
  return WILD_MAGIC_SURGE_TABLE.find(entry => roll >= entry.min && roll <= entry.max) || WILD_MAGIC_SURGE_TABLE[0];
}

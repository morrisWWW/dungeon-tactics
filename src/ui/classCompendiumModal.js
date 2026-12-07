/** 十二職業 Lv.1–5 成長典籍彈窗（嚴格對齊 docs/rules/07_roster_decisions.md）。 */
import { CLASS_SKILL_POOLS, SKILLS_DB } from '../data/skillsAndSpells.js';
import { playSfx } from './audio.js';

const COMPENDIUM_CLASSES = [
  {
    id: 'barbarian',
    name: '野蠻人',
    enName: 'Barbarian',
    icon: 'fa-fire-flame-curved',
    accent: 'from-red-600 to-rose-950 border-red-400/60',
    hitDie: '1d12（每級平均 +7）',
    saves: '力量、體質',
    proficiencies: '輕甲、中甲、盾牌；簡易武器、軍用武器',
    spellcasting: '無（狂暴期間無法施法或維持專注）',
    progression: [
      { level: 1, prof: '+2', features: '狂暴（2 次／長休，力量檢定/豁免優勢、力量近戰傷害 +2、鈍穿揮抗性）、無甲防禦（AC = 10 + 敏 + 體，可持盾）', slots: '狂暴 2 次' },
      { level: 2, prof: '+2', features: '魯莽攻擊（力量近戰優勢，但下回合前受攻優勢）、危險感應（對可見效應的敏捷豁免優勢）', slots: '狂暴 2 次' },
      { level: 3, prof: '+2', features: '原初道途（子職業：狂戰士／圖騰武士）', slots: '狂暴 3 次' },
      { level: 4, prof: '+2', features: '屬性值提升（單項 +2 或兩項各 +1，上限 20）或選擇 1 項專長', slots: '狂暴 3 次' },
      { level: 5, prof: '+3', features: '額外攻擊（攻擊動作進行 2 次攻擊）、快速移動（未穿重甲時速度 +10 呎 / +2 格）', slots: '狂暴 3 次' }
    ],
    subclasses: [
      {
        name: '狂戰士道途（Path of the Berserker）',
        summary: 'Lv.3 狂亂（Frenzy）：狂暴期間可用附贈動作進行 1 次近戰武器攻擊；狂暴結束時承受 1 級力竭。'
      },
      {
        name: '圖騰武士道途（Path of the Totem Warrior）',
        summary: 'Lv.3 圖騰之靈（三選一）：熊（狂暴期間獲除心靈外全傷害抗性）、鷹（狂暴且未穿重甲時敵方借機承受劣勢，且可用附贈動作疾走）、狼（狂暴期間 5 呎內敵軍受盟友近戰攻擊獲優勢）。'
      }
    ]
  },
  {
    id: 'bard',
    name: '吟遊詩人',
    enName: 'Bard',
    icon: 'fa-music',
    accent: 'from-pink-600 to-rose-900 border-pink-400/60',
    hitDie: '1d8（每級平均 +5）',
    saves: '敏捷、魅力',
    proficiencies: '輕甲；簡易武器、手弩、長劍、細劍、短劍',
    spellcasting: '魅力施法（豁免 DC = 8 + 熟練 + 魅力調整值）',
    progression: [
      { level: 1, prof: '+2', features: '施法、吟遊詩人激勵（1d6，魅力調整值次／長休）', slots: '1環×2 · 激勵 1d6' },
      { level: 2, prof: '+2', features: '萬事通（未熟練屬性與先攻檢定 +一半熟練加值）、休憩之歌（短休消耗生命骰友軍額外 +1d6 HP）', slots: '1環×3 · 激勵 1d6' },
      { level: 3, prof: '+2', features: '吟遊詩人學院（子職業：逸聞學院／勇氣學院）', slots: '1環×4 · 2環×2' },
      { level: 4, prof: '+2', features: '屬性值提升／專長', slots: '1環×4 · 2環×3' },
      { level: 5, prof: '+3', features: '吟遊詩人激勵升級為 1d8、法術泉源（激勵改為短休或長休後全數恢復）', slots: '1環×4 · 2環×3 · 3環×2' }
    ],
    subclasses: [
      {
        name: '逸聞學院（College of Lore）',
        summary: 'Lv.3 語出驚人（Cutting Words）：60 呎內可見生物進行攻擊檢定、屬性檢定或傷害擲骰時，消耗反應與 1 顆激勵骰從對方結果中減去該數值（免疫魅惑者無效）。'
      },
      {
        name: '勇氣學院（College of Valor）',
        summary: 'Lv.3 額外熟練項（中甲、盾牌、軍用武器）；戰鬥激勵（持有激勵骰的友軍可將該骰加入武器傷害，或被命中時消耗反應加入當次 AC）。'
      }
    ]
  },
  {
    id: 'cleric',
    name: '牧師',
    enName: 'Cleric',
    icon: 'fa-sun',
    accent: 'from-emerald-600 to-teal-900 border-emerald-400/60',
    hitDie: '1d8（每級平均 +5）',
    saves: '感知、魅力',
    proficiencies: '輕甲、中甲、盾牌；簡易武器（部分領域額外獲得重甲／軍用武器）',
    spellcasting: '感知施法（豁免 DC = 8 + 熟練 + 感知調整值；領域法術永遠準備）',
    progression: [
      { level: 1, prof: '+2', features: '施法、神聖領域（五大保留領域擇一）', slots: '1環×2' },
      { level: 2, prof: '+2', features: '引導神力：驅散不死生物（30 呎感知豁免，1 次／短休或長休）＋ 領域專屬引導神力', slots: '1環×3 · 引導神力×1' },
      { level: 3, prof: '+2', features: '解鎖 2 環法術與 2 環領域法術', slots: '1環×4 · 2環×2' },
      { level: 4, prof: '+2', features: '屬性值提升／專長', slots: '1環×4 · 2環×3' },
      { level: 5, prof: '+3', features: '摧毀不死生物（驅散失敗之 CR ≤ 1/2 不死生物直接摧毀）、解鎖 3 環法術與 3 環領域法術', slots: '1環×4 · 2環×3 · 3環×2' }
    ],
    subclasses: [
      {
        name: '生命領域（Life Domain）',
        summary: '重甲熟練；Lv.1 生命門徒（1 環以上治療額外恢復 2 + 法術環階 HP）；Lv.2 生命保存（分配 5×等級 HP 至半血）。領域法術：祝福術、治療傷勢、次級復原術、靈體武器、希望信標、回生術。'
      },
      {
        name: '光明領域（Light Domain）',
        summary: 'Lv.1 守禦閃光（反應使 30 呎內攻擊者劣勢，感知調整值次／長休）；Lv.2 黎明之光（30 呎敵軍體質豁免 2d10 + 等級光耀傷）。保留領域法術：燃燒之手、妖火、熾焰法球、灼熱射線、火球術。'
      },
      {
        name: '自然領域（Nature Domain）',
        summary: '重甲熟練；Lv.1 自然侍僧（習得 1 個保留德魯伊戲法）；Lv.2 魅惑動植物（30 呎野獸植物感知豁免）。保留領域法術：樹膚術、荊棘叢生、風牆術。'
      },
      {
        name: '風暴領域（Tempest Domain）',
        summary: '軍用武器與重甲熟練；Lv.1 風暴之怒（受擊反應 5 呎敏捷豁免 2d8 閃電／雷鳴傷）；Lv.2 毀滅狂怒（閃電／雷鳴傷害骰直接取最大值）。領域法術：雲霧術、雷鳴波、造風術、粉碎音波、召雷術、雪雨暴。'
      },
      {
        name: '戰爭領域（War Domain）',
        summary: '軍用武器與重甲熟練；Lv.1 戰爭祭司（攻擊動作後附贈追加 1 次武器攻擊）；Lv.2 導引打擊（攻擊檢定 +10）。領域法術：神恩、信仰護盾、魔化武器、靈體武器、十字軍披風、靈體衛士。'
      }
    ]
  },
  {
    id: 'druid',
    name: '德魯伊',
    enName: 'Druid',
    icon: 'fa-leaf',
    accent: 'from-teal-600 to-emerald-950 border-teal-400/60',
    hitDie: '1d8（每級平均 +5）',
    saves: '智力、感知',
    proficiencies: '輕甲、中甲、木盾（不穿金屬）；木棒、匕首、飛鏢、標槍、硬頭錘、長棍、彎刀、投石索、長矛',
    spellcasting: '感知施法（豁免 DC = 8 + 熟練 + 感知調整值）',
    progression: [
      { level: 1, prof: '+2', features: '德魯伊語、施法', slots: '1環×2' },
      { level: 2, prof: '+2', features: '荒野形態（2 次／短休或長休，基礎 CR ≤ 1/4）、德魯伊結社（大地／月亮結社）', slots: '1環×3 · 變身×2' },
      { level: 3, prof: '+2', features: '解鎖 2 環法術（大地結社解鎖 Lv.3 地形結社法術）', slots: '1環×4 · 2環×2' },
      { level: 4, prof: '+2', features: '屬性值提升／專長、荒野形態進階（基礎結社解鎖 CR 1/2 野獸：黑熊、巨山羊、巨黃蜂、鱷魚）', slots: '1環×4 · 2環×3' },
      { level: 5, prof: '+3', features: '解鎖 3 環法術（大地結社解鎖 Lv.5 地形結社法術）', slots: '1環×4 · 2環×3 · 3環×2' }
    ],
    subclasses: [
      {
        name: '大地結社（Circle of the Land）',
        summary: 'Lv.2 額外戲法、自然恢復（每日 1 次短休恢復總環階 ≤ ceil(等級/2) 之已消耗法術位）；Lv.3 & Lv.5 結社法術（極地、海岸、沙漠、森林、草原、山地、沼澤、幽暗地域八選一）。'
      },
      {
        name: '月亮結社（Circle of the Moon）',
        summary: 'Lv.2 戰鬥荒野形態（附贈動作變身；變身中可用附贈動作消耗法術位每環恢復 1d8 HP）、結社形態（Lv.2–5 最高可變身 CR 1 野獸：棕熊、恐狼、巨蜘蛛、巨鬣狗、獅）。'
      }
    ]
  },
  {
    id: 'fighter',
    name: '戰士',
    enName: 'Fighter',
    icon: 'fa-shield-halved',
    accent: 'from-amber-600 to-amber-900 border-amber-400/60',
    hitDie: '1d10（每級平均 +6）',
    saves: '力量、體質',
    proficiencies: '所有護甲、盾牌；簡易武器、軍用武器',
    spellcasting: '無（奧法騎士於 Lv.3 起獲得智力施法）',
    progression: [
      { level: 1, prof: '+2', features: '戰鬥風格（箭術／防禦／決鬥／巨武器戰鬥／保護／雙武器戰鬥）、回氣（附贈恢復 1d10 + 等級 HP，1 次／短休）', slots: '回氣×1' },
      { level: 2, prof: '+2', features: '動作如潮（本回合額外獲得 1 個主要動作，1 次／短休或長休）', slots: '動作如潮×1' },
      { level: 3, prof: '+2', features: '武術範型（子職業：勇士／戰鬥大師／奧法騎士）', slots: '奧法騎士 1環×2' },
      { level: 4, prof: '+2', features: '屬性值提升／專長', slots: '奧法騎士 1環×2' },
      { level: 5, prof: '+3', features: '額外攻擊（執行攻擊動作可進行 2 次攻擊）', slots: '奧法騎士 1環×3' }
    ],
    subclasses: [
      {
        name: '勇士（Champion）',
        summary: 'Lv.3 精通重擊（Improved Critical）：武器攻擊檢定擲出 19 或 20 皆視為重擊（Critical Hit）。'
      },
      {
        name: '戰鬥大師（Battle Master）',
        summary: 'Lv.3 戰鬥優勢：獲得 4 顆戰技骰（1d8，短休／長休恢復）與 3 種保留戰技（全 15 種保留戰技，含摔絆、精準、反擊、格擋、推撞、橫掃、集結、威嚇、挑釁、突刺、擾亂、機動、佯攻、閃避步法、指揮官打擊）。'
      },
      {
        name: '奧法騎士（Eldritch Knight）',
        summary: 'Lv.3 施法：智力施法，習得 2 個保留法師戲法與 3 個（Lv.4 起 4 個）保留 1 環法師法術（主要限防護與塑能學派；Lv.3–4 為 1環×2，Lv.5 為 1環×3）。'
      }
    ]
  },
  {
    id: 'monk',
    name: '武僧',
    enName: 'Monk',
    icon: 'fa-yin-yang',
    accent: 'from-orange-500 to-amber-900 border-orange-400/60',
    hitDie: '1d8（每級平均 +5）',
    saves: '力量、敏捷',
    proficiencies: '無護甲盾牌；簡易武器、短劍',
    spellcasting: '無（真氣豁免 DC = 8 + 熟練 + 感知調整值）',
    progression: [
      { level: 1, prof: '+2', features: '無甲防禦（AC = 10 + 敏 + 感）、武術（敏捷替代力量、武術骰 1d4、攻擊動作後附贈 1 次徒手打擊）', slots: '武術骰 1d4' },
      { level: 2, prof: '+2', features: '真氣（短休恢復；疾風連擊、專注防禦、踏風步）、無甲移動（速度 +10 呎 / +2 格）', slots: '真氣 2 點' },
      { level: 3, prof: '+2', features: '武僧宗門（散打宗／暗影宗／四象宗）、撥擋飛箭（反應減傷 1d10 + 敏 + 等級，歸 0 可耗 1 氣反擲）', slots: '真氣 3 點' },
      { level: 4, prof: '+2', features: '屬性值提升／專長', slots: '真氣 4 點' },
      { level: 5, prof: '+3', features: '額外攻擊（攻擊動作 2 次攻擊）、震懾拳（命中耗 1 氣迫使體質豁免，失敗震懾至下回合結束）、武術骰升至 1d6', slots: '真氣 5 點 · 1d6' }
    ],
    subclasses: [
      {
        name: '散打宗（Way of the Open Hand）',
        summary: 'Lv.3 散打技法：《疾風連擊》命中時可附加敏捷豁免倒地、力量豁免推離 15 呎，或使其下回合結束前無法執行反應。'
      },
      {
        name: '暗影宗（Way of Shadow）',
        summary: 'Lv.3 暗影之術：消耗主要動作與 2 點氣施放《黑暗術（Darkness）》或《沉默術（Silence）》。'
      },
      {
        name: '四象宗（Way of the Four Elements）',
        summary: 'Lv.3 元素門徒：從 6 項戰鬥元素法門中習得 1 項（火蛇之牙、四方風拳、不破之氣拳、熾焰迅襲、無影火、水鞭；Lv.3–4 單次上限 2 氣，Lv.5 增至 3 氣）。'
      }
    ]
  },
  {
    id: 'paladin',
    name: '聖武士',
    enName: 'Paladin',
    icon: 'fa-cross',
    accent: 'from-yellow-500 to-amber-800 border-yellow-300/60',
    hitDie: '1d10（每級平均 +6）',
    saves: '感知、魅力',
    proficiencies: '所有護甲、盾牌；簡易武器、軍用武器',
    spellcasting: '魅力施法（Lv.2 起；豁免 DC = 8 + 熟練 + 魅力調整值）',
    progression: [
      { level: 1, prof: '+2', features: '聖療（5 × 聖武士等級治療池，長休恢復；亦可花費 5 點治病解毒）', slots: '聖療 5 HP' },
      { level: 2, prof: '+2', features: '戰鬥風格（防禦／決鬥／巨武器／保護）、施法、至聖斬（近戰命中耗法術位追加 2d8/3d8 光耀傷，對不死/邪魔再 +1d8）', slots: '1環×2 · 聖療 10' },
      { level: 3, prof: '+2', features: '神聖健康（免疫疾病）、神聖誓言（奉獻／古賢／復仇誓言；含引導神力與保留誓言法術）', slots: '1環×3 · 聖療 15' },
      { level: 4, prof: '+2', features: '屬性值提升／專長', slots: '1環×3 · 聖療 20' },
      { level: 5, prof: '+3', features: '額外攻擊（攻擊動作 2 次攻擊）、解鎖 2 環法術位與 Lv.5 誓言法術', slots: '1環×4 · 2環×2 · 聖療 25' }
    ],
    subclasses: [
      {
        name: '奉獻誓言（Oath of Devotion）',
        summary: '保留誓言法術：Lv.3 庇護術、Lv.5 次級復原術；引導神力（短休恢復）：神聖武器（攻擊檢定 +魅力調整值）、驅散邪惡（驅散 30 呎邪魔與不死）。'
      },
      {
        name: '古賢誓言（Oath of the Ancients）',
        summary: '保留誓言法術：Lv.3 誘捕打擊、Lv.5 月華之光／迷蹤步；引導神力：自然之怒（10 呎幽靈藤蔓束縛）、驅散背信者（驅散 30 呎精類與邪魔）。'
      },
      {
        name: '復仇誓言（Oath of Vengeance）',
        summary: '保留誓言法術：Lv.3 災禍術／獵人印記、Lv.5 人類定身術／迷蹤步；引導神力：仇敵誓約（附贈鎖定目標全攻擊優勢）、放逐仇敵（60 呎恐懼定身）。'
      }
    ]
  },
  {
    id: 'ranger',
    name: '遊俠',
    enName: 'Ranger',
    icon: 'fa-compass',
    accent: 'from-lime-600 to-green-950 border-lime-400/60',
    hitDie: '1d10（每級平均 +6）',
    saves: '力量、敏捷',
    proficiencies: '輕甲、中甲、盾牌；簡易武器、軍用武器',
    spellcasting: '感知施法（Lv.2 起；豁免 DC = 8 + 熟練 + 感知調整值）',
    progression: [
      { level: 1, prof: '+2', features: '遊俠基礎戰術訓練與全武器護甲熟練', slots: '—' },
      { level: 2, prof: '+2', features: '戰鬥風格（箭術／防禦／決鬥／雙武器戰鬥）、施法', slots: '1環×2' },
      { level: 3, prof: '+2', features: '遊俠範型（子職業：獵人／馴獸師）', slots: '1環×3' },
      { level: 4, prof: '+2', features: '屬性值提升／專長', slots: '1環×3' },
      { level: 5, prof: '+3', features: '額外攻擊（攻擊動作 2 次攻擊；馴獸師可替換其中 1 次攻擊指揮夥伴出擊）、解鎖 2 環法術位', slots: '1環×4 · 2環×2' }
    ],
    subclasses: [
      {
        name: '獵人（Hunter）',
        summary: 'Lv.3 獵人之掠（三選一）：巨像殺手（命中受傷生物每回合額外 +1d8 傷）、巨人殺手（5 呎內大型以上敵軍攻擊時反應反擊）、群體破壞者（攻擊後免費追加攻擊相鄰 5 呎另一敵軍）。'
      },
      {
        name: '馴獸師（Beast Master）',
        summary: 'Lv.3 遊俠夥伴：從 8 種 CR ≤ 1/4 野獸（惡狼、豹、野豬、巨獾、巨毒蛇、巨貓頭鷹、血鷹、巨蟹）擇一並肩作戰，HP 為原值或 4×等級較高者，AC／命中／傷害均加入熟練加值。'
      }
    ]
  },
  {
    id: 'rogue',
    name: '盜賊',
    enName: 'Rogue',
    icon: 'fa-mask',
    accent: 'from-sky-600 to-slate-900 border-sky-400/60',
    hitDie: '1d8（每級平均 +5）',
    saves: '敏捷、智力',
    proficiencies: '輕甲；簡易武器、手弩、長劍、細劍、短劍',
    spellcasting: '無（詭術師於 Lv.3 起獲得智力施法）',
    progression: [
      { level: 1, prof: '+2', features: '偷襲（1d6，使用靈巧或遠程武器，具優勢或目標 5 呎內有我方盟友且無劣勢時每回合一次觸發）', slots: '偷襲 1d6' },
      { level: 2, prof: '+2', features: '靈巧動作（附贈動作執行疾走、撤離或躲藏）', slots: '偷襲 1d6' },
      { level: 3, prof: '+2', features: '盜賊範型（子職業：竊賊／詭術師）、偷襲升至 2d6', slots: '偷襲 2d6 · 詭術師 1環×2' },
      { level: 4, prof: '+2', features: '屬性值提升／專長', slots: '偷襲 2d6 · 詭術師 1環×2' },
      { level: 5, prof: '+3', features: '直覺閃避（被可見攻擊者命中時消耗反應使該次傷害減半）、偷襲升至 3d6', slots: '偷襲 3d6 · 詭術師 1環×3' }
    ],
    subclasses: [
      {
        name: '竊賊（Thief）',
        summary: 'Lv.3 快手（以附贈動作使用藥水與戰鬥物件）與飛簷走壁（攀爬無額外消耗、跳躍與機動 +1 格）。'
      },
      {
        name: '詭術師（Arcane Trickster）',
        summary: 'Lv.3 智力施法（保留法師戲法與 1 環法術，限惑控／幻術為主；Lv.3–4 為 1環×2，Lv.5 為 1環×3）與法師之手巧技（附贈隱形干擾賦予優勢）。'
      }
    ]
  },
  {
    id: 'sorcerer',
    name: '術士',
    enName: 'Sorcerer',
    icon: 'fa-dragon',
    accent: 'from-rose-600 to-orange-950 border-rose-400/60',
    hitDie: '1d6（每級平均 +4）',
    saves: '體質、魅力',
    proficiencies: '匕首、飛鏢、投石索、長棍、輕弩',
    spellcasting: '魅力施法（豁免 DC = 8 + 熟練 + 魅力調整值）',
    progression: [
      { level: 1, prof: '+2', features: '施法、術士起源（子職業：龍族血脈／狂野魔法）', slots: '1環×2' },
      { level: 2, prof: '+2', features: '魔力泉源（術法點 = 術士等級，長休恢復；可用附贈動作與法術位雙向轉化）', slots: '1環×3 · 2 術法點' },
      { level: 3, prof: '+2', features: '超魔（從 7 種保留超魔中選 2 項：瞬發、孿生、謹慎、遠程、強效、延時、高階）', slots: '1環×4 · 2環×2 · 3 SP' },
      { level: 4, prof: '+2', features: '屬性值提升／專長', slots: '1環×4 · 2環×3 · 4 SP' },
      { level: 5, prof: '+3', features: '解鎖 3 環法術位，術法點增至 5 點', slots: '1環×4 · 2環×3 · 3環×2 · 5 SP' }
    ],
    subclasses: [
      {
        name: '龍族血脈（Draconic Bloodline）',
        summary: 'Lv.1 龍族先祖（擇一龍類與元素屬性）與龍族強韌（每術士等級最大 HP +1；未穿護甲時基礎 AC = 13 + 敏捷調整值）。'
      },
      {
        name: '狂野魔法（Wild Magic）',
        summary: 'Lv.1 狂野魔法浪湧（施放 1 環以上法術擲 d20 出 1 觸發 d100 全 50 條隨機效應）與混沌之潮（主動獲得一次檢定優勢，浪湧或長休重置）。'
      }
    ]
  },
  {
    id: 'warlock',
    name: '邪術師',
    enName: 'Warlock',
    icon: 'fa-eye',
    accent: 'from-fuchsia-700 to-purple-950 border-fuchsia-400/60',
    hitDie: '1d8（每級平均 +5）',
    saves: '感知、魅力',
    proficiencies: '輕甲；簡易武器（刃契魔契熟練軍用近戰武器）',
    spellcasting: '魅力施法（契約法術位一律自動以最高環階施放，短休或長休全數恢復）',
    progression: [
      { level: 1, prof: '+2', features: '契約魔法、異界宗主（子職業：至高妖精／魔鬼宗主）', slots: '1環×1（短休恢復）' },
      { level: 2, prof: '+2', features: '魔能祈喚（從 9 項純戰鬥祈喚中選 2 項，如苦痛魔爆、斥力魔爆、暗影護甲、邪魔活力等）', slots: '1環×2（短休恢復）' },
      { level: 3, prof: '+2', features: '魔契恩賜（鎖鏈魔契／刃契魔契／魔典魔契）、契約法術位升至 2 環', slots: '2環×2（短休恢復）' },
      { level: 4, prof: '+2', features: '屬性值提升／專長', slots: '2環×2（短休恢復）' },
      { level: 5, prof: '+3', features: '契約法術位升至 3 環、習得第 3 項魔能祈喚（解鎖 Lv.5 前置：飢渴之刃、百面竊賊、迷惑心智、惡兆之印）', slots: '3環×2（短休恢復）' }
    ],
    subclasses: [
      {
        name: '至高妖精（The Archfey）',
        summary: 'Lv.1 精類風采（主要動作使 10 呎範圍內生物過感知豁免，失敗陷入魅惑或恐懼，1 次／短休或長休）。保留擴展法術：妖火、睡眠術、魅影之力、閃現術。'
      },
      {
        name: '魔鬼宗主（The Fiend）',
        summary: 'Lv.1 黑暗之主祝福（將敵對生物 HP 降至 0 時獲得 魅力調整值 + 邪術師等級 點暫時 HP）。保留擴展法術：燃燒之手、目盲／耳聾術、灼熱射線、火球術、臭雲術。'
      }
    ]
  },
  {
    id: 'wizard',
    name: '法師',
    enName: 'Wizard',
    icon: 'fa-hat-wizard',
    accent: 'from-purple-600 to-indigo-950 border-purple-400/60',
    hitDie: '1d6（每級平均 +4）',
    saves: '智力、感知',
    proficiencies: '匕首、飛鏢、投石索、長棍、輕弩',
    spellcasting: '智力施法（豁免 DC = 8 + 熟練 + 智力調整值）',
    progression: [
      { level: 1, prof: '+2', features: '施法、奧術回想（每日 1 次短休恢復總環階 ≤ ceil(法師等級/2) 之已消耗法術位）', slots: '1環×2 · 回想 1 環階' },
      { level: 2, prof: '+2', features: '奧術傳統（四大保留學派：防護／惑控／塑能／死靈）', slots: '1環×3 · 回想 1 環階' },
      { level: 3, prof: '+2', features: '解鎖 2 環法術位', slots: '1環×4 · 2環×2 · 回想 2 環階' },
      { level: 4, prof: '+2', features: '屬性值提升／專長', slots: '1環×4 · 2環×3 · 回想 2 環階' },
      { level: 5, prof: '+3', features: '解鎖 3 環法術位（奧術回想上限增至 3 環階）', slots: '1環×4 · 2環×3 · 3環×2' }
    ],
    subclasses: [
      {
        name: '防護學派（School of Abjuration）',
        summary: 'Lv.2 奧術守衛：施放 1 環以上防護法術時創造魔法結界（最大 HP = 2 × 法師等級 + 智力調整值），受傷優先承受；後續防護法術為結界恢復 2 × 法術環階 HP。'
      },
      {
        name: '惑控學派（School of Enchantment）',
        summary: 'Lv.2 催眠凝視：主要動作使 5 呎內可見生物過感知豁免，失敗陷入魅惑、失能且速度降為 0 至下回合結束（離開 5 呎或受傷害終止）。'
      },
      {
        name: '塑能學派（School of Evocation）',
        summary: 'Lv.2 塑形法術：施放塑能範圍法術時，指定最多 1 + 法術環階 名生物自動通過豁免且完全不受任何傷害。'
      },
      {
        name: '死靈學派（School of Necromancy）',
        summary: 'Lv.2 冷酷收割：每回合限一次，使用 1 環以上法術擊殺非不死／非構裝敵軍時恢復 2 × 環階 HP（死靈學派法術恢復 3 × 環階 HP）。'
      }
    ]
  }
];

let activeClassId = 'barbarian';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
}

function getPreservedSpellGroups(classId) {
  const pool = CLASS_SKILL_POOLS[classId];
  if (!pool) return [];
  const groups = [];
  const cantrips = (pool.cantripIds || []).map(id => SKILLS_DB[id]?.name).filter(Boolean);
  if (cantrips.length) groups.push({ label: `戲法（${cantrips.length}）`, names: cantrips });

  [1, 2, 3].forEach(lvl => {
    const names = (pool.spellIds || [])
      .map(id => SKILLS_DB[id])
      .filter(sk => sk && sk.level === lvl)
      .map(sk => sk.name);
    if (names.length) groups.push({ label: `${lvl} 環法術（${names.length}）`, names });
  });
  return groups;
}

export function renderClassCompendiumModal() {
  const container = document.getElementById('class-compendium-content');
  if (!container) return;

  const current = COMPENDIUM_CLASSES.find(c => c.id === activeClassId) || COMPENDIUM_CLASSES[0];
  const spellGroups = getPreservedSpellGroups(current.id);

  const tabsHtml = COMPENDIUM_CLASSES.map(cls => {
    const isActive = cls.id === current.id;
    return `
      <button type="button" data-compendium-class="${cls.id}" class="px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition whitespace-nowrap ${
        isActive
          ? 'bg-indigo-500/25 border-indigo-400 text-white shadow ring-1 ring-indigo-400/60'
          : 'bg-slate-900/90 border-slate-700/80 text-slate-300 hover:bg-slate-800 hover:text-white'
      }">
        <i class="fa-solid ${cls.icon} ${isActive ? 'text-amber-300' : 'text-slate-400'}"></i>
        <span>${cls.name}</span>
      </button>
    `;
  }).join('');

  const progressionRowsHtml = current.progression.map(row => `
    <tr class="border-t border-slate-800/90 hover:bg-slate-900/60 transition">
      <td class="px-3 py-2.5 font-black text-amber-300 whitespace-nowrap">Lv.${row.level}</td>
      <td class="px-3 py-2.5 font-bold text-emerald-300 whitespace-nowrap">${row.prof}</td>
      <td class="px-3 py-2.5 text-slate-200 leading-relaxed">${escapeHtml(row.features)}</td>
      <td class="px-3 py-2.5 text-indigo-200 font-bold whitespace-nowrap">${escapeHtml(row.slots)}</td>
    </tr>
  `).join('');

  const subclassesHtml = current.subclasses.map(sub => `
    <div class="rounded-xl border border-purple-500/30 bg-purple-950/15 p-3">
      <div class="text-xs font-black text-purple-200">${escapeHtml(sub.name)}</div>
      <p class="text-[11px] text-slate-300 mt-1 leading-relaxed">${escapeHtml(sub.summary)}</p>
    </div>
  `).join('');

  const spellPoolHtml = spellGroups.length > 0
    ? `
      <section class="rounded-2xl border border-slate-800 bg-slate-950/75 p-4 space-y-2.5">
        <div class="flex items-center justify-between">
          <h4 class="text-xs font-black text-sky-300"><i class="fa-solid fa-sparkles mr-1.5"></i>本作保留法術池（嚴格對齊 07_roster_decisions.md）</h4>
          <span class="text-[10px] text-slate-500">已剔除非戰鬥敘事／儀式法術</span>
        </div>
        <div class="space-y-2">
          ${spellGroups.map(g => `
            <div class="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
              <div class="text-[11px] font-bold text-amber-300 mb-1">${escapeHtml(g.label)}</div>
              <div class="flex flex-wrap gap-1">
                ${g.names.map(name => `<span class="px-2 py-0.5 rounded-md bg-slate-950 border border-slate-700/80 text-[10px] text-slate-200">${escapeHtml(name)}</span>`).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `
    : '';

  container.innerHTML = `
    <div class="flex flex-wrap gap-1.5" role="tablist" aria-label="十二大職業切換">
      ${tabsHtml}
    </div>

    <div class="rounded-2xl border border-slate-700/80 bg-slate-950/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <div class="w-12 h-12 rounded-2xl bg-gradient-to-br ${current.accent} border flex items-center justify-center text-white text-xl shadow-lg shrink-0">
          <i class="fa-solid ${current.icon}"></i>
        </div>
        <div>
          <h3 class="text-lg sm:text-xl font-black text-white">${current.name} <span class="text-sm font-semibold text-slate-400">${current.enName}</span></h3>
          <div class="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-300 mt-1">
            <span><b class="text-amber-300">生命骰：</b>${escapeHtml(current.hitDie)}</span>
            <span><b class="text-emerald-300">豁免熟練：</b>${escapeHtml(current.saves)}</span>
          </div>
        </div>
      </div>
      <div class="text-[11px] text-slate-400 sm:text-right space-y-0.5 max-w-md">
        <div><b class="text-slate-200">護甲與武器：</b>${escapeHtml(current.proficiencies)}</div>
        <div><b class="text-indigo-300">施法規則：</b>${escapeHtml(current.spellcasting)}</div>
      </div>
    </div>

    <section class="rounded-2xl border border-slate-800 bg-slate-950/75 overflow-hidden">
      <div class="px-4 py-2.5 border-b border-slate-800 bg-slate-900/70 flex items-center justify-between">
        <h4 class="text-xs font-black text-amber-300"><i class="fa-solid fa-stairs mr-1.5"></i>Lv.1 – Lv.5 等級成長表</h4>
        <span class="text-[10px] text-slate-400">遠征初始 Lv.3 · 第 1 幕通關升 Lv.4 · 第 2 幕通關升 Lv.5</span>
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-900/90 text-[11px] text-slate-400">
            <tr>
              <th class="px-3 py-2">等級</th>
              <th class="px-3 py-2">熟練加值</th>
              <th class="px-3 py-2">解鎖職業能力</th>
              <th class="px-3 py-2">資源／法術位變化</th>
            </tr>
          </thead>
          <tbody>
            ${progressionRowsHtml}
          </tbody>
        </table>
      </div>
    </section>

    <section class="space-y-2">
      <h4 class="text-xs font-black text-purple-300"><i class="fa-solid fa-code-branch mr-1.5"></i>本作保留子職業分支（共 ${current.subclasses.length} 個 · 已剔除非戰鬥或移除分支）</h4>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        ${subclassesHtml}
      </div>
    </section>

    ${spellPoolHtml}
  `;

  container.querySelectorAll('[data-compendium-class]').forEach(btn => {
    btn.addEventListener('click', () => {
      playSfx('click');
      activeClassId = btn.dataset.compendiumClass;
      renderClassCompendiumModal();
    });
  });
}

export function toggleClassCompendiumModal(show, initialClassId = null) {
  playSfx('click');
  const modal = document.getElementById('class-compendium-modal');
  if (!modal) return;
  if (show) {
    if (initialClassId && COMPENDIUM_CLASSES.some(c => c.id === initialClassId)) {
      activeClassId = initialClassId;
    }
    renderClassCompendiumModal();
    modal.classList.remove('hidden');
  } else {
    modal.classList.add('hidden');
  }
}

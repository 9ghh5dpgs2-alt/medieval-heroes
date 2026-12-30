/**
 * 五階段「無名小卒 → 統一大陸稱帝」史詩劇本與動態中世紀事件庫
 */

export const CAMPAIGN_STAGES = [
  { stage: 1, title: '第一幕：泥濘求生', goal: '剿滅邊境盜匪、擴編至 15 名以上士兵，累積名望達 60。' },
  { stage: 2, title: '第二幕：血旗傭兵', goal: '累積名望達 160 或等級達 Lv 6，選擇投效王國或自立佔城。' },
  { stage: 3, title: '第三幕：封臣或割據', goal: '攻佔你的第一座城池，建立根據地並壯大軍團。' },
  { stage: 4, title: '第四幕：權謀與征伐', goal: '招降名將、連橫破敵，攻佔至少 8 座城池稱霸半壁江山。' },
  { stage: 5, title: '第五幕：統一瓦羅利亞', goal: '攻克全部 15 座城池，終結五國亂世，登基稱帝！' },
];

export const STORY_EVENTS = [
  {
    id: 'evt_stage1_intro',
    stage: 1,
    once: true,
    portrait: 'companion',
    title: '第一幕：泥濘中的五條爛命',
    condition: (s) => s.day >= 2 && !s.flags.evt_stage1_intro,
    text: '寒風捲過紅崖要塞外的荒村。五大王國連年混戰，賦稅壓得百姓喘不過氣。\n\n你身旁只站著五個手持木叉與鏽刀的邊境民兵，口袋裡叮噹作響的銅幣勉強夠買三天黑麵包。此時，酒館裡滿臉刀疤的老兵鮑里斯走上前，指著北面冒煙的村莊低聲道：\n「紅巾盜匪又來搶糧了，村長懸賞 180 金幣。無名小子，這是我們掙出第一桶血錢的機會——你打算怎麼做？」',
    choices: [
      {
        label: '「正合我意！帶上人馬，今夜就去剿匪！」',
        hint: '名望 +20，獲得 80 金幣軍資，立即刷出一支弱小盜匪供你練兵',
        effect: (s) => {
          s.renown += 20;
          s.gold += 80;
          return '你振臂一呼，五名民兵眼中燃起鬥志！快點擊地圖上的【紅巾盜匪】展開第一場實戰吧。';
        },
      },
      {
        label: '「先收攏逃難流民，把人馬擴充起來再戰。」',
        hint: '主角立即補充民兵至帶兵上限，名望 +10',
        effect: (s) => {
          s.renown += 10;
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) hero.troops = hero.maxTroops;
          return '你以誠意打動了荒村流民，隊伍迅速補滿編制，士氣大振！';
        },
      },
    ],
  },
  {
    id: 'evt_stage2_mercenary',
    stage: 2,
    once: true,
    portrait: 'lion',
    title: '第二幕：血旗傭兵的聘書',
    condition: (s) => s.renown >= 60 && !s.flags.evt_stage2_mercenary,
    text: '你接連擊潰邊境盜匪的事蹟傳遍了酒館與市集，人們開始稱呼你的隊伍為「無名鐵旗軍」。\n\n這天傍晚，一名身披鐵獅王國徽章的信使策馬而來，遞上一封火漆密函：\n「理查德三世陛下聽聞閣下驍勇，願以 450 金幣聘請閣下擔任王國傭兵團，協助牽制西境的銀鷹帝國；但酒館的同行也提醒你，替國王賣命往往淪為炮灰，不如保持自由身左右逢源。」',
    choices: [
      {
        label: '接受鐵獅王國傭兵合約（成為鐵獅盟友）',
        hint: '獲得 450 金幣，與鐵獅王國結盟，名望 +35',
        effect: (s) => {
          s.gold += 450;
          s.renown += 35;
          s.alliedFactionId = 'iron_lion';
          s.stage = Math.max(s.stage, 2);
          return '你接過金袋與傭兵契約，正式成為鐵獅王國的客卿傭兵！與此同時，你的名聲已響徹中部平原。';
        },
      },
      {
        label: '婉拒聘書，維持獨立自由傭兵團',
        hint: '獲得 220 金幣民間募捐，名望 +55，全軍獲得 120 經驗',
        effect: (s) => {
          s.gold += 220;
          s.renown += 55;
          s.stage = Math.max(s.stage, 2);
          s.generals.filter((g) => g.factionId === 'player').forEach((g) => { g.xp += 120; });
          return '「我只為自己與弟兄而戰！」你的傲骨贏得江湖敬重，四方好漢紛紛慕名而來。';
        },
      },
    ],
  },
  {
    id: 'evt_stage3_crossroads',
    stage: 3,
    once: true,
    portrait: 'eagle',
    title: '第三幕：封臣還是自立為王？',
    condition: (s) => (s.renown >= 160 || (s.generals.find((g) => g.isProtagonist)?.level >= 6)) && !s.flags.evt_stage3_crossroads,
    text: '連年大戰讓五大王國疲憊不堪。西境銀鷹帝國的邊城【古橋鎮】守軍久未領餉，城防空虛；而其他王國的領主們也在拉攏你這支迅速崛起的勁旅。\n\n你的副官在營帳中鋪開瓦羅利亞地圖，神色凝重：\n「老大，我們不再是當初的五個泥腿子了。現在擺在面前的有兩條路：向強國稱臣換取後勤支援，或者趁亂直接攻下一座城池，自立為王！」',
    choices: [
      {
        label: '「王侯將相寧有種乎！我們自己打下一座城，自立為王！」',
        hint: '名望 +90，金幣 +500，解鎖全軍攻城士氣加成（古橋鎮或任意弱城皆可攻打）',
        effect: (s) => {
          s.renown += 90;
          s.gold += 500;
          s.alliedFactionId = null;
          s.stage = Math.max(s.stage, 3);
          return '你拔劍斬斷木桌，立下自立誓言！進軍地圖上守備較弱的城池（如古橋鎮或紅崖要塞），奪下屬於你的第一塊封地吧！';
        },
      },
      {
        label: '「先借勢壯大：向鐵獅王國暫時稱臣，領取大量軍資與精兵！」',
        hint: '獲得 900 金幣，主角兵力補滿並獲得 200 經驗，日後隨時可起兵反叛',
        effect: (s) => {
          s.gold += 900;
          s.renown += 45;
          s.alliedFactionId = 'iron_lion';
          s.stage = Math.max(s.stage, 3);
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) {
            hero.troops = hero.maxTroops;
            hero.xp += 200;
          }
          return '你暫時低頭換取了豐厚軍資與喘息空間——但誰都知道，這把出鞘的利刃終將反噬舊秩序。';
        },
      },
    ],
  },
  {
    id: 'evt_stage4_intrigue',
    stage: 4,
    once: true,
    portrait: 'sultan',
    title: '第四幕：諸王合縱與密使來訪',
    condition: (s) => s.cities.filter((c) => c.factionId === 'player').length >= 4 && !s.flags.evt_stage4_intrigue,
    text: '你的鐵旗已插上大陸多座重鎮，昔日高高在上的五大國王終於感到了恐懼！\n\n砂海蘇丹國與翡翠弓林公國秘密遣使前來：一方面警告你停止擴張，另一方面又暗中試探是否願瓜分其餘王國。同時，軍營中傳來消息——許多敵國守將對各自昏庸的君主心懷不滿。',
    choices: [
      {
        label: '重金賄賂敵國邊將，瓦解其軍心',
        hint: '消耗 400 金幣（若不足則免費改以威望震懾），名望 +100，所有敵將忠誠度下降 15（更易勸降！）',
        effect: (s) => {
          if (s.gold >= 400) s.gold -= 400;
          s.renown += 100;
          s.stage = Math.max(s.stage, 4);
          s.generals.filter((g) => g.factionId !== 'player' && !g.isMonarch).forEach((g) => {
            g.loyalty = Math.max(25, g.loyalty - 15);
          });
          return '你的金銀與賢名動搖了各國軍心！今後在戰場俘虜敵將時，勸降成功率大幅提升。';
        },
      },
      {
        label: '當眾焚毀密函，向五國宣示「唯戰而已」！',
        hint: '全體我方武將立即獲得 350 經驗，名望 +140，獲得 600 戰爭籌款',
        effect: (s) => {
          s.renown += 140;
          s.gold += 600;
          s.stage = Math.max(s.stage, 4);
          s.generals.filter((g) => g.factionId === 'player').forEach((g) => { g.xp += 350; });
          return '熊熊火光照亮全軍面龐！「無名小卒已成大陸霸主之姿」的消息震動五國朝野！';
        },
      },
    ],
  },
  {
    id: 'evt_stage5_final',
    stage: 5,
    once: true,
    portrait: 'wolf',
    title: '第五幕：瓦羅利亞的最後黎明',
    condition: (s) => s.cities.filter((c) => c.factionId === 'player').length >= 10 && !s.flags.evt_stage5_final,
    text: '三分之二的瓦羅利亞大陸已歸於你的旗幟之下！殘存的舊王國退守最後幾座孤城，做著垂死掙扎。\n\n全軍上下高呼你的名號，工匠連夜趕製出象徵統一的黃金皇冠。只要攻下最後的敵城，你將從一介無名小卒，化身為史書上永垂不朽的瓦羅利亞皇帝！',
    choices: [
      {
        label: '頒布《大赦與封賞詔書》，全軍總動員！',
        hint: '名望 +200，獲得 1200 金幣，我方全部城池預備兵 +150',
        effect: (s) => {
          s.renown += 200;
          s.gold += 1200;
          s.stage = 5;
          s.cities.filter((c) => c.factionId === 'player').forEach((c) => {
            c.manpower += 150;
          });
          return '各地青壯踴躍投軍，糧草源源不絕！發起最後總攻，一統天下！';
        },
      },
    ],
  },
];

/**
 * Repeatable dynamic medieval world events (triggered periodically on the overworld)
 */
export const RANDOM_EVENTS = [
  {
    id: 'rnd_refugees',
    portrait: 'companion',
    title: '荒野流民投奔',
    text: '一隊因戰火失去家園的流民在行軍途中攔住你的去路，請求跟隨你的旗幟求一條活路。',
    choices: [
      {
        label: '開倉放糧收編他們',
        hint: '花費 60 金幣，主角軍團補充兵力（最高補滿），名望 +15',
        effect: (s) => {
          const cost = Math.min(s.gold, 60);
          s.gold -= cost;
          s.renown += 15;
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) hero.troops = Math.min(hero.maxTroops, hero.troops + 15);
          return '流民感激涕零，青壯拿起武器加入了你的隊伍！';
        },
      },
      {
        label: '贈予少量路費讓他們自行安家',
        hint: '名望 +8',
        effect: (s) => {
          s.renown += 8;
          return '百姓感念你的仁義，你的名聲在周邊流傳開來。';
        },
      },
    ],
  },
  {
    id: 'rnd_weaponsmith',
    portrait: 'eagle',
    title: '流浪鍛造大師',
    text: '一位從銀鷹帝國逃出的老鍛造師在營地外求見，願以低價為你的武將重新鍛造兵器與鎧甲。',
    choices: [
      {
        label: '重金聘請鍛造（150 金幣）',
        hint: '若金幣足夠：主角武力 +3、統御 +2',
        effect: (s) => {
          if (s.gold < 150) return '金幣不足，老鍛造師遺憾離去。';
          s.gold -= 150;
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) {
            hero.might += 3;
            hero.leadership += 2;
          }
          return '寒光凜冽的新戰刃出爐！你的武力與統御獲得永久提升。';
        },
      },
      {
        label: '婉言謝絕',
        hint: '無損耗',
        effect: () => '你禮貌謝絕了鍛造師的好意，保存軍費以備不時之需。',
      },
    ],
  },
  {
    id: 'rnd_caravan',
    portrait: 'sultan',
    title: '遇劫的砂海商隊',
    text: '你在官道旁撞見一支遭盜匪圍攻的砂海商隊，商隊首領高聲呼救並承諾重謝。',
    choices: [
      {
        label: '立刻驅散盜匪護送商隊',
        hint: '獲得 220 金幣謝禮，名望 +22',
        effect: (s) => {
          s.gold += 220;
          s.renown += 22;
          return '盜匪見你旗幟望風而逃，商隊首領慷慨奉上 220 金幣謝禮！';
        },
      },
      {
        label: '趁火打劫徵收「過路軍稅」',
        hint: '獲得 340 金幣，但名望 -20',
        effect: (s) => {
          s.gold += 340;
          s.renown = Math.max(0, s.renown - 20);
          return '你強行收繳了大片貨物換成軍餉，雖飽了荷包，卻令商旅側目。';
        },
      },
    ],
  },
  {
    id: 'rnd_tactician',
    portrait: 'ranger',
    title: '古戰場兵書殘卷',
    text: '斥候在一座廢棄的古帝國哨塔中翻出一卷記載「方陣與連弩破騎」的羊皮兵書。',
    choices: [
      {
        label: '全軍連夜研讀演練',
        hint: '主角智力 +3，全體我方武將獲得 140 經驗',
        effect: (s) => {
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) hero.intellect += 3;
          s.generals.filter((g) => g.factionId === 'player').forEach((g) => { g.xp += 140; });
          return '將士們大受啟發，全軍戰術素養與經驗值顯著提升！';
        },
      },
    ],
  },
];

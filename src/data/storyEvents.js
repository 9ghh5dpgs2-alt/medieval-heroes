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
  {
    id: 'rnd_tournament',
    portrait: 'lion',
    title: '騎士比武大會',
    text: '獅心城外搭建起彩旗飄揚的比武場，來自鐵獅王國與各國的騎士齊聚一堂進行馬上槍術與步戰較量，看台與酒館更開出高額賭盤。',
    choices: [
      {
        label: '親自披甲上陣，角逐比武冠軍',
        hint: '花費 80 金幣置辦比武長槍（不足則持木槍應戰）：金幣足夠時贏得 240 金幣賞金、主角武力 +3、名望 +35；否則武力 +1、名望 +15',
        effect: (s) => {
          const hero = s.generals.find((g) => g.isProtagonist);
          if (s.gold >= 80) {
            s.gold = s.gold - 80 + 240;
            s.renown += 35;
            if (hero) hero.might += 3;
            return '你在決賽中挑落數名王國騎士，奪得比武桂冠！全場高呼你的名號，賞金與威名雙收。';
          }
          s.renown += 15;
          if (hero) hero.might += 1;
          return '囊中羞澀的你僅以木槍應戰，雖止步四強，仍以悍勇身手贏得觀眾喝采。';
        },
      },
      {
        label: '派麾下眾將輪番下場切磋磨練',
        hint: '全體我方武將獲得 180 經驗，名望 +20',
        effect: (s) => {
          s.renown += 20;
          s.generals.filter((g) => g.factionId === 'player').forEach((g) => { g.xp += 180; });
          return '麾下將領與各國好手過招後獲益匪淺，全軍實戰經驗大幅精進！';
        },
      },
      {
        label: '在貴族賭盤中押注熱門騎士',
        hint: '花費 100 金幣下注（若不足則僅作壁上觀）：勝率六成贏得 260 金幣，否則血本無歸',
        effect: (s) => {
          if (s.gold < 100) return '你摸了摸乾癟的錢袋，決定老實觀賽，未參與豪賭。';
          s.gold -= 100;
          if (Math.random() < 0.6) {
            s.gold += 260;
            return '你慧眼識人，押中的白銀騎士連戰連捷，為軍庫賺回 260 金幣！';
          }
          return '賽場爆出冷門，你押注的騎士首輪便落馬敗北，百枚金幣打了水漂。';
        },
      },
    ],
  },
  {
    id: 'rnd_exiled_prince',
    portrait: 'eagle',
    title: '流亡王子密約',
    text: '一名自稱銀鷹帝國前朝旁支的流亡王子趁夜潛入營帳。他願獻出家傳秘藏軍資與邊防情報換取庇護，但收留王室流亡者難免招來諸國猜忌。',
    choices: [
      {
        label: '收留王子並簽訂復國密約',
        hint: '獲得 300 金幣軍資、主角智力 +2，所有非君主敵將忠誠度 -5，但名望 -10',
        effect: (s) => {
          s.gold += 300;
          s.renown = Math.max(0, s.renown - 10);
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) hero.intellect += 2;
          s.generals.filter((g) => g.factionId !== 'player' && !g.isMonarch).forEach((g) => {
            g.loyalty = Math.max(25, g.loyalty - 5);
          });
          return '你收下密藏金幣並借王子之名散播密信，雖遭各國宮廷非議，卻動搖了不少敵將的軍心。';
        },
      },
      {
        label: '贈予盤纏，助其隱姓埋名遠走',
        hint: '花費 80 金幣（不足則僅贈乾糧），名望 +30，主角統御 +2',
        effect: (s) => {
          const cost = Math.min(s.gold, 80);
          s.gold -= cost;
          s.renown += 30;
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) hero.leadership += 2;
          return '你不趁人之危也不捲入宮廷泥淖，這份氣度贏得軍中將士與民間一致敬重。';
        },
      },
      {
        label: '婉拒密約，派斥候禮送出營',
        hint: '名望 +12，全體我方武將獲得 80 經驗',
        effect: (s) => {
          s.renown += 12;
          s.generals.filter((g) => g.factionId === 'player').forEach((g) => { g.xp += 80; });
          return '你謹慎避開了王室權謀漩渦，並藉此讓部下見識了亂世政治的險惡。';
        },
      },
    ],
  },
  {
    id: 'rnd_border_plague',
    portrait: 'ranger',
    title: '邊境瘟疫隔離',
    text: '連年戰火與荒年使邊境村鎮爆發熱病，逃離疫區的商旅與難民不斷湧向你軍營附近。隨軍醫官神色凝重，警告若不處置恐會波及士卒。',
    choices: [
      {
        label: '重金採購翡翠草藥，設營隔離救治',
        hint: '花費 140 金幣（不足則傾囊相助），名望 +40，主角智力 +2、統御 +1',
        effect: (s) => {
          const cost = Math.min(s.gold, 140);
          s.gold -= cost;
          s.renown += 40;
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) {
            hero.intellect += 2;
            hero.leadership += 1;
          }
          return '你果斷劃設隔離區並熬煮草藥救治軍民，疫情迅速受控，百姓紛紛傳頌你的仁德。';
        },
      },
      {
        label: '下令緊閉營門，連夜拔營遠離疫區',
        hint: '無金幣損耗，全體我方武將獲得 90 經驗，但名望 -15',
        effect: (s) => {
          s.renown = Math.max(0, s.renown - 15);
          s.generals.filter((g) => g.factionId === 'player').forEach((g) => { g.xp += 90; });
          return '全軍迅速撤離避開了瘟疫，雖保住了實力，但見死不救之舉令周邊鄉民頗有怨言。';
        },
      },
      {
        label: '配發烈酒與蒜草防疫，維持正常行軍',
        hint: '花費 60 金幣（不足則有 4 名士卒染病掉隊），名望 +15，主角統御 +1',
        effect: (s) => {
          const hero = s.generals.find((g) => g.isProtagonist);
          if (s.gold >= 60) {
            s.gold -= 60;
            s.renown += 15;
            if (hero) hero.leadership += 1;
            return '軍醫的簡易防疫法奏效，隊伍安然穿過疫區並維持了高昂士氣。';
          }
          s.renown += 10;
          if (hero) hero.troops = Math.max(1, hero.troops - 4);
          return '因缺乏藥資，仍有數名士卒染病掉隊，所幸其餘將士最終挺過了這場劫難。';
        },
      },
    ],
  },
  {
    id: 'rnd_mercenary_pay',
    portrait: 'wolf',
    title: '傭兵團軍餉風波',
    text: '營地篝火旁，幾名曾效力北境霜狼的資深傭兵酒後鼓噪，抱怨近日行軍苦寒、賞銀微薄，周圍新兵也跟著騷動起來，軍心眼看就要動搖。',
    choices: [
      {
        label: '當場加發賞銀並開桶犒賞全軍',
        hint: '花費 160 金幣（不足則改發口糧）：金幣足夠時主角補兵 +12、全軍武將經驗 +140、名望 +20；否則名望 +8',
        effect: (s) => {
          const hero = s.generals.find((g) => g.isProtagonist);
          if (s.gold >= 160) {
            s.gold -= 160;
            s.renown += 20;
            if (hero) hero.troops = Math.min(hero.maxTroops, hero.troops + 12);
            s.generals.filter((g) => g.factionId === 'player').forEach((g) => { g.xp += 140; });
            return '沉甸甸的銀幣與烈酒立刻平息了怨氣，連附近遊蕩的傭兵也慕名投效你的旗下！';
          }
          s.renown += 8;
          return '你將僅餘的乾糧與麥酒分給弟兄並坦誠軍庫艱難，眾人念及情義暫時壓下了不滿。';
        },
      },
      {
        label: '拔劍與鬧事頭目單挑，以武力整肅軍紀',
        hint: '主角武力 +2、統御 +2，名望 +15，但有 5 名不滿士卒逃散（至少保留 1 名）',
        effect: (s) => {
          s.renown += 15;
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) {
            hero.might += 2;
            hero.leadership += 2;
            hero.troops = Math.max(1, hero.troops - 5);
          }
          return '你三合之內制伏鬧事的北境老兵，全營鴉雀無聲；雖有幾名逃兵趁夜離隊，軍紀卻從此森嚴。';
        },
      },
      {
        label: '召開軍議，許諾下戰優先分潤戰利品',
        hint: '無金幣消耗，名望 +10，全體我方武將獲得 90 經驗',
        effect: (s) => {
          s.renown += 10;
          s.generals.filter((g) => g.factionId === 'player').forEach((g) => { g.xp += 90; });
          return '你以未來戰功安撫了老兵，眾人摩拳擦掌，只盼早日上陣殺敵立功。';
        },
      },
    ],
  },
  {
    id: 'rnd_black_market',
    portrait: 'bandit',
    title: '地下軍械黑市',
    text: '夜霧籠罩營外林地，一名身披黑斗篷的走私販子悄悄求見。他低聲兜售一批從古戰場與王室庫房流出的精鋼兵器、連弩機括與亡命老兵名冊。',
    choices: [
      {
        label: '重金買下整批走私精良軍械',
        hint: '花費 200 金幣：主角武力 +3、智力 +1，全體我方武將獲得 120 經驗',
        effect: (s) => {
          if (s.gold < 200) return '金幣不足，走私販子冷笑一聲，拉著貨車消失在夜色之中。';
          s.gold -= 200;
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) {
            hero.might += 3;
            hero.intellect += 1;
          }
          s.generals.filter((g) => g.factionId === 'player').forEach((g) => { g.xp += 120; });
          return '這批精鋼戰刃與破甲箭簇品質絕佳，全軍裝備與戰力悄然提升一個檔次！';
        },
      },
      {
        label: '透過黑市渠道招募亡命逃兵',
        hint: '花費 100 金幣：主角補充兵力 +18（不超過上限），但名望 -12',
        effect: (s) => {
          if (s.gold < 100) return '你拿不出百枚金幣的介紹費，黑市掮客只得作罷離去。';
          s.gold -= 100;
          s.renown = Math.max(0, s.renown - 12);
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) hero.troops = Math.min(hero.maxTroops, hero.troops + 18);
          return '一批身經百戰的亡命徒連夜入營，雖令你的名聲略有受損，但兵力迅速壯大。';
        },
      },
      {
        label: '當場查抄違禁軍火並驅逐走私販',
        hint: '充公獲得 120 金幣軍費，名望 +28',
        effect: (s) => {
          s.gold += 120;
          s.renown += 28;
          return '你下令沒收黑市贓物充作軍費，嚴明法紀的作風贏得各地商旅與領民讚許。';
        },
      },
    ],
  },
  {
    id: 'rnd_noble_marriage',
    portrait: 'sultan',
    title: '領主聯姻提親',
    text: '隨著無名鐵旗軍威震四方，一位坐擁肥沃莊園的邊境貴族遣使攜重禮前來提親，願以聯姻結盟，並奉上豐厚嫁妝與領地壯丁以換取你的武力庇護。',
    choices: [
      {
        label: '應允政治聯姻，結為世家盟友',
        hint: '獲得 320 金幣嫁妝、名望 +30、主角統御 +2；若已擁有城池，我方各城預備兵 +40',
        effect: (s) => {
          s.gold += 320;
          s.renown += 30;
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) hero.leadership += 2;
          const ownedCities = s.cities.filter((c) => c.factionId === 'player');
          ownedCities.forEach((c) => { c.manpower += 40; });
          return ownedCities.length > 0
            ? '盛大婚宴轟動四方！豐厚嫁妝入庫，貴族世家更遣壯丁充實了你各座城池的兵源。'
            : '盛大婚宴轟動四方！你收下豐厚嫁妝並贏得地方貴族支持，聲勢更上一層樓。';
        },
      },
      {
        label: '婉拒婚約，改簽平等商貿與防務協定',
        hint: '獲得 180 金幣商稅分紅，主角智力 +2，名望 +18',
        effect: (s) => {
          s.gold += 180;
          s.renown += 18;
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) hero.intellect += 2;
          return '你不願受家族聯姻束縛，以務實的防務協定換得穩定財源，貴族使者對你的謀略深表敬佩。';
        },
      },
      {
        label: '堅守寒門本色，將禮金轉贈邊境孤寡',
        hint: '名望 +45，主角補充兵力 +10（不超過上限），全體我方武將獲得 100 經驗',
        effect: (s) => {
          s.renown += 45;
          const hero = s.generals.find((g) => g.isProtagonist);
          if (hero) hero.troops = Math.min(hero.maxTroops, hero.troops + 10);
          s.generals.filter((g) => g.factionId === 'player').forEach((g) => { g.xp += 100; });
          return '「我自泥濘起兵，豈能忘卻百姓！」你的義舉傳遍鄉野，無數青壯爭相投軍效命。';
        },
      },
    ],
  },
];


/**
 * РЕВОЛЮЦИЯ — Game Data v2
 * Provinces, Events, NPC data all in one JS file (no JSON fetch needed for file:// protocol)
 * Rectangular grid map: 26 square provinces — perfect axis-aligned rectangles, seamless coverage.
 * GRID LAYOUT:
 *   Row 1 (y  0–130): 6 cols at x=[0,133,267,400,533,667,800]  — w≈133px each
 *   Row 2 (y130–260): 6 cols at x=[0,133,267,400,533,667,800]  — w≈133px each
 *   Row 3 (y260–390): 8 cols at x=[0,100,200,300,400,500,600,700,800] — w=100px each
 *   Row 4 (y390–520): 6 cols at x=[0,133,267,400,533,667,800]  — w≈133px each
 * SVG viewBox: 800×520.  All provinces: points="x1,y1 x2,y1 x2,y2 x1,y2".
 * Each province has resources: { oil, coal, iron, grain, manpower }
 * Cities are placed within the province rectangle bounds.
 */

const DATA = {

  /* ===========================================================
     FACTIONS
     =========================================================== */
  factions: {
    revolution: {
      id: 'revolution',
      name: 'Народная Федерация Валдории',
      shortName: 'НФВ',
      color: '#c0392b',
      flagBg: '#8b0000',
      flagStripes: ['#c0392b','#8b0000','#c0392b'],
      flagSymbol: '★',
      flagDesc: 'Красное знамя с золотой звездой — символ народной воли, пролитой крови борцов и надежды на свободу.',
      leader: 'Командарм Анна Волкова',
      leaderEmoji: '👩',
      ideology: 'Революционный народный социализм',
      founded: '1917',
      description: 'Народная Федерация Валдории — вооружённое революционное движение, выросшее из стихийных рабочих восстаний в Краснове. Объединяет крестьянские бригады, заводских рабочих, студентов и прогрессивную интеллигенцию. Движение выступает за ликвидацию авторитарного режима, национализацию промышленности и создание народных советов.',
      nationalSpirits: [
        { name: 'Огонь Народного Гнева', icon: '🔥', desc: '+10% к Поддержке в аграрных регионах. Крестьяне массово примыкают к движению.' },
        { name: 'Красные Добровольцы', icon: '✊', desc: '+5% к пополнению армии при высокой Поддержке.' },
        { name: 'Подпольная Сеть', icon: '🕵', desc: 'Снижает потери от правительственных репрессий. Разведка активна.' }
      ]
    },
    government: {
      id: 'government',
      name: 'Валдорийская Имперская Коалиция',
      shortName: 'ВИК',
      color: '#1a4a8a',
      flagBg: '#0d2a5a',
      flagStripes: ['#1a4a8a','#0d2a5a','#1a4a8a'],
      flagSymbol: '⚜',
      flagDesc: 'Синий флаг с золотым гербом — символ государства, порядка и традиций, которые режим клянётся защищать любой ценой.',
      leader: 'Маршал Рейнхард Кессель',
      leaderEmoji: '🪖',
      ideology: 'Авторитарный национализм',
      founded: '1891',
      description: 'Валдорийская Имперская Коалиция — правящий режим, контролирующий государственный аппарат, армию и крупную промышленность с 1891 года. Опирается на военных, землевладельцев и иностранные займы. Объявляет революцию "заговором внешних врагов" и использует карательные меры, пропаганду и иностранную военную помощь для подавления выступлений.',
      nationalSpirits: [
        { name: 'Регулярная Армия', icon: '⚔️', desc: '+15% к силе гарнизонов в фортифицированных провинциях.' },
        { name: 'Иностранные Займы', icon: '💰', desc: 'Режим получает финансирование от союзных держав. Промышленность стабильна.' },
        { name: 'Тайная Полиция', icon: '🔒', desc: 'Подавляет забастовки и пропаганду революции в контролируемых районах.' }
      ]
    }
  },

  /* ===========================================================
     PROVINCES — Fictional country of Valdoria
     SVG viewBox: 800×520  |  26 perfectly rectangular provinces
     All borders are exact horizontal/vertical lines — zero gaps, zero overlaps.

     Col x-stops (rows 1, 2, 4):  0, 133, 267, 400, 533, 667, 800
     Col x-stops (row 3):          0, 100, 200, 300, 400, 500, 600, 700, 800
     Row y-stops:                  0, 130, 260, 390, 520

     Province points format:  "x1,y1  x2,y1  x2,y2  x1,y2"  (CW from top-left)
     =========================================================== */
  provinces: [
    /* =====================================================================
       ROW 1 — NORTH  (y=0 → y=130), 6 provinces, col width ≈133px
       ===================================================================== */
    {
      id: 'byelov',
      name: 'Бьелов',
      type: 'border', typeLabel: 'ГРАНИЦА', emoji: '🏔',
      points: '0,0 133,0 133,130 0,130',
      cx: 67, cy: 65,
      population: 200, factories: 2, food: 5, fortification: 7, strategic: 6,
      control: 72, garrison: 120,
      resources: { iron: 4, coal: 3, food: 1, goods: 0 },
      buildings: [
        { id: 'ws_byelov_1', type: 'workshop', mode: 'goods', progress: 12, maxProgress: 12, side: 'revolution' }
      ],
      desc: 'Северо-западная пограничная провинция. Тяжёлые укрепления, горный рельеф.',
      cities: [
        { id: 'byelov_fort', name: 'Форт Бьел', x: 67, y: 100, population: 30, type: 'fortress', typeLabel: 'ФОРТ', desc: 'Главная военная крепость провинции.' }
      ]
    },
    {
      id: 'nordmark',
      name: 'Нордмарк',
      type: 'industrial', typeLabel: 'ИНДУСТРИЯ', emoji: '🏭',
      points: '133,0 267,0 267,130 133,130',
      cx: 200, cy: 65,
      population: 380, factories: 4, food: 3, fortification: 4, strategic: 6,
      control: 38, garrison: 100,
      resources: { iron: 3, coal: 5, food: 2, goods: 0 },
      buildings: [],
      desc: 'Западная часть промышленного севера. Старые заводы и ж/д узел.',
      cities: [
        { id: 'nordburg', name: 'Нордбург', x: 200, y: 100, population: 280, type: 'industrial', typeLabel: 'ИНДУСТРИЯ', desc: 'Региональный промышленный центр и крупный ж/д узел.' }
      ]
    },
    {
      id: 'steinmark',
      name: 'Штайнмарк',
      type: 'industrial', typeLabel: 'ИНДУСТРИЯ', emoji: '⛏',
      points: '267,0 400,0 400,130 267,130',
      cx: 334, cy: 65,
      population: 420, factories: 5, food: 2, fortification: 3, strategic: 6,
      control: 32, garrison: 130,
      resources: { iron: 5, coal: 7, food: 1, goods: 0 },
      buildings: [],
      desc: 'Горнодобывающий центр севера. Шахты и каменоломни.',
      cities: [
        { id: 'steinholz', name: 'Штайнхольц', x: 334, y: 100, population: 180, type: 'industrial', typeLabel: 'ИНДУСТРИЯ', desc: 'Производственный центр. Металлургические заводы и шахты.' }
      ]
    },
    {
      id: 'galtstat',
      name: 'Гальштат',
      type: 'industrial', typeLabel: 'ИНДУСТРИЯ', emoji: '⚙',
      points: '400,0 533,0 533,130 400,130',
      cx: 467, cy: 65,
      population: 500, factories: 6, food: 2, fortification: 3, strategic: 5,
      control: 15, garrison: 150,
      resources: { iron: 6, coal: 4, food: 1, goods: 0 },
      buildings: [],
      desc: 'Промышленный восток. Сталелитейные заводы и оружейные мастерские.',
      cities: [
        { id: 'galtzburg', name: 'Гальцбург', x: 467, y: 100, population: 320, type: 'industrial', typeLabel: 'ИНДУСТРИЯ', desc: 'Центр сталелитейной промышленности восточного Валдора.' }
      ]
    },
    {
      id: 'grenzberg',
      name: 'Гренцберг',
      type: 'border', typeLabel: 'ГРАНИЦА', emoji: '🗼',
      points: '533,0 667,0 667,130 533,130',
      cx: 600, cy: 65,
      population: 280, factories: 3, food: 3, fortification: 5, strategic: 7,
      control: 10, garrison: 160,
      resources: { iron: 2, coal: 3, food: 3, goods: 0 },
      buildings: [],
      desc: 'Северный центральный пограничный регион. Перевалы и укрепления.',
      cities: [
        { id: 'grenzfeste', name: 'Гренцфесте', x: 600, y: 100, population: 140, type: 'fortress', typeLabel: 'ФОРТ', desc: 'Укреплённый форпост по центру северной границы.' }
      ]
    },
    {
      id: 'ostburg',
      name: 'Остбург',
      type: 'border', typeLabel: 'ГРАНИЦА', emoji: '🛡',
      points: '667,0 800,0 800,130 667,130',
      cx: 734, cy: 65,
      population: 300, factories: 3, food: 4, fortification: 6, strategic: 8,
      control: 6, garrison: 180,
      resources: { iron: 1, coal: 2, food: 2, goods: 0 },
      buildings: [],
      desc: 'Восточная граница. Стратегический узел для иностранных поставок.',
      cities: [
        { id: 'ostburg_city', name: 'Остбург', x: 734, y: 100, population: 180, type: 'fortress', typeLabel: 'КРЕПОСТЬ', desc: 'Стратегическая крепость на восточном рубеже.' }
      ]
    },

    /* =====================================================================
       ROW 2 — CENTRE-NORTH  (y=130 → y=260), 6 provinces, col width ≈133px
       ===================================================================== */
    {
      id: 'westfeld',
      name: 'Вестфельд',
      type: 'mountain', typeLabel: 'ГОРЫ', emoji: '⛰',
      points: '0,130 133,130 133,260 0,260',
      cx: 67, cy: 195,
      population: 250, factories: 2, food: 3, fortification: 9, strategic: 5,
      control: 68, garrison: 60,
      resources: { iron: 3, coal: 2, food: 2, goods: 0 },
      buildings: [],
      desc: 'Западные горы. Труднодоступная местность. Партизаны закрепились в ущельях.',
      cities: [
        { id: 'westfurt', name: 'Вестфурт', x: 67, y: 240, population: 95, type: 'mountain', typeLabel: 'ГОРНЫЙ', desc: 'Горный городок. Партизаны используют ущелья как базы.' }
      ]
    },
    {
      id: 'valograd',
      name: 'Валоград',
      type: 'capital', typeLabel: 'СТОЛИЦА', emoji: '🏛',
      points: '133,130 267,130 267,260 133,260',
      cx: 200, cy: 195,
      population: 1500, factories: 10, food: 5, fortification: 8, strategic: 10,
      control: 8, garrison: 500,
      resources: { iron: 8, coal: 6, food: 4, goods: 2 },
      buildings: [],
      desc: 'Столица Валдории. Центр власти режима. Взятие столицы — ключ к победе.',
      cities: [
        { id: 'valburg', name: 'Валбург', x: 165, y: 160, population: 800, type: 'capital', typeLabel: 'СТОЛИЦА', desc: 'Имперский центр Валдории. Дворцы власти, тюрьмы и штабы режима.' },
        { id: 'predmest', name: 'Предместье', x: 240, y: 240, population: 420, type: 'industrial', typeLabel: 'ПРЕДМЕСТЬЕ', desc: 'Заводские кварталы столицы. Надзор тайной полиции.' }
      ]
    },
    {
      id: 'dalniya',
      name: 'Дальния',
      type: 'agricultural', typeLabel: 'АГРАРНАЯ', emoji: '🌾',
      points: '267,130 400,130 400,260 267,260',
      cx: 334, cy: 195,
      population: 280, factories: 2, food: 6, fortification: 3, strategic: 4,
      control: 40, garrison: 60,
      resources: { iron: 1, coal: 1, food: 7, goods: 0 },
      buildings: [],
      desc: 'Центральные аграрные угодья. Пшеничные поля и фермерские кооперативы.',
      cities: [
        { id: 'dalngrad', name: 'Дальнград', x: 334, y: 240, population: 150, type: 'agricultural', typeLabel: 'АГРАРНАЯ', desc: 'Главный аграрный центр Дальнии. Зернохранилища и рынки.' }
      ]
    },
    {
      id: 'kiravsk',
      name: 'Киравск',
      type: 'agricultural', typeLabel: 'АГРАРНАЯ', emoji: '🌻',
      points: '400,130 533,130 533,260 400,260',
      cx: 467, cy: 195,
      population: 230, factories: 2, food: 7, fortification: 2, strategic: 4,
      control: 25, garrison: 45,
      resources: { iron: 1, coal: 1, food: 8, goods: 0 },
      buildings: [],
      desc: 'Северная часть центральных угодий. Поля и фермерские кооперативы.',
      cities: [
        { id: 'kiraburg', name: 'Кирабург', x: 467, y: 240, population: 125, type: 'agricultural', typeLabel: 'АГРАРНАЯ', desc: 'Сельскохозяйственный центр провинции.' }
      ]
    },
    {
      id: 'aginsk',
      name: 'Агинск',
      type: 'border', typeLabel: 'ГРАНИЦА', emoji: '⚡',
      points: '533,130 667,130 667,260 533,260',
      cx: 600, cy: 195,
      population: 200, factories: 2, food: 2, fortification: 6, strategic: 8,
      control: 10, garrison: 80,
      resources: { iron: 2, coal: 2, food: 2, goods: 0 },
      buildings: [],
      desc: 'Северо-восточный пограничный рубеж. Иностранные инструкторы.',
      cities: [
        { id: 'aginsk_city', name: 'Агинск', x: 600, y: 240, population: 110, type: 'fortress', typeLabel: 'ФОРТ', desc: 'Пограничная крепость. Позиции режима контролируют восточный рубеж.' }
      ]
    },
    {
      id: 'vostochny',
      name: 'Восточный',
      type: 'border', typeLabel: 'ГРАНИЦА', emoji: '🗻',
      points: '667,130 800,130 800,260 667,260',
      cx: 734, cy: 195,
      population: 160, factories: 2, food: 2, fortification: 7, strategic: 7,
      control: 5, garrison: 100,
      resources: { iron: 1, coal: 1, food: 1, goods: 0 },
      buildings: [],
      desc: 'Восточное приграничье. Скалистые ущелья и режимные гарнизоны.',
      cities: [
        { id: 'vostochgrad', name: 'Восточград', x: 734, y: 240, population: 70, type: 'fortress', typeLabel: 'ФОРТ', desc: 'Небольшая крепость на восточных рубежах.' }
      ]
    },

    /* =====================================================================
       ROW 3 — CENTRE-SOUTH  (y=260 → y=390), 8 provinces, col width=100px
       ===================================================================== */
    {
      id: 'bergholm',
      name: 'Бергхольм',
      type: 'mountain', typeLabel: 'КРЕПОСТЬ', emoji: '🏔',
      points: '0,260 100,260 100,390 0,390',
      cx: 50, cy: 325,
      population: 180, factories: 2, food: 3, fortification: 10, strategic: 6,
      control: 68, garrison: 40,
      resources: { iron: 5, coal: 3, food: 1, goods: 0 },
      buildings: [
        { id: 'ws_bergholm_1', type: 'workshop', mode: 'weapons', progress: 12, maxProgress: 12, side: 'revolution', militaryProduct: 'rifles' }
      ],
      desc: 'Горная крепость. Один из первых форпостов революции. Высочайшие укрепления.',
      cities: [
        { id: 'bergfest', name: 'Бергфест', x: 50, y: 370, population: 55, type: 'fortress', typeLabel: 'КРЕПОСТЬ', desc: 'Высокогорная крепость-форпост революции.' }
      ]
    },
    {
      id: 'krasnov',
      name: 'Краснов',
      type: 'agricultural', typeLabel: 'ОЧАГ РЕВ.', emoji: '✊',
      points: '100,260 200,260 200,390 100,390',
      cx: 150, cy: 325,
      population: 600, factories: 4, food: 7, fortification: 2, strategic: 5,
      control: 88, garrison: 180,
      resources: { iron: 2, coal: 2, food: 8, goods: 0 },
      buildings: [
        { id: 'farm_krasnov_1', type: 'farm', mode: 'farming', progress: 8, maxProgress: 8, side: 'revolution' },
        { id: 'farm_krasnov_2', type: 'farm', mode: 'farming', progress: 8, maxProgress: 8, side: 'revolution' },
        { id: 'ws_krasnov_1',   type: 'workshop', mode: 'goods', progress: 12, maxProgress: 12, side: 'revolution' },
        { id: 'ws_krasnov_2',   type: 'workshop', mode: 'goods', progress: 12, maxProgress: 12, side: 'revolution' }
      ],
      desc: 'Колыбель революции. Здесь всё началось. Крестьяне и рабочие едины.',
      cities: [
        { id: 'krasnov_city', name: 'Краснов', x: 150, y: 370, population: 280, type: 'revolutionary', typeLabel: 'ОЧАГ РЕВ.', desc: 'Колыбель революции. Первый освобождённый крупный город.' }
      ]
    },
    {
      id: 'valograd_south',
      name: 'Валоград-Юг',
      type: 'industrial', typeLabel: 'ПРЕДМЕСТЬЯ', emoji: '🏗',
      points: '200,260 300,260 300,390 200,390',
      cx: 250, cy: 325,
      population: 650, factories: 7, food: 3, fortification: 5, strategic: 8,
      control: 18, garrison: 280,
      resources: { iron: 6, coal: 5, food: 2, goods: 0 },
      buildings: [],
      desc: 'Южные предместья столицы. Военные заводы, арсеналы, оборонные позиции режима.',
      cities: [
        { id: 'arsenal_city', name: 'Арсенальная', x: 250, y: 370, population: 320, type: 'industrial', typeLabel: 'АРСЕНАЛ', desc: 'Главные военные заводы страны. Здесь куётся оружие режима.' }
      ]
    },
    {
      id: 'polye',
      name: 'Полье',
      type: 'agricultural', typeLabel: 'АГРАРНАЯ', emoji: '🌿',
      points: '300,260 400,260 400,390 300,390',
      cx: 350, cy: 325,
      population: 220, factories: 1, food: 9, fortification: 2, strategic: 3,
      control: 50, garrison: 40,
      resources: { iron: 0, coal: 0, food: 9, goods: 0 },
      buildings: [
        { id: 'farm_polye_1', type: 'farm', mode: 'farming', progress: 8, maxProgress: 8, side: 'revolution' }
      ],
      desc: 'Равнинная аграрная провинция. Поля пшеницы и подсолнечника.',
      cities: [
        { id: 'polyevsk', name: 'Полевск', x: 350, y: 370, population: 60, type: 'village', typeLabel: 'ДЕРЕВНЯ', desc: 'Сельский центр Полья. Базар, мельница и местный совет.' }
      ]
    },
    {
      id: 'stepnoye',
      name: 'Степное',
      type: 'agricultural', typeLabel: 'СТЕПЬ', emoji: '🌾',
      points: '400,260 500,260 500,390 400,390',
      cx: 450, cy: 325,
      population: 260, factories: 1, food: 8, fortification: 2, strategic: 3,
      control: 32, garrison: 38,
      resources: { iron: 0, coal: 0, food: 8, goods: 0 },
      buildings: [],
      desc: 'Широкая степь в центре страны. Бесконечные пшеничные поля и конные пастбища.',
      cities: [
        { id: 'stepnograd', name: 'Степноград', x: 450, y: 370, population: 90, type: 'village', typeLabel: 'ДЕРЕВНЯ', desc: 'Степной рыночный центр. Коневодство и зернохранилища.' }
      ]
    },
    {
      id: 'raiso',
      name: 'Раисо',
      type: 'agricultural', typeLabel: 'АГРАРНАЯ', emoji: '🌻',
      points: '500,260 600,260 600,390 500,390',
      cx: 550, cy: 325,
      population: 320, factories: 2, food: 6, fortification: 3, strategic: 4,
      control: 20, garrison: 55,
      resources: { iron: 1, coal: 1, food: 6, goods: 0 },
      buildings: [],
      desc: 'Западная часть южных угодий. Поля и пастбища питают портовые города.',
      cities: [
        { id: 'raiso_center', name: 'Раисо', x: 550, y: 370, population: 180, type: 'agricultural', typeLabel: 'ДЕРЕВНЯ', desc: 'Главный населённый пункт провинции. Рынок и амбары.' }
      ]
    },
    {
      id: 'mezhgore',
      name: 'Межгорье',
      type: 'border', typeLabel: 'ГРАНИЦА', emoji: '🗻',
      points: '600,260 700,260 700,390 600,390',
      cx: 650, cy: 325,
      population: 200, factories: 2, food: 3, fortification: 7, strategic: 8,
      control: 8, garrison: 110,
      resources: { iron: 3, coal: 2, food: 2, goods: 0 },
      buildings: [],
      desc: 'Пограничный район за горными перевалами. Контрабандные маршруты оружия.',
      cities: [
        { id: 'mezhgorod', name: 'Межгород', x: 650, y: 370, population: 75, type: 'fortress', typeLabel: 'ФОРТ', desc: 'Форпост режима у горных перевалов.' }
      ]
    },
    {
      id: 'ustchye_north',
      name: 'Усть-Сев.',
      type: 'border', typeLabel: 'ГРАНИЦА', emoji: '⚓',
      points: '700,260 800,260 800,390 700,390',
      cx: 750, cy: 325,
      population: 190, factories: 2, food: 3, fortification: 5, strategic: 6,
      control: 8, garrison: 90,
      resources: { iron: 1, coal: 1, food: 4, goods: 0 },
      buildings: [],
      desc: 'Северо-восточное приморье. Нефтяные скважины и небольшие порты.',
      cities: [
        { id: 'ustsev_port', name: 'Усть-Северный', x: 750, y: 370, population: 90, type: 'port', typeLabel: 'ПОРТ', desc: 'Небольшой порт. Контрабанда нефти и оружия.' }
      ]
    },

    /* =====================================================================
       ROW 4 — SOUTH  (y=390 → y=520), 6 provinces, col width ≈133px
       ===================================================================== */
    {
      id: 'bergholm_south',
      name: 'Бергхольм-Юг',
      type: 'mountain', typeLabel: 'ГОРЫ', emoji: '🏔',
      points: '0,390 133,390 133,520 0,520',
      cx: 67, cy: 455,
      population: 120, factories: 1, food: 2, fortification: 8, strategic: 5,
      control: 75, garrison: 30,
      resources: { iron: 3, coal: 4, food: 1, goods: 0 },
      buildings: [
        { id: 'farm_bergholms_1', type: 'farm', mode: 'farming', progress: 8, maxProgress: 8, side: 'revolution' }
      ],
      desc: 'Южные горы Бергхольма. Укреплённые горные проходы в руках революции.',
      cities: [
        { id: 'bergpass', name: 'Берг-Перевал', x: 67, y: 490, population: 25, type: 'fortress', typeLabel: 'ПЕРЕВАЛ', desc: 'Горный перевал под контролем революции.' }
      ]
    },
    {
      id: 'krasnov_south',
      name: 'Краснов-Юг',
      type: 'agricultural', typeLabel: 'ОЧАГ РЕВ.', emoji: '✊',
      points: '133,390 267,390 267,520 133,520',
      cx: 200, cy: 455,
      population: 400, factories: 3, food: 6, fortification: 2, strategic: 4,
      control: 82, garrison: 120,
      resources: { iron: 2, coal: 2, food: 7, goods: 0 },
      buildings: [
        { id: 'farm_krasnovs_1', type: 'farm', mode: 'farming', progress: 8, maxProgress: 8, side: 'revolution' }
      ],
      desc: 'Южные сельские районы Краснова. Партизанское движение особенно сильно здесь.',
      cities: [
        { id: 'krasnov_s_city', name: 'Красново-Юг', x: 200, y: 490, population: 160, type: 'revolutionary', typeLabel: 'ОЧАГ РЕВ.', desc: 'Сельский оплот революции.' }
      ]
    },
    {
      id: 'portgrad',
      name: 'Портград',
      type: 'port', typeLabel: 'ПОРТ', emoji: '⚓',
      points: '267,390 400,390 400,520 267,520',
      cx: 334, cy: 455,
      population: 700, factories: 5, food: 4, fortification: 4, strategic: 9,
      control: 45, garrison: 120,
      resources: { iron: 2, coal: 3, food: 5, goods: 1 },
      buildings: [],
      desc: 'Главный морской порт. Здесь идут поставки от иностранных сочувствующих.',
      cities: [
        { id: 'portgrad_city', name: 'Портград', x: 334, y: 490, population: 400, type: 'port', typeLabel: 'ПОРТ', desc: 'Главный морской порт Валдории. Докеры сочувствуют революции.' }
      ]
    },
    {
      id: 'portgrad_east',
      name: 'Порт-Восток',
      type: 'port', typeLabel: 'ПОРТ', emoji: '🌊',
      points: '400,390 533,390 533,520 400,520',
      cx: 467, cy: 455,
      population: 380, factories: 3, food: 4, fortification: 3, strategic: 7,
      control: 38, garrison: 80,
      resources: { iron: 1, coal: 2, food: 5, goods: 0 },
      buildings: [],
      desc: 'Восточные портовые кварталы. Рыбацкие поселения и торговые доки.',
      cities: [
        { id: 'portz_city', name: 'Причальный', x: 467, y: 490, population: 200, type: 'port', typeLabel: 'ПОРТ', desc: 'Рыбацкий и торговый порт. Связи с иностранными союзниками.' }
      ]
    },
    {
      id: 'stepnoye_south',
      name: 'Степное-Юг',
      type: 'agricultural', typeLabel: 'СТЕПЬ', emoji: '🌾',
      points: '533,390 667,390 667,520 533,520',
      cx: 600, cy: 455,
      population: 200, factories: 1, food: 7, fortification: 1, strategic: 3,
      control: 28, garrison: 30,
      resources: { iron: 0, coal: 0, food: 7, goods: 0 },
      buildings: [],
      desc: 'Южные степные угодья. Зерновые поля и кочевые пастбища.',
      cities: [
        { id: 'stepz_city', name: 'Степняки', x: 600, y: 490, population: 70, type: 'village', typeLabel: 'ДЕРЕВНЯ', desc: 'Кочевые деревни и зерновые кооперативы.' }
      ]
    },
    {
      id: 'ustchye',
      name: 'Устчье',
      type: 'port', typeLabel: 'ПОРТ', emoji: '⚓',
      points: '667,390 800,390 800,520 667,520',
      cx: 734, cy: 455,
      population: 520, factories: 4, food: 5, fortification: 4, strategic: 8,
      control: 15, garrison: 130,
      resources: { iron: 1, coal: 2, food: 6, goods: 1 },
      buildings: [],
      desc: 'Широкое восточное побережье. Рыболовные гавани и нефтяные терминалы. Контрабандное оружие.',
      cities: [
        { id: 'ustchye_port', name: 'Устчье', x: 706, y: 490, population: 200, type: 'port', typeLabel: 'ПОРТ', desc: 'Портовый город на восточном побережье.' },
        { id: 'oilport', name: 'Нефтяная Бухта', x: 762, y: 490, population: 80, type: 'port', typeLabel: 'ПОРТ', desc: 'Нефтяные вышки и причалы для танкеров.' }
      ]
    }
  ],

  /* ===========================================================
     EVENTS — 40 event scenarios
     Fields: id, category, title, text, portrait, weight (spawn probability),
             trigger (optional function string), choices[]
     Choice: { label, desc, effects{}, hiddenChance }
     Effects: support, morale, military, treasury, international, provinceControl (id, delta)
     =========================================================== */
  events: [
    // ===== CITY CAPTURE EVENT (dynamic) =====
    {
      id: 'ev_city_captured',
      category: 'military',
      catLabel: '⚔ ВОЕННОЕ',
      title: 'Город взят!',
      text: 'Наши силы установили контроль над новым городом. Его промышленность и ресурсы теперь работают на революцию. Как распорядиться захваченными объектами?',
      portrait: '🏙',
      weight: 0,
      choices: [
        {
          label: 'Немедленно запустить военное производство',
          desc: '+Армия, заводы работают на революцию. Население неспокойно.',
          effects: { military: 18, treasury: 1, support: -5 }
        },
        {
          label: 'Передать фабрики рабочим советам',
          desc: '+Поддержка и мораль. Медленный прирост промышленности.',
          effects: { support: 15, morale: 10, treasury: 1 }
        },
        {
          label: 'Укрепить позиции — приготовиться к контрудару',
          desc: 'Военное укрепление. Снизить риск рекапчура.',
          effects: { military: 10, morale: 8 }
        }
      ]
    },
    // ===== MILITARY EVENTS =====
    {
      id: 'ev_general_captured',
      category: 'military',
      catLabel: '⚔ ВОЕННОЕ',
      title: 'Захвачен генерал Лидия Атерисис',
      text: 'Вашим отрядам удалось захватить в плен генерала Лидию Атерисис — командующего 3-й армией режима. Она отвечала за карательные операции в Краснове. В ваших руках — ценный пленник и ценный символ.',
      portrait: '🎖',
      weight: 2,
      trigger: null,
      choices: [
        {
          label: 'Расстрелять — показательная казнь',
          desc: 'Мгновенный страх и уважение со стороны противника. Но народ может отвернуться.',
          effects: { military: 10, support: -25, international: -15 },
          hiddenChance: null
        },
        {
          label: 'Судить публично — народный трибунал',
          desc: 'Гуманный жест, демонстрирующий легитимность революции.',
          effects: { support: 10, military: -5, international: 5 },
          hiddenChance: null
        },
        {
          label: 'Освободить с условиями переговоров',
          desc: 'Рискованный ход доверия — возможно, генерал перейдёт на вашу сторону.',
          effects: { support: 5, military: -10, international: 8 },
          hiddenChance: { chance: 0.3, label: 'Генерал перегруппировала силы!', effects: { military: -15 }, bad: true }
        }
      ]
    },
    {
      id: 'ev_defection',
      category: 'military',
      catLabel: '⚔ ВОЕННОЕ',
      title: 'Дезертиры из правительственной армии',
      text: 'Целый батальон правительственных солдат перешёл на вашу сторону. Они принесли вооружение, данные о позициях врага и готовность сражаться. Но их мотивы могут быть разными.',
      portrait: '🪖',
      weight: 3,
      choices: [
        {
          label: 'Принять всех — усилить армию',
          desc: 'Максимальный военный прирост, но риск провокаторов.',
          effects: { military: 20, morale: 5 },
          hiddenChance: { chance: 0.2, label: 'Среди перебежчиков оказался шпион!', effects: { military: -10 }, bad: true }
        },
        {
          label: 'Проверить и принять избирательно',
          desc: 'Медленнее, но надёжнее. Меньше военного прироста.',
          effects: { military: 12, morale: 8, support: 3 }
        },
        {
          label: 'Отвергнуть — не доверять предателям',
          desc: 'Безопасно, но упущена возможность усиления.',
          effects: { morale: 5, support: 5 }
        }
      ]
    },
    {
      id: 'ev_supply_convoy',
      category: 'military',
      catLabel: '⚔ ВОЕННОЕ',
      title: 'Колонна снабжения режима уязвима',
      text: 'Разведка сообщает: завтра крупная колонна снабжения режима пройдёт через Дальнию. Охрана — умеренная. Нападение рискованно, но может лишить врага ключевых ресурсов.',
      portrait: '🚛',
      weight: 3,
      choices: [
        {
          label: 'Атаковать — уничтожить всё',
          desc: 'Максимальный ущерб врагу, но потери с нашей стороны.',
          effects: { military: -8, treasury: 1, morale: 10 },
          hiddenChance: { chance: 0.35, label: 'Колонна была ловушкой! Потери!', effects: { military: -20 }, bad: true }
        },
        {
          label: 'Перехватить часть — смешанная тактика',
          desc: 'Умеренный результат с меньшим риском.',
          effects: { military: -4, treasury: 1, morale: 5 }
        },
        {
          label: 'Отступить — избежать риска',
          desc: 'Сохранить силы. Колонна пройдёт.',
          effects: { morale: -3 }
        }
      ]
    },
    {
      id: 'ev_siege',
      category: 'military',
      catLabel: '⚔ ВОЕННОЕ',
      title: 'Осада Бергхольма',
      text: 'Правительственные войска начали осаду Бергхольма. Гарнизон держится, но провиант заканчивается. Требуется решение: прорыв, эвакуация или удержание.',
      portrait: '🏰',
      weight: 2,
      trigger: 'hasProvinceControl("bergholm", 60)',
      choices: [
        {
          label: 'Прорвать осаду силой',
          desc: 'Высокие потери, но крепость будет спасена.',
          effects: { military: -20, morale: 15, support: 5 }
        },
        {
          label: 'Организовать тайную эвакуацию',
          desc: 'Сохранить людей, отдать крепость.',
          effects: { military: -5, support: 8, morale: 5, provinceControl: { id: 'bergholm', delta: -25 } }
        },
        {
          label: 'Держаться — ждать подкреплений',
          desc: 'Рискованно: гарнизон может не выдержать.',
          effects: { morale: 8 },
          hiddenChance: { chance: 0.5, label: 'Гарнизон сдался! Бергхольм пал!', effects: { morale: -20, military: -15, provinceControl: { id: 'bergholm', delta: -40 } }, bad: true }
        }
      ]
    },
    {
      id: 'ev_bombing',
      category: 'military',
      catLabel: '⚔ ВОЕННОЕ',
      title: 'Авиационные бомбардировки',
      text: 'Режим задействовал авиацию для бомбардировки освобождённых районов. Мирное население страдает. Нужно реагировать.',
      portrait: '✈',
      weight: 2,
      choices: [
        {
          label: 'Перебросить зенитные орудия',
          desc: 'Снизить эффективность бомбардировок ценой ресурсов.',
          effects: { military: -15, support: 10, morale: 8 }
        },
        {
          label: 'Эвакуировать население',
          desc: 'Защитить мирных, потерять часть контроля над регионом.',
          effects: { support: 12, treasury: -1 }
        },
        {
          label: 'Использовать для пропаганды — "Режим убивает своих"',
          desc: 'Международное давление на правительство.',
          effects: { support: 8, international: 12, morale: 5 }
        }
      ]
    },

    // ===== ECONOMIC EVENTS =====
    {
      id: 'ev_economic_crisis',
      category: 'economic',
      catLabel: '💰 ЭКОНОМИКА',
      title: 'Экономический кризис — заводы встают',
      text: 'Цепь забастовок и перебоев с поставками привела к остановке ключевых заводов в Нордмарке. Экономика режима трещит. Но и наши производственные возможности под угрозой.',
      portrait: '🏭',
      weight: 3,
      choices: [
        {
          label: 'Возглавить забастовки — организованный саботаж',
          desc: 'Усилить народную поддержку, но временно ухудшить промышленность.',
          effects: { support: 15, treasury: -1, international: 5 },
          hiddenChance: null
        },
        {
          label: 'Наладить подпольные линии снабжения',
          desc: 'Краткосрочные потери для долгосрочного роста.',
          effects: { treasury: -1, international: 10, military: 5 }
        },
        {
          label: 'Рейды на склады режима',
          desc: 'Захватить ресурсы режима силой.',
          effects: { military: 8, treasury: 1, support: -8 }
        }
      ]
    },
    {
      id: 'ev_blockade',
      category: 'economic',
      catLabel: '💰 ЭКОНОМИКА',
      title: 'Международная блокада',
      text: 'Режим добился введения торговой блокады при поддержке нескольких иностранных государств. Поставки сырья резко сократились. Промышленность под угрозой.',
      portrait: '🚢',
      weight: 2,
      choices: [
        {
          label: 'Запустить кампанию в поддержку снятия блокады',
          desc: 'Дорого, но может изменить международную позицию.',
          effects: { international: 15, treasury: -1, support: 5 }
        },
        {
          label: 'Активизировать подпольные поставки',
          desc: 'Контрабандные каналы дороги, но надёжны.',
          effects: { treasury: 1, international: -5, military: 3 }
        },
        {
          label: 'Переключиться на местное производство',
          desc: 'Самодостаточность медленна, но независима.',
          effects: { treasury: -1, morale: 8, support: 5 }
        }
      ]
    },
    {
      id: 'ev_food_shortage',
      category: 'economic',
      catLabel: '💰 ЭКОНОМИКА',
      title: 'Нехватка продовольствия',
      text: 'Засуха и реквизиции режима оставили население освобождённых районов без достаточных запасов еды. Ропот усиливается.',
      portrait: '🍞',
      weight: 3,
      choices: [
        {
          label: 'Организовать народные кухни из военных резервов',
          desc: 'Поднять поддержку за счёт военных ресурсов.',
          effects: { support: 18, military: -10, morale: 10 }
        },
        {
          label: 'Реквизировать продовольствие у богатых',
          desc: 'Быстрое решение с политическими последствиями.',
          effects: { support: 5, treasury: 1, international: -8 },
          hiddenChance: { chance: 0.25, label: 'Крупные землевладельцы финансируют контрреволюцию', effects: { support: -10 }, bad: true }
        },
        {
          label: 'Обратиться к международным гуманитарным организациям',
          desc: 'Помощь придёт не скоро, но поддержка извне вырастет.',
          effects: { international: 12, morale: 5 }
        }
      ]
    },
    {
      id: 'ev_factory_workers',
      category: 'economic',
      catLabel: '💰 ЭКОНОМИКА',
      title: 'Рабочие Нордмарка выходят на связь',
      text: 'Подпольные комитеты заводов Нордмарка предлагают помощь. Они готовы замедлить производство оружия для режима. Но это опасно для самих рабочих.',
      portrait: '⚒',
      weight: 2,
      choices: [
        {
          label: 'Принять предложение — саботаж заводов',
          desc: 'Снизить военное производство режима, рискнуть жизнями рабочих.',
          effects: { military: 10, support: 8, international: 5 },
          hiddenChance: { chance: 0.3, label: 'Рабочих схватила тайная полиция. Репрессии.', effects: { support: -12, morale: -8 }, bad: true }
        },
        {
          label: 'Организовать забастовку с огаской',
          desc: 'Публичный протест. Больший риск, но и международный резонанс.',
          effects: { support: 12, international: 10, morale: 10 }
        },
        {
          label: 'Не рисковать рабочими — ждать лучшего момента',
          desc: 'Защитить людей, потерять возможность.',
          effects: { morale: 5, support: 5 }
        }
      ]
    },

    // ===== SOCIAL EVENTS =====
    {
      id: 'ev_journalist',
      category: 'social',
      catLabel: '📰 СОЦИАЛЬНОЕ',
      title: 'Иностранный журналист в Краснове',
      text: 'Известный иностранный журналист добрался до Краснова. Он готов написать о революции — но как именно, зависит от того, что он увидит и услышит. Это мощный инструмент влияния.',
      portrait: '📷',
      weight: 3,
      choices: [
        {
          label: 'Полностью открыть доступ — честный репортаж',
          desc: 'Показать всё как есть. Это может быть как плюсом, так и минусом.',
          effects: { international: 15, support: -3 },
          hiddenChance: { chance: 0.4, label: 'Репортаж привлёк международных добровольцев!', effects: { military: 15, morale: 10 }, bad: false }
        },
        {
          label: 'Тщательно контролировать — только победы',
          desc: 'Пропаганда в пользу революции. Риск разоблачения.',
          effects: { international: 8, support: 5 }
        },
        {
          label: 'Выслать журналиста',
          desc: 'Безопасно, но вызовет критику.',
          effects: { international: -10, support: -5 }
        }
      ]
    },
    {
      id: 'ev_church',
      category: 'social',
      catLabel: '📰 СОЦИАЛЬНОЕ',
      title: 'Позиция церкви',
      text: 'Местный архиепископ объявил, что церковь осуждает насилие с обеих сторон. Народ прислушивается к церкви. Можно попробовать привлечь её на свою сторону.',
      portrait: '⛪',
      weight: 2,
      choices: [
        {
          label: 'Установить диалог — уважение к вере',
          desc: 'Гарантировать права верующих. Нейтралитет сменится поддержкой.',
          effects: { support: 15, international: 5, morale: 8 }
        },
        {
          label: 'Игнорировать — религия вне политики',
          desc: 'Не тратить ресурсы на взаимодействие с церковью.',
          effects: {}
        },
        {
          label: 'Конфисковать церковные ресурсы для революции',
          desc: 'Экономическая выгода, сильное народное отчуждение.',
          effects: { treasury: 1, support: -20, international: -12 }
        }
      ]
    },
    {
      id: 'ev_women_brigades',
      category: 'social',
      catLabel: '📰 СОЦИАЛЬНОЕ',
      title: 'Женские боевые бригады',
      text: 'Делегация от женских организаций просит создать официальные боевые бригады. Они готовы воевать плечом к плечу. Среди старого командного состава — скептицизм.',
      portrait: '⚡',
      weight: 2,
      choices: [
        {
          label: 'Полностью поддержать — равные права бойцов',
          desc: 'Приток добровольцев, рост поддержки среди женщин и молодёжи.',
          effects: { military: 15, support: 18, morale: 10, international: 8 }
        },
        {
          label: 'Принять, но только во вспомогательные роли',
          desc: 'Компромисс: часть ресурсов без конфликта в командовании.',
          effects: { military: 7, support: 8, morale: 4 }
        },
        {
          label: 'Отказать — традиционное командование',
          desc: 'Без изменений. Многие разочарованы.',
          effects: { support: -12, international: -5, morale: -5 }
        }
      ]
    },
    {
      id: 'ev_epidemic',
      category: 'social',
      catLabel: '📰 СОЦИАЛЬНОЕ',
      title: 'Эпидемия в освобождённых районах',
      text: 'Вспышка болезни в портовом Портграде распространяется. Нехватка медикаментов. Больные не могут работать или воевать. Требуются срочные меры.',
      portrait: '🏥',
      weight: 2,
      choices: [
        {
          label: 'Карантин и экстренная медицинская помощь',
          desc: 'Дорого, но спасает жизни и репутацию.',
          effects: { support: 12, treasury: -1, morale: 8, international: 8 }
        },
        {
          label: 'Обратиться к международным организациям',
          desc: 'Медленнее, но без потерь ресурсов.',
          effects: { international: 10, support: 5 }
        },
        {
          label: 'Объявить болезнь оружием режима',
          desc: 'Пропагандистский ход. Рискованно, если правда выйдет наружу.',
          effects: { support: 8, international: -5, morale: 5 },
          hiddenChance: { chance: 0.35, label: 'Ложь разоблачена. Доверие падает.', effects: { support: -15, international: -10 }, bad: true }
        }
      ]
    },
    {
      id: 'ev_students',
      category: 'social',
      catLabel: '📰 СОЦИАЛЬНОЕ',
      title: 'Студенческие волнения в столице',
      text: 'В Валограде прошли массовые протесты студентов. Режим разогнал их силой. Многие погибли. Информация прорвалась наружу. Это может стать переломным моментом.',
      portrait: '📚',
      weight: 2,
      choices: [
        {
          label: 'Использовать как международный скандал',
          desc: 'Широкая огласка, давление на режим извне.',
          effects: { international: 18, support: 10, morale: 8 }
        },
        {
          label: 'Включить студентов в движение — организовать их',
          desc: 'Новые кадры, новая энергия. Некоторые некомпетентны как бойцы.',
          effects: { support: 12, military: 8, morale: 12 }
        },
        {
          label: 'Призвать к тактическому отступлению — "сохранить людей"',
          desc: 'Безопасность важнее символики.',
          effects: { morale: -5, support: 5 }
        }
      ]
    },

    // ===== DIPLOMATIC EVENTS =====
    {
      id: 'ev_foreign_aid',
      category: 'diplomatic',
      catLabel: '🌍 ДИПЛОМАТИЯ',
      title: 'Предложение иностранной помощи',
      text: 'Правительство дружественной к революции страны предлагает финансовую помощь и поставки. Однако условие — революция обязуется следовать определённым политическим курсом после победы.',
      portrait: '🤝',
      weight: 2,
      choices: [
        {
          label: 'Принять — помощь важнее обязательств сейчас',
          desc: 'Крупный рост ресурсов. Политические последствия позже.',
          effects: { treasury: 1, military: 10, international: 10 },
          hiddenChance: { chance: 0.2, label: 'Союзник требует ещё больших уступок.', effects: { international: -8 }, bad: true }
        },
        {
          label: 'Принять, только ресурсы, без обязательств',
          desc: 'Рискованный торг. Меньший объём помощи.',
          effects: { treasury: 0.5, military: 5, international: 5 }
        },
        {
          label: 'Отказать — независимость революции важнее',
          desc: 'Самостоятельность. Упущена помощь.',
          effects: { morale: 8, support: 5, international: -3 }
        }
      ]
    },
    {
      id: 'ev_peace_talks',
      category: 'diplomatic',
      catLabel: '🌍 ДИПЛОМАТИЯ',
      title: 'Режим предлагает переговоры',
      text: 'Через посредников режим предлагает переговоры о перемирии. Скорее всего это тактика выиграть время. Но отказ тоже несёт политическую цену.',
      portrait: '🕊',
      weight: 2,
      choices: [
        {
          label: 'Отвергнуть — революция неделима',
          desc: 'Принципиальная позиция. Режим ответит силой.',
          effects: { support: 8, morale: 10, international: 5 }
        },
        {
          label: 'Согласиться на предварительные переговоры',
          desc: 'Международный резонанс, временное затишье.',
          effects: { international: 15, support: -5, morale: -8 }
        },
        {
          label: 'Использовать переговоры как прикрытие для перегруппировки',
          desc: 'Тактическая хитрость. Риск разоблачения.',
          effects: { military: 12, morale: 8 },
          hiddenChance: { chance: 0.4, label: 'Режим понял манёвр. Атакует первым!', effects: { military: -18 }, bad: true }
        }
      ]
    },
    {
      id: 'ev_interbrigades',
      category: 'diplomatic',
      catLabel: '🌍 ДИПЛОМАТИЯ',
      title: 'Интернациональные добровольцы',
      text: 'Сотни иностранных добровольцев — борцы за свободу со всего мира — добрались до Краснова. Их нужно интегрировать в революционные силы.',
      portrait: '🌍',
      weight: 2,
      trigger: 'resources.international > 60',
      choices: [
        {
          label: 'Создать интернациональные бригады — отдельные единицы',
          desc: 'Высокая эффективность, но сложная координация.',
          effects: { military: 25, morale: 12, international: 5 }
        },
        {
          label: 'Интегрировать в существующие подразделения',
          desc: 'Более медленный, но устойчивый прирост.',
          effects: { military: 15, support: 8, morale: 8 }
        },
        {
          label: 'Отправить в тыл — медицина и логистика',
          desc: 'Безопасный вариант. Опытные специалисты поддержки.',
          effects: { treasury: 1, morale: 5, international: 8 }
        }
      ]
    },
    {
      id: 'ev_enemy_alliance',
      category: 'diplomatic',
      catLabel: '🌍 ДИПЛОМАТИЯ',
      title: 'Режим заключил военный союз',
      text: 'Разведка сообщает: режим подписал военный договор с соседним государством. Возможна прямая иностранная интервенция против революции. Это меняет всё.',
      portrait: '⚠',
      weight: 2,
      choices: [
        {
          label: 'Усилить дипломатическое давление на союзника',
          desc: 'Сложная дипломатия. Переговоры через третьи страны.',
          effects: { international: 15, support: 5 }
        },
        {
          label: 'Срочно укрепить границы',
          desc: 'Военная готовность. Дорого.',
          effects: { military: 15, treasury: -1 }
        },
        {
          label: 'Привлечь внимание мировых СМИ',
          desc: 'Информационная война против интервенции.',
          effects: { international: 12, support: 8, morale: 5 }
        }
      ]
    },
    {
      id: 'ev_spy',
      category: 'diplomatic',
      catLabel: '🌍 ДИПЛОМАТИЯ',
      title: 'Раскрыта сеть шпионов',
      text: 'Контрразведка разоблачила сеть агентов режима в рядах движения. Предатели на ключевых позициях. Как действовать?',
      portrait: '🕵',
      weight: 2,
      choices: [
        {
          label: 'Тихо арестовать и допросить',
          desc: 'Ценная информация, без огласки.',
          effects: { military: 10, morale: 5 }
        },
        {
          label: 'Публичный показательный процесс',
          desc: 'Международная огласка. Спорный моральный выбор.',
          effects: { support: 8, international: 5, morale: 10 }
        },
        {
          label: 'Немедленно ликвидировать',
          desc: 'Быстро и эффективно, но жестоко.',
          effects: { military: 15, support: -15, international: -10 }
        }
      ]
    },

    // ===== MORAL DILEMMA EVENTS =====
    {
      id: 'ev_civilians_bomb',
      category: 'moral',
      catLabel: '⚖ ДИЛЕММА',
      title: 'Штаб с мирными жителями',
      text: 'Разведка обнаружила штаб режима в жилом квартале Вестфельда. Там укрываются мирные жители. Удар уничтожит командование, но унесёт жизни невинных. Промедление — риск потерять момент.',
      portrait: '💣',
      weight: 2,
      choices: [
        {
          label: 'Нанести немедленный удар — военная необходимость',
          desc: 'Уничтожить штаб. Колоссальные потери среди мирных.',
          effects: { military: 20, support: -25, international: -20, morale: -10 }
        },
        {
          label: 'Эвакуировать мирных, затем ударить',
          desc: 'Замедления дают врагу время, но спасают жизни.',
          effects: { military: 10, support: 10, international: 8 }
        },
        {
          label: 'Операция точечного устранения — снайперы',
          desc: 'Риск провала, но без жертв среди мирных.',
          effects: { military: 5, support: 12, morale: 5 },
          hiddenChance: { chance: 0.4, label: 'Операция провалилась. Штаб эвакуирован.', effects: { military: -5, morale: -8 }, bad: true }
        }
      ]
    },
    {
      id: 'ev_purge',
      category: 'moral',
      catLabel: '⚖ ДИЛЕММА',
      title: 'Требование внутрипартийных чисток',
      text: 'Радикальное крыло требует провести чистки от "оппортунистов и предателей" внутри движения. Список подозреваемых широк. Среди них — и настоящие агенты режима, и просто несогласные.',
      portrait: '⚖',
      weight: 2,
      choices: [
        {
          label: 'Провести широкие чистки',
          desc: 'Военная дисциплина, но страх и недоверие.',
          effects: { military: 15, support: -20, international: -15, morale: -5 },
          hiddenChance: null
        },
        {
          label: 'Ограниченная проверка — только доказанные случаи',
          desc: 'Баланс безопасности и доверия.',
          effects: { military: 5, morale: 5, support: -5 }
        },
        {
          label: 'Отвергнуть — чистки разрушат движение',
          desc: 'Единство важнее паранойи.',
          effects: { support: 10, morale: 10, international: 5 },
          hiddenChance: { chance: 0.25, label: 'Агент режима остался на свободе. Утечка данных!', effects: { military: -12 }, bad: true }
        }
      ]
    },
    {
      id: 'ev_rich_help',
      category: 'moral',
      catLabel: '⚖ ДИЛЕММА',
      title: 'Богатый промышленник хочет поддержать революцию',
      text: 'Крупный промышленник Каэль Дорис — один из богатейших людей страны — тайно предлагает финансирование революции. Взамен он хочет гарантий сохранения своей собственности после победы.',
      portrait: '💼',
      weight: 2,
      choices: [
        {
          label: 'Принять — нам нужны его ресурсы',
          desc: 'Деньги и промышленность. Но идеологический компромисс.',
          effects: { treasury: 1, military: 8, support: -10 }
        },
        {
          label: 'Принять без обязательств',
          desc: 'Принять деньги и нарушить соглашение после победы.',
          effects: { treasury: 1, support: 5 },
          hiddenChance: { chance: 0.5, label: 'Дорис разоблачил нас. Международный скандал.', effects: { international: -15, support: -8 }, bad: true }
        },
        {
          label: 'Отвергнуть — революция не торгует принципами',
          desc: 'Честно и последовательно.',
          effects: { support: 12, morale: 8, international: 5 }
        }
      ]
    },
    {
      id: 'ev_hostages',
      category: 'moral',
      catLabel: '⚖ ДИЛЕММА',
      title: 'Режим взял заложников',
      text: 'Карательные силы захватили 200 заложников из мирного населения в ответ на наши атаки. Они угрожают расстреливать по 20 человек за каждую нашу атаку. Ультиматум получен.',
      portrait: '⚠',
      weight: 2,
      choices: [
        {
          label: 'Прекратить атаки — спасти заложников',
          desc: 'Почти все выживут. Враг выиграет время.',
          effects: { support: 15, morale: -15, military: -5 }
        },
        {
          label: 'Продолжать операции — не поддаваться шантажу',
          desc: 'Военная логика. Жертвы среди мирных неизбежны.',
          effects: { military: 15, support: -30, international: -20, morale: -10 }
        },
        {
          label: 'Немедленная спасательная операция',
          desc: 'Высокий риск, возможны потери, но шанс освободить всех.',
          effects: { military: -10, morale: 15 },
          hiddenChance: { chance: 0.45, label: 'Операция провалилась. Часть заложников погибла.', effects: { support: -20, international: -10, morale: -15 }, bad: true }
        }
      ]
    },
    {
      id: 'ev_press_freedom',
      category: 'moral',
      catLabel: '⚖ ДИЛЕММА',
      title: 'Пресса публикует critique революции',
      text: 'Независимая газета опубликовала расходующую критику революционного командования, цитируя злоупотребления и произвольные аресты. Статья вызвала широкий резонанс.',
      portrait: '📰',
      weight: 2,
      choices: [
        {
          label: 'Закрыть газету — военная цензура',
          desc: 'Заглушить критику сейчас. Долгосрочный вред репутации.',
          effects: { support: -12, international: -12, morale: 5 }
        },
        {
          label: 'Разрешить — свобода слова',
          desc: 'Дорогостоящая принципиальность. Критика продолжится.',
          effects: { international: 15, support: 8, morale: 5 }
        },
        {
          label: 'Предложить права голоса в замен на умеренность',
          desc: 'Политический компромисс.',
          effects: { international: 5, support: 3 }
        }
      ]
    },

    // ===== MORE EVENTS =====
    {
      id: 'ev_harvest',
      category: 'economic',
      catLabel: '💰 ЭКОНОМИКА',
      title: 'Богатый урожай в освобождённых районах',
      text: 'Дальния и Краснов дают рекордный урожай. Есть возможность перераспределить его для военных нужд, поддержки населения или международного экспорта.',
      portrait: '🌾',
      weight: 3,
      choices: [
        {
          label: 'Направить в военные склады',
          desc: 'Снабдить армию — рост военного потенциала.',
          effects: { military: 10, morale: 8 }
        },
        {
          label: 'Распределить среди населения',
          desc: 'Настоящий подарок народу.',
          effects: { support: 20, morale: 10 }
        },
        {
          label: 'Продать за рубеж для закупки оружия',
          desc: 'Долгосрочная стратегия.',
          effects: { treasury: 1, military: 8, international: 5 }
        }
      ]
    },
    {
      id: 'ev_radio',
      category: 'social',
      catLabel: '📰 СОЦИАЛЬНОЕ',
      title: 'Захвачена государственная радиостанция',
      text: 'Ваши люди захватили главную радиостанцию страны в пригороде Валограда. Несколько часов в вашем распоряжении. Что транслировать?',
      portrait: '📻',
      weight: 2,
      choices: [
        {
          label: 'Обратиться к народу — лично от лидера революции',
          desc: 'Максимальный народный эффект.',
          effects: { support: 20, morale: 15, international: 8 }
        },
        {
          label: 'Объявить о военных победах (с преувеличениями)',
          desc: 'Поднять дух, но правда выйдет наружу.',
          effects: { morale: 15, support: 8 },
          hiddenChance: { chance: 0.3, label: 'Ложь разоблачена — доверие подорвано.', effects: { support: -10 }, bad: true }
        },
        {
          label: 'Передавать военные позиции врага (утечка)',
          desc: 'Тактическое преимущество.',
          effects: { military: 15, morale: 10 }
        }
      ]
    },
    {
      id: 'ev_desertion',
      category: 'military',
      catLabel: '⚔ ВОЕННОЕ',
      title: 'Волна дезертирства',
      text: 'Затяжные бои и нехватка провианта вызвали волну дезертирства из революционных отрядов. Нужно срочное действие.',
      portrait: '😔',
      weight: 3,
      trigger: 'resources.morale < 35',
      choices: [
        {
          label: 'Ввести суровые наказания за дезертирство',
          desc: 'Остановить дезертирство страхом.',
          effects: { military: 8, morale: -10, support: -10, international: -5 }
        },
        {
          label: 'Обратиться к бойцам — митинг, речи, обещания',
          desc: 'Вдохновить. Не всегда работает.',
          effects: { morale: 15, support: 8 }
        },
        {
          label: 'Улучшить снабжение и условия службы',
          desc: 'Реальные изменения. Дорого.',
          effects: { morale: 18, military: 5, treasury: -0.7 }
        }
      ]
    },
    {
      id: 'ev_intel',
      category: 'military',
      catLabel: '⚔ ВОЕННОЕ',
      title: 'Двойной агент предлагает план обороны врага',
      text: 'Агент внутри режима передаёт детальные оперативные планы. Информация бесценна — но может быть и ловушкой.',
      portrait: '🗺',
      weight: 2,
      choices: [
        {
          label: 'Немедленно действовать по плану',
          desc: 'Если информация верна — разгром врага.',
          effects: { military: 25, morale: 10 },
          hiddenChance: { chance: 0.3, label: 'Ловушка! Потери огромны.', effects: { military: -35, morale: -15 }, bad: true }
        },
        {
          label: 'Проверить информацию, затем решить',
          desc: 'Осторожность сохраняет силы.',
          effects: { military: 12, morale: 5 }
        },
        {
          label: 'Передать информацию международным наблюдателям',
          desc: 'Дипломатический козырь вместо военного.',
          effects: { international: 15, support: 8 }
        }
      ]
    },
    {
      id: 'ev_victory_battle',
      category: 'military',
      catLabel: '⚔ ВОЕННОЕ',
      title: 'Крупная военная победа!',
      text: 'Революционные войска разгромили 2-ю армию режима в битве при Дальнии. Противник отступает. Это переломный момент. Как развить успех?',
      portrait: '🏆',
      weight: 2,
      choices: [
        {
          label: 'Немедленно развить наступление — не давать передышки',
          desc: 'Максимальный военный прирост, но войска истощены.',
          effects: { military: 20, morale: 15, support: 5, provinceControl: { id: 'dalniya', delta: 30 } }
        },
        {
          label: 'Закрепиться на позициях',
          desc: 'Надёжно, медленно.',
          effects: { morale: 20, support: 10, military: 10 }
        },
        {
          label: 'Объявить перемирие — дать врагу уйти',
          desc: 'Гуманный жест, переговорная позиция.',
          effects: { international: 15, support: 12, morale: 5 }
        }
      ]
    },

    // ===== NEW EVENTS — MILITARY =====
    {
      id: 'ev_partisan_uprising',
      category: 'military', catLabel: '⚔ ВОЕННОЕ',
      title: 'Партизанское восстание в тылу врага',
      text: 'В глубоком тылу режима вспыхнуло стихийное вооружённое восстание. Крестьяне, доведённые до отчаяния репрессиями, взялись за оружие. Небольшой отряд — но символ огромный.',
      portrait: '🌿',
      weight: 3,
      choices: [
        {
          label: 'Установить связь — снабдить оружием',
          desc: 'Поддержать партизан и расширить подполье.',
          effects: { military: 12, international: -3, stability: 5 },
          hiddenChance: { chance: 0.25, label: 'Канал перехвачен режимом!', effects: { military: -10 }, bad: true }
        },
        {
          label: 'Объявить партизан частью армии — пропаганда',
          desc: '+Стабильность и международная поддержка.',
          effects: { stability: 10, international: 8, military: 5 }
        },
        {
          label: 'Не вмешиваться — берегите силы',
          desc: 'Восстание угаснет само.',
          effects: { stability: -3 }
        }
      ]
    },
    {
      id: 'ev_weapons_cache',
      category: 'military', catLabel: '⚔ ВОЕННОЕ',
      title: 'Склад оружия обнаружен',
      text: 'Разведка революции сообщила о брошенном складе правительственных вооружений в промышленном районе. Охрана снята, путь открыт — но режим тоже мог узнать.',
      portrait: '📦',
      weight: 3,
      choices: [
        {
          label: 'Немедленно захватить и вывезти всё',
          desc: 'Максимальный военный прирост, риск засады.',
          effects: { military: 25 },
          hiddenChance: { chance: 0.3, label: 'Засада! Отряд понёс потери.', effects: { military: -18, stability: -4 }, bad: true }
        },
        {
          label: 'Осторожно забрать часть — разведка впереди',
          desc: 'Меньше, но безопаснее.',
          effects: { military: 14 }
        },
        {
          label: 'Уничтожить склад — лишить режим ресурсов',
          desc: 'Врагу тоже не достанется.',
          effects: { military: 5, stability: 6, international: 4 }
        }
      ]
    },
    {
      id: 'ev_desertion_crisis',
      category: 'military', catLabel: '⚔ ВОЕННОЕ',
      title: 'Кризис дезертирства в армии режима',
      text: 'По агентурным данным, целый полк правительственных войск отказался выполнять карательные приказы. Офицеры бессильны. Это шанс переманить людей или ударить по ослабленному участку фронта.',
      portrait: '🏳',
      weight: 2,
      choices: [
        {
          label: 'Перехватить дезертиров — агитация и вербовка',
          desc: 'Пополнить ряды революции.',
          effects: { military: 22, stability: 6 }
        },
        {
          label: 'Атаковать ослабленный сектор',
          desc: 'Воспользоваться замешательством противника.',
          effects: { military: -5, stability: 4 },
          hiddenChance: { chance: 0.55, label: 'Прорыв! Укреплённые позиции взяты.', effects: { military: 15, stability: 8 }, bad: false }
        },
        {
          label: 'Распространить листовки — усилить деморализацию',
          desc: 'Долгосрочное давление на мораль врага.',
          effects: { stability: 8, international: 5 }
        }
      ]
    },
    {
      id: 'ev_foreign_troops',
      category: 'military', catLabel: '⚔ ВОЕННОЕ',
      title: 'Иностранные войска на стороне режима',
      text: 'Первые колонны иностранных войск пересекли границу. Союзники режима выполняют своё обещание. Фронт получит серьёзное подкрепление. Нужно реагировать немедленно.',
      portrait: '🎖',
      weight: 2,
      choices: [
        {
          label: 'Поднять тревогу — мобилизовать все резервы',
          desc: 'Экстренная мобилизация. Стабильность пострадает.',
          effects: { military: 20, stability: -8, international: 5 }
        },
        {
          label: 'Обратиться к международному сообществу',
          desc: 'Дипломатическое давление на интервентов.',
          effects: { international: 18, stability: 5 }
        },
        {
          label: 'Организовать подполье в занятых районах',
          desc: 'Диверсии и саботаж против оккупантов.',
          effects: { military: 8, international: 8, stability: -3 }
        }
      ]
    },

    // ===== NEW EVENTS — ECONOMIC =====
    {
      id: 'ev_coal_strike',
      category: 'economic', catLabel: '🏭 ЭКОНОМИЧЕСКОЕ',
      title: 'Шахтёры требуют поддержки революции',
      text: 'Шахтёры угольных копей провинции Бьелов объявили забастовку. Они требуют признания революционных советов и справедливой оплаты труда. Производство остановлено. Ваш ответ определит отношения с рабочим классом севера.',
      portrait: '⛏',
      weight: 3,
      choices: [
        {
          label: 'Принять требования — признать совет шахтёров',
          desc: '+Поддержка и стабильность, временный ущерб производству.',
          effects: { stability: 12, international: 6, treasury: -1 }
        },
        {
          label: 'Предложить компромисс — частичное признание',
          desc: 'Умеренный результат, шахтёры возвращаются к работе.',
          effects: { stability: 6, treasury: 0 }
        },
        {
          label: 'Отказать — война не ждёт, нужен уголь',
          desc: 'Производство восстановлено, рабочие недовольны.',
          effects: { stability: -10, military: 5 }
        }
      ]
    },
    {
      id: 'ev_grain_surplus',
      category: 'economic', catLabel: '🏭 ЭКОНОМИЧЕСКОЕ',
      title: 'Богатый урожай в революционных провинциях',
      text: 'Осенний урожай в Полье и Краснове оказался рекордным. Амбары переполнены зерном. Крестьяне смотрят на революцию с надеждой — если обеспечить справедливое распределение, их поддержка вырастет.',
      portrait: '🌾',
      weight: 3,
      trigger: 'resources.stability > 35',
      choices: [
        {
          label: 'Организовать государственные амбары — взять под контроль',
          desc: '+Казна, плановое распределение.',
          effects: { treasury: 2, stability: 5 }
        },
        {
          label: 'Отдать излишки крестьянам и солдатам',
          desc: '+Поддержка и стабильность, без прямой прибыли.',
          effects: { stability: 14, military: 6 }
        },
        {
          label: 'Продать нейтральным странам — пополнить казну',
          desc: '+Казна и международная поддержка.',
          effects: { treasury: 3, international: 8, stability: -3 }
        }
      ]
    },
    {
      id: 'ev_factory_occupation',
      category: 'economic', catLabel: '🏭 ЭКОНОМИЧЕСКОЕ',
      title: 'Рабочие захватили завод режима',
      text: 'Рабочие крупнейшего металлургического завода в Нордбурге подняли красный флаг и заявили о переходе под контроль революции. Завод работает, но требует управления и защиты.',
      portrait: '🏭',
      weight: 2,
      choices: [
        {
          label: 'Прислать комиссара — взять под контроль',
          desc: 'Завод работает в интересах революции.',
          effects: { treasury: 2, military: 8, stability: 6 }
        },
        {
          label: 'Передать рабочему совету — самоуправление',
          desc: '+Поддержка, медленный рост производства.',
          effects: { stability: 14, international: 6 }
        },
        {
          label: 'Усилить охрану — режим попытается отбить',
          desc: 'Максимальная защита от контрудара.',
          effects: { military: 12, stability: 4, treasury: -1 }
        }
      ]
    },

    // ===== NEW EVENTS — SOCIAL =====
    {
      id: 'ev_intellectuals_join',
      category: 'social', catLabel: '✊ СОЦИАЛЬНОЕ',
      title: 'Интеллигенция встаёт на сторону революции',
      text: 'Группа известных профессоров, писателей и врачей опубликовала манифест в поддержку революции. Это резонанс на весь мир. Их авторитет может привлечь новых союзников — но может и раздражить часть радикального крыла.',
      portrait: '📜',
      weight: 3,
      choices: [
        {
          label: 'Включить в Совет — дать голос и легитимность',
          desc: '+Поддержка, международная реакция.',
          effects: { stability: 10, international: 12, military: -3 }
        },
        {
          label: 'Использовать для агитации и пропаганды',
          desc: '+Поддержка и мораль.',
          effects: { stability: 8, international: 6 }
        },
        {
          label: 'Принять формально — осторожность прежде всего',
          desc: 'Нейтральный результат, меньше рисков.',
          effects: { stability: 4, international: 4 }
        }
      ]
    },
    {
      id: 'ev_church_denounces',
      category: 'social', catLabel: '✊ СОЦИАЛЬНОЕ',
      title: 'Церковь осуждает революцию',
      text: 'Высший церковный собор выпустил официальное осуждение революции, назвав её "злом против традиций и веры". Это ударит по поддержке среди консервативных крестьян. Нужно реагировать.',
      portrait: '⛪',
      weight: 2,
      choices: [
        {
          label: 'Ответить публично — защитить революцию',
          desc: 'Укрепить позиции среди светской аудитории',
          effects: { stability: -5, international: 8, military: 3 }
        },
        {
          label: 'Найти умеренных священников — разделить церковь',
          desc: 'Хитрая политика. Медленный результат.',
          effects: { stability: 4, international: 5 }
        },
        {
          label: 'Игнорировать — не отвлекаться на риторику',
          desc: 'Никаких изменений.',
          effects: { stability: -3 }
        }
      ]
    },
    {
      id: 'ev_peasant_revolt_regime',
      category: 'social', catLabel: '✊ СОЦИАЛЬНОЕ',
      title: 'Крестьянские волнения в провинциях режима',
      text: 'Жестокий налоговый сбор вызвал стихийные бунты в трёх провинциях под контролем режима. Крестьяне жгут усадьбы помещиков. Режим перебрасывает войска на подавление — это шанс для революции.',
      portrait: '🌾',
      weight: 3,
      choices: [
        {
          label: 'Послать агитаторов — направить гнев против режима',
          desc: '+Поддержка в аграрных районах.',
          effects: { stability: 12, military: 8, international: 4 }
        },
        {
          label: 'Нанести удар пока враг отвлечён',
          desc: 'Военная атака в момент слабости противника.',
          effects: { military: -8, stability: 5 },
          hiddenChance: { chance: 0.6, label: 'Успех! Противник застигнут врасплох.', effects: { military: 18, stability: 6 }, bad: false }
        },
        {
          label: 'Поддержать крестьян продовольствием через подполье',
          desc: '+Поддержка, дорогостоящий жест.',
          effects: { stability: 8, treasury: -1, international: 6 }
        }
      ]
    },

    // ===== NEW EVENTS — DIPLOMATIC =====
    {
      id: 'ev_foreign_journalist',
      category: 'diplomatic', catLabel: '🌍 ДИПЛОМАТИЧЕСКОЕ',
      title: 'Иностранный журналист в лагере революции',
      text: 'Известный репортёр из нейтральной страны прибыл в революционный штаб. Его репортаж прочитают миллионы. Это огромная возможность рассказать правду о революции — или промолчать.',
      portrait: '📰',
      weight: 3,
      choices: [
        {
          label: 'Провести полный тур — максимальная открытость',
          desc: '+Большая международная поддержка.',
          effects: { international: 18, stability: 5 }
        },
        {
          label: 'Показать только выгодное — контроль нарратива',
          desc: '+Международная поддержка с меньшим риском.',
          effects: { international: 10, stability: 3 }
        },
        {
          label: 'Отказать — безопасность дороже',
          desc: 'Отсутствие медиаприсутствия.',
          effects: { international: -4 }
        }
      ]
    },
    {
      id: 'ev_embargo_regime',
      category: 'diplomatic', catLabel: '🌍 ДИПЛОМАТИЧЕСКОЕ',
      title: 'Иностранные державы вводят санкции против режима',
      text: 'Несколько нейтральных государств объявили экономическое эмбарго на поставки оружия режиму. Это беспрецедентный дипломатический удар. Режиму придётся тратить больше на нелегальные поставки.',
      portrait: '🌍',
      weight: 2,
      choices: [
        {
          label: 'Воспользоваться — ускорить переговоры с союзниками',
          desc: '+Международная поддержка и казна.',
          effects: { international: 15, treasury: 2, stability: 8 }
        },
        {
          label: 'Опубликовать список нарушителей эмбарго',
          desc: 'Дополнительное давление на режим.',
          effects: { international: 10, stability: 5 }
        },
        {
          label: 'Сосредоточиться на военных операциях',
          desc: 'Использовать момент слабости врага.',
          effects: { military: 15, stability: 4 }
        }
      ]
    },
    {
      id: 'ev_railway_workers',
      category: 'social', catLabel: '✊ СОЦИАЛЬНОЕ',
      title: 'Железнодорожники встали на сторону революции',
      text: 'Рабочие главного железнодорожного узла объявили, что отказываются перевозить правительственные войска и грузы. Они готовы открыть пути для революции. Логистика режима нарушена.',
      portrait: '🚂',
      weight: 3,
      choices: [
        {
          label: 'Использовать пути для снабжения фронта',
          desc: '+Армия и казна. Прямая военная выгода.',
          effects: { military: 15, treasury: 1, stability: 6 }
        },
        {
          label: 'Организовать переброску подкреплений',
          desc: 'Ускорить перемещение войск.',
          effects: { military: 20, stability: 4, treasury: -1 }
        },
        {
          label: 'Защитить железнодорожников — усилить гарнизон',
          desc: 'Сохранить преимущество надолго.',
          effects: { stability: 10, international: 6, military: 6 }
        }
      ]
    }
  ],

  /* ===========================================================
     DIFFICULTY SETTINGS
     =========================================================== */
  difficulty: {
    casual: {
      label: 'Народный (Casual)',
      eventFrequency: 25,
      aiSpeed: 0.5,
      startResources: { stability: 65, military: 150, treasury: 5, international: 50 }
    },
    normal: {
      label: 'Революционер (Normal)',
      eventFrequency: 40,
      aiSpeed: 1.0,
      startResources: { stability: 55, military: 120, treasury: 4, international: 40 }
    },
    hard: {
      label: 'Диктатура (Hard)',
      eventFrequency: 60,
      aiSpeed: 1.6,
      startResources: { stability: 45, military: 80, treasury: 3, international: 30 }
    }
  },

  /* ===========================================================
     SPEED SETTINGS — game tick intervals in ms
     =========================================================== */
  speeds: [0, 3000, 1500, 600, 200],  // index 0 = paused
  speedLabels: ['ПАУЗА', 'МЕДЛЕННО', 'СРЕДНЕ', 'БЫСТРО', '⚡ ОЧЕНЬ БЫСТРО'],

  /* ===========================================================
     ENDINGS
     =========================================================== */
  endings: [
    {
      id: 'perfect_victory',
      type: 'victory',
      title: 'ТРИУМФ РЕВОЛЮЦИИ',
      condition: s => s.controlPercent >= 90 && s.r.stability >= 60 && s.r.treasury >= 4,
      text: 'Красное знамя развевается над Валоградом. Режим низложен, его вожди преданы суду народа. Промышленность переходит под контроль рабочих советов. Народ ликует. Мы победили здесь — но война за выживание человечества только начинается. Следующая глава истории — за нами.'
    },
    {
      id: 'military_victory',
      type: 'victory',
      title: 'ВОЕННАЯ ПОБЕДА',
      condition: s => s.controlPercent >= 85 && s.r.military >= 200,
      text: 'Армия революции разгромила режим. Столица пала. Но победа досталась дорогой ценой — народная поддержка невысока, промышленность разрушена. Впереди — долгий путь восстановления. Сможет ли революция стать чем-то большим, чем просто сменой власти?'
    },
    {
      id: 'authoritarian_coup',
      type: 'neutral',
      title: 'РЕВОЛЮЦИЯ ПОЖИРАЕТ СВОИХ ДЕТЕЙ',
      condition: s => s.r.stability <= 5 && s.controlPercent >= 70,
      text: 'Революция победила. Но народ боится новых правителей не меньше, чем прежних. Чистки, жёсткая дисциплина, военная необходимость — всё это превратило освободительное движение в новый режим. Флаг сменился, но тюрьмы остались. История скажет своё слово.'
    },
    {
      id: 'stalemate',
      type: 'neutral',
      title: 'ХОЛОДНАЯ ГРАЖДАНСКАЯ ВОЙНА',
      condition: s => s.controlPercent >= 35 && s.controlPercent < 65 && s.daysPassed > 1200,
      text: 'Страна разделена. На севере — режим, на юге — революция. Линия фронта застыла. Переговоры бессмысленны, победа недостижима. Народ живёт в постоянном страхе. Это не конец — это ловушка без выхода. Или второй шанс?'
    },
    {
      id: 'defeat_territory',
      type: 'defeat',
      title: 'РЕВОЛЮЦИЯ РАЗГРОМЛЕНА',
      condition: s => s.controlPercent <= 0,
      text: 'Последний оплот пал. Территория революции потеряна полностью. Лидеры захвачены или расстреляны. Режим устроил показательные процессы. Народ запуган. Но семена, посеянные революцией, не умирают — они уходят в землю, чтобы взойти снова.'
    },
    {
      id: 'defeat_support',
      type: 'defeat',
      title: 'НАРОД ОТВЕРНУЛСЯ',
      condition: s => s.r.stability <= 0,
      text: 'Революция без народа — лишь вооружённая банда. Поддержка иссякла полностью. Бойцы дезертируют. Народ не верит ни революции, ни режиму — он просто хочет покоя. Движение распалось изнутри. Режим не победил — победила усталость.'
    }
  ]
};

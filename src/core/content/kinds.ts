import { type Text, t } from '../i18n';
import type { Entry } from '../modFiles';
import { CATALOG, type Shape, fieldsOf, fieldsOfKind } from './catalog';

export type KindGroup = 'events' | 'foes' | 'items' | 'people' | 'player' | 'world' | 'map';

export const GROUP_LABELS: Record<KindGroup, Text> = {
  events: { vi: 'Sự kiện, bí cảnh', en: 'Events and secret realms' },
  foes: { vi: 'Kẻ địch', en: 'Enemies' },
  items: { vi: 'Vật phẩm, chế tạo', en: 'Items and crafting' },
  people: { vi: 'Nhân vật, hội thoại', en: 'People and dialogue' },
  player: { vi: 'Người chơi', en: 'The player' },
  world: { vi: 'Thế giới', en: 'The world' },
  map: { vi: 'Bản đồ, thời tiết', en: 'Maps and weather' },
};

export interface KindInfo {
  kind: string;
  group: KindGroup;
  label: Text;
  /**
   * `change`: the game looks these up by fixed names, so a mod changes the existing entries.
   * `only_change`: the game refuses new ones.
   */
  mode?: 'change' | 'only_change';
}

const KIND_LINES: Array<[kind: string, group: KindGroup, vi: string, en: string, mode?: KindInfo['mode']]> = [
  ['ev', 'events', 'Sự kiện, gặp gỡ, cửa hàng', 'Event, encounter, shop'],
  ['chain', 'events', 'Chuỗi sự kiện', 'Event chain'],
  ['bc.khuon', 'events', 'Bí cảnh', 'Secret realm'],
  ['world', 'events', 'Thế cục', 'World affair'],
  ['nghi_su', 'events', 'Việc nghị sự tông, tộc', 'Council matter'],
  ['bc.duong', 'events', 'Lời kể dọc đường bí cảnh', 'Secret realm road text', 'change'],
  ['bc.dai', 'events', 'Đại bí cảnh', 'Great secret realm', 'change'],
  ['enemy', 'foes', 'Kẻ địch', 'Enemy'],
  ['chieu', 'foes', 'Chiêu của địch', 'Enemy skill'],
  ['ho_quai', 'foes', 'Họ quái', 'Monster family'],
  ['toc', 'foes', 'Tộc yêu', 'Demon tribe', 'only_change'],
  ['item', 'items', 'Vật phẩm mọi loại', 'Item of any type'],
  ['dp', 'items', 'Bí phương luyện chế', 'Crafting recipe'],
  ['loot', 'items', 'Bảng rơi', 'Loot table'],
  ['brew', 'items', 'Công thức ủ rượu, sao trà', 'Brewing recipe'],
  ['nghi_thuc', 'items', 'Nghi thức tạo linh sủng', 'Familiar ritual'],
  ['bo', 'items', 'Bộ đồ', 'Item set'],
  ['cong_pham', 'items', 'Bảng cống phẩm', 'Imperial tribute table', 'change'],
  ['kho_phu', 'items', 'Bảng kho phủ', 'Manor treasury table', 'change'],
  ['npc', 'people', 'Nhân vật', 'Character'],
  ['role', 'people', 'Vai người ở thôn trấn', 'Townsperson role'],
  ['talk', 'people', 'Lời trò chuyện', 'Conversation lines'],
  ['debate', 'people', 'Lời luận đạo', 'Dao debate lines'],
  ['taste', 'people', 'Sở thích quà', 'Gift preference'],
  ['favor', 'people', 'Lời nhờ vả', 'Favor request lines'],
  ['favor_fetch', 'people', 'Món hay nhờ tìm', 'Favor: item to fetch'],
  ['favor_pay', 'people', 'Món trả ơn', 'Favor: reward'],
  ['bang_ten', 'people', 'Bảng tên', 'Name table', 'change'],
  ['school_line', 'people', 'Lời theo quan hệ phái', 'School relation lines'],
  ['origin', 'player', 'Xuất thân', 'Origin'],
  ['the_chat', 'player', 'Thể chất', 'Physique'],
  ['danh_hieu', 'player', 'Danh hiệu cá nhân', 'Personal title'],
  ['title', 'player', 'Hiệu theo danh tiếng', 'Fame title'],
  ['thanh_tuu', 'player', 'Thành tựu', 'Achievement'],
  ['mo_khoa', 'player', 'Mở khóa ở Vong Xuyên', 'Wangchuan Ferry unlock'],
  ['chuong', 'player', 'Đạo chướng', 'Dao obstacle'],
  ['linh_can', 'player', 'Phẩm linh căn', 'Spiritual root grade', 'change'],
  ['school', 'player', 'Phái', 'School', 'change'],
  ['y_canh_nhanh', 'player', 'Nhánh ý cảnh', 'Intent branch', 'change'],
  ['lore', 'world', 'Mảnh Tiên lộ', 'Lore fragment'],
  ['noi', 'world', 'Loại nơi chốn', 'Place type'],
  ['dac_trung', 'world', 'Đặc trưng thành trấn', 'Town feature'],
  ['bien', 'world', 'Biến thế giới', 'World variable'],
  ['the_luc', 'world', 'Nét và tin thế lực', 'Faction life'],
  ['danh_hieu_tl', 'world', 'Danh hiệu thế lực', 'Faction title'],
  ['tn', 'world', 'Thuật ngữ', 'Glossary term'],
  ['quoc', 'world', 'Nước', 'Country', 'only_change'],
  ['slot', 'world', 'Điểm ngoài biển', 'Outer-sea point', 'change'],
  ['haven', 'world', 'Nơi của hải tộc', 'Sea-tribe settlement', 'change'],
  ['tower', 'world', 'Vô Nhai Uyên', 'Wuya Abyss tower', 'change'],
  ['glut', 'world', 'Lời lạm phát', 'Market glut lines', 'change'],
  ['ban_do', 'map', 'Bản đồ bí cảnh', 'Secret realm map'],
  ['ban_do_mau', 'map', 'Phong cách vẽ bản đồ', 'Map render style'],
  ['ban_do_biome', 'map', 'Vùng sinh thái', 'Map biome'],
  ['ban_do_bang', 'map', 'Bảng tra vùng sinh thái', 'Map biome table'],
  ['ban_do_noi', 'map', 'Bộ nơi chốn của bản đồ', 'Map place set'],
  ['map_air', 'map', 'Không khí trên bản đồ', 'Map air effect'],
  ['weather', 'map', 'Khí hậu', 'Climate zone'],
];

export const KINDS: KindInfo[] = KIND_LINES.map(([kind, group, vi, en, mode]) => ({ kind, group, label: { vi, en }, mode }));
const BY_KIND = new Map(KINDS.map((k) => [k.kind, k]));
export const kindInfo = (kind: string): KindInfo | undefined => BY_KIND.get(kind);
export const countInGame = (kind: string) => CATALOG.counts[kind] ?? 0;

/** Folder of the base game's content that holds a kind. Only for order: the game reads the kind from the id. */
export const folderOf = (kind: string) =>
  ({ ev: 'encounters', chain: 'chains', enemy: 'enemies', chieu: 'enemy_skills', item: 'items', dp: 'recipes', npc: 'npc', bo: 'sets', 'bc.khuon': 'secret_realms', ban_do: 'secret_realms', world: 'world' })[kind] ?? kind.replace('.', '_');

/* ------------------------------------------------------------------------------------------------------------------ */
/* Starting points                                                                                                     */
/* ------------------------------------------------------------------------------------------------------------------ */

export interface Preset {
  key: string;
  kind: string;
  label: Text;
  hint?: Text;
  /** Makes one or more linked entries. `id` turns a kind and a short name into a free id of the mod. */
  make: (id: (kind: string, slug: string) => string) => Entry[];
}

const leave = () => ({ text: t('Bỏ đi', 'Walk away'), effects: [{ time: 0.01 }] });

export const PRESETS: Preset[] = [
  {
    key: 'find',
    kind: 'ev',
    label: { vi: 'Gặp được vật', en: 'Find something' },
    hint: { vi: 'Một cảnh ngắn cho một món ngẫu nhiên hợp cảnh giới', en: 'A short scene that gives a random item fit for the realm' },
    make: (id) => [
      {
        id: id('ev', 'ky_ngo'),
        kind: 'event',
        name: t('Khe đá phát sáng', 'A glowing crevice'),
        tags: { place: ['wilderness'], realm: [0, 2] },
        weight: 2,
        limits: { cooldown_years: 5 },
        vars: { vat: { from: 'item', type: 'herb', realm: [-1, 0] } },
        text: t('Bên khe đá ngoài {dia_danh} có ánh sáng lập lòe. Lại gần thì thấy một gốc {vat}.', 'Light flickers from a crevice outside {dia_danh}. Up close you see {vat}.'),
        choices: [{ text: t('Hái {vat}', 'Pick {vat}'), effects: [{ add_item: '{vat}' }, { time: 0.02 }] }, leave()],
      },
    ],
  },
  {
    key: 'fight',
    kind: 'ev',
    label: { vi: 'Gặp kẻ địch', en: 'Fight an enemy' },
    hint: { vi: 'Đánh với yêu thú, thắng thì có linh thạch', en: 'Fight a beast, win spirit stones' },
    make: (id) => [
      {
        id: id('ev', 'giao_chien'),
        kind: 'battle',
        name: t('Yêu thú chặn lối', 'A beast blocks the way'),
        tags: { place: ['wilderness'], realm: [0, 1] },
        weight: 2,
        vars: { yeu: { from: 'enemy', type: 'demon_beast', realm: [0, 0] } },
        text: t('{yeu} từ bụi rậm bước ra, gầm gừ nhìn ngươi.', '{yeu} steps out of the brush and growls at you.'),
        choices: [{ text: t('Nghênh chiến', 'Fight'), effects: [{ combat: '{yeu}' }, { spirit_stones: { amount_tier: 1 }, if: 'won' }] }, leave()],
      },
    ],
  },
  {
    key: 'test',
    kind: 'ev',
    label: { vi: 'Sự kiện có phép thử', en: 'Event with a check' },
    hint: { vi: 'Kết quả tùy chỉ số của người chơi', en: 'The result depends on a stat of the player' },
    make: (id) => [
      {
        id: id('ev', 'bia_co'),
        kind: 'event',
        name: t('Bia cổ', 'An old stele'),
        tags: { place: ['ruins', 'old_ruins'] },
        weight: 1,
        limits: { per_life: 1 },
        text: t('Tấm bia cổ khắc đầy chữ triện, ý cảnh ẩn hiện giữa nét khắc.', 'The old stele is covered in seal script, and an intent flickers between the strokes.'),
        choices: [
          {
            text: t('Ngồi xuống tham ngộ', 'Sit down and study it'),
            check: { tested_stat: 'comprehension', difficulty: '+0' },
            success: [{ cultivation: 0.2 }, { log: t('Ngươi hiểu ra đôi phần.', 'You understand part of it.') }],
            failure: [{ injury: 1 }, { log: t('Ý cảnh phản chấn, ngực ngươi nhói đau.', 'The intent strikes back and your chest aches.') }],
          },
          leave(),
        ],
      },
    ],
  },
  {
    key: 'talk',
    kind: 'ev',
    label: { vi: 'Hội thoại nhiều cảnh', en: 'Conversation with scenes' },
    hint: { vi: 'Hỏi đáp qua lại rồi mới chọn', en: 'Ask, hear the answer, then choose' },
    make: (id) => [
      {
        id: id('ev', 'lao_gia'),
        kind: 'event',
        name: t('Lão giả bên đường', 'The old man by the road'),
        tags: { place: ['village', 'town'] },
        weight: 1,
        limits: { per_life: 1 },
        vars: { lao: { from: 'person', form_of_address: 'old' } },
        text: t('{lao} ngồi bên đường, thấy ngươi thì vẫy tay.', '{lao} sits by the road and waves at you.'),
        choices: [{ text: t('Hỏi chuyện', 'Talk'), effects: [{ say: { ai: '{lao}', text: t('Tiểu hữu có muốn nghe chuyện xưa không?', 'Young friend, would you hear an old story?') } }, { goto_scene: 'nghe' }] }, leave()],
        scenes: {
          nghe: {
            text: t('Lão giả chờ câu trả lời.', 'The old man waits for your answer.'),
            choices: [{ text: t('Ngồi nghe', 'Sit and listen'), effects: [{ time: 0.01 }, { cultivation: 0.05 }] }, leave()],
          },
        },
      },
    ],
  },
  {
    key: 'shop',
    kind: 'ev',
    label: { vi: 'Cửa hàng', en: 'Shop' },
    hint: { vi: 'Luôn mở ở phường thị, hàng đổi mỗi năm', en: 'Always open in markets, new stock every year' },
    make: (id) => [
      {
        id: id('ev', 'cua_hang'),
        kind: 'shop',
        utility: true,
        location: true,
        group_key: 'trade',
        interface: 'shop',
        name: t('Tiệm đan dược', 'Pill shop'),
        tags: { place: ['market'] },
        text: t('Kệ gỗ xếp đầy bình sứ, mùi thuốc thoang thoảng.', 'Porcelain bottles fill the shelves and the air smells of medicine.'),
        shelves: [
          { type: 'pill', number: [3, 5], realm: [-1, 0] },
          { type: 'herb', number: [2, 4], realm: [-1, 0] },
        ],
        choices: [{ text: t('Rời tiệm', 'Leave'), effects: [] }],
      },
    ],
  },
  {
    key: 'bounty',
    kind: 'ev',
    label: { vi: 'Việc treo thưởng', en: 'Bounty' },
    hint: { vi: 'Hiện trên bảng treo thưởng ở thôn trấn', en: 'Appears on the bounty board of towns' },
    make: (id) => [
      {
        id: id('ev', 'treo_thuong'),
        kind: 'battle',
        name: t('Trừ hại', 'Clear the beast'),
        tags: { place: ['village', 'town'] },
        vars: { yeu: { from: 'enemy', type: 'demon_beast', realm: [0, 0] } },
        bounty: { name: t('Trừ {yeu} ở {dia_danh}', 'Clear {yeu} at {dia_danh}'), reward: 2, reputation: 1, deadline: 3, favor: 'slay' },
        text: t('Ngươi lần theo dấu chân tới chỗ {yeu} ẩn nấp.', 'You follow the tracks to where {yeu} hides.'),
        choices: [{ text: t('Ra tay', 'Strike'), effects: [{ combat: '{yeu}' }, { bounty_done: true, if: 'won' }] }, { text: t('Quay về', 'Go back'), effects: [] }],
      },
    ],
  },
  {
    key: 'ambush',
    kind: 'ev',
    label: { vi: 'Chặn đường', en: 'Ambush on the road' },
    hint: { vi: 'Tự ập tới lúc người chơi đi xa', en: 'Comes to the player while travelling' },
    make: (id) => [
      {
        id: id('ev', 'chan_duong'),
        kind: 'battle',
        incident: 'on_the_road',
        name: t('Cướp đường', 'Robbers'),
        tags: { realm: [0, 2] },
        weight: 1,
        limits: { cooldown_years: 10 },
        vars: { cuop: { from: 'enemy', type: 'cultivator', realm: [0, 0], tag: ['bandit'] } },
        instigator: 'cuop',
        text: t('{cuop} nhảy ra chắn giữa đường, đòi tiền mãi lộ.', '{cuop} jumps into the road and demands a toll.'),
        choices: [
          { text: t('Đánh', 'Fight'), effects: [{ combat: '{cuop}', self_defense: true }] },
          { text: t('Nộp linh thạch', 'Pay'), effects: [{ spirit_stones: { amount_tier: -1 } }] },
        ],
      },
    ],
  },
  {
    key: 'chain',
    kind: 'chain',
    label: { vi: 'Chuỗi hai bước', en: 'Two-step chain' },
    hint: { vi: 'Sự kiện mở đầu hẹn gặp lại sau vài năm', en: 'An opening event leads to another one years later' },
    make: (id) => {
      const chain = id('chain', 'duyen_xua');
      const [first, last] = [id('ev', 'duyen_xua_1'), id('ev', 'duyen_xua_2')];
      return [
        { id: chain, name: t('Duyên xưa', 'An old bond'), steps: { 1: { encounter: first }, 2: { encounter: last, delay_years: [2, 4] } } },
        {
          id: first,
          kind: 'event',
          name: t('Kẻ bị thương', 'A wounded stranger'),
          tags: { place: ['wilderness'] },
          weight: 1,
          limits: { per_life: 1 },
          text: t('Một người áo xám nằm bên suối, hơi thở mong manh.', 'A stranger in grey lies by the stream, barely breathing.'),
          choices: [
            { text: t('Cứu chữa', 'Help'), effects: [{ time: 0.1 }, { start_chain: chain }, { advance_chain: chain }] },
            leave(),
          ],
        },
        {
          id: last,
          kind: 'event',
          weight: 0,
          name: t('Người áo xám trở lại', 'The stranger returns'),
          text: t('Người áo xám năm nào đứng chờ ngươi, tay nâng một hộp gỗ.', 'The stranger from years ago waits for you with a wooden box.'),
          choices: [{ text: t('Nhận hộp', 'Take the box'), effects: [{ spirit_stones: { amount_tier: 3 } }, { advance_chain: { id: chain, end: true } }] }],
        },
      ];
    },
  },
  {
    key: 'realm',
    kind: 'bc.khuon',
    label: { vi: 'Bí cảnh đủ bốn phần', en: 'Secret realm with all four parts' },
    hint: { vi: 'Bản đồ, khuôn, cửa vào và hai sự kiện bên trong', en: 'Map, template, entrance and two events inside' },
    make: (id) => {
      const realm = id('bc.khuon', 'dong_thien');
      const map = id('ban_do', 'dong_thien');
      const [door, field, core] = [id('ev', 'dong_thien'), id('ev', 'dong_thien_duoc'), id('ev', 'dong_thien_loi')];
      const stay = { realm_days: { days: 0, done: false } };
      return [
        { id: realm, name: t('Động Thiên', 'Cave Heaven'), type: door, map, zone_count: [8, 10], day_limit: 20, time_ratio: 1, zone_kinds: { herb_field: 3, lair: 2, hall: 1 }, exit: 'exit_gate', core },
        { id: map, name: t('Động Thiên', 'Cave Heaven'), landmass: { shape: 'continent' }, biome_table: 'duoc_vien', has_lakes: true, rivers: 3, art_style: 'bc_van_duoc_vien' },
        {
          id: door,
          kind: 'secret_realm',
          utility: true,
          group_key: 'exploration',
          location: true,
          name: t('Động Thiên', 'Cave Heaven'),
          tags: { place: ['abode'], realm: [0, 5] },
          limits: { cooldown_years: 5 },
          text: t('Vách đá sau động phủ nứt một khe sáng.', 'A bright crack opens in the cliff behind your abode.'),
          choices: [{ text: t('Bước vào', 'Step in'), effects: [{ enter_secret_realm: { template: realm } }] }, { text: t('Để sau', 'Later'), effects: [] }],
        },
        {
          id: field,
          kind: 'event',
          weight: 0,
          name: t('Ruộng thuốc hoang', 'Wild herb field'),
          tags: { place: ['secret_realm'], realm_zones: ['herb_field'], secret_realm: [realm.slice('bc.khuon.'.length)] },
          vars: { thao: { from: 'item', type: 'herb', realm: [-1, 0] } },
          text: t('Giữa đám cỏ cao ngang gối còn một gốc {thao}.', 'One {thao} still grows in the knee-high grass.'),
          choices: [{ text: t('Hái {thao}', 'Pick {thao}'), effects: [{ add_item: '{thao}' }] }, { text: t('Để yên', 'Leave it'), effects: [stay] }],
        },
        {
          id: core,
          kind: 'event',
          weight: 0,
          name: t('Linh tuyền', 'Spirit spring'),
          tags: { place: ['secret_realm'] },
          vars: { thu: { from: 'enemy', type: 'demon_beast', realm: [0, 0], by_terrain: false } },
          text: t('{thu} nằm bên dòng linh tuyền, thấy người thì đứng dậy.', '{thu} lies by the spirit spring and gets up when it sees you.'),
          choices: [
            { text: t('Đánh {thu}', 'Fight {thu}'), effects: [{ combat: '{thu}', enemy_rank: 'elite' }, { spirit_stones: { amount_tier: 2 }, if: 'won' }] },
            { text: t('Lui ra', 'Back away'), effects: [stay] },
          ],
        },
      ];
    },
  },
  {
    key: 'affair',
    kind: 'world',
    label: { vi: 'Thế cục', en: 'World affair' },
    hint: { vi: 'Chuyện lớn kéo dài vài năm ở một vùng', en: 'Something big that lasts some years in an area' },
    make: (id) => [
      {
        id: id('world', 'hoi_lon'),
        name: t('Hội lớn', 'A great fair'),
        group_key: 'le_hoi',
        applies_to: { place: ['city', 'capital'] },
        per_century: 5,
        lasts_years: [1, 2],
        rumor_line: t('Nghe nói {dia_danh} đang mở hội lớn.', 'They say a great fair is held at {dia_danh}.'),
      },
    ],
  },
  {
    key: 'beast',
    kind: 'enemy',
    label: { vi: 'Yêu thú', en: 'Demon beast' },
    make: (id) => [
      {
        id: id('enemy', 'yeu_thu'),
        name: t('Thanh Lân Xà', 'Azure Scale Serpent'),
        type: 'demon_beast',
        realm: 1,
        element: ['wood'],
        terrain: ['forest'],
        agility_stat: 8,
        description: t('Rắn lớn vảy xanh, ẩn mình trong bụi rậm chờ mồi.', 'A large green-scaled serpent that waits in the brush.'),
        drops: [{ spirit_stones: 10 }],
      },
    ],
  },
  {
    key: 'cultivator',
    kind: 'enemy',
    label: { vi: 'Tu sĩ', en: 'Cultivator' },
    make: (id) => [
      {
        id: id('enemy', 'tu_si'),
        name: t('Tán tu áo đen', 'Black-robed Cultivator'),
        type: 'cultivator',
        style: 'rogue_cultivator',
        realm: 1,
        minor_stage: 1,
        element: ['dark'],
        ai: 'calculating',
        agility_stat: 10,
        description: t('Kẻ độc hành, ra tay nhanh gọn.', 'A loner who strikes fast.'),
        drops: [{ spirit_stones: 20 }],
      },
    ],
  },
  {
    key: 'boss',
    kind: 'enemy',
    label: { vi: 'Boss kèm chiêu riêng', en: 'Boss with its own skill' },
    make: (id) => {
      const skill = id('chieu', 'dia_liet');
      return [
        {
          id: id('enemy', 'boss'),
          name: t('Hắc Sơn Quân', 'Lord of Black Mountain'),
          type: 'demon_beast',
          realm: 2,
          enemy_rank: 'boss',
          boss_style: 'burst',
          element: ['earth'],
          innate_traits: ['stone_skin'],
          agility_stat: 12,
          skills: [skill],
          description: t('Chúa một vùng núi, da như đá đen.', 'The lord of a mountain range, with skin like black stone.'),
          drops: [{ spirit_stones: 80 }],
        },
        { id: skill, name: t('Địa Liệt', 'Earth Split'), skill_type: 'attack', skill_power: 1.4, cooldown: 3, element: 'earth', effects: [{ kind: 'sunder', turns: 2, ratio: 0.2, chance: 0.5 }] },
      ];
    },
  },
  {
    key: 'skill',
    kind: 'chieu',
    label: { vi: 'Chiêu công', en: 'Attack skill' },
    make: (id) => [{ id: id('chieu', 'cong'), name: t('Trảo Kích', 'Claw Strike'), skill_type: 'attack', skill_power: 1, cooldown: 1 }],
  },
  {
    key: 'control',
    kind: 'chieu',
    label: { vi: 'Chiêu khống chế', en: 'Control skill' },
    make: (id) => [{ id: id('chieu', 'khong_che'), name: t('Triền Ti', 'Binding Silk'), skill_type: 'crowd_control', skill_power: 0.6, cooldown: 3, controlChance: 0.5, controlTurns: 1 }],
  },
  {
    key: 'family',
    kind: 'ho_quai',
    label: { vi: 'Họ quái', en: 'Monster family' },
    make: (id) => [
      { id: id('ho_quai', 'ho'), name: t('Thạch Tinh', 'Stone Sprites'), monster_group: 'spirit_monsters', terrain: ['mountains'], element: ['earth'], drops: [], description: t('Đá lâu năm thành tinh.', 'Old stones that came to life.') },
    ],
  },
  ...(
    [
      ['heal', 'Đan trị thương trong trận', 'Healing pill for battle', { type: 'pill', battle_stats: { max_hp: 0.3 } }, 'Hồi Xuân Đan', 'Spring Return Pill'],
      ['cultivate', 'Đan tu luyện', 'Cultivation pill', { type: 'pill', cultivate: { cultivation_speed: 0.2, years: 5 } }, 'Tụ Khí Đan', 'Qi Gathering Pill'],
      ['breakthrough', 'Đan đột phá', 'Breakthrough pill', { type: 'pill', breakthrough: { rate: 0.1 } }, 'Phá Chướng Đan', 'Barrier Breaking Pill'],
      ['herb', 'Linh dược', 'Herb', { type: 'herb', element: ['wood'], terrain: ['forest'] }, 'Thanh Linh Thảo', 'Azure Spirit Grass'],
      ['material', 'Nguyên liệu', 'Material', { type: 'material', element: ['metal'], terrain: ['mountains'] }, 'Hàn Thiết', 'Cold Iron'],
      ['beast_material', 'Yêu tài', 'Beast material', { type: 'beast_material' }, 'Lân Phiến', 'Serpent Scale'],
      ['talisman', 'Phù công', 'Attack talisman', { type: 'talisman', element: ['fire'], battle_stats: { skills: { skill_power: 1, skill_type: 'attack' } } }, 'Hỏa Phù', 'Fire Talisman'],
      ['shield', 'Phù hộ thân', 'Shield talisman', { type: 'talisman', element: ['earth'], battle_stats: { in_favor: 0.15 } }, 'Kim Cương Phù', 'Vajra Talisman'],
      ['storage', 'Túi trữ vật', 'Storage bag', { type: 'storage', storage: 10 }, 'Túi Càn Khôn', 'Cosmos Bag'],
      ['tool', 'Dụng cụ luyện chế', 'Crafting tool', { type: 'tool', tool: 'alchemy' }, 'Tử Đồng Lô', 'Copper Furnace'],
      ['vehicle', 'Phương tiện', 'Vehicle', { type: 'vehicle', travel: 1.2 }, 'Linh Câu', 'Spirit Horse'],
      ['exotic_flame', 'Dị hỏa', 'Exotic flame', { type: 'exotic_flame', element: ['fire'], exotic_flame: 10, exotic_flame_style: 'burn', hint: 'Nơi lòng đất nóng bỏng.' }, 'Xích Viêm', 'Crimson Flame'],
      ['formation_plate', 'Trận bàn', 'Formation plate', { type: 'formation_plate', element: ['earth'], formations: { style: 'ward' } }, 'Hộ Thân Trận Bàn', 'Ward Plate'],
      ['specialty', 'Đặc sản', 'Specialty', { type: 'specialty' }, 'Trà Sơn', 'Mountain Tea'],
      ['other', 'Vật khác', 'Other item', { type: 'other' }, 'Ngọc Bội', 'Jade Pendant'],
    ] as Array<[string, string, string, Entry, string, string]>
  ).map(
    ([key, vi, en, fields, nameVi, nameEn]): Preset => ({
      key,
      kind: 'item',
      label: { vi, en },
      make: (id) => [{ id: id('item', key), name: t(nameVi, nameEn), grade_level: 1, realm: 0, price: 10, description: t('Vật phẩm của mod.', 'An item of this mod.'), ...structuredClone(fields) }],
    }),
  ),
  {
    key: 'recipe',
    kind: 'dp',
    label: { vi: 'Bí phương kèm đan và cuộn dạy', en: 'Recipe with its pill and scroll' },
    hint: { vi: 'Cuộn bí phương dùng thì học được công thức', en: 'Using the scroll teaches the recipe' },
    make: (id) => {
      const recipe = id('dp', 'bi_phuong');
      const [pill, herb, scroll] = [id('item', 'dan'), id('item', 'duoc'), id('item', 'cuon')];
      const common = { grade_level: 1, realm: 0 };
      return [
        { id: recipe, profession: 'alchemy', name: t('Bí phương Hồi Khí Đan', 'Recipe: Qi Return Pill'), produces: pill, main_materials: [{ id: herb, number: 2 }], spirit_stones: 2, description: t('Hai gốc linh thảo, lửa nhỏ.', 'Two herbs over a low fire.') },
        { id: pill, name: t('Hồi Khí Đan', 'Qi Return Pill'), type: 'pill', ...common, price: 15, battle_stats: { spiritual_power: 2 }, description: t('Bổ linh lực giữa trận.', 'Restores spiritual power in battle.') },
        { id: herb, name: t('Linh Vụ Thảo', 'Mist Grass'), type: 'herb', ...common, price: 5, element: ['wood'], terrain: ['forest'], description: t('Cỏ mọc nơi sương dày.', 'Grass that grows in thick mist.') },
        { id: scroll, name: t('Cuộn Hồi Khí Đan', 'Scroll: Qi Return Pill'), type: 'recipe', ...common, price: 30, teach: recipe, description: t('Ghi cách luyện Hồi Khí Đan.', 'Describes how to make the Qi Return Pill.') },
      ];
    },
  },
  { key: 'loot', kind: 'loot', label: { vi: 'Bảng rơi', en: 'Loot table' }, make: (id) => [{ id: id('loot', 'bang'), entries: [{ type: 'beast_material', realm: [-1, 0], pick_weight: 3 }, { type: 'artifact', realm: [-1, 0], pick_weight: 1, rare_grade: true }] }] },
  {
    key: 'brew',
    kind: 'brew',
    label: { vi: 'Công thức ủ rượu', en: 'Wine recipe' },
    make: (id) => {
      const wine = id('item', 'ruou');
      return [
        { id: id('brew', 'ruou'), vessel: 'jar', brew_years: 2, inputs: [{ kind: 'linh_duoc', count: 3 }], output: { item: wine, count: 2 } },
        { id: wine, name: t('Linh Tửu', 'Spirit Wine'), type: 'other', grade_level: 2, realm: 1, price: 40, description: t('Rượu ủ từ linh dược.', 'Wine brewed from herbs.') },
      ];
    },
  },
  { key: 'ritual', kind: 'nghi_thuc', label: { vi: 'Nghi thức', en: 'Ritual' }, make: (id) => [{ id: id('nghi_thuc', 'nghi_thuc'), name: t('Thông Linh', 'Spirit Link'), type: 'beast', extra_materials: [], duration: 1, description: t('Nghi thức gọi linh sủng.', 'A ritual that calls a familiar.') }] },
  {
    key: 'npc',
    kind: 'npc',
    label: { vi: 'Người qua đường', en: 'Passer-by' },
    make: (id) => [
      { id: id('npc', 'nguoi'), type: 'passer_by', form_of_address: t('lão giả bên vệ đường', 'the old man by the road'), age: [50, 80], realm: [1, 2], gender: 'male', meeting_line: t('Tiểu hữu, dừng bước đã.', 'Young friend, wait a moment.'), bio: t('Một tán tu già.', 'An old rogue cultivator.') },
    ],
  },
  { key: 'role', kind: 'role', label: { vi: 'Khách ở thôn trấn', en: 'Visitor in towns' }, make: (id) => [{ id: id('role', 'khach'), name: t('Người kể chuyện', 'Storyteller'), type: 'guest', age: [20, 60], pick_weight: { town: 1, city: 2 }, hint: [t('Người kể chuyện gõ phách, khách vây quanh.', 'The storyteller beats time while a crowd gathers.')] }] },
  { key: 'talk', kind: 'talk', label: { vi: 'Câu trò chuyện', en: 'Small talk' }, make: (id) => [{ id: id('talk', 'chuyen'), type: 'small_talk', lines: [t('Dạo này trời hay đổ mưa.', 'It has been raining a lot.')] }] },
  { key: 'debate', kind: 'debate', label: { vi: 'Lời luận đạo', en: 'Debate lines' }, make: (id) => [{ id: id('debate', 'luan_dao'), result: 'luan_dao', lines: [t('Đạo hữu nói rất phải.', 'Well said, fellow Daoist.')] }] },
  { key: 'taste', kind: 'taste', label: { vi: 'Sở thích quà', en: 'Gift preference' }, make: (id) => [{ id: id('taste', 'thich'), name: t('linh thảo', 'herbs'), likes: { type: ['herb'] } }] },
  { key: 'favor', kind: 'favor', label: { vi: 'Lời nhờ vả', en: 'Favor request' }, make: (id) => [{ id: id('favor', 'nho'), favor_kind: 'fetch', type: 'ask_favor', lines: [t('Ngươi tìm giúp ta {n} {vat} được không?', 'Could you find me {n} {vat}?')] }] },
  { key: 'favor_fetch', kind: 'favor_fetch', label: { vi: 'Món hay nhờ tìm', en: 'Items to fetch' }, make: (id) => [{ id: id('favor_fetch', 'tim'), role: ['herbalist'], type: ['herb'] }] },
  { key: 'favor_pay', kind: 'favor_pay', label: { vi: 'Món trả ơn', en: 'Reward items' }, make: (id) => [{ id: id('favor_pay', 'tra'), role: ['herbalist'], type: ['pill'] }] },
  {
    key: 'origin',
    kind: 'origin',
    label: { vi: 'Xuất thân', en: 'Origin' },
    make: (id) => [
      { id: id('origin', 'xuat_than'), name: t('Con nhà thợ săn', "Hunter's Child"), description: t('Lớn lên giữa núi rừng, quen nghe tiếng thú.', 'You grew up in the mountains among the sounds of beasts.'), pick_weight: 1, origin_by: { type: ['village'] }, start_effects: [{ spirit_stones: 5 }] },
    ],
  },
  { key: 'title', kind: 'danh_hieu', label: { vi: 'Danh hiệu', en: 'Title' }, make: (id) => [{ id: id('danh_hieu', 'danh_hieu'), name: t('Kỳ Thánh', 'Sage of Go'), description: t('Người nổi danh một phương.', 'Known far and wide.'), chronicle: t('tiếng tăm vang khắp vùng.', 'your name is known everywhere.'), milestone: { counter: 'song_bac_lai', n: 10 } }] },
  { key: 'achievement', kind: 'thanh_tuu', label: { vi: 'Thành tựu', en: 'Achievement' }, hint: { vi: 'Trao bằng hiệu ứng thanh_tuu trong sự kiện', en: 'Given by the effect thanh_tuu in an event' }, make: (id) => [{ id: id('thanh_tuu', 'thanh_tuu'), name: t('Người mở lối', 'Trailblazer'), description: t('Làm được việc chưa ai làm.', 'Did what nobody had done.'), points: 5 }] },
  { key: 'lore', kind: 'lore', label: { vi: 'Mảnh Tiên lộ', en: 'Lore fragment' }, hint: { vi: 'Mở bằng hiệu ứng lore trong sự kiện', en: 'Unlocked by the effect lore in an event' }, make: (id) => [{ id: id('lore', 'manh'), name: t('Trang sử rách', 'A torn page'), lore_layer: 'folk_tale', group_key: 'chuyen_xua', text: t('Trang giấy ghi lại một chuyện ít ai nhắc.', 'The page records something few speak of.') }] },
  { key: 'feature', kind: 'dac_trung', label: { vi: 'Đặc trưng thành trấn', en: 'Town feature' }, make: (id) => [{ id: id('dac_trung', 'dac_trung'), name: t('Chợ đêm', 'Night market'), place: ['town', 'city'], weight: 1, description: [t('Đêm xuống, {dia_danh} sáng đèn chợ.', 'At night the market lights up {dia_danh}.')] }] },
  { key: 'term', kind: 'tn', label: { vi: 'Thuật ngữ', en: 'Glossary term' }, make: (id) => [{ id: id('tn', 'tu'), name: t('Linh tuyền', 'Spirit spring'), meaning: t('Dòng suối mang linh khí.', 'A spring that carries spiritual energy.') }] },
  { key: 'map', kind: 'ban_do', label: { vi: 'Bản đồ đơn giản', en: 'Simple map' }, make: (id) => [{ id: id('ban_do', 'ban_do'), name: t('Bản đồ', 'Map'), landmass: { shape: 'continent' }, biome_table: 'duoc_vien', has_lakes: true, rivers: 3, art_style: 'bc_van_duoc_vien' }] },
  { key: 'air', kind: 'map_air', label: { vi: 'Hoa rơi', en: 'Falling petals' }, make: (id) => [{ id: id('map_air', 'hoa_roi'), particles: 'petal' }] },
];

export const presetsOf = (kind: string) => PRESETS.filter((p) => p.kind === kind);

/** An entry with its required fields present and empty, for kinds without a starting point of their own. */
export function blankEntry(kind: string, id: string): Entry {
  const entry: Entry = kind === 'ev' ? { id, kind: 'event' } : { id };
  // Most kinds may go without a name, but players then see none.
  if (fieldsOfKind(kind).name) entry.name = '';
  for (const [key, field] of Object.entries(fieldsOfKind(kind))) if (field.r && !(key in entry)) entry[key] = blankValue(field.t);
  return entry;
}

export function blankValue(shape: Shape): unknown {
  if (shape === 'string') return '';
  if (shape === 'number') return 0;
  if (shape === 'boolean') return true;
  if (shape === 'any') return '';
  if (shape === 'effect' || shape === 'condition') return {};
  if ('e' in shape) return shape.e[0];
  if ('a' in shape) return shape.n ? Array.from({ length: shape.n }, () => blankValue(shape.a)) : [];
  if ('m' in shape) return {};
  if ('u' in shape) return blankValue(shape.u.find((s) => s !== 'any') ?? 'any');
  return Object.fromEntries(Object.entries(fieldsOf(shape.o)).filter(([, f]) => f.r).map(([k, f]) => [k, blankValue(f.t)]));
}

/** Linked entries that make an item of the mod obtainable. */
export function waysToGet(how: 'event' | 'enemy', itemId: string, name: string): Preset {
  return {
    key: `get_${how}`,
    kind: how === 'event' ? 'ev' : 'enemy',
    label: { vi: '', en: '' },
    make: (id) => {
      if (how === 'enemy') {
        const [beast] = PRESETS.find((p) => p.key === 'beast')!.make(id);
        return [{ ...beast, id: id('enemy', 'giu_bau'), drops: [...(beast.drops as Entry[]), { add_item: itemId, chance: 0.2 }] }];
      }
      const [event] = PRESETS.find((p) => p.key === 'find')!.make(id);
      return [
        {
          ...event,
          id: id('ev', 'tim_thay'),
          vars: undefined,
          text: t(`Bên khe đá ngoài {dia_danh} có ánh sáng lập lòe. Lại gần thì thấy ${name}.`, `Light flickers from a crevice outside {dia_danh}. Up close you see ${name}.`),
          choices: [{ text: t(`Lấy ${name}`, `Take ${name}`), effects: [{ add_item: itemId }, { time: 0.02 }] }, leave()],
        },
      ];
    },
  };
}

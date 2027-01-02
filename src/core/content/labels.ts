import { type Text, getLang } from '../i18n';
import { CATALOG, humanize } from './catalog';

/** Vietnamese names of fields; the English name of a field is its key. */
const FIELD_VI: Record<string, string> = Object.fromEntries(
  `id Id|name Tên|type Loại|kind Kiểu|description Mô tả|text Lời kể|choices Lựa chọn|scenes Cảnh hội thoại|vars Biến|tags Nơi xuất hiện|place Loại nơi|terrain Địa hình|realm Cảnh giới
minor_stage Tiểu cảnh giới|element Hệ|weight Trọng số gặp|limits Giới hạn lặp|per_life Số lần mỗi kiếp|cooldown_years Số năm nghỉ|requires Điều kiện|effects Hiệu ứng|success Khi thành công
partial Khi được một nửa|failure Khi thất bại|check Phép thử|tested_stat Chỉ số thử|difficulty Độ khó|hidden Ẩn khi chưa đủ điều kiện|show_when Chỉ hiện khi|confirm Hỏi lại trước khi chạy
job_level Cấp việc|illustration Tranh lớn|shelves Kệ hàng|interface Giao diện|auction Đấu giá|ghost_market Quỷ thị|buy_up Thu mua|seller Người bán|refresh Làm mới|restock_years Hồi sau số năm
conditional_texts Lời kể theo điều kiện|fruit_of Quả của nhân quả|connections Danh phận liên quan|meet_at Chỗ gặp|invitation Lời mời|life_event Dịp đời|missed Khi lỡ hẹn|deadline_years Hạn (năm)
concealed Mật bí|hidden_secret Mật bí của nơi|utility Tiện ích cố định|rotation Nhóm luân phiên|keeper Người giữ|group_key Nhóm|location Là nơi chốn thật|open_directly Mở thẳng|incident Biến cố tự tới
letter Thư|bounty Treo thưởng|keep_order Giữ thứ tự lựa chọn|instigator Kẻ gây sự|inquire Dò hỏi|fakes Hàng giả|country Nước|base_level Cấp nền|feature Đặc trưng|alignment Chính / tà
from Lấy từ|by_terrain Theo địa hình|by_player Theo cảnh giới người chơi|optional Không bắt buộc|tag Thẻ|grade Phẩm|grade_level Phẩm|rare_grade Giữ phẩm cao hiếm|ids Chỉ các id này
price Giá|use Khi dùng|battle_stats Dùng trong trận|breakthrough Đột phá|cultivate Tu luyện khi bế quan|refine Luyện hóa|storage Số ô túi thêm|teach Dạy bí phương|tool Dụng cụ của nghề|formations Trận pháp
travel Tốc độ đi lại|can_fly Bay được|cross_the_sea Vượt biển|range Tầm|flee Bỏ chạy|pursuit Đuổi theo|ambush Phục kích|bag Ô túi|agility_stat Thân pháp|exotic_flame Điểm dị hỏa
exotic_flame_style Kiểu dị hỏa|hint Gợi ý|across_lives Mang qua kiếp|carries Mang theo|creature_template Khuôn con nở ra|part Bộ phận khôi lỗi|feed Cho ăn|made_in Xuất xứ|shape Hình|passives Bị động
skills Chiêu|traits Nét|weapon_kind Loại vũ khí|spiritual_power Linh lực|familiar Ngự linh|belongs_to Thuộc thế lực|draw_weight Trọng số bốc|carried_passives Nội tại khi mang
drops Rơi|drop_table Bảng rơi|enemy_rank Hạng|innate_traits Đặc tính|tribe Tộc yêu|enemy_family Họ quái|body_guard Hộ thể|concealment Ẩn tức|strength_factors Hệ số sức|ai Lối đánh / ai
pack Bầy đi cùng|actions Số bước mỗi lượt|combo Tỉ lệ liên chiêu|consumables Đan, phù mang theo|school Phái|overlord Trùm|boss_style Kiểu boss|boss_trait Nét boss|boss_epithet Hiệu của boss
creature_race Chủng loại|style Kiểu|sex Giới tính|gender Giới tính|evolution Tiến hóa|reinforcements Viện binh|beast_core_item Vật lõi|max_hp Khí huyết|damage Sát thương|number Số lượng|count Số lượng
skill_type Dạng chiêu|skill_power Uy lực|cooldown Hồi chiêu|scope Phạm vi|controlChance Tỉ lệ khống chế|controlTurns Số lượt khống chế|shieldTurns Số lượt hộ thuẫn|devour Phệ hồn|body Đòn xác thịt
pierce Xuyên hộ thể|first Ra trước|treasure_break Phá bảo|bonusIf Cộng khi|markTriggers Kích ấn|consume Tiêu hiệu ứng|edict Giới ngôn|blood_essence_cost Tế huyết|blood_sacrifice Huyết tế
steps Các bước|person Người|encounter Sự kiện|delay_years Chờ (năm)|wait_until Chờ tới khi|at_place Ở địa danh|at_place_kind Ở loại nơi|at_event Ở nơi thế cục nổ|step_hint Gợi ý bước
profession Nghề|produces Ra món|rare_output Cực ra món khác|main_materials Nguyên liệu chính|side_materials Phụ liệu|heat Hỏa hầu|spirit_stones Linh thạch|source Nguồn|entries Các dòng
jackpot_entries Dòng đồ ngon|pick_weight Trọng số|in_stock Xác suất có hàng|stock Tồn kho|price_factor Hệ số giá|by_region Theo vùng|local_only Chỉ hàng địa phương
template Khuôn|map Bản đồ|zone_count Số khu|day_limit Hạn ngày|time_ratio Tỉ lệ thời gian|zone_kinds Kiểu khu|exit Cách thoát|core Khu lõi|effect_list Hiệu ứng|rules Luật
form_of_address Cách gọi|age Tuổi|bio Hồ sơ|wish Tâm nguyện|secret Bí mật|meeting_line Lời gặp đầu|temperament Tâm tính|aptitude Tư chất|enemy Khuôn địch|role Vai|seat Chức vị|faction Thế lực
pronoun Ngôi thứ ba|standing Danh phận|fate_path Mệnh đồ|personality Tính cách|lines Các câu|situation Tình huống|reason Lý do|talk_tone Giọng|stance Quan hệ|result Kết quả|likes Ưa thích
start_effects Hiệu ứng đầu kiếp|birth Thân thế|needs_unlock Cần mở khóa|root_elements Linh căn|female Bản cho nữ|father Cha|mother Mẹ|siblings Anh chị em|mentor Người dạy dỗ|house Nhà sinh ra
rate Tỉ lệ|meridian_layout Khuôn kinh mạch|pick_price Giá chọn|challenge_only Chỉ ở thử thách|points Điểm|milestone Mốc|counter Bộ đếm|chronicle Dòng nhật ký|fame_mark Dấu danh|fame_tier Bậc danh
unlock_levels Các nấc|needs Cần trước|lore_layer Lớp sự thật|meaning Nghĩa|spelling Cách viết khác|surname Họ|male_names Tên nam|female_names Tên nữ|nickname Biệt hiệu|applies_to Phạm vi
lasts_years Kéo dài (năm)|cycle_years Chu kỳ (năm)|per_century Số lần mỗi trăm năm|rumor_line Lời đồn|on_start Khi bắt đầu|on_expiry Khi kết thúc|price_effect Ảnh hưởng giá|news_radius Tầm tin
keep_on_map Giữ trên bản đồ|foretell Điềm báo|blocks_retreat Chặn bế quan|icon Biểu tượng|event_count Số sự kiện|resident_count Số dân|explanation Giải thích|seasons Theo mùa|particles Hạt
fog Sương|sound Âm thanh|volume Âm lượng|vessel Đồ ủ|brew_years Năm ủ|inputs Nguyên liệu|output Kết quả|extra_materials Liệu thêm|duration Thời gian|condition Điều kiện|council_choices Lựa chọn nghị sự
monster_group Nhóm quái|min_spiritual_qi Linh khí tối thiểu|max_rate Tỉ lệ tối đa|bonus Cộng thêm|years Số năm|cultivation_speed Tốc độ tu luyện|heart_demon Tâm ma
max_realm Cảnh giới tối đa|burst Bộc phát|wound Thương thế|in_favor Hộ thuẫn|control Khống chế|board Bảng treo|reward Thưởng|contribution Cống hiến|reputation Danh vọng|deadline Hạn|favor Việc nhờ
set_items Các món|set_tiers Các bậc|momentum_stacks Số tầng thế|amount_tier Bậc linh thạch|payer_level Ghim cấp|days Số ngày|done Xong|value Giá trị|title Tiêu đề|agree Nút đồng ý|content Nội dung`
    .split(/[|\n]/)
    .map((pair) => {
      const cut = pair.indexOf(' ');
      return [pair.slice(0, cut), pair.slice(cut + 1)];
    }),
);

/** Names of effects and conditions authors use most. */
const EFFECT_TEXT: Record<string, Text> = {
  add_item: { vi: 'Cho vật phẩm', en: 'Give an item' },
  remove_item: { vi: 'Lấy đi vật phẩm', en: 'Take an item' },
  rare_drop: { vi: 'Rơi món hiếm', en: 'Rare drop' },
  spirit_stones: { vi: 'Cho linh thạch (số âm: mất)', en: 'Give spirit stones (negative: take)' },
  combat: { vi: 'Đánh với', en: 'Fight' },
  time: { vi: 'Thời gian trôi qua (năm)', en: 'Time passes (years)' },
  log: { vi: 'Ghi nhật ký', en: 'Write a log line' },
  say: { vi: 'Nhân vật nói', en: 'Somebody speaks' },
  cultivation: { vi: 'Thêm tu vi', en: 'Gain cultivation' },
  injury: { vi: 'Thêm thương thế', en: 'Get injured' },
  heal: { vi: 'Chữa thương', en: 'Heal' },
  lifespan: { vi: 'Thêm thọ nguyên', en: 'Change lifespan' },
  karma: { vi: 'Thêm nghiệp', en: 'Change karma' },
  luck: { vi: 'Thêm khí vận', en: 'Change luck' },
  heart_demon: { vi: 'Thêm tâm ma', en: 'Change heart demon' },
  dao_heart: { vi: 'Thêm đạo tâm', en: 'Change Dao Heart' },
  flag: { vi: 'Đặt cờ', en: 'Set a flag' },
  unflag: { vi: 'Bỏ cờ', en: 'Clear a flag' },
  goto_scene: { vi: 'Sang cảnh', en: 'Go to a scene' },
  goto_encounter: { vi: 'Sang sự kiện', en: 'Go to an event' },
  start_chain: { vi: 'Mở chuỗi sự kiện', en: 'Start an event chain' },
  advance_chain: { vi: 'Đẩy chuỗi sự kiện', en: 'Advance an event chain' },
  enter_secret_realm: { vi: 'Vào bí cảnh', en: 'Enter a secret realm' },
  realm_days: { vi: 'Tính ngày trong bí cảnh', en: 'Spend days in the secret realm' },
  buy: { vi: 'Mua', en: 'Buy' },
  sell: { vi: 'Bán', en: 'Sell' },
  learn_a_recipe: { vi: 'Học bí phương', en: 'Learn a recipe' },
  lore: { vi: 'Mở mảnh Tiên lộ', en: 'Unlock a lore fragment' },
  reputation: { vi: 'Thêm danh vọng', en: 'Change reputation' },
  npc_affection: { vi: 'Thêm hảo cảm', en: 'Change affection' },
  npc_meet: { vi: 'Làm quen', en: 'Meet a person' },
  bounty_done: { vi: 'Xong việc treo thưởng', en: 'Finish the bounty' },
  play_mode: { vi: 'Mini game / lối chơi', en: 'Mini game' },
  any: { vi: 'Một trong các điều kiện', en: 'Any of these' },
  all: { vi: 'Mọi điều kiện', en: 'All of these' },
};

const VALUE_VI: Record<string, string> = Object.fromEntries(
  `metal Kim|wood Mộc|water Thủy|fire Hỏa|earth Thổ|lightning Lôi|ice Băng|wind Phong|dark Âm|light Quang|neutral Vô sắc
pill Đan dược|herb Linh dược|material Nguyên liệu|beast_material Yêu tài|technique Công pháp|artifact Pháp khí|talisman Phù lục|recipe Bí phương|storage Túi trữ vật|tool Dụng cụ|vehicle Phương tiện
exotic_flame Dị hỏa|specialty Đặc sản|token Lệnh bài|formation_glyph Trận văn|beast_egg Trứng, ấu trùng|formation_plate Trận bàn|puppet_part Bộ phận khôi lỗi|other Khác
attack Công|defense Thủ|healing Hồi phục|crowd_control Khống chế|self Bản thân|allies Đồng minh|single Một mục tiêu|spread Lan|all Tất cả|weakest Kẻ yếu nhất
demon_beast Yêu thú|cultivator Tu sĩ|normal Thường|elite Tinh anh|boss Boss|minion Lâu la|male Nam|female Nữ|volatile Liều lĩnh|calculating Tính toán
event Sự kiện|battle Chiến đấu|cultivation Tu luyện|shop Cửa hàng|secret_realm Bí cảnh|sect Tông môn|breakthrough Đột phá|linh_mach Linh mạch|lua_chon Lựa chọn|auction Đấu giá
village Thôn|town Trấn|city Thành|capital Kinh đô|ruins Di tích|lair Sào huyệt yêu thú|demon_territory Lãnh địa yêu tộc|spirit_vein Linh mạch|ore_vein Khoáng mạch|border_pass Quan ải|market Phường thị
hermitage Chỗ ẩn sĩ|settlement Thành trấn|wilderness Hoang dã|mountains_and_waters Sơn thủy|abode Động phủ|old_ruins Phế tích|anywhere Mọi nơi|hidden Ẩn|destination Điểm đến|hometown Quê nhà
alchemy Luyện đan|talisman_making Chế phù|forging Luyện bảo|van Lửa văn|vu Lửa vũ|righteous Chính|demonic Ma|evil Tà
strict Nghiêm|protective Che chở|official Chính sử|folk_tale Dã sử|truth Chân tướng|once Một lần|by_context Theo ngữ cảnh|thoang_qua Thoáng qua
enemy Kẻ địch|item Vật phẩm|person Người đi đường|sect_member Người tông môn|old_friend Bạn cũ|divine_sense Thần thức|comprehension Ngộ tính|luck Khí vận|agility Thân pháp|constitution Căn cốt|dao_heart Đạo tâm
forest Rừng|mountains Núi|lakes Hồ|desert Sa mạc|islands Đảo|wild_plains Bình nguyên hoang|cities Thành thị|sect_gate Sơn môn|demon_lands Đất yêu
herb_field Ruộng thuốc|hall Điện|exit_gate Cửa ra|self_destruct Tự bạo|stone_skin Giáp đá|regrowth Hồi sinh|lifesteal Hút huyết|berserk Cuồng bạo|phantom Hư ảnh|split Phân thân`
    .split(/[|\n]/)
    .map((pair) => {
      const cut = pair.indexOf(' ');
      return [pair.slice(0, cut), pair.slice(cut + 1)];
    }),
);

export function fieldLabel(key: string): string {
  if (/^\d+$/.test(key)) return key;
  return (getLang() === 'vi' && FIELD_VI[key]) || humanize(key);
}

export function effectLabel(key: string): string {
  return EFFECT_TEXT[key]?.[getLang()] ?? fieldLabel(key);
}

export function valueLabel(key: string, value: string | number): string {
  const text = String(value);
  if (typeof value === 'number') return text;
  const meaning = CATALOG.valueMeaning[key]?.[text];
  const name = (getLang() === 'vi' && VALUE_VI[text]) || humanize(CATALOG.valueLabel[text] ?? text);
  return meaning && getLang() === 'en' && meaning.length < 40 && !/[()?]/.test(meaning) ? humanize(meaning) : name;
}

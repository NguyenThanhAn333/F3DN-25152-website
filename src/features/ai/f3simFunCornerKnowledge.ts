import type { Language } from '../../types';
import type { KnowledgeCategory, KnowledgeDoc } from './types';

interface GlossaryEntry {
  level: 1 | 2 | 3 | 4 | 5;
  term: string;
  ipa: string;
  viName: string;
  defVi: string;
  biobuzzNoteVi?: string;
  category: KnowledgeCategory;
}

interface FieldComponentEntry {
  name: string;
  section: string;
  descVi: string;
  cluesVi: string[];
}

interface MatchSituationEntry {
  id: string;
  kind: 'score' | 'legal' | 'major' | 'minor';
  labelVi: string;
  points?: number;
  phase?: 'AUTO' | 'TELEOP';
  where?: string;
  rule: string;
  explainVi: string;
}

const LEVEL_LABELS: Record<1 | 2 | 3 | 4 | 5, { vi: string; en: string }> = {
  1: { vi: 'Cấp 1 · Thể thức giải & trận đấu', en: 'Level 1 · Event & Match Format' },
  2: { vi: 'Cấp 2 · Giai đoạn trận & vật game', en: 'Level 2 · Match Phases & Game Elements' },
  3: { vi: 'Cấp 3 · Drive Team & vai trò ở giải', en: 'Level 3 · Drive Team & Event Roles' },
  4: { vi: 'Cấp 4 · Robot, điều khiển & kỹ thuật', en: 'Level 4 · Robot, Control & Engineering' },
  5: { vi: 'Cấp 5 · Luật, giải thưởng & văn hoá FIRST', en: 'Level 5 · Rules, Awards & FIRST Culture' },
};

// Complete 93 FTC & BIOBUZZ (TU10) terms from F3Sim 1.0 "Góc giải trí → Giải mã thuật ngữ"
export const F3SIM_GLOSSARY_TERMS: GlossaryEntry[] = [
  // Cấp 1 · Thể thức giải & trận đấu (13)
  { level: 1, term: 'ALLIANCE', ipa: '/əˈlaɪəns/', viName: 'Liên minh', defVi: 'Hai đội cùng thi đấu với nhau trong một trận; điểm của liên minh là điểm chung.', category: 'rules' },
  { level: 1, term: 'MATCH', ipa: '/mætʃ/', viName: 'Trận đấu', defVi: 'Trận chính thức giữa hai liên minh: AUTO 30 giây, 8 giây chuyển giai đoạn, rồi TELEOP 2 phút.', biobuzzNoteVi: 'BIOBUZZ (mục 10.1): AUTO 0:30, chuyển 8 giây, TELEOP 2:00, không có Endgame riêng.', category: 'rules' },
  { level: 1, term: 'Qualification MATCHES', ipa: '/ˌkwɑːləfɪˈkeɪʃən ˈmætʃɪz/', viName: 'Trận vòng loại', defVi: 'Các trận chính thức dùng để xếp hạng đội trước vòng loại trực tiếp.', category: 'rules' },
  { level: 1, term: 'RANKING POINTS (RP)', ipa: '/ˈræŋkɪŋ pɔɪnts/', viName: 'Điểm xếp hạng', defVi: 'Điểm đội nhận sau mỗi trận vòng loại, dùng để xếp hạng.', biobuzzNoteVi: 'BIOBUZZ (Bảng 10-3): thắng 3 RP, hoà 1 RP, thêm SWARM RP (LEAVE + PARK) và 2 POLLINATOR RP (số lần HIVE TIP).', category: 'rules' },
  { level: 1, term: 'RANKING SCORE (RS)', ipa: '/ˈræŋkɪŋ skɔːr/', viName: 'Điểm xếp hạng trung bình', defVi: 'Số RP trung bình mỗi trận vòng loại; các đội được xếp thứ tự theo giá trị này.', category: 'rules' },
  { level: 1, term: 'ALLIANCE Selection', ipa: '/əˈlaɪəns səˈlɛkʃən/', viName: 'Chọn liên minh', defVi: 'Quy trình các đội trưởng liên minh chọn đội đối tác trước vòng loại trực tiếp.', category: 'strategy' },
  { level: 1, term: 'Playoffs', ipa: '/ˈpleɪɑːfs/', viName: 'Vòng loại trực tiếp', defVi: 'Giai đoạn cuối của giải, thắng đi tiếp, thua bị loại, để tìm nhà vô địch.', category: 'rules' },
  { level: 1, term: 'ALLIANCE CAPTAIN', ipa: '/əˈlaɪəns ˈkæptɪn/', viName: 'Đội trưởng liên minh', defVi: 'Đội xếp hạng cao, có quyền mời đội khác về liên minh của mình ở vòng chọn.', category: 'strategy' },
  { level: 1, term: 'ALLIANCE PARTNER', ipa: '/əˈlaɪəns ˈpɑːrtnər/', viName: 'Đội đối tác liên minh', defVi: 'Đội được đội trưởng liên minh chọn để cùng thi đấu vòng loại trực tiếp.', category: 'strategy' },
  { level: 1, term: 'Semifinals', ipa: '/ˌsɛmiˈfaɪnəlz/', viName: 'Bán kết', defVi: 'Vòng đấu ngay trước Chung kết.', category: 'rules' },
  { level: 1, term: 'Finals', ipa: '/ˈfaɪnəlz/', viName: 'Chung kết', defVi: 'Vòng đấu cuối cùng để tìm liên minh vô địch.', category: 'rules' },
  { level: 1, term: 'Winning ALLIANCE', ipa: '/ˈwɪnɪŋ əˈlaɪəns/', viName: 'Liên minh vô địch', defVi: 'Liên minh thắng vòng Chung kết của giải.', category: 'rules' },
  { level: 1, term: 'Finalist ALLIANCE', ipa: '/ˈfaɪnəlɪst əˈlaɪəns/', viName: 'Liên minh á quân', defVi: 'Liên minh vào Chung kết nhưng thua trận cuối.', category: 'rules' },

  // Cấp 2 · Giai đoạn trận & vật game (11)
  { level: 2, term: 'AUTO', ipa: '/ˈɔːtoʊ/', viName: 'Giai đoạn tự động', defVi: '30 giây đầu trận, robot chạy theo chương trình viết sẵn, không ai cầm tay điều khiển.', category: 'rules' },
  { level: 2, term: 'TELEOP', ipa: '/ˈtɛlioʊˌɑːp/', viName: 'Giai đoạn điều khiển', defVi: '2 phút cuối trận, người lái điều khiển robot bằng tay cầm (gamepad).', category: 'rules' },
  { level: 2, term: 'Transition period', ipa: '/trænˈzɪʃən ˈpɪriəd/', viName: 'Thời gian chuyển giai đoạn', defVi: '8 giây giữa AUTO và TELEOP để tính điểm AUTO và cho người lái cầm tay điều khiển.', biobuzzNoteVi: 'Sách cũ có Endgame (30 giây cuối); BIOBUZZ không có Endgame riêng, nhưng 60 giây cuối HUMAN PLAYER được đưa hết NECTAR vào.', category: 'rules' },
  { level: 2, term: 'FIELD', ipa: '/fiːld/', viName: 'Sân thi đấu', defVi: 'Khu vực thi đấu chính thức: thảm, tường sân và các cấu kiện của mùa giải.', category: 'rules' },
  { level: 2, term: 'ZONE', ipa: '/zoʊn/', viName: 'Vùng trên sân', defVi: 'Một khu vực có ranh giới trên sân, dùng để áp luật hoặc tính điểm.', category: 'rules' },
  { level: 2, term: 'Red ALLIANCE', ipa: '/rɛd əˈlaɪəns/', viName: 'Liên minh Đỏ', defVi: 'Một trong hai liên minh của trận, mang màu đỏ.', category: 'rules' },
  { level: 2, term: 'Blue ALLIANCE', ipa: '/bluː əˈlaɪəns/', viName: 'Liên minh Xanh', defVi: 'Một trong hai liên minh của trận, mang màu xanh dương.', category: 'rules' },
  { level: 2, term: 'Game Elements', ipa: '/ɡeɪm ˈɛləmənts/', viName: 'Vật game', defVi: 'Các vật ban tổ chức cung cấp để robot và HUMAN PLAYER thao tác, ghi điểm.', biobuzzNoteVi: 'BIOBUZZ gọi là SCORING ELEMENT: POLLEN và NECTAR.', category: 'rules' },
  { level: 2, term: 'Field Elements', ipa: '/fiːld ˈɛləmənts/', viName: 'Cấu kiện sân', defVi: 'Các cấu trúc lắp cố định trên sân theo thiết kế mùa giải.', biobuzzNoteVi: 'BIOBUZZ: HIVE, FLOWER, khung giữa sân (Frame), tường sân…', category: 'rules' },
  { level: 2, term: 'Preload', ipa: '/ˈpriːloʊd/', viName: 'Vật đặt sẵn', defVi: 'Vật game đặt sẵn trên robot trước khi trận bắt đầu.', biobuzzNoteVi: 'BIOBUZZ (mục 10.3): mỗi robot bắt đầu trận chạm đúng 4 POLLEN đặt sẵn.', category: 'rules' },
  { level: 2, term: 'SCORING ELEMENT', ipa: '/ˈskɔːrɪŋ ˈɛləmənt/', viName: 'Vật ghi điểm', defVi: 'Vật robot đưa đi ghi điểm; ở BIOBUZZ là POLLEN (vàng) và NECTAR (đỏ / xanh).', biobuzzNoteVi: 'Thay thế Alliance Marker của các mùa trước.', category: 'rules' },

  // Cấp 3 · Drive Team & vai trò ở giải (10)
  { level: 3, term: 'DRIVE TEAM', ipa: '/draɪv tiːm/', viName: 'Nhóm vận hành robot', defVi: 'Nhóm học sinh được vào sân vận hành robot trong trận: người lái, huấn luyện viên và người hỗ trợ sân.', category: 'rules' },
  { level: 3, term: 'DRIVER', ipa: '/ˈdraɪvər/', viName: 'Người lái robot', defVi: 'Thành viên DRIVE TEAM cầm tay điều khiển robot trong TELEOP.', category: 'rules' },
  { level: 3, term: 'DRIVE COACH', ipa: '/draɪv koʊtʃ/', viName: 'Huấn luyện viên trên sân', defVi: 'Người hướng dẫn chiến thuật cho nhóm vận hành, không trực tiếp lái robot.', category: 'rules' },
  { level: 3, term: 'HUMAN PLAYER', ipa: '/ˈhjuːmən ˈpleɪər/', viName: 'Người hỗ trợ sân', defVi: 'Thành viên DRIVE TEAM được tự tay đưa vật game vào sân theo luật.', biobuzzNoteVi: 'BIOBUZZ: HUMAN PLAYER đưa NECTAR chạm sàn LOADING ZONE; mỗi lần HIVE TIP thêm 1 quả; 60 giây cuối được đưa hết.', category: 'rules' },
  { level: 3, term: 'REFEREE', ipa: '/ˌrɛfəˈriː/', viName: 'Trọng tài', defVi: 'Người giám sát trận đấu và bắt lỗi theo luật.', category: 'rules' },
  { level: 3, term: 'Head REFEREE', ipa: '/hɛd ˌrɛfəˈriː/', viName: 'Trọng tài chính', defVi: 'Trọng tài đứng đầu, có quyết định cuối cùng về luật trong trận.', category: 'rules' },
  { level: 3, term: 'Scorekeeper', ipa: '/ˈskɔːrˌkiːpər/', viName: 'Người ghi điểm', defVi: 'Người vận hành hệ thống điểm chính thức và nhập kết quả trận.', category: 'rules' },
  { level: 3, term: 'JUDGE', ipa: '/dʒʌdʒ/', viName: 'Giám khảo', defVi: 'Người phỏng vấn đội, đọc hồ sơ và quyết định các giải thưởng.', category: 'strategy' },
  { level: 3, term: 'Judging session', ipa: '/ˈdʒʌdʒɪŋ ˈsɛʃən/', viName: 'Buổi phỏng vấn giám khảo', defVi: 'Buổi đội trình bày robot, hồ sơ và hoạt động cộng đồng với giám khảo.', category: 'strategy' },
  { level: 3, term: 'Drivers’ Meeting', ipa: '/ˈdraɪvərz ˈmiːtɪŋ/', viName: 'Họp Drive Team', defVi: 'Buổi họp trước thi đấu để phổ biến luật, lịch và lưu ý an toàn cho DRIVE TEAM.', category: 'rules' },

  // Cấp 4 · Robot, điều khiển & kỹ thuật (31)
  { level: 4, term: 'ROBOT', ipa: '/ˈroʊbɑːt/', viName: 'Robot thi đấu', defVi: 'Cỗ máy đội tự thiết kế và chế tạo, phải đúng luật kỹ thuật của mùa giải.', category: 'hardware' },
  { level: 4, term: 'Control Hub', ipa: '/kənˈtroʊl hʌb/', viName: 'Bộ điều khiển trung tâm', defVi: 'Bộ não của robot: chạy chương trình, điều khiển động cơ, servo và cảm biến.', category: 'hardware' },
  { level: 4, term: 'Battery', ipa: '/ˈbætəri/', viName: 'Pin', defVi: 'Nguồn điện cho robot, chỉ được dùng loại pin luật cho phép.', category: 'hardware' },
  { level: 4, term: 'Power Switch', ipa: '/ˈpaʊər swɪtʃ/', viName: 'Công tắc nguồn', defVi: 'Công tắc bật / tắt toàn bộ điện của robot, phải dễ thấy và dễ bấm.', biobuzzNoteVi: 'BIOBUZZ (R603): Manual gọi là Main Power Switch, mỗi robot đúng một cái.', category: 'hardware' },
  { level: 4, term: 'Wiring', ipa: '/ˈwaɪərɪŋ/', viName: 'Hệ thống dây điện', defVi: 'Dây nối nguồn và tín hiệu giữa các bộ phận, phải gọn và an toàn.', category: 'hardware' },
  { level: 4, term: 'Drivetrain', ipa: '/ˈdraɪvˌtreɪn/', viName: 'Hệ truyền động', defVi: 'Động cơ, bánh xe và truyền động giúp robot chạy trên sân.', category: 'hardware' },
  { level: 4, term: 'Motor', ipa: '/ˈmoʊtər/', viName: 'Động cơ', defVi: 'Động cơ điện một chiều làm quay bánh xe và các cơ cấu.', category: 'hardware' },
  { level: 4, term: 'Servo', ipa: '/ˈsɜːrvoʊ/', viName: 'Servo', defVi: 'Động cơ quay tới một góc chính xác, hay dùng cho tay kẹp, cần gạt.', category: 'hardware' },
  { level: 4, term: 'CHASSIS', ipa: '/ˈʃæsi/', viName: 'Khung gầm', defVi: 'Khung chính của robot, nơi gắn mọi bộ phận khác.', category: 'hardware' },
  { level: 4, term: 'Mecanum', ipa: '/ˈmɛkənəm/', viName: 'Bánh Mecanum', defVi: 'Bánh có con lăn xiên, cho robot đi ngang, đi chéo và xoay tại chỗ.', category: 'hardware' },
  { level: 4, term: 'X-Drive', ipa: '/ˈɛks draɪv/', viName: 'Truyền động chữ X', defVi: 'Bốn bánh omni đặt chéo thành chữ X, cho robot chạy mọi hướng.', category: 'hardware' },
  { level: 4, term: 'Intake', ipa: '/ˈɪnteɪk/', viName: 'Cơ cấu nạp', defVi: 'Cơ cấu gom vật game từ sân vào trong robot.', category: 'hardware' },
  { level: 4, term: 'Outtake', ipa: '/ˈaʊtteɪk/', viName: 'Cơ cấu nhả', defVi: 'Cơ cấu đưa vật game ra khỏi robot hoặc đặt vào chỗ ghi điểm.', category: 'hardware' },
  { level: 4, term: 'Indexer', ipa: '/ˈɪndɛksər/', viName: 'Cơ cấu cấp bóng', defVi: 'Cơ cấu xếp và đưa từng vật game theo thứ tự từ Intake sang Shooter.', category: 'hardware' },
  { level: 4, term: 'Flywheel', ipa: '/ˈflaɪwiːl/', viName: 'Bánh đà', defVi: 'Bánh quay nhanh tích động năng để bắn vật game đi đều.', category: 'hardware' },
  { level: 4, term: 'Shooter', ipa: '/ˈʃuːtər/', viName: 'Cơ cấu bắn', defVi: 'Cơ cấu phóng vật game về mục tiêu ghi điểm.', category: 'hardware' },
  { level: 4, term: 'Turret', ipa: '/ˈtɜːrɪt/', viName: 'Tháp xoay', defVi: 'Cơ cấu xoay Shooter để ngắm mà không cần xoay cả robot.', category: 'hardware' },
  { level: 4, term: 'Arm Mechanism', ipa: '/ɑːrm ˈmɛkənɪzəm/', viName: 'Cơ cấu tay', defVi: 'Cánh tay nâng, hạ hoặc đưa vật game tới chỗ cần.', category: 'hardware' },
  { level: 4, term: 'Slide', ipa: '/slaɪd/', viName: 'Thanh trượt nâng', defVi: 'Cơ cấu nâng thẳng đứng bằng ray trượt (còn gọi Lift), kéo bằng dây đai, xích hoặc vít me.', category: 'hardware' },
  { level: 4, term: 'Claw', ipa: '/klɔː/', viName: 'Cơ cấu kẹp', defVi: 'Gắp, giữ và thả vật game, thường ở đầu tay hoặc thanh trượt.', category: 'hardware' },
  { level: 4, term: 'Sensors', ipa: '/ˈsɛnsərz/', viName: 'Cảm biến', defVi: 'Thiết bị đo khoảng cách, màu sắc, vị trí, hướng… cho robot.', category: 'hardware' },
  { level: 4, term: 'Encoder', ipa: '/ɛnˈkoʊdər/', viName: 'Bộ mã hoá vòng quay', defVi: 'Cảm biến đếm vòng quay của trục hay bánh xe.', category: 'hardware' },
  { level: 4, term: 'IMU', ipa: '/ˌaɪ ɛm ˈjuː/', viName: 'Cảm biến quán tính', defVi: 'Cảm biến đo hướng và chuyển động quay của robot.', category: 'hardware' },
  { level: 4, term: 'Odometry', ipa: '/oʊˈdɑːmətri/', viName: 'Định vị bằng bánh xe', defVi: 'Tính vị trí robot trên sân từ encoder và IMU.', category: 'programming' },
  { level: 4, term: 'AprilTags', ipa: '/ˈeɪprəl tæɡz/', viName: 'Thẻ AprilTag', defVi: 'Thẻ mã 2D làm mốc cho camera để robot biết mình ở đâu.', category: 'programming' },
  { level: 4, term: 'Software', ipa: '/ˈsɔːftwɛr/', viName: 'Phần mềm', defVi: 'Các chương trình và công cụ điều khiển robot, như FTC SDK.', category: 'programming' },
  { level: 4, term: 'Programming', ipa: '/ˈproʊɡræmɪŋ/', viName: 'Lập trình', defVi: 'Viết code điều khiển hành vi của robot.', category: 'programming' },
  { level: 4, term: 'Op Mode', ipa: '/ɑːp moʊd/', viName: 'Chế độ chạy (Op Mode)', defVi: 'Một chương trình robot được chọn để chạy, ví dụ chương trình AUTO hoặc TELEOP.', category: 'programming' },
  { level: 4, term: 'PID Control', ipa: '/ˌpiː aɪ ˈdiː kənˈtroʊl/', viName: 'Điều khiển PID', defVi: 'Thuật toán dùng phản hồi cảm biến để giữ vị trí, tốc độ hay hướng thật ổn định.', category: 'programming' },
  { level: 4, term: 'Road Runner', ipa: '/roʊd ˈrʌnər/', viName: 'Thư viện Road Runner', defVi: 'Thư viện lập quỹ đạo chuyển động chính xác cho robot FTC.', category: 'programming' },
  { level: 4, term: 'CAD', ipa: '/kæd/', viName: 'Thiết kế 3D', defVi: 'Vẽ mô hình 3D các chi tiết robot bằng phần mềm trước khi chế tạo.', category: 'hardware' },

  // Cấp 5 · Luật, giải thưởng & văn hoá FIRST (28)
  { level: 5, term: 'Game Manual', ipa: '/ɡeɪm ˈmænjuəl/', viName: 'Sổ luật thi đấu', defVi: 'Tài liệu luật chính thức của mùa giải: cách chơi, tính điểm, luật robot, sự kiện.', biobuzzNoteVi: 'Mùa BIOBUZZ gọi là Competition Manual (bản TU10).', category: 'rules' },
  { level: 5, term: 'INSPECTION', ipa: '/ɪnˈspɛkʃən/', viName: 'Kiểm tra robot', defVi: 'Kiểm tra robot đúng kích thước, an toàn và luật trước khi được thi đấu.', category: 'rules' },
  { level: 5, term: 'Team Number', ipa: '/tiːm ˈnʌmbər/', viName: 'Số đội', defVi: 'Số hiệu chính thức của đội, phải hiện rõ trên robot.', biobuzzNoteVi: 'BIOBUZZ (R401–R403): số đội nằm trên ROBOT SIGN cùng màu liên minh, ít nhất 2 tấm mỗi robot.', category: 'rules' },
  { level: 5, term: 'Pit', ipa: '/pɪt/', viName: 'Khu vực Pit', defVi: 'Chỗ của đội ở giải để sửa robot, cất đồ, đón giám khảo và các đội khác.', category: 'strategy' },
  { level: 5, term: 'Penalty', ipa: '/ˈpɛnəlti/', viName: 'Điểm phạt', defVi: 'Điểm cộng cho liên minh đối thủ khi một đội phạm luật.', category: 'rules' },
  { level: 5, term: 'MINOR FOUL', ipa: '/ˈmaɪnər faʊl/', viName: 'Lỗi nhẹ', defVi: 'Lỗi nhỏ: đối thủ được cộng 5 điểm.', biobuzzNoteVi: 'BIOBUZZ (Bảng 10-4): đối thủ +5 điểm (thay cho mức 10 điểm ở các mùa cũ).', category: 'rules' },
  { level: 5, term: 'MAJOR FOUL', ipa: '/ˈmeɪdʒər faʊl/', viName: 'Lỗi nặng', defVi: 'Lỗi nặng: đối thủ được cộng 20 điểm.', biobuzzNoteVi: 'BIOBUZZ (Bảng 10-4): đối thủ +20 điểm (thay cho mức 30 điểm ở các mùa cũ).', category: 'rules' },
  { level: 5, term: 'YELLOW CARD', ipa: '/ˈjɛloʊ kɑːrd/', viName: 'Thẻ vàng', defVi: 'Cảnh cáo của trọng tài chính cho lỗi nghiêm trọng; thẻ vàng thứ hai trong cùng vòng thành thẻ đỏ (RED CARD).', biobuzzNoteVi: 'BIOBUZZ không có Tech Foul; lỗi nghiêm trọng bị phạt YELLOW CARD / RED CARD (0 điểm trận đó).', category: 'rules' },
  { level: 5, term: 'Scouting', ipa: '/ˈskaʊtɪŋ/', viName: 'Do thám đội bạn', defVi: 'Thu thập và phân tích dữ liệu thi đấu của các đội khác để chọn liên minh, lên chiến thuật.', category: 'strategy' },
  { level: 5, term: 'Scrimmage', ipa: '/ˈskrɪmɪdʒ/', viName: 'Giải giao hữu', defVi: 'Sự kiện thi đấu tập, không tính vào hệ thống giải chính thức.', category: 'strategy' },
  { level: 5, term: 'Workshop', ipa: '/ˈwɜːrkʃɑːp/', viName: 'Buổi đào tạo', defVi: 'Buổi chia sẻ kiến thức và kỹ năng về robot, STEM.', category: 'strategy' },
  { level: 5, term: 'Forum', ipa: '/ˈfɔːrəm/', viName: 'Diễn đàn', defVi: 'Nơi đội, người hướng dẫn và ban tổ chức thảo luận, trao đổi kinh nghiệm.', category: 'strategy' },
  { level: 5, term: 'Networking', ipa: '/ˈnɛtwɜːrkɪŋ/', viName: 'Kết nối cộng đồng', defVi: 'Xây dựng quan hệ với đội khác, tổ chức và chuyên gia STEM.', category: 'strategy' },
  { level: 5, term: 'Sponsorship', ipa: '/ˈspɑːnsərʃɪp/', viName: 'Tài trợ', defVi: 'Hỗ trợ tiền, vật tư hay kỹ thuật từ tổ chức, cá nhân cho đội.', category: 'strategy' },
  { level: 5, term: 'Inspire Award', ipa: '/ɪnˈspaɪər əˈwɔːrd/', viName: 'Giải Truyền cảm hứng', defVi: 'Giải cao nhất của FTC, cho đội xuất sắc toàn diện theo giá trị FIRST.', category: 'strategy' },
  { level: 5, term: 'Think Award', ipa: '/θɪŋk əˈwɔːrd/', viName: 'Giải Tư duy', defVi: 'Cho đội có quy trình kỹ thuật rõ ràng, thể hiện trong hồ sơ kỹ thuật.', category: 'strategy' },
  { level: 5, term: 'Design Award', ipa: '/dɪˈzaɪn əˈwɔːrd/', viName: 'Giải Thiết kế', defVi: 'Cho đội có thiết kế robot hiệu quả, chỉn chu.', category: 'strategy' },
  { level: 5, term: 'Innovate Award', ipa: '/ˈɪnəveɪt əˈwɔːrd/', viName: 'Giải Sáng tạo', defVi: 'Cho đội có giải pháp kỹ thuật mới lạ mà hiệu quả.', category: 'strategy' },
  { level: 5, term: 'Control Award', ipa: '/kənˈtroʊl əˈwɔːrd/', viName: 'Giải Điều khiển', defVi: 'Cho đội dùng cảm biến, thuật toán và phần mềm xuất sắc.', category: 'strategy' },
  { level: 5, term: 'Connect Award', ipa: '/kəˈnɛkt əˈwɔːrd/', viName: 'Giải Kết nối', defVi: 'Cho đội kết nối tốt với chuyên gia, doanh nghiệp và cộng đồng STEM.', category: 'strategy' },
  { level: 5, term: 'Reach Award', ipa: '/riːtʃ əˈwɔːrd/', viName: 'Giải Lan toả', defVi: 'Cho đội đưa STEM và FIRST tới thật nhiều người.', category: 'strategy' },
  { level: 5, term: 'Sustain Award', ipa: '/səˈsteɪn əˈwɔːrd/', viName: 'Giải Bền vững', defVi: 'Cho đội có kế hoạch tồn tại lâu dài: tài chính, thành viên kế cận, lưu giữ kiến thức.', category: 'strategy' },
  { level: 5, term: 'Engineering Portfolio', ipa: '/ˌɛndʒɪˈnɪrɪŋ pɔːrtˈfoʊlioʊ/', viName: 'Hồ sơ kỹ thuật', defVi: 'Tài liệu đội trình bày quá trình làm việc cả mùa cho giám khảo.', category: 'strategy' },
  { level: 5, term: 'Outreach', ipa: '/ˈaʊtriːtʃ/', viName: 'Hoạt động cộng đồng', defVi: 'Hoạt động đưa STEM và FIRST ra cộng đồng ngoài cuộc thi.', category: 'strategy' },
  { level: 5, term: 'Team Pin', ipa: '/tiːm pɪn/', viName: 'Huy hiệu đội', defVi: 'Huy hiệu cài áo của đội, để trao đổi, làm quen ở sự kiện FIRST.', category: 'strategy' },
  { level: 5, term: 'Impact', ipa: '/ˈɪmpækt/', viName: 'Tác động', defVi: 'Ảnh hưởng tích cực của đội tới cộng đồng qua STEM và FIRST.', category: 'strategy' },
  { level: 5, term: 'Gracious Professionalism®', ipa: '/ˈɡreɪʃəs prəˈfɛʃənəlɪzəm/', viName: 'Chuyên nghiệp tử tế', defVi: 'Giá trị cốt lõi của FIRST: thi đấu hết mình nhưng tôn trọng và tử tế.', category: 'strategy' },
  { level: 5, term: 'Coopertition®', ipa: '/koʊˌɑːpərˈtɪʃən/', viName: 'Hợp tác trong cạnh tranh', defVi: 'Giá trị cốt lõi của FIRST: giúp đỡ và học hỏi lẫn nhau ngay cả khi đang thi đấu.', category: 'strategy' },
];

// Complete 13 BIOBUZZ Field Components (Competition Manual Section 9) from "Thám tử sân đấu"
export const F3SIM_FIELD_COMPONENTS: FieldComponentEntry[] = [
  { name: 'HIVE', section: '9.6', descVi: 'Mỗi liên minh có một HIVE (đỏ hoặc xanh) treo trên khung ở giữa sân, gồm hai CELL và lật quanh một trục.', cluesVi: ['Lật được sang hai phía; khi lật xong (TIP) liên minh được 20 điểm.', 'Mỗi liên minh có một cái, treo trên khung ở giữa sân.'] },
  { name: 'CELL', section: '9.6.2', descVi: 'Hộp ba chiều ở mỗi đầu HIVE, miệng khoảng 20 × 14 in. Cái đang ngửa lên là chỗ bắn POLLEN và NECTAR vào.', cluesVi: ['Bắn POLLEN vào cái đang ngửa lên cho tới khi HIVE lật.', 'Còn quả trong cái ngửa lên lúc hết trận: 2 điểm mỗi quả.', 'Mỗi HIVE có hai cái, ở hai đầu.'] },
  { name: 'Frame', section: '9.6.1', descVi: 'Hai khung kim loại hình tam giác nối nhau bằng thanh ngang ở đỉnh, đứng giữa sân và đỡ hai HIVE.', cluesVi: ['Hai tam giác kim loại ở giữa sân, đỡ cả hai HIVE.', 'Rộng 49,46 in, sâu 38,95 in ở chân.'] },
  { name: 'FLOWER', section: '9.7', descVi: 'Bốn ống gắn vào tường sân. Cho POLLEN và NECTAR vào từ miệng trên, lấy POLLEN ra từ lỗ dưới đáy.', cluesVi: ['Có 4 cái, gắn vào tường sân.', 'Quả trong cái mình sở hữu được 2 điểm mỗi quả.', 'NECTAR thấp nhất trong nó được thêm 5 điểm (Bottom NECTAR Bonus).'] },
  { name: 'Retrieval Opening', section: '9.7', descVi: 'Lỗ ở đáy FLOWER, cao khoảng 3,55 in, để robot lấy quả ra.', cluesVi: ['Robot lấy POLLEN ra khỏi FLOWER từ đây.', 'Chỉ được lấy POLLEN qua đây, không lấy NECTAR (G418).'] },
  { name: 'Backstop', section: '9.7', descVi: 'Tấm chặn cao 1,25 in (3,15 cm) trên đỉnh FLOWER, giúp POLLEN và NECTAR rơi vào miệng ống.', cluesVi: ['Tấm chặn trên đỉnh FLOWER, giúp quả rơi vào miệng.', 'Cao 1,25 in (3,15 cm).'] },
  { name: 'GARDEN', section: '9.3', descVi: 'Vùng sát tường ở hai góc đối diện của sân, giới hạn bằng băng keo đỏ hoặc xanh.', cluesVi: ['POLLEN hoặc NECTAR nằm trong đó: 1 điểm mỗi quả.', 'Ở hai góc đối diện của sân, một đỏ một xanh; không phải vùng được bảo vệ (10.5.3).'] },
  { name: 'LOADING ZONE', section: '9.3', descVi: 'Vùng khoảng 23 × 11 in sát tường cạnh ALLIANCE AREA. HUMAN PLAYER thả NECTAR vào đây, robot đỗ ở đây để PARK.', cluesVi: ['Robot đỗ trong đó lúc hết AUTO hay hết trận: 5 điểm.', 'HUMAN PLAYER phải thả NECTAR chạm sàn ở đây trước (G427).'] },
  { name: 'ALLIANCE AREA', section: '9.5', descVi: 'Khu ngoài sân, rộng khoảng 97 × 54 in, nơi DRIVE TEAM đứng trong trận.', cluesVi: ['DRIVE TEAM đứng ở đây trong suốt trận.', 'Nằm ngoài sân, viền băng keo màu liên minh.'] },
  { name: 'TILE', section: '9.2', descVi: 'Tấm xốp mềm khoảng 24 × 24 in, dày 0,59 in; sàn sân có 36 tấm ghép lại.', cluesVi: ['Sàn sân ghép từ 36 tấm này.', 'Mỗi tấm khoảng 24 × 24 in, dày 0,59 in.'] },
  { name: 'FIELD perimeter', section: '9.2', descVi: 'Tường bao quanh sân, mặt trong cách nhau khoảng 144 in (365,75 cm).', cluesVi: ['Bao quanh sân 144 × 144 in.', 'FLOWER được gắn vào tường sân.'] },
  { name: 'POLLEN', section: '9.8', descVi: 'Bóng nhựa màu vàng, đường kính khoảng 7,1 cm; mỗi trận có 40 quả.', cluesVi: ['Bóng vàng, mỗi trận có 40 quả.', 'Đường kính khoảng 7,1 cm; mỗi robot Preload 4 quả khi bắt đầu trận.'] },
  { name: 'NECTAR', section: '9.8', descVi: 'Bóng nhựa đỏ hoặc xanh, đường kính khoảng 9,1 cm; mỗi màu 8 quả một trận.', cluesVi: ['Bóng màu đỏ hoặc xanh, 8 quả mỗi màu.', 'Chỉ được thả vào FLOWER trong 60 giây cuối (G410).', 'HUMAN PLAYER đưa vào sân qua LOADING ZONE (G426, G427).'] },
];

// Complete 31 BIOBUZZ Match Situations (13 Scoring, 9 Legal, 6 MAJOR FOUL, 3 MINOR FOUL) from "Đập chuột BIOBUZZ"
export const F3SIM_BIOBUZZ_SITUATIONS: MatchSituationEntry[] = [
  // 13 Scoring situations (Table 10-2 / Sec 10.5)
  { id: 'leave', kind: 'score', labelVi: 'Robot rời tường cuối AUTO (LEAVE)', points: 3, phase: 'AUTO', where: 'robot', rule: 'Bảng 10-2', explainVi: 'LEAVE: +3 điểm, chỉ tính ở cuối giai đoạn AUTO.' },
  { id: 'park-auto', kind: 'score', labelVi: 'Đỗ trong LOADING ZONE cuối AUTO (PARK AUTO)', points: 5, phase: 'AUTO', where: 'robot', rule: 'Bảng 10-2', explainVi: 'PARK cuối AUTO trong LOADING ZONE: +5 điểm.' },
  { id: 'tip-auto', kind: 'score', labelVi: 'Làm HIVE TIP trong AUTO', points: 20, phase: 'AUTO', where: 'hive', rule: 'Bảng 10-2', explainVi: 'HIVE TIP: +20 điểm; nếu TIP xong trước TELEOP thì tính vào điểm AUTO.' },
  { id: 'park-end', kind: 'score', labelVi: 'Đỗ trong LOADING ZONE lúc hết trận (PARK cuối trận)', points: 5, phase: 'TELEOP', where: 'robot', rule: 'Bảng 10-2', explainVi: 'PARK trong LOADING ZONE lúc hết trận: +5 điểm.' },
  { id: 'tip-teleop', kind: 'score', labelVi: 'Làm HIVE TIP trong TELEOP', points: 20, phase: 'TELEOP', where: 'hive', rule: 'Bảng 10-2', explainVi: 'HIVE TIP: +20 điểm mỗi lần lật, áp dụng cả AUTO lẫn TELEOP.' },
  { id: 'cell-pollen', kind: 'score', labelVi: '1 POLLEN còn trong CELL ngửa lúc hết trận', points: 2, phase: 'TELEOP', where: 'hive', rule: 'Bảng 10-2', explainVi: 'POLLEN/NECTAR còn nằm trong CELL đang ngửa lên cuối trận: +2 điểm mỗi quả.' },
  { id: 'cell-nectar', kind: 'score', labelVi: '1 NECTAR còn trong CELL ngửa lúc hết trận', points: 2, phase: 'TELEOP', where: 'hive', rule: 'Bảng 10-2', explainVi: 'POLLEN/NECTAR còn nằm trong CELL đang ngửa lên cuối trận: +2 điểm mỗi quả.' },
  { id: 'bottom-nectar', kind: 'score', labelVi: 'Có NECTAR thấp nhất trong FLOWER (Bottom NECTAR Bonus)', points: 5, phase: 'TELEOP', where: 'flower', rule: 'Bảng 10-2', explainVi: 'Bottom NECTAR Bonus: +5 điểm cho liên minh sở hữu NECTAR thấp nhất trong FLOWER.' },
  { id: 'flower-pollen', kind: 'score', labelVi: '1 POLLEN trong FLOWER mình sở hữu', points: 2, phase: 'TELEOP', where: 'flower', rule: 'Bảng 10-2', explainVi: 'Mỗi POLLEN/NECTAR trong FLOWER mình sở hữu: +2 điểm.' },
  { id: 'flower-nectar', kind: 'score', labelVi: '1 NECTAR trong FLOWER mình sở hữu', points: 2, phase: 'TELEOP', where: 'flower', rule: 'Bảng 10-2', explainVi: 'Mỗi POLLEN/NECTAR trong FLOWER mình sở hữu: +2 điểm.' },
  { id: 'flower-theirs', kind: 'score', labelVi: 'Đối thủ thả POLLEN vào FLOWER của mình', points: 2, phase: 'TELEOP', where: 'flower', rule: 'Mục 10.5.2', explainVi: 'Chủ FLOWER được tính điểm cho mọi quả bên trong bất kể ai thả: +2 điểm.' },
  { id: 'garden-pollen', kind: 'score', labelVi: '1 POLLEN nằm trong GARDEN của mình', points: 1, phase: 'TELEOP', where: 'garden', rule: 'Bảng 10-2', explainVi: 'Mỗi POLLEN/NECTAR nằm trong GARDEN của liên minh mình: +1 điểm.' },
  { id: 'garden-their-nectar', kind: 'score', labelVi: 'NECTAR đối thủ nằm trong GARDEN của mình', points: 1, phase: 'TELEOP', where: 'garden', rule: 'Mục 10.5.3', explainVi: 'GARDEN tính điểm theo màu của GARDEN, bất kể NECTAR màu nào: +1 điểm.' },

  // 9 Legal / No-Foul situations
  { id: 'hold-4', kind: 'legal', labelVi: 'Robot giữ đúng 4 POLLEN cùng lúc', rule: 'G407', explainVi: 'Hợp lệ: Robot được phép giữ (CONTROL) tối đa 4 SCORING ELEMENT cùng lúc.' },
  { id: 'flower-bottom', kind: 'legal', labelVi: 'Lấy POLLEN ra từ đáy FLOWER', rule: 'G418', explainVi: 'Hợp lệ: Chỉ được lấy POLLEN (không được lấy NECTAR) ra từ Retrieval Opening ở đáy FLOWER.' },
  { id: 'hp-after-tip', kind: 'legal', labelVi: 'HUMAN PLAYER đưa 1 NECTAR vào ngay sau HIVE TIP', rule: 'G426', explainVi: 'Hợp lệ: Mỗi lần HIVE của liên minh mình TIP xong, HUMAN PLAYER được đưa thêm 1 NECTAR vào sân.' },
  { id: 'hp-last-60', kind: 'legal', labelVi: 'Còn 0:45, HUMAN PLAYER đưa hết NECTAR còn lại', rule: 'G426', explainVi: 'Hợp lệ: Khi đồng hồ trận còn từ 60 giây trở xuống, HUMAN PLAYER được đưa hết số NECTAR còn lại vào sân.' },
  { id: 'bulldoze', kind: 'legal', labelVi: 'Robot ủi (bulldozing) POLLEN trên đường chạy', rule: 'G407', explainVi: 'Hợp lệ: Ủi (bulldozing) bóng trên đường chạy không bị tính là CONTROL nên không vi phạm giới hạn 4 quả.' },
  { id: 'deflect', kind: 'legal', labelVi: 'POLLEN văng trúng robot rồi nảy đi (deflecting)', rule: 'G407', explainVi: 'Hợp lệ: Bóng văng trúng robot rồi nảy đi (deflecting) không bị tính là CONTROL nên không vi phạm.' },
  { id: 'miss-cell', kind: 'legal', labelVi: 'Bắn trượt, POLLEN đập vào thành CELL', rule: 'G417', explainVi: 'Hợp lệ: Bắn trượt đập vào thành CELL khi đang nhắm CELL ngửa không bị coi là cố ý húc HIVE.' },
  { id: 'take-garden', kind: 'legal', labelVi: 'Lấy POLLEN trong GARDEN của đối thủ', rule: 'Mục 10.5.3', explainVi: 'Hợp lệ: GARDEN không phải vùng được bảo vệ nên đội nào cũng có thể vào lấy POLLEN.' },
  { id: 'loading-zone', kind: 'legal', labelVi: 'HUMAN PLAYER thả NECTAR chạm sàn LOADING ZONE', rule: 'G427', explainVi: 'Hợp lệ: NECTAR phải chạm sàn LOADING ZONE trước khi robot lấy — đây là thao tác đúng luật.' },

  // 6 MAJOR FOUL situations (+20 pts to opponent)
  { id: 'nectar-early', kind: 'major', labelVi: 'Thả NECTAR vào FLOWER khi còn 1:30', rule: 'G410', explainVi: 'MAJOR FOUL (+20 điểm cho đối thủ mỗi NECTAR): Chỉ được đặt NECTAR vào FLOWER trong 60 giây cuối trận.' },
  { id: 'auto-cross', kind: 'major', labelVi: 'AUTO: húc robot đối phương bên phần sân của họ', rule: 'G402', explainVi: 'MAJOR FOUL (+20 điểm cho đối thủ): Trong AUTO, cấm chạm bóng hoặc robot đối phương bên phần sân của họ.' },
  { id: 'pin', kind: 'major', labelVi: 'Ép (PIN) robot đối thủ quá 3 giây', rule: 'G421', explainVi: 'MAJOR FOUL (+20 điểm cho đối thủ): PIN quá 3 giây bị 1 MAJOR FOUL và cộng thêm 1 MAJOR FOUL mỗi 3 giây tiếp theo.' },
  { id: 'eject', kind: 'major', labelVi: 'Cố ý bắn POLLEN ra ngoài sân', rule: 'G405', explainVi: 'MAJOR FOUL (+20 điểm cho đối thủ mỗi quả): Cố ý đẩy/bắn SCORING ELEMENT ra ngoài sân (trừ cú bắn trượt mục tiêu).' },
  { id: 'hold-6', kind: 'major', labelVi: 'Ôm 6 POLLEN chở đi ghi điểm', rule: 'G407', explainVi: 'MAJOR FOUL (+20 điểm) + YELLOW CARD: Giữ từ 6 quả mang đi ghi điểm bị coi là cố ý vượt giới hạn 4 quả.' },
  { id: 'ram-hive', kind: 'major', labelVi: 'Húc mạnh vào khung HIVE cho nó lật', rule: 'G417', explainVi: 'MAJOR FOUL (+20 điểm) + YELLOW CARD: Chỉ được làm TIP bằng cách bắn vào CELL ngửa; húc khung HIVE là cố ý vi phạm.' },

  // 3 MINOR FOUL situations (+5 pts to opponent)
  { id: 'hp-early', kind: 'minor', labelVi: 'Còn 1:40, chưa TIP, HUMAN PLAYER đưa NECTAR vào', rule: 'G426', explainVi: 'MINOR FOUL (+5 điểm cho đối thủ mỗi NECTAR): Đưa NECTAR vào sân sớm khi chưa TIP và chưa tới 60 giây cuối.' },
  { id: 'hp-throw', kind: 'minor', labelVi: 'HUMAN PLAYER ném NECTAR thẳng vào robot', rule: 'G427', explainVi: 'MINOR FOUL (+5 điểm cho đối thủ mỗi NECTAR): NECTAR bắt buộc phải chạm sàn LOADING ZONE trước khi robot tiếp nhận.' },
  { id: 'hp-remove', kind: 'minor', labelVi: 'HUMAN PLAYER nhặt POLLEN ra khỏi sân', rule: 'G428', explainVi: 'MINOR FOUL (+5 điểm cho đối thủ mỗi quả): HUMAN PLAYER không được lấy SCORING ELEMENT ra khỏi sân.' },
];

export function buildF3SimFunCornerDocs(lang: Language): KnowledgeDoc[] {
  const isVi = lang === 'Vietnamese';
  const docs: KnowledgeDoc[] = [];

  // 1. Overview of "Góc giải trí" (5 mini-games)
  docs.push({
    id: 'f3sim-fun-corner-overview',
    category: 'team',
    tags: ['Goc giai tri', 'F3Sim', 'Dap chuot BIOBUZZ', 'Tham tu san dau', 'Giai ma thuat ngu', 'Bai choi FTC', 'Bot-Venture'],
    origin: 'playbook',
    weight: 1.25,
    title: isVi
      ? 'Góc giải trí trên F3Sim 1.0 (5 trò chơi học thuật ngữ, luật & lỗi BIOBUZZ)'
      : 'F3Sim 1.0 Fun Corner (5 Educational Games for BIOBUZZ Terms, Rules & Fouls)',
    content: isVi
      ? '**Góc giải trí** (`Chơi mà học · học mà chơi`) trên `https://sim.25152.vn/` gồm 5 chế độ học tập tương tác:\n' +
        '1. **Đập chuột BIOBUZZ**: Luyện phản xạ nhận diện 31 tình huống trận đấu BIOBUZZ (13 tình huống ghi điểm, 9 tình huống hợp lệ, 6 MAJOR FOUL +20 và 3 MINOR FOUL +5) theo 10 bộ lọc luật đổi mỗi 15 giây.\n' +
        '2. **Thám tử sân đấu**: Nhận diện 13 cấu kiện sân BIOBUZZ (Competition Manual mục 9) trên mô hình 3D qua 3 kiểu câu hỏi (*Nhìn → gọi tên*, *Công dụng → tên*, *Chỉ chỗ trên sân*).\n' +
        '3. **Giải mã thuật ngữ**: Từ điển 93 thuật ngữ FTC cập nhật chuẩn BIOBUZZ (TU10) chia làm 5 cấp độ kèm phiên âm IPA, nghĩa tiếng Việt và lưu ý luật mới.\n' +
        '4. **Bài chòi FTC**: Trò chơi dân gian Trung Bộ dạy 52 tài nguyên web FTC (từ *FTC Web Resource Assistant* của F3DN.43 #25152, Chương 1–10) qua câu thai, ghi chú và URL.\n' +
        '5. **Bot-Venture: Bản đồ Di sản**: Hành trình 3 chương / 6 trạm văn hoá – robotics Việt Nam kèm 30 từ vựng song ngữ và 12 câu hỏi trắc nghiệm.'
      : '**Fun Corner** (`Góc giải trí`) on `https://sim.25152.vn/` features 5 interactive learning games:\n' +
        '1. **BIOBUZZ Whack-a-Mole (`Đập chuột BIOBUZZ`)**: 10 rotating rule filters covering 31 BIOBUZZ match situations (13 scoring, 9 legal, 6 MAJOR FOUL +20, 3 MINOR FOUL +5).\n' +
        '2. **Field Detective (`Thám tử sân đấu`)**: 3D identification of all 13 BIOBUZZ field components (Manual Sec. 9).\n' +
        '3. **Term Decoder (`Giải mã thuật ngữ`)**: 93 FTC & BIOBUZZ (TU10) terms across 5 levels with IPA, Vietnamese translations, definitions, and rule updates.\n' +
        '4. **FTC Bài Chòi (`Bài chòi FTC`)**: Traditional Central Vietnam folk game teaching 52 curated FTC web resources (Chapters 1–10).\n' +
        '5. **Bot-Venture Heritage Map**: 3 chapters, 6 stations with cultural/robotics cards, 30 bilingual vocab words, and 12 quiz questions.',
  });

  // 2. Consolidated BIOBUZZ Scoring Table (13 scoring situations)
  const scoringLines = F3SIM_BIOBUZZ_SITUATIONS.filter((s) => s.kind === 'score')
    .map((s) => `- **${s.labelVi}**: **+${s.points} điểm** (${s.phase}, ${s.rule}) — ${s.explainVi}`)
    .join('\n');
  docs.push({
    id: 'f3sim-biobuzz-scoring-summary',
    category: 'rules',
    tags: ['BIOBUZZ', 'bang diem', 'scoring', 'Bang 10-2', '10.5', 'LEAVE', 'PARK', 'HIVE TIP', 'Bottom NECTAR', 'GARDEN', 'FLOWER', 'CELL'],
    origin: 'playbook',
    weight: 1.3,
    title: isVi
      ? 'Bảng tính điểm đầy đủ sân BIOBUZZ (Bảng 10-2 · 13 tình huống ghi điểm)'
      : 'Complete BIOBUZZ Scoring Summary (Table 10-2 · 13 Scoring Situations)',
    content: isVi
      ? `Toàn bộ 13 cách ghi điểm trong **BIOBUZZ** (trích từ *Đập chuột BIOBUZZ*, Bảng 10-2 & mục 10.5):\n${scoringLines}`
      : `All 13 **BIOBUZZ** scoring situations (Table 10-2 & Sec. 10.5, from F3Sim Fun Corner):\n${scoringLines}`,
  });

  // 3. Consolidated BIOBUZZ Fouls (6 MAJOR + 3 MINOR)
  const majorLines = F3SIM_BIOBUZZ_SITUATIONS.filter((s) => s.kind === 'major')
    .map((s) => `- **${s.rule} — ${s.labelVi}**: ${s.explainVi}`)
    .join('\n');
  const minorLines = F3SIM_BIOBUZZ_SITUATIONS.filter((s) => s.kind === 'minor')
    .map((s) => `- **${s.rule} — ${s.labelVi}**: ${s.explainVi}`)
    .join('\n');
  docs.push({
    id: 'f3sim-biobuzz-fouls-summary',
    category: 'rules',
    tags: ['BIOBUZZ', 'loi', 'foul', 'MAJOR FOUL', 'MINOR FOUL', 'YELLOW CARD', 'RED CARD', 'G402', 'G405', 'G407', 'G410', 'G417', 'G421', 'G426', 'G427', 'G428', 'Bang 10-4'],
    origin: 'playbook',
    weight: 1.35,
    title: isVi
      ? 'Tổng hợp toàn bộ lỗi BIOBUZZ: 6 MAJOR FOUL (+20) & 3 MINOR FOUL (+5)'
      : 'Complete BIOBUZZ Fouls Guide: 6 MAJOR FOULS (+20) & 3 MINOR FOULS (+5)',
    content: isVi
      ? `**MAJOR FOUL (+20 điểm cho đối thủ — Bảng 10-4):**\n${majorLines}\n\n**MINOR FOUL (+5 điểm cho đối thủ — Bảng 10-4):**\n${minorLines}\n\n*Lưu ý thẻ phạt:* Nhận **YELLOW CARD thứ 2** trong cùng vòng thi đấu sẽ thành **RED CARD** (**0 điểm** trận đó). BIOBUZZ không có Tech Foul.`
      : `**MAJOR FOULS (+20 pts to opponent — Table 10-4):**\n${majorLines}\n\n**MINOR FOULS (+5 pts to opponent — Table 10-4):**\n${minorLines}\n\n*Cards:* A 2nd **YELLOW CARD** in the same phase becomes a **RED CARD** (**0 match pts**). BIOBUZZ has no Tech Fouls.`,
  });

  // 4. Consolidated Legal / No-Foul situations (9 legal plays)
  const legalLines = F3SIM_BIOBUZZ_SITUATIONS.filter((s) => s.kind === 'legal')
    .map((s) => `- **${s.rule} — ${s.labelVi}**: ${s.explainVi}`)
    .join('\n');
  docs.push({
    id: 'f3sim-biobuzz-legal-summary',
    category: 'rules',
    tags: ['BIOBUZZ', 'hop le', 'khong bi phat', 'legal', 'bulldozing', 'deflecting', 'G407', 'G418', 'G426', 'G427', 'G417', '10.5.3'],
    origin: 'playbook',
    weight: 1.25,
    title: isVi
      ? '9 tình huống hợp lệ không bị phạt lỗi trong BIOBUZZ'
      : '9 Legal / No-Foul Situations in BIOBUZZ',
    content: isVi
      ? `Các tình huống **hợp lệ (không bị FOUL)** thường gây nhầm lẫn trong **BIOBUZZ**:\n${legalLines}`
      : `Common **legal (no-foul)** plays in **BIOBUZZ**:\n${legalLines}`,
  });

  // 5. Individual docs for each of the 31 BIOBUZZ situations (exact rule/code retrieval)
  for (const s of F3SIM_BIOBUZZ_SITUATIONS) {
    const kindLabel =
      s.kind === 'score'
        ? isVi ? `Ghi +${s.points} điểm (${s.phase})` : `Scores +${s.points} pts (${s.phase})`
        : s.kind === 'major'
          ? 'MAJOR FOUL (+20)'
          : s.kind === 'minor'
            ? 'MINOR FOUL (+5)'
            : isVi ? 'Hợp lệ (không phạt)' : 'Legal (no foul)';

    docs.push({
      id: `f3sim-sit-${s.id}`,
      category: 'rules',
      tags: ['BIOBUZZ', 'Dap chuot', s.rule, s.kind, s.where ?? '', s.phase ?? ''].filter(Boolean),
      origin: 'playbook',
      weight: 1.18,
      title: `${s.rule} · ${s.labelVi} (${kindLabel})`,
      content: `${s.explainVi} (Nguồn: F3Sim 1.0 · Đập chuột BIOBUZZ · ${s.rule})`,
    });
  }

  // 6. Consolidated + Individual docs for all 13 BIOBUZZ Field Components (Section 9)
  const fieldSummary = F3SIM_FIELD_COMPONENTS.map(
    (c) => `- **${c.name}** (Mục ${c.section}): ${c.descVi}`
  ).join('\n');
  docs.push({
    id: 'f3sim-field-components-summary',
    category: 'rules',
    tags: ['BIOBUZZ', 'cau kien san', 'Tham tu san dau', 'Section 9', 'HIVE', 'CELL', 'Frame', 'FLOWER', 'Retrieval Opening', 'Backstop', 'GARDEN', 'LOADING ZONE', 'ALLIANCE AREA', 'TILE', 'POLLEN', 'NECTAR'],
    origin: 'playbook',
    weight: 1.25,
    title: isVi
      ? 'Toàn bộ 13 cấu kiện sân đấu BIOBUZZ (Competition Manual mục 9)'
      : 'All 13 BIOBUZZ Field Components (Competition Manual Sec. 9)',
    content: fieldSummary,
  });

  for (const c of F3SIM_FIELD_COMPONENTS) {
    docs.push({
      id: `f3sim-field-${c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      category: 'rules',
      tags: ['BIOBUZZ', 'san dau', 'Tham tu san dau', `Sec ${c.section}`, c.name],
      origin: 'playbook',
      weight: 1.2,
      title: isVi
        ? `Cấu kiện sân BIOBUZZ: ${c.name} (Mục ${c.section})`
        : `BIOBUZZ Field Component: ${c.name} (Sec. ${c.section})`,
      content: `${c.descVi}\n- ${c.cluesVi.join('\n- ')}`,
    });
  }

  // 7. Individual docs for all 93 FTC & BIOBUZZ Glossary Terms ("Giải mã thuật ngữ")
  for (const g of F3SIM_GLOSSARY_TERMS) {
    const levelLabel = isVi ? LEVEL_LABELS[g.level].vi : LEVEL_LABELS[g.level].en;
    const noteLine = g.biobuzzNoteVi ? `\n- **Cập nhật BIOBUZZ (TU10)**: ${g.biobuzzNoteVi}` : '';
    docs.push({
      id: `f3sim-term-${g.term.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      category: g.category,
      tags: ['thuat ngu', 'glossary', 'FTC Pocket Dictionary', 'BIOBUZZ', g.term, g.viName, `Cap ${g.level}`],
      origin: 'ftc-deck',
      weight: 1.15,
      title: `${g.term} (${g.viName})`,
      content: `**${g.term}** \`${g.ipa}\` — **${g.viName}** (${levelLabel}): ${g.defVi}${noteLine}`,
    });
  }

  return docs;
}

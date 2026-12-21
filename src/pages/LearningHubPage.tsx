import React, { useMemo, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';
import { MinimalIllust, type MinimalIllustName } from '../components/MinimalIllustrations';

type StemCategory = 'cad' | 'programming' | 'electronics' | 'robotics';
type LessonLevel = 'Beginner' | 'Intermediate' | 'Advanced';

interface StemLesson {
  id: string;
  category: StemCategory;
  level: LessonLevel;
  durationMin: number;
  titleVi: string;
  titleEn: string;
  summaryVi: string;
  summaryEn: string;
  objectivesVi: string[];
  objectivesEn: string[];
  stepsVi: string[];
  stepsEn: string[];
  resourceLabelVi: string;
  resourceLabelEn: string;
  resourceUrl: string;
  exerciseVi: string;
  exerciseEn: string;
  nextLessonId?: string;
}

const CATEGORIES: Array<{ id: StemCategory; labelVi: string; labelEn: string; icon: MinimalIllustName }> = [
  { id: 'cad', labelVi: '3D Design (CAD)', labelEn: '3D Design (CAD)', icon: 'ruler' },
  { id: 'programming', labelVi: 'Programming', labelEn: 'Programming', icon: 'laptop' },
  { id: 'electronics', labelVi: 'Electronics', labelEn: 'Electronics', icon: 'bolt' },
  { id: 'robotics', labelVi: 'Robotics', labelEn: 'Robotics', icon: 'robot' },
];

const LESSONS: StemLesson[] = [
  {
    id: 'cad-onshape-101',
    category: 'cad',
    level: 'Beginner',
    durationMin: 25,
    titleVi: 'Nhập môn Onshape CAD: Thiết kế khung Mecanum chuẩn FTC',
    titleEn: 'Onshape CAD 101: Designing an FTC-Legal Mecanum Chassis',
    summaryVi:
      'Làm quen giao diện Onshape Cloud CAD, dựng Sketch 2D có ràng buộc kích thước và lắp ghép khung robot nằm gọn trong giới hạn 18×18×18 inch.',
    summaryEn:
      'Master the Onshape Cloud CAD workspace, build fully-constrained 2D sketches, and assemble a chassis within the 18×18×18 inch FTC sizing cube.',
    objectivesVi: [
      'Hiểu quy trình Sketch → Extrude → Assembly trong Onshape.',
      'Biết cách import thư viện linh kiện goBILDA / REV Robotics.',
      'Kiểm tra kích thước khung robot không vượt quá 457.2 mm mỗi chiều.',
    ],
    objectivesEn: [
      'Understand the Sketch → Extrude → Assembly workflow in Onshape.',
      'Import standard goBILDA / REV Robotics parts libraries.',
      'Verify robot dimensions stay strictly within 457.2 mm (18 in).',
    ],
    stepsVi: [
      'Tạo tài khoản Onshape Education miễn phí bằng email học sinh và mở Document mới.',
      'Chọn mặt phẳng Top Plane → tạo Sketch hình chữ nhật 420 mm × 420 mm làm khung tham chiếu.',
      'Mở Part Studio hoặc Insert từ thư viện FTC Parts để thêm 4 thanh U-Channel goBILDA và 4 bánh Mecanum.',
      'Dùng lệnh Fastened Mate cố định khung góc vuông và Revolute Mate cho 4 trục bánh xe.',
      'Dùng công cụ Measure kiểm tra khoảng cách ngoài cùng để đảm bảo đạt chuẩn kiểm định FTC.',
    ],
    stepsEn: [
      'Create a free Onshape Education account and open a new Document.',
      'Select Top Plane → sketch a 420 mm × 420 mm reference footprint.',
      'Insert goBILDA U-Channels and 4 Mecanum wheels from the FTC Parts Library.',
      'Apply Fastened Mates for rigid corners and Revolute Mates for wheel axles.',
      'Use the Measure tool to confirm total outer bounds pass FTC sizing inspection.',
    ],
    resourceLabelVi: 'Xem hướng dẫn Onshape FTC trên YouTube (FTC 0 to Autonomous / CAD)',
    resourceLabelEn: 'Watch Onshape FTC CAD Guide on YouTube',
    resourceUrl: 'https://www.youtube.com/results?search_query=Onshape+FTC+robot+CAD+beginner+tutorial',
    exerciseVi:
      'Bài tập thực hành: Dựng một khung hình chữ nhật 380×400 mm gồm 4 thanh channel, gắn 4 bánh xe đối xứng và chụp ảnh màn hình kết quả Measure nộp vào Cộng đồng F3DN.',
    exerciseEn:
      'Practice Exercise: Build a 380×400 mm 4-channel frame with 4 symmetric wheels, run the Measure check, and share a screenshot in the F3DN Community.',
    nextLessonId: 'prog-java-mecanum',
  },
  {
    id: 'prog-java-mecanum',
    category: 'programming',
    level: 'Beginner',
    durationMin: 30,
    titleVi: 'Lập trình FTC Java: Tạo OpMode điều khiển Mecanum TeleOp đầu tiên',
    titleEn: 'FTC Java Basics: Your First Mecanum TeleOp OpMode',
    summaryVi:
      'Cài đặt Android Studio / OnBot Java, ánh xạ 4 động cơ bằng hardwareMap và viết vòng lặp điều khiển robot di chuyển đa hướng mượt mà.',
    summaryEn:
      'Set up Android Studio or OnBot Java, map 4 drive motors via hardwareMap, and write a responsive omnidirectional Mecanum TeleOp loop.',
    objectivesVi: [
      'Phân biệt LinearOpMode và Iterative OpMode trong FTC SDK.',
      'Cấu hình hướng quay (DcMotorSimple.Direction.REVERSE) cho động cơ hai bên.',
      'Chuẩn hóa công suất motor để không vượt quá biên độ [-1.0, 1.0].',
    ],
    objectivesEn: [
      'Distinguish LinearOpMode vs Iterative OpMode in the FTC SDK.',
      'Configure motor directions (REVERSE) for mirrored drivetrain sides.',
      'Normalize wheel power outputs safely within [-1.0, 1.0].',
    ],
    stepsVi: [
      'Mở OnBot Java (192.168.43.1:8080) hoặc dự án FtcRobotController trong Android Studio.',
      'Tạo lớp mới có annotation @TeleOp(name = "MecanumDrive") kế thừa LinearOpMode.',
      'Khai báo 4 đối tượng DcMotor (fl, bl, fr, br) và gọi hardwareMap.get(DcMotor.class, "...").',
      'Đặt chiều quay REVERSE cho cặp motor bên trái để cả 4 bánh tiến cùng chiều khi đẩy cần lên.',
      'Trong vòng while (opModeIsActive()), đọc gamepad1.left_stick_y / left_stick_x / right_stick_x, chuẩn hóa mẫu số denom = max(|y|+|x|+|rx|, 1.0) và truyền vào setPower().',
    ],
    stepsEn: [
      'Open OnBot Java (192.168.43.1:8080) or your FtcRobotController Android Studio project.',
      'Create a class annotated with @TeleOp(name = "MecanumDrive") extending LinearOpMode.',
      'Initialize 4 DcMotor instances (fl, bl, fr, br) via hardwareMap.get(DcMotor.class, "...").',
      'Set left-side motors to Direction.REVERSE so positive power drives all wheels forward.',
      'Inside while (opModeIsActive()), read gamepad1 sticks, normalize by denom = max(|y|+|x|+|rx|, 1.0), and apply setPower().',
    ],
    resourceLabelVi: 'Tài liệu chính thức GM0 — Lập trình Mecanum Drive',
    resourceLabelEn: 'Game Manual 0 — Official Mecanum Drive Programming Guide',
    resourceUrl: 'https://gm0.org/en/latest/docs/software/tutorials/mecanum-drive.html',
    exerciseVi:
      'Bài tập thực hành: Thêm nút "Chế độ lái chậm" (khi giữ gamepad1.right_bumper, nhân công suất motor với 0.45) và in telemetry hiển thị chế độ hiện tại lên Driver Hub.',
    exerciseEn:
      'Practice Exercise: Add a "Slow Precision Mode" (holding gamepad1.right_bumper scales motor power by 0.45) and output the active mode via Driver Hub telemetry.',
    nextLessonId: 'elec-control-hub',
  },
  {
    id: 'elec-control-hub',
    category: 'electronics',
    level: 'Beginner',
    durationMin: 20,
    titleVi: 'Hệ thống Điện FTC: Đấu dây REV Control Hub, Pin 12V & An toàn tĩnh điện',
    titleEn: 'FTC Electronics: Wiring REV Control Hub, 12V Battery & ESD Safety',
    summaryVi:
      'Nắm vững sơ đồ nguồn chuẩn FTC: Pin 12V Slim → Cầu chì 20A → Công tắc nguồn chính → REV Control Hub, cùng cách đấu motor, encoder và cảm biến I2C.',
    summaryEn:
      'Learn the legal FTC power chain: 12V Battery → 20A Fuse → Main Power Switch → REV Control Hub, plus clean motor, encoder, and I2C wiring.',
    objectivesVi: [
      'Đấu đúng thứ tự nguồn điện đảm bảo vượt qua kiểm định phần cứng (Hardware Inspection).',
      'Phân biệt cổng Motor (XT30/Anderson), Servo (3-pin PWM), Encoder (4-pin) và I2C.',
      'Biết cách đi dây gọn gàng, chống đứt ngầm và giảm nhiễu tĩnh điện (ESD).',
    ],
    objectivesEn: [
      'Wire the legal power chain to pass FTC Hardware Inspection on the first try.',
      'Identify Motor, Servo (3-pin PWM), Encoder (4-pin), and I2C sensor ports.',
      'Apply clean cable management, strain relief, and ESD grounding practices.',
    ],
    stepsVi: [
      'Kiểm tra điện áp pin 12V (nên đạt 12.8V–13.4V trước trận) và đảm bảo cầu chì 20A còn nguyên.',
      'Nối Pin → Công tắc chính (gắn vị trí dễ thấy, có nhãn ON/OFF) → Cổng XT30 của REV Control Hub.',
      'Đấu 4 dây motor và 4 dây encoder tương ứng vào cổng 0–3, dùng dây rút cố định sát khung.',
      'Cắm dây servo đúng cực (dây đen/nâu nối đất GND ở phía ngoài), không cắm ngược gây cháy servo.',
      'Bật nguồn, kiểm tra đèn LED Control Hub chuyển xanh lam/xanh lá và kết nối Wi-Fi với Driver Hub.',
    ],
    stepsEn: [
      'Check 12V battery voltage (12.8V–13.4V charged) and verify the inline 20A fuse.',
      'Connect Battery → Main Power Switch (clearly mounted & labeled) → REV Control Hub XT30.',
      'Plug 4 motors and encoders into ports 0–3 and secure cables along channels with zip ties.',
      'Verify servo polarity (black/brown ground wire aligned correctly) before powering on.',
      'Power on, confirm Control Hub status LED turns blue/green, and pair with the Driver Hub.',
    ],
    resourceLabelVi: 'Hướng dẫn đấu dây chính thức từ REV Robotics',
    resourceLabelEn: 'Official REV Robotics Control Hub Wiring Guide',
    resourceUrl: 'https://docs.revrobotics.com/duo-control/control-system-overview/wiring-the-control-system',
    exerciseVi:
      'Bài tập thực hành: Vẽ sơ đồ kết nối dây cho robot 4 motor + 2 servo + 1 cảm biến màu (Color Sensor) và ghi rõ tên cấu hình (Config name) trên Driver Hub.',
    exerciseEn:
      'Practice Exercise: Sketch a complete wiring diagram for a 4-motor + 2-servo + 1 Color Sensor robot and list the exact Driver Hub hardware config names.',
    nextLessonId: 'robo-strategy-inspection',
  },
  {
    id: 'robo-strategy-inspection',
    category: 'robotics',
    level: 'Beginner',
    durationMin: 25,
    titleVi: 'Chiến thuật Robotics & Kiểm định Robot FTC (Robot Inspection Checklist)',
    titleEn: 'FTC Robotics Strategy & Official Robot Inspection Checklist',
    summaryVi:
      'Hiểu cấu trúc trận đấu 2 phút 30 giây (30s Autonomous + 2m TeleOp/EndGame), quy trình phối hợp liên minh và checklist vượt qua kiểm định ngay lần đầu.',
    summaryEn:
      'Understand the 2m30s match flow (30s Autonomous + 2m TeleOp/EndGame), alliance coordination, and how to pass Robot & Field Inspection smoothly.',
    objectivesVi: [
      'Nắm rõ 3 giai đoạn trận đấu FTC và cách ưu tiên điểm số ổn định (Consistency > Complexity).',
      'Chuẩn bị đầy đủ biển số đội (Team Numbers), nhãn công tắc nguồn và bảo vệ cạnh sắc.',
      'Biết cách dùng Sa bàn chiến thuật vật lý để thống nhất lộ trình Autonomous cùng đội liên minh.',
    ],
    objectivesEn: [
      'Master all 3 FTC match phases and prioritize scoring consistency over fragile complexity.',
      'Prepare compliant Team Number plates, power switch labels, and sharp-edge guards.',
      'Use a physical strategy board to align Autonomous paths with alliance partners.',
    ],
    stepsVi: [
      'Đọc kỹ Game Manual mùa giải (đặc biệt mục Robot Rules <R> và Game Rules <G>).',
      'Kiểm tra kích thước robot trong hộp 18×18×18 inch ở trạng thái xuất phát (Init state).',
      'Gắn biển số đội #25152 rõ ràng ở ít nhất 2 mặt đối diện với chiều cao chữ ≥ 2.5 inch (6.35 cm).',
      'Chạy thử bài test Autonomous 10 lần liên tiếp, ghi nhận tỉ lệ thành công mục tiêu ≥ 85%.',
      'Trước mỗi lượt đấu, họp nhanh 2 phút với đội liên minh trên sa bàn để tránh va chạm trong 30 giây đầu.',
    ],
    stepsEn: [
      'Review the current season Game Manual (especially Robot Rules <R> and Game Rules <G>).',
      'Confirm robot fits inside the 18×18×18 inch sizing box in its starting Init configuration.',
      'Mount clear team number plates on at least two opposite sides (characters ≥ 2.5 in tall).',
      'Run 10 consecutive Autonomous trials and aim for ≥ 85% reliability before adding extras.',
      'Hold a 2-minute pre-match huddle with your alliance partner to de-conflict Autonomous paths.',
    ],
    resourceLabelVi: 'Tài liệu FIRST Tech Challenge — Game & Season Info',
    resourceLabelEn: 'Official FIRST Tech Challenge — Game & Season Resources',
    resourceUrl: 'https://www.firstinspires.org/robotics/ftc/game-and-season',
    exerciseVi:
      'Bài tập thực hành: Lập kế hoạch trận đấu cho robot đội bạn gồm 1 lộ trình Autonomous an toàn (15–25 điểm) và 1 kịch bản phối hợp EndGame cùng đội liên minh.',
    exerciseEn:
      'Practice Exercise: Draft a match plan with one reliable Autonomous route (15–25 pts) and one EndGame coordination plan with an alliance partner.',
    nextLessonId: 'prog-pidf-intermediate',
  },
  {
    id: 'prog-pidf-intermediate',
    category: 'programming',
    level: 'Intermediate',
    durationMin: 35,
    titleVi: 'Điều khiển PIDF cho Tay nâng (Linear Slide) trong FTC',
    titleEn: 'PIDF Control for FTC Linear Slides & Arms',
    summaryVi:
      'Ứng dụng bộ điều khiển phản hồi PID kết hợp Feedforward trọng lực (kG) giúp tay nâng dừng chính xác từng tầng ghi điểm mà không bị rung lắc.',
    summaryEn:
      'Apply PID feedback combined with gravity Feedforward (kG) so linear slides snap smoothly to scoring heights without overshoot or oscillation.',
    objectivesVi: [
      'Hiểu vai trò của từng hệ số kP, kI, kD và kF/kG trên cơ cấu nâng thực tế.',
      'Biết cách tinh chỉnh (tune) từng hệ số từ 0 bằng FTC Dashboard.',
    ],
    objectivesEn: [
      'Understand the physical role of kP, kI, kD, and gravity kF/kG.',
      'Tune gains systematically from zero using FTC Dashboard graphs.',
    ],
    stepsVi: [
      'Gắn encoder vào trục motor nâng và reset về 0 tại vị trí hạ thấp nhất (Limit Switch / Home).',
      'Đặt kP = kI = kD = 0, tăng dần kG cho đến khi tay nâng giữ nguyên độ cao không trôi xuống.',
      'Tăng dần kP để tay nâng tiến nhanh tới mục tiêu (targetTicks) cho tới khi bắt đầu dao động nhẹ.',
      'Thêm kD để dập tắt dao động (overshoot) và giữ kI = 0 trừ khi có sai số tĩnh kéo dài.',
    ],
    stepsEn: [
      'Attach an encoder to the lift motor and zero it at the bottom home stop.',
      'Start with kP = kI = kD = 0 and raise kG until the slide hovers against gravity.',
      'Increase kP until the slide reaches targetTicks briskly with slight oscillation.',
      'Add kD to damp overshoot; keep kI at 0 unless steady-state error persists.',
    ],
    resourceLabelVi: 'CTRL ALT FTC — Hướng dẫn PIDF trực quan cho FTC',
    resourceLabelEn: 'CTRL ALT FTC — Visual PIDF Control Guide',
    resourceUrl: 'https://www.ctrlaltftc.com/the-pid-controller',
    exerciseVi:
      'Bài tập thực hành: Viết hàm setSlideTarget(int ticks) kết hợp công thức power = kP * err + kD * dErr + kG và kiểm thử trên 3 mức độ cao khác nhau.',
    exerciseEn:
      'Practice Exercise: Implement setSlideTarget(int ticks) using power = kP * err + kD * dErr + kG and test 3 distinct preset heights.',
    nextLessonId: 'cad-onshape-101',
  },
];

const LEVEL_COLORS: Record<LessonLevel, { bg: string; text: string; border: string }> = {
  Beginner: { bg: 'rgba(16, 185, 129, 0.14)', text: '#34d399', border: 'rgba(16, 185, 129, 0.35)' },
  Intermediate: { bg: 'rgba(59, 130, 246, 0.14)', text: '#60a5fa', border: 'rgba(59, 130, 246, 0.35)' },
  Advanced: { bg: 'rgba(168, 85, 247, 0.14)', text: '#c084fc', border: 'rgba(168, 85, 247, 0.35)' },
};

export const LearningHubPreviewSection: React.FC = () => {
  const { lang, navigate } = useAppStore();
  const isVi = lang === 'Vietnamese';

  return (
    <section
      id="learn"
      className="py-20 sm:py-24 border-t scroll-mt-20"
      style={{ borderColor: 'var(--line)' }}
    >
      <div className="f3-container max-w-6xl">
        <div className="f3-stage-panel space-y-8">
          <Reveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b" style={{ borderColor: 'var(--line)' }}>
            <div className="space-y-2 max-w-2xl">
              <p className="f3-eyebrow">
                {isVi ? 'Góc học tập STEM · FTC Learning Hub' : 'STEM Learning Hub · FTC Academy'}
              </p>
              <h2 className="f3-display" style={{ fontSize: 'var(--text-3xl)', color: 'var(--fg)' }}>
                {isVi ? 'Tự học Robotics từ cơ bản đến thi đấu FTC' : 'Learn FTC Robotics Step by Step'}
              </h2>
              <p className="text-sm sm:text-base" style={{ color: 'var(--fg-muted)' }}>
                {isVi
                  ? 'Kho bài học song ngữ miễn phí do đội F3DN #25152 biên soạn gồm 4 mảng: 3D Design (CAD), Programming, Electronics và Robotics.'
                  : 'Free bilingual lessons curated by Team F3DN #25152 across 4 core tracks: 3D Design (CAD), Programming, Electronics, and Robotics.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('learn')}
              className="f3-btn f3-btn-primary px-6 py-3 text-sm font-bold shrink-0"
            >
              <span className="inline-flex items-center gap-1.5"><MinimalIllust name="book" size={15} /> {isVi ? 'Mở Góc học tập STEM →' : 'Open STEM Learning Hub →'}</span>
            </button>
          </Reveal>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CATEGORIES.map((cat) => {
              const count = LESSONS.filter((l) => l.category === cat.id).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => navigate('learn')}
                  className="text-left rounded-2xl p-5 border space-y-2 cursor-pointer transition hover:-translate-y-0.5"
                  style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                >
                  <span style={{ color: 'var(--accent)' }}><MinimalIllust name={cat.icon} size={24} /></span>
                  <h3 className="text-base font-bold" style={{ color: 'var(--fg)' }}>
                    {isVi ? cat.labelVi : cat.labelEn}
                  </h3>
                  <p className="font-mono text-xs" style={{ color: 'var(--accent)' }}>
                    {count} {isVi ? 'bài học có sẵn' : 'lessons ready'} →
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

export const LearningHubPage: React.FC = () => {
  const { lang, navigate } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | StemCategory>('all');
  const [levelFilter, setLevelFilter] = useState<'all' | LessonLevel>('all');
  const [activeLessonId, setActiveLessonId] = useState<string>(LESSONS[0].id);

  const filteredLessons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return LESSONS.filter((l) => {
      if (categoryFilter !== 'all' && l.category !== categoryFilter) return false;
      if (levelFilter !== 'all' && l.level !== levelFilter) return false;
      if (!q) return true;
      const hay = `${l.titleVi} ${l.titleEn} ${l.summaryVi} ${l.summaryEn} ${l.category} ${l.level}`.toLowerCase();
      return hay.includes(q);
    });
  }, [search, categoryFilter, levelFilter]);

  const activeLesson = useMemo(
    () => LESSONS.find((l) => l.id === activeLessonId) ?? filteredLessons[0] ?? LESSONS[0],
    [activeLessonId, filteredLessons]
  );

  const nextLesson = useMemo(
    () => (activeLesson?.nextLessonId ? LESSONS.find((l) => l.id === activeLesson.nextLessonId) : null),
    [activeLesson]
  );

  return (
    <div className="min-h-screen pt-24 pb-20">
      <div className="f3-container max-w-6xl space-y-8">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b" style={{ borderColor: 'var(--line)' }}>
          <div className="space-y-2">
            <p className="f3-eyebrow">F3DN #25152 · FTC LEARNING HUB</p>
            <h1 className="f3-display" style={{ fontSize: 'var(--text-3xl)', color: 'var(--fg)' }}>
              {isVi ? 'Góc học tập STEM – Robotics' : 'STEM & FTC Learning Hub'}
            </h1>
            <p className="text-sm sm:text-base max-w-2xl" style={{ color: 'var(--fg-muted)' }}>
              {isVi
                ? 'Học từng bước với mục tiêu rõ ràng, bài tập thực hành và tài liệu chuẩn quốc tế cho học sinh mới bắt đầu đến nâng cao.'
                : 'Step-by-step guides with clear objectives, practical exercises, and curated references from Beginner to Advanced.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="f3-btn f3-btn-line text-xs py-2 px-4 shrink-0"
          >
            ← {isVi ? 'Quay về Trang chủ' : 'Back to Home'}
          </button>
        </div>

        {/* Search & Filters */}
        <div
          className="rounded-3xl p-4 sm:p-5 border space-y-4"
          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
        >
          <div className="flex flex-col md:flex-row gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isVi
                  ? 'Tìm bài học (VD: Onshape, Mecanum, PIDF, Control Hub...)'
                  : 'Search lessons (e.g. Onshape, Mecanum, PIDF, Control Hub...)'
              }
              className="flex-1 px-4 py-2.5 rounded-2xl border text-sm outline-none"
              style={{
                background: 'var(--bg-high)',
                borderColor: 'var(--line-strong)',
                color: 'var(--fg)',
              }}
            />

            <div className="flex items-center gap-1.5 flex-wrap">
              {(['all', 'Beginner', 'Intermediate', 'Advanced'] as const).map((lvl) => {
                const active = levelFilter === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLevelFilter(lvl)}
                    className="px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition"
                    style={{
                      background: active ? 'var(--accent-fill)' : 'var(--bg-high)',
                      color: active ? 'var(--on-accent)' : 'var(--fg-muted)',
                      borderColor: active ? 'var(--accent)' : 'var(--line)',
                    }}
                  >
                    {lvl === 'all' ? (isVi ? 'Mọi cấp độ' : 'All Levels') : lvl}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition"
              style={{
                background: categoryFilter === 'all' ? 'var(--fg)' : 'transparent',
                color: categoryFilter === 'all' ? 'var(--bg)' : 'var(--fg-muted)',
                borderColor: categoryFilter === 'all' ? 'var(--fg)' : 'var(--line-strong)',
              }}
            >
              {isVi ? 'Tất cả danh mục' : 'All Categories'} ({LESSONS.length})
            </button>
            {CATEGORIES.map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition"
                  style={{
                    background: active ? 'var(--fg)' : 'transparent',
                    color: active ? 'var(--bg)' : 'var(--fg-muted)',
                    borderColor: active ? 'var(--fg)' : 'var(--line-strong)',
                  }}
                >
                  <MinimalIllust name={cat.icon} size={14} /> {isVi ? cat.labelVi : cat.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main 2-column Learning Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Lesson List */}
          <div className="lg:col-span-5 space-y-3">
            {filteredLessons.length === 0 ? (
              <div
                className="rounded-2xl p-6 border text-center space-y-2"
                style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
              >
                <p className="text-sm font-semibold" style={{ color: 'var(--fg)' }}>
                  {isVi ? 'Không tìm thấy bài học phù hợp.' : 'No matching lessons found.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setCategoryFilter('all');
                    setLevelFilter('all');
                  }}
                  className="f3-btn f3-btn-line text-xs py-1.5 px-3"
                >
                  {isVi ? 'Xóa bộ lọc' : 'Reset filters'}
                </button>
              </div>
            ) : (
              filteredLessons.map((lesson) => {
                const selected = activeLesson?.id === lesson.id;
                const cat = CATEGORIES.find((c) => c.id === lesson.category);
                const lvlStyle = LEVEL_COLORS[lesson.level];
                return (
                  <button
                    key={lesson.id}
                    type="button"
                    onClick={() => setActiveLessonId(lesson.id)}
                    className="w-full text-left rounded-2xl p-4 border cursor-pointer transition-all space-y-2"
                    style={{
                      background: selected ? 'var(--accent-soft)' : 'var(--bg-raised)',
                      borderColor: selected ? 'var(--accent)' : 'var(--line)',
                      boxShadow: selected ? 'var(--shadow-2)' : 'none',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-mono text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                        {cat && <MinimalIllust name={cat.icon} size={13} />} {isVi ? cat?.labelVi : cat?.labelEn}
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-full font-mono text-[10px] font-bold border"
                        style={{
                          background: lvlStyle.bg,
                          color: lvlStyle.text,
                          borderColor: lvlStyle.border,
                        }}
                      >
                        {lesson.level} · {lesson.durationMin}m
                      </span>
                    </div>
                    <h2 className="text-base font-bold leading-snug" style={{ color: 'var(--fg)' }}>
                      {isVi ? lesson.titleVi : lesson.titleEn}
                    </h2>
                    <p className="text-xs leading-relaxed line-clamp-2" style={{ color: 'var(--fg-muted)' }}>
                      {isVi ? lesson.summaryVi : lesson.summaryEn}
                    </p>
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Complete Lesson Reader */}
          {activeLesson && (
            <article
              className="lg:col-span-7 rounded-3xl p-6 sm:p-8 border space-y-6"
              style={{
                background: 'var(--bg-raised)',
                borderColor: 'var(--line-strong)',
                boxShadow: 'var(--shadow-2)',
              }}
            >
              <div className="space-y-3 pb-5 border-b" style={{ borderColor: 'var(--line)' }}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="px-2.5 py-1 rounded-full font-mono text-[11px] font-bold border"
                    style={{
                      background: LEVEL_COLORS[activeLesson.level].bg,
                      color: LEVEL_COLORS[activeLesson.level].text,
                      borderColor: LEVEL_COLORS[activeLesson.level].border,
                    }}
                  >
                    {activeLesson.level}
                  </span>
                  <span className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                    ⏱ {activeLesson.durationMin} {isVi ? 'phút' : 'min'}
                  </span>
                </div>
                <h2 className="f3-display text-2xl sm:text-3xl leading-tight" style={{ color: 'var(--fg)' }}>
                  {isVi ? activeLesson.titleVi : activeLesson.titleEn}
                </h2>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                  {isVi ? activeLesson.summaryVi : activeLesson.summaryEn}
                </p>
              </div>

              {/* Objectives */}
              <div className="space-y-2.5">
                <h3 className="font-mono text-xs uppercase tracking-[0.14em]" style={{ color: 'var(--accent)' }}>
                  <MinimalIllust name="target" size={15} /> {isVi ? 'Mục tiêu bài học' : 'Learning Objectives'}
                </h3>
                <ul className="space-y-1.5 pl-4 list-disc text-sm" style={{ color: 'var(--fg)' }}>
                  {(isVi ? activeLesson.objectivesVi : activeLesson.objectivesEn).map((obj) => (
                    <li key={obj}>{obj}</li>
                  ))}
                </ul>
              </div>

              {/* Step-by-step Guide */}
              <div className="space-y-3">
                <h3 className="font-mono text-xs uppercase tracking-[0.14em]" style={{ color: 'var(--accent)' }}>
                  <MinimalIllust name="wrench" size={15} /> {isVi ? 'Hướng dẫn từng bước' : 'Step-by-Step Guide'}
                </h3>
                <ol className="space-y-2.5">
                  {(isVi ? activeLesson.stepsVi : activeLesson.stepsEn).map((step, i) => (
                    <li
                      key={step}
                      className="flex items-start gap-3 rounded-2xl p-3.5 border text-sm leading-relaxed"
                      style={{ background: 'var(--bg-high)', borderColor: 'var(--line)', color: 'var(--fg)' }}
                    >
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center font-mono text-xs font-bold shrink-0"
                        style={{ background: 'var(--accent-fill)', color: 'var(--on-accent)' }}
                      >
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* External Video / Resource Link */}
              <div
                className="rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{ background: 'var(--accent-soft)', borderColor: 'var(--line-strong)' }}
              >
                <div className="space-y-0.5">
                  <p className="font-mono text-[11px] uppercase tracking-wider" style={{ color: 'var(--fg-muted)' }}>
                    {isVi ? 'Video & Tài liệu tham khảo' : 'Video & Reference Material'}
                  </p>
                  <p className="text-sm font-semibold" style={{ color: 'var(--fg)' }}>
                    {isVi ? activeLesson.resourceLabelVi : activeLesson.resourceLabelEn}
                  </p>
                </div>
                <a
                  href={activeLesson.resourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="f3-btn f3-btn-primary text-xs py-2 px-4 shrink-0 no-underline"
                >
                  {isVi ? 'Mở tài liệu ↗' : 'Open Resource ↗'}
                </a>
              </div>

              {/* Practical Exercise */}
              <div
                className="rounded-2xl p-4 border space-y-1.5"
                style={{ background: 'var(--bg-high)', borderColor: 'var(--line-strong)' }}
              >
                <h3 className="font-mono text-xs uppercase tracking-[0.14em] text-emerald-400">
                  <MinimalIllust name="check" size={15} /> {isVi ? 'Bài tập thực hành' : 'Practical Exercise'}
                </h3>
                <p className="text-sm leading-relaxed" style={{ color: 'var(--fg)' }}>
                  {isVi ? activeLesson.exerciseVi : activeLesson.exerciseEn}
                </p>
              </div>

              {/* Next Lesson Suggestion */}
              {nextLesson && (
                <div className="pt-3 border-t flex items-center justify-between gap-3 flex-wrap" style={{ borderColor: 'var(--line)' }}>
                  <div className="space-y-0.5">
                    <p className="font-mono text-[11px] uppercase tracking-wider" style={{ color: 'var(--fg-faint)' }}>
                      {isVi ? 'Gợi ý bài học tiếp theo' : 'Suggested Next Lesson'}
                    </p>
                    <p className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                      {isVi ? nextLesson.titleVi : nextLesson.titleEn}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveLessonId(nextLesson.id)}
                    className="f3-btn f3-btn-line text-xs py-2 px-4 shrink-0"
                  >
                    {isVi ? 'Học tiếp →' : 'Next Lesson →'}
                  </button>
                </div>
              )}
            </article>
          )}
        </div>
      </div>
    </div>
  );
};

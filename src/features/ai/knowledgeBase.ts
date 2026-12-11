import { CONTENT } from '../../data/content';
import { FTC_CARDS } from '../games/ftcDeckData';
import type { Language } from '../../types';
import { buildF3SimFunCornerDocs } from './f3simFunCornerKnowledge';
import type { KnowledgeCategory, KnowledgeDoc, RagMatch } from './types';

interface PlaybookItem {
  id: string;
  category: KnowledgeCategory;
  tags: string[];
  title: Record<Language, string>;
  content: Record<Language, string>;
}

const FTC_PLAYBOOK: PlaybookItem[] = [
  {
    id: 'pb-match-structure',
    category: 'rules',
    tags: ['Match', 'Autonomous', 'TeleOp', 'Endgame', '2:30'],
    title: {
      Vietnamese: 'Cấu trúc một trận đấu FTC (2 phút 30 giây)',
      English: 'FTC Match Structure (2 Minutes 30 Seconds)',
    },
    content: {
      Vietnamese:
        'Mỗi trận đấu FIRST Tech Challenge kéo dài 2 phút 30 giây gồm 2 liên minh (Red & Blue), mỗi liên minh 2 robot:\n' +
        '- Autonomous (30 giây đầu): Robot tự hành 100% bằng code đã lập trình sẵn, không được chạm tay cầm.\n' +
        '- Thời gian chuyển tiếp (8 giây): Driver nhặt tay cầm chuẩn bị.\n' +
        '- TeleOp (2 phút): Driver điều khiển trực tiếp robot bằng tối đa 2 tay cầm (Driver 1 & Driver 2).\n' +
        '- Endgame (20–30 giây cuối của TeleOp tùy mùa giải): Thực hiện nhiệm vụ kết thúc đặc biệt (leo xà, đỗ xe, bắn máy bay giấy...) để ghi điểm thưởng lớn.',
      English:
        'Every FIRST Tech Challenge match lasts 2 minutes 30 seconds between two alliances (Red & Blue) of two robots each:\n' +
        '- Autonomous (first 30s): Robots operate purely from pre-programmed code with no driver input.\n' +
        '- Transition (8s): Drivers pick up gamepads.\n' +
        '- TeleOp (2:00): Drivers control the robot using up to two gamepads.\n' +
        '- Endgame (final 20–30s of TeleOp depending on season): Special high-value tasks such as ascending, parking, or launching.',
    },
  },
  {
    id: 'pb-robot-inspection',
    category: 'rules',
    tags: ['Inspection', '18x18x18', 'Weight', '42 lb', 'Motors', 'Servos'],
    title: {
      Vietnamese: 'Quy chuẩn kiểm định Robot FTC (Robot & Field Inspection)',
      English: 'FTC Robot & Field Inspection Requirements',
    },
    content: {
      Vietnamese:
        'Để qua vòng Robot Inspection, robot FTC cần tuân thủ các giới hạn cốt lõi:\n' +
        '- Kích thước khởi đầu: Nằm gọn trong hộp kiểm định 18 x 18 x 18 inch (~45.7 cm mỗi cạnh).\n' +
        '- Khối lượng tối đa: Thường 42 lb (~19.05 kg) theo Competition Manual mới (kiểm tra luật mùa hiện tại để xác nhận).\n' +
        '- Động cơ & Servo: Tối đa 8 động cơ DC (REV/goBILDA/AndyMark/TETRIX hợp lệ) và tối đa 12 servo chuẩn.\n' +
        '- Điện & An toàn: Dùng 1 ắc quy 12V hợp lệ (REV Slim/Matrix/TETRIX), có công tắc nguồn chính dễ thấy kèm nhãn Main Power Switch, không có cạnh sắc nguy hiểm, đi dây gọn gàng.\n' +
        '- Nhận diện: Biển số đội (Team Number) cao tối thiểu 2.5 inch đặt ở 2 mặt đối diện + Alliance Marker (hình tròn/vuông theo liên minh Đỏ/Xanh).',
      English:
        'To pass FTC Robot Inspection, your robot must satisfy key limits:\n' +
        '- Starting Size: Must fit inside the 18 x 18 x 18 inch sizing cube.\n' +
        '- Weight Limit: Typically 42 lb (~19.05 kg) in recent Competition Manuals (always double-check current season manual).\n' +
        '- Actuators: Maximum 8 legal DC motors and maximum 12 servos.\n' +
        '- Power & Safety: One legal 12V robot battery, clearly labeled accessible Main Power Switch, no sharp edges or field-damaging parts.\n' +
        '- Identification: Team numbers at least 2.5 inches tall on two opposite sides plus Red/Blue Alliance Markers.',
    },
  },
  {
    id: 'pb-mecanum-kinematics',
    category: 'programming',
    tags: ['Mecanum', 'Drivetrain', 'Strafe', 'Field-Centric', 'IMU'],
    title: {
      Vietnamese: 'Công thức điều khiển Mecanum & Field-Centric Drive',
      English: 'Mecanum Drivetrain Kinematics & Field-Centric Drive',
    },
    content: {
      Vietnamese:
        'Bánh Mecanum (lắp con lăn tạo hình chữ X khi nhìn từ trên xuống) cho phép robot chạy tiến/lùi, đi ngang (strafe) và xoay tại chỗ:\n' +
        '```java\n' +
        'double y = -gamepad1.left_stick_y;   // Tiến/Lùi\n' +
        'double x = gamepad1.left_stick_x * 1.1; // Đi ngang (bù trượt)\n' +
        'double rx = gamepad1.right_stick_x;  // Xoay\n' +
        'double denom = Math.max(Math.abs(y) + Math.abs(x) + Math.abs(rx), 1.0);\n' +
        'frontLeft.setPower((y + x + rx) / denom);\n' +
        'backLeft.setPower((y - x + rx) / denom);\n' +
        'frontRight.setPower((y - x - rx) / denom);\n' +
        'backRight.setPower((y + x - rx) / denom);\n' +
        '```\n' +
        'Mẹo chuyên nghiệp: Kết hợp góc heading từ IMU tích hợp trên REV Control Hub để xoay vector (x, y) thành Field-Centric Drive giúp driver điều khiển cực kỳ trực quan!',
      English:
        'Mecanum wheels (arranged in an X roller pattern from top view) allow forward, strafe, and rotation simultaneously:\n' +
        '```java\n' +
        'double y = -gamepad1.left_stick_y;\n' +
        'double x = gamepad1.left_stick_x * 1.1;\n' +
        'double rx = gamepad1.right_stick_x;\n' +
        'double denom = Math.max(Math.abs(y) + Math.abs(x) + Math.abs(rx), 1.0);\n' +
        'frontLeft.setPower((y + x + rx) / denom);\n' +
        'backLeft.setPower((y - x + rx) / denom);\n' +
        'frontRight.setPower((y - x - rx) / denom);\n' +
        'backRight.setPower((y + x - rx) / denom);\n' +
        '```\n' +
        'Pro tip: Rotate (x, y) by the negative REV Control Hub IMU heading for intuitive Field-Centric Driving.',
    },
  },
  {
    id: 'pb-pidf-tuning',
    category: 'programming',
    tags: ['PID', 'PIDF', 'Slides', 'Arm', 'FTC Dashboard', 'Tuning'],
    title: {
      Vietnamese: 'Hướng dẫn Tune PID / PIDF cho tay nâng (Linear Slides / Arm)',
      English: 'PID / PIDF Tuning Guide for Linear Slides & Arms',
    },
    content: {
      Vietnamese:
        'Để tay nâng (Linear Slides) hoặc cánh tay (Arm) chạy nhanh, êm và giữ vị trí chính xác:\n' +
        '1. **kF (Feedforward / Gravity compensation)**: Tăng kF trước cho tới khi tay nâng đứng yên chống lại trọng lực (với Arm thì nhân `cos(theta)`).\n' +
        '2. **kP (Proportional)**: Tăng dần kP cho đến khi tay nâng tới đích nhanh và bắt đầu dao động nhẹ (overshoot).\n' +
        '3. **kD (Derivative)**: Tăng kD để triệt tiêu dao động và phanh êm khi gần đích.\n' +
        '4. **kI (Integral)**: Thường để `0` trong FTC trừ khi có sai số tĩnh (steady-state error) nhỏ.\n' +
        'Công cụ khuyên dùng: **FTC Dashboard** (vẽ đồ thị target vs current theo thời gian thực qua Wi-Fi và chỉnh hệ số không cần build lại code).',
      English:
        'To make linear slides or arms fast, smooth, and accurate:\n' +
        '1. **kF (Feedforward / Gravity)**: Tune kF first so the mechanism holds position against gravity (multiply by `cos(angle)` for pivoting arms).\n' +
        '2. **kP (Proportional)**: Increase kP until the mechanism reaches target quickly with slight oscillation.\n' +
        '3. **kD (Derivative)**: Add kD to damp oscillation and settle cleanly without overshoot.\n' +
        '4. **kI (Integral)**: Usually keep at `0` unless small steady-state error persists.\n' +
        'Recommended tool: **FTC Dashboard** for live telemetry graphing and instant gain tuning over Wi-Fi.',
    },
  },
  {
    id: 'pb-autonomous-pathing',
    category: 'programming',
    tags: ['Autonomous', 'Road Runner', 'Pedro Pathing', 'Odometry', 'AprilTags'],
    title: {
      Vietnamese: 'Lập trình Tự hành (Autonomous): Odometry, Road Runner, Pedro Pathing & AprilTags',
      English: 'Autonomous Pathing: Odometry, Road Runner, Pedro Pathing & AprilTags',
    },
    content: {
      Vietnamese:
        'Lộ trình nâng cấp Autonomous trong FTC từ cơ bản đến thi đấu đỉnh cao:\n' +
        '- **Mức 1 (Motor Encoders + IMU)**: Dùng `RUN_TO_POSITION` và góc IMU để đi thẳng/xoay chuẩn hơn chạy theo thời gian (`sleep`).\n' +
        '- **Mức 2 (Dead-Wheel Odometry / Pinpoint)**: Gắn 2 hoặc 3 bánh tự do (không dẫn động) nối encoder hoặc dùng goBILDA Pinpoint Computer để định vị (x, y, heading) chính xác kể cả khi bánh Mecanum bị trượt.\n' +
        '- **Mức 3 (Pedro Pathing / Road Runner 1.0)**: Thư viện chạy quỹ đạo đường cong mượt (Bezier / Spline), kết hợp Finite State Machine (FSM) để vừa di chuyển vừa nâng tay lấy điểm.\n' +
        '- **Vision (AprilTags / Limelight 3A)**: Nhận diện thẻ AprilTag trên sân qua VisionPortal hoặc Limelight để hiệu chỉnh vị trí tuyệt đối.',
      English:
        'FTC Autonomous progression from rookie to Worlds-level:\n' +
        '- **Level 1 (Motor Encoders + IMU)**: Use encoder ticks and IMU heading instead of fragile time-based `sleep()` driving.\n' +
        '- **Level 2 (Dead-Wheel Odometry / goBILDA Pinpoint)**: Unpowered tracking wheels measure true (x, y, heading) even when Mecanum wheels slip.\n' +
        '- **Level 3 (Pedro Pathing / Road Runner 1.0)**: Smooth Bezier/Spline trajectory followers paired with a Finite State Machine (FSM) to run intake/lift in parallel.\n' +
        '- **Vision (AprilTags / Limelight 3A)**: Camera-based absolute localization and game-element detection.',
    },
  },
  {
    id: 'pb-portfolio-judging',
    category: 'strategy',
    tags: ['Engineering Portfolio', 'Inspire Award', 'Judges', 'Awards', 'Outreach'],
    title: {
      Vietnamese: 'Bí quyết viết Engineering Portfolio & Phỏng vấn Ban Giám Khảo (Judges)',
      English: 'Engineering Portfolio & Judges Interview Strategy',
    },
    content: {
      Vietnamese:
        'Engineering Portfolio là "tấm vé vàng" cho giải **Inspire Award** và tất cả các giải thưởng đánh giá (Think, Connect, Innovate, Control, Motivate, Design):\n' +
        '- **Giới hạn trang**: Tối đa 15 trang nội dung (+ 1 trang bìa = 16 trang tổng). Đừng nhồi chữ — hãy dùng sơ đồ CAD, bảng so sánh phương án (Decision Matrix), số liệu test thực tế và ảnh minh họa rõ nét.\n' +
        '- **Cấu trúc nên có**: Giới thiệu đội & kế hoạch bền vững, Quy trình thiết kế lặp (Iteration: V1 -> V2 -> V3 kèm lý do cải tiến), Cơ khí & Điện tử, Phần mềm & Autonomous, Outreach STEM có số liệu tác động cụ thể (số học sinh, giờ dạy, đối tác).\n' +
        '- **Phỏng vấn Judges (5 phút thuyết trình + ~10 phút hỏi đáp)**: Mọi thành viên đều có vai trò nói rõ ràng, tự tin, trả lời trung thực cả những thất bại và bài học rút ra.',
      English:
        'The Engineering Portfolio is essential for **Inspire Award** and all judged awards (Think, Connect, Innovate, Control, Motivate, Design):\n' +
        '- **Page Limit**: Maximum 15 content pages (+ 1 cover page). Prioritize CAD renders, decision matrices, test data, and clear photos over walls of text.\n' +
        '- **Core Sections**: Team summary & sustainability plan, Iterative Engineering Design Process (V1 -> V2 -> V3 with test metrics), Mechanical/Electrical, Software/Control, and measurable STEM Outreach impact.\n' +
        '- **Judges Interview (5-min presentation + ~10-min Q&A)**: Ensure every team member speaks clearly, highlights lessons learned from failures, and shows Gracious Professionalism.',
    },
  },
  {
    id: 'pb-hardware-wiring',
    category: 'hardware',
    tags: ['Control Hub', 'Expansion Hub', 'Wiring', 'ESD', 'Battery', 'Power'],
    title: {
      Vietnamese: 'Kinh nghiệm đấu dây, chống nhiễu ESD & quản lý pin trong FTC',
      English: 'FTC Wiring, ESD Prevention & Battery Management Best Practices',
    },
    content: {
      Vietnamese:
        'Lỗi mất kết nối giữa trận (disconnect) thường do nguồn điện hoặc tĩnh điện (ESD):\n' +
        '- **Chống ESD**: Dùng dây nối đất (REV Resistive Grounding Strap), tránh ma sát nhựa-nhựa kéo dài trên thảm xốp, xịt dung dịch chống tĩnh điện hợp lệ lên sân tập.\n' +
        '- **Cố định giắc cắm**: Dùng kẹp giữ cáp (strain relief / XT30 retention clips) ở pin, công tắc nguồn, Control Hub và cổng USB-C/RS485 nối Expansion Hub.\n' +
        '- **Quản lý Pin**: Luôn đánh số pin (Bat #1, #2...), sạc đầy >13.0V trước trận quan trọng, kiểm tra điện áp tải bằng Battery Beak và thay pin nếu tụt áp nhanh dưới 11.5V khi chạy nặng.',
      English:
        'Mid-match disconnects usually stem from loose wiring or electrostatic discharge (ESD):\n' +
        '- **ESD Mitigation**: Install a REV Resistive Grounding Strap and avoid ungrounded high-friction plastic rubbing.\n' +
        '- **Strain Relief**: Secure XT30 power connectors, USB-C/RS485 cables between Control Hub & Expansion Hub, and motor/encoder plugs.\n' +
        '- **Battery Discipline**: Label batteries, rotate evenly, enter elimination matches above 13.0V, and retire cells that sag heavily under load.',
    },
  },
  {
    id: 'pb-f3dn-profile',
    category: 'team',
    tags: ['F3DN', '25152', 'THPT FPT Đà Nẵng', 'FanRoC', 'ENJOY AI', 'Contact'],
    title: {
      Vietnamese: 'Giới thiệu Đội tuyển F3DN — FTC Team #25152 (THPT FPT Đà Nẵng)',
      English: 'About Team F3DN — FTC Team #25152 (FPT High School Da Nang)',
    },
    content: {
      Vietnamese:
        '**F3DN (FPT 3 Da Nang — mã đội FTC #25152)** là đội tuyển FIRST Tech Challenge đến từ Trường THPT FPT Đà Nẵng, quy tụ các học sinh đam mê Robotics và STEM.\n' +
        '- **Hoạt động & Dấu ấn**: Thi đấu tại FIRST Tech Challenge Vietnam (mùa giải INTO THE DEEP, DECODE...), tham dự **ENJOY AI 2025 Global Final**, tổ chức & đồng hành cùng sân chơi Robotics **FanRoC** và các hoạt động lan tỏa STEM cộng đồng.\n' +
        '- **Liên hệ hợp tác / tài trợ**: Email `f3dn43.25152@gmail.com` hoặc các kênh Facebook, Instagram, YouTube, TikTok chính thức tại mục Liên hệ trên website.',
      English:
        '**F3DN (FPT 3 Da Nang — FTC Team #25152)** is a FIRST Tech Challenge team from FPT High School Da Nang uniting students passionate about Robotics and STEM.\n' +
        '- **Highlights**: Competed in FIRST Tech Challenge Vietnam (INTO THE DEEP, DECODE seasons), represented Vietnam at **ENJOY AI 2025 Global Final**, and actively organizes/mentors at **FanRoC** and STEM outreach events.\n' +
        '- **Contact**: Email `f3dn43.25152@gmail.com` or reach out via the official Facebook, Instagram, YouTube, and TikTok links in the Contact section.',
    },
  },
  {
    id: 'pb-ftc-seasons',
    category: 'rules',
    tags: ['INTO THE DEEP', 'DECODE', '2024-2025', '2025-2026', 'Season', 'Scoring', 'Coopertition'],
    title: {
      Vietnamese: 'Mùa giải FTC: INTO THE DEEP (2024–2025) & DECODE (2025–2026)',
      English: 'FTC Seasons: INTO THE DEEP (2024–2025) & DECODE (2025–2026)',
    },
    content: {
      Vietnamese:
        'Hai mùa giải FTC gần nhất mang tính chiến thuật cao và đề cao tốc độ chu kỳ (cycle time) cùng sự phối hợp liên minh:\n' +
        '- **INTO THE DEEP (2024–2025)**: Chủ đề đại dương — robot thu thập **Sample** đặt vào rổ thấp/cao, kẹp **Specimen** treo lên thanh **Submersible Chamber**, và thực hiện leo xà **Ascent Level 1–3** trong Endgame.\n' +
        '- **DECODE (2025–2026)**: Chủ đề khảo cổ học & giải mã hiện vật — nhấn mạnh khả năng phân loại/xử lý vật thể chính xác, tự hành linh hoạt bằng Vision/Odometry và tinh thần **Coopertition** giữa hai liên minh.\n' +
        '- **Lưu ý**: Luật chi tiết và cách tính điểm có thể cập nhật trong các bản Competition Manual chính thức suốt mùa giải.',
      English:
        'Recent FIRST Tech Challenge seasons emphasize fast cycle times, reliable mechanisms, and alliance synergy:\n' +
        '- **INTO THE DEEP (2024–2025)**: Ocean exploration — teams score **Samples** into baskets, clip **Specimens** onto the **Submersible Chamber**, and perform **Level 1–3 Ascents** during Endgame.\n' +
        '- **DECODE (2025–2026)**: Archaeology & artifact decoding — focuses on precision object handling, Vision/Odometry-assisted Autonomous routines, and **Coopertition**.\n' +
        '- **Note**: Always verify exact scoring values and penalties against the latest official FTC Competition Manual.',
    },
  },
  {
    id: 'pb-java-sdk',
    category: 'programming',
    tags: ['Java', 'SDK', 'LinearOpMode', 'TeleOp', 'DcMotorEx', 'Servo', 'Gamepad', 'Android Studio'],
    title: {
      Vietnamese: 'Cấu trúc lập trình Java FTC SDK (LinearOpMode, DcMotorEx, Gamepad)',
      English: 'FTC Java SDK Fundamentals (LinearOpMode, DcMotorEx, Gamepad)',
    },
    content: {
      Vietnamese:
        'Khung code chuẩn cho một `@TeleOp` dùng `LinearOpMode` trong FTC SDK:\n' +
        '```java\n' +
        '@TeleOp(name = "F3DN TeleOp")\n' +
        'public class F3dnTeleOp extends LinearOpMode {\n' +
        '  @Override\n' +
        '  public void runOpMode() {\n' +
        '    DcMotorEx lift = hardwareMap.get(DcMotorEx.class, "lift");\n' +
        '    lift.setZeroPowerBehavior(DcMotor.ZeroPowerBehavior.BRAKE);\n' +
        '    waitForStart();\n' +
        '    while (opModeIsActive()) {\n' +
        '      // Điều khiển cơ cấu & cập nhật telemetry\n' +
        '      telemetry.addData("Lift Pos", lift.getCurrentPosition());\n' +
        '      telemetry.update();\n' +
        '    }\n' +
        '  }\n' +
        '}\n' +
        '```\n' +
        'Mẹo hay: Dùng `gamepad1.crossWasPressed()` (hoặc so sánh trạng thái nút trước/sau) để bật tắt kẹp servo không bị nhấp nháy, và dùng `DcMotorEx` để đọc vận tốc/vị trí chính xác hơn.',
      English:
        'Standard `@TeleOp` template using `LinearOpMode` in the FTC Java SDK:\n' +
        '```java\n' +
        '@TeleOp(name = "F3DN TeleOp")\n' +
        'public class F3dnTeleOp extends LinearOpMode {\n' +
        '  @Override\n' +
        '  public void runOpMode() {\n' +
        '    DcMotorEx lift = hardwareMap.get(DcMotorEx.class, "lift");\n' +
        '    lift.setZeroPowerBehavior(DcMotor.ZeroPowerBehavior.BRAKE);\n' +
        '    waitForStart();\n' +
        '    while (opModeIsActive()) {\n' +
        '      telemetry.addData("Lift Pos", lift.getCurrentPosition());\n' +
        '      telemetry.update();\n' +
        '    }\n' +
        '  }\n' +
        '}\n' +
        '```\n' +
        'Tip: Use edge-detection (`wasPressed` or previous-button state) for clean servo toggles, and prefer `DcMotorEx` for velocity/position control.',
    },
  },
  {
    id: 'pb-mechanisms-cad',
    category: 'hardware',
    tags: ['CAD', 'goBILDA', 'REV', 'Linear Slides', 'Intake', 'V4B', 'Claw', 'Mechanical'],
    title: {
      Vietnamese: 'Thiết kế cơ khí FTC: Khung gầm, Ray trượt (Linear Slides), Intake & Virtual 4-Bar',
      English: 'FTC Mechanical Design: Chassis, Linear Slides, Intake & Virtual 4-Bar',
    },
    content: {
      Vietnamese:
        'Các cụm cơ khí hiệu quả và phổ biến nhất trong FTC hiện đại:\n' +
        '- **Khung gầm (Drivetrain)**: Khung **goBILDA Strafer** hoặc tấm nhôm **CNC Custom** đi kèm bánh Mecanum 96mm và động cơ 312 RPM / 435 RPM (tỉ số truyền cân bằng giữa tốc độ và mô-men xoắn).\n' +
        '- **Ray trượt (Linear Slides)**: Dùng Misumi SAR2/SAR3 hoặc goBILDA Viper Slides. Kiểu đi dây **Continuous Rigging** cho lực đều và mượt; kiểu **Cascade Rigging** cho tốc độ vươn nhanh hơn.\n' +
        '- **Intake & Outtake**: Kết hợp **Active Roller Intake** (hút nhanh không cần căn chuẩn từng milimet) với **Claw / Virtual 4-Bar (V4B)** giúp giữ góc kẹp ổn định và rút ngắn thời gian mỗi chu kỳ ghi điểm.',
      English:
        'High-performing FTC mechanical architectures:\n' +
        '- **Drivetrain**: **goBILDA Strafer** or custom CNC aluminum plates with 96mm Mecanum wheels powered by 312 RPM or 435 RPM motors for an ideal speed/torque balance.\n' +
        '- **Linear Slides**: Misumi SAR2/SAR3 or goBILDA Viper Slides. **Continuous rigging** gives smooth uniform load; **cascade rigging** extends faster with higher torque demand.\n' +
        '- **Intake & Outtake**: Pair an **active roller intake** (high driver forgiveness) with a **claw / Virtual 4-Bar (V4B)** deposit to minimize cycle times.',
    },
  },
  {
    id: 'pb-f3sim-website',
    category: 'team',
    tags: ['F3Sim', 'Simulator', 'Honor Gallery', 'Community', 'Website', '25152'],
    title: {
      Vietnamese: 'F3Sim 1.0 & Hệ sinh thái trên Website F3DN #25152',
      English: 'F3Sim 1.0 & F3DN #25152 Website Ecosystem',
    },
    content: {
      Vietnamese:
        'Website chính thức của đội **F3DN #25152** tích hợp nhiều trải nghiệm tương tác dành cho cộng đồng Robotics:\n' +
        '- **F3Sim 1.0 (`#games` / `https://sim.25152.vn/`)**: Trình mô phỏng sân đấu & vận hành robot trực tiếp ngay trên trình duyệt.\n' +
        '- **3D Honor Gallery (`#/honor`)**: Không gian vinh danh các thành viên & mentor F3DN với hiệu ứng lật trang 3D.\n' +
        '- **Kho Tư Liệu Thành Tích**: Hơn 90 hình ảnh hành trình thi đấu tại FTC Vietnam, ENJOY AI 2025 Global Final và FanRoC.\n' +
        '- **Cộng đồng STEM (`#/community`) & Liên hệ (`#contact`)**: Nơi giao lưu, đặt câu hỏi và kết nối hợp tác qua `f3dn43.25152@gmail.com`.',
      English:
        'The official **Team F3DN #25152** website offers interactive Robotics tools and archives:\n' +
        '- **F3Sim 1.0 (`#games` / `https://sim.25152.vn/`)**: Browser-based FTC robot simulation embedded directly on the site.\n' +
        '- **3D Honor Gallery (`#/honor`)**: Interactive 3D showcase of F3DN members and mentors.\n' +
        '- **Achievements Archive**: 90+ photos documenting FTC Vietnam, ENJOY AI 2025 Global Final, and FanRoC.\n' +
        '- **STEM Community (`#/community`) & Contact (`#contact`)**: Connect and collaborate via `f3dn43.25152@gmail.com`.',
    },
  },
  {
    id: 'pb-f3sim-tour-00d65244-overview',
    category: 'team',
    tags: [
      'sim.25152.vn',
      '00d65244',
      '00D65244',
      'FTCsim F3DN',
      'F3Sim',
      'BIOBUZZ',
      'FIRST Canopy',
      'Thang Nguyen',
      'giai dau',
      'tournament',
      'Event Info',
    ],
    title: {
      Vietnamese: 'Giải đấu FTCsim F3DN (Mã 00D65244) trên F3Sim 1.0 — Tổng quan & Các tab',
      English: 'FTCsim F3DN Tournament (Code 00D65244) on F3Sim 1.0 — Overview & Tabs',
    },
    content: {
      Vietnamese:
        'Thông tin chi tiết giải đấu tại `https://sim.25152.vn/#giai/00d65244` (API: `/api/tour/00d65244`):\n' +
        '- **Tên giải & Mã giải**: **FTCsim F3DN** · Event Code `00D65244` (`00d65244`).\n' +
        '- **Nền tảng & Chủ đề**: **F3Sim 1.0** (`v1.0.0`, phát triển bởi `F3DN.43 · FTC #25152` dựa trên `UrSim` của `URAN92`, giấy phép MIT) · Sân đấu **FIRST Tech Challenge · BIOBUZZ** (`FIRST Canopy`).\n' +
        '- **Người tổ chức (Host)**: **Thắng Nguyễn**.\n' +
        '- **Lịch thi dự kiến**: Thứ 5, **26/11 · 16:10 – 23:00** (UTC: `2026-11-26T09:10:00Z` – `16:00:00Z`).\n' +
        '- **Đăng ký & Thể thức**: Đủ **16/16 đội** (hạn đăng ký `25/11 23:59`) · **2 trận vòng loại mỗi đội** · **1 sân**.\n' +
        '- **Luật trận khóa**: Theo **Game Manual BIOBUZZ** — AUTO 30 giây, chuyển tiếp 8 giây, TELEOP 2 phút, bật đủ lỗi và thẻ.\n' +
        '- **Trạng thái giải**: **Đã hủy** (`cancelled`) — Hệ thống tự hủy lúc **04/12 07:48** với lý do *"Tự hủy: 7 ngày sau buổi thi cuối mà chưa xong"*.\n' +
        '- **Trạng thái 5 tab trong giải**:\n' +
        '  1. **Event Info**: Bảng thông tin giải, danh sách 16 đội đăng ký, lịch sử 31 sự kiện; 4 nút Event Results bị khóa do giải đã hủy.\n' +
        '  2. **Rankings**: Có nút `Export CSV ↓`; hiển thị *"Chưa có lịch: người tổ chức chưa chốt danh sách."*.\n' +
        '  3. **Qualifications**: Có ô tìm `Tên đội` + `Highlight`, `Filter`, `Reset`; hiển thị *"Chưa có lịch: người tổ chức chưa chốt danh sách."*.\n' +
        '  4. **Playoffs**: Hiển thị *"Playoff bắt đầu khi vòng loại xong."*.\n' +
        '  5. **Awards**: Hiển thị *"Giải chưa kết thúc."*.',
      English:
        'Complete details for `https://sim.25152.vn/#giai/00d65244` (API: `/api/tour/00d65244`):\n' +
        '- **Event Name & Code**: **FTCsim F3DN** · Event Code `00D65244` (`00d65244`).\n' +
        '- **Platform & Theme**: **F3Sim 1.0** (`v1.0.0`, built by `F3DN.43 · FTC #25152`, based on `UrSim` by `URAN92`, MIT License) · Field **FIRST Tech Challenge · BIOBUZZ** (`FIRST Canopy`).\n' +
        '- **Host**: **Thắng Nguyễn**.\n' +
        '- **Scheduled Session**: Thu **26/11 · 16:10 – 23:00** (UTC: `2026-11-26T09:10:00Z` – `16:00:00Z`).\n' +
        '- **Registration & Format**: **16/16 teams** (deadline `25/11 23:59`) · **2 qualification matches per team** · **1 field**.\n' +
        '- **Locked Rules**: **BIOBUZZ Game Manual** — 30s AUTO, 8s transition, 2:00 TELEOP, full fouls and cards enabled.\n' +
        '- **Status**: **Cancelled** (`Đã hủy`) — Auto-cancelled by system at **04/12 07:48** (*"Auto-cancel: 7 days after last session without finishing"*).\n' +
        '- **5 Event Tabs**: `Event Info` (metadata, 16 teams, 31 history entries; Event Results links disabled), `Rankings` (`Export CSV ↓`, no schedule finalized), `Qualifications` (team search/highlight/filter, no schedule finalized), `Playoffs` (waiting for quals), and `Awards` (event not finished).',
    },
  },
  {
    id: 'pb-f3sim-tour-00d65244-teams-history',
    category: 'team',
    tags: [
      '00d65244',
      '00D65244',
      'FTCsim F3DN',
      'danh sach doi',
      'teams',
      'F3DN.43',
      'VuNQ',
      'GiangNTH',
      'AnNT',
      'SARENE',
      'NamCute',
      'MinhPDN',
      'OanhNTY',
      'Bachtran',
      'TnKhoi',
      'CXDung',
      'history',
      'lich su',
    ],
    title: {
      Vietnamese: 'Danh sách 16 đội đăng ký & Lịch sử giải FTCsim F3DN (00D65244)',
      English: '16 Registered Teams & Event History of FTCsim F3DN (00D65244)',
    },
    content: {
      Vietnamese:
        'Danh sách đầy đủ **16/16 đội** đã đăng ký giải **FTCsim F3DN (`00D65244`)** trên `sim.25152.vn`:\n' +
        '1. `#25152` **F3DN.43** (`25/11 22:24`) · 2. `#52125` **VuNQ** (`25/11 22:34`) · 3. `#12521` **Test** (`25/11 22:35`) · 4. `#12345` **GiangNTH** (`25/11 22:48`)\n' +
        '5. `#32153` **AnNT** (`25/11 23:23`) · 6. `#23321` **Loc** (`26/11 07:05`) · 7. `#1624` **LongNT** (`26/11 07:09`) · 8. `#1036` **ThoVTA** (`26/11 07:24`)\n' +
        '9. `#23119` **SARENE** (`26/11 07:35`) · 10. `#35125` **NamCute** (`26/11 07:43`) · 11. `#11242` **MinhPDN** (`26/11 08:10`) · 12. `#67676` **OanhNTY** (`26/11 09:12`)\n' +
        '13. `#77898` **KH** (`26/11 10:09`) · 14. `#91121` **Bachtran** (`26/11 11:48`) · 15. `#64084` **TnKhoi** (`26/11 12:10`) · 16. `#19202` **CXDung** (`26/11 12:21`)\n\n' +
        '**Mốc lịch sử nổi bật (31 bản ghi Event History)**:\n' +
        '- `25/11 22:14`: **Thắng Nguyễn** tạo giải.\n' +
        '- `25/11 22:17 – 22:24`: `F3DN.43` đăng ký, từng được host gỡ/rút bản ghi `F3DN,43` rồi đăng ký chuẩn `F3DN.43`.\n' +
        '- `25/11 22:34 – 26/11 12:21`: 15 đội còn lại lần lượt đăng ký (một số đội đổi tên như `Nguyen` → `Test`, `Giang1` → `GiangNTH`, `100 con cá chép` → `AnNT`, `12345` → `Loc`).\n' +
        '- `26/11 14:41`: **Thắng Nguyễn** chỉnh sửa các buổi thi (2 lần).\n' +
        '- `04/12 07:48`: **Hệ thống** tự động hủy giải sau 7 ngày kể từ buổi thi cuối mà giải chưa hoàn tất.',
      English:
        'Full list of **16/16 teams** registered in **FTCsim F3DN (`00D65244`)** on `sim.25152.vn`:\n' +
        '1. `#25152` **F3DN.43** (`25/11 22:24`) · 2. `#52125` **VuNQ** (`25/11 22:34`) · 3. `#12521` **Test** (`25/11 22:35`) · 4. `#12345` **GiangNTH** (`25/11 22:48`)\n' +
        '5. `#32153` **AnNT** (`25/11 23:23`) · 6. `#23321` **Loc** (`26/11 07:05`) · 7. `#1624` **LongNT** (`26/11 07:09`) · 8. `#1036` **ThoVTA** (`26/11 07:24`)\n' +
        '9. `#23119` **SARENE** (`26/11 07:35`) · 10. `#35125` **NamCute** (`26/11 07:43`) · 11. `#11242` **MinhPDN** (`26/11 08:10`) · 12. `#67676` **OanhNTY** (`26/11 09:12`)\n' +
        '13. `#77898` **KH** (`26/11 10:09`) · 14. `#91121` **Bachtran** (`26/11 11:48`) · 15. `#64084` **TnKhoi** (`26/11 12:10`) · 16. `#19202` **CXDung** (`26/11 12:21`)\n\n' +
        '**Key Event History Milestones (31 entries)**:\n' +
        '- `25/11 22:14`: Created by **Thắng Nguyễn**.\n' +
        '- `25/11 22:17 – 26/11 12:21`: All 16 teams registered (with renames such as `Nguyen` → `Test`, `100 con cá chép` → `AnNT`, `12345` → `Loc`).\n' +
        '- `26/11 14:41`: Host **Thắng Nguyễn** updated match sessions.\n' +
        '- `04/12 07:48`: System auto-cancelled the event (7 days after final session without completion).',
    },
  },
  {
    id: 'pb-f3sim-events-system',
    category: 'rules',
    tags: [
      'F3Sim Events',
      'sim.25152.vn',
      'Asia Event 2026',
      'F3 Event',
      'King Cup 2026',
      'FTCsim F3DN',
      'TU10',
      'Section 13',
      'Table 13-2',
      'RP',
      'RS',
      'Playoff',
      'Double Elimination',
    ],
    title: {
      Vietnamese: 'Hệ thống F3Sim Events & Thể thức giải đấu BIOBUZZ (Section 13)',
      English: 'F3Sim Events System & BIOBUZZ Tournament Format (Section 13)',
    },
    content: {
      Vietnamese:
        '**F3Sim Events** trên `https://sim.25152.vn/` tổ chức giải đấu FTC online theo **Game Manual BIOBUZZ (TU10), Section 13**:\n' +
        '- **Quy mô & Vòng loại**: 4–64 đội, thi đấu 2v2, mỗi đội 2–10 trận vòng loại trên 1–2 sân; xếp hạng theo **RP / RS** và hỗ trợ **Export CSV**.\n' +
        '- **Liên minh & Playoff**: Thay vì chọn liên minh thủ công, hệ thống ghép cố định liên minh 2 đội theo thứ hạng (`#1` ghép `#2A`, v.v. theo **Table 13-2**) rồi đánh nhánh **Playoff Double-Elimination** (nhánh thắng – nhánh thua).\n' +
        '- **Huy hiệu & Danh hiệu**: **Vô địch** (Champion), **Á quân** (Finalist) và **Hạng 1 vòng loại** (Qualification Rank 1).\n' +
        '- **Các giải đấu trên F3Sim Events**:\n' +
        '  - `Asia Event 2026` (`84821D1D`, `13/12`, Đang nhận đăng ký, `0/16`, Host: Vũ Nguyễn)\n' +
        '  - `F3 Event` (`A878340B`, `13/12`, Đang nhận đăng ký, `0/16`, Host: Santo)\n' +
        '  - `King Cup 2026` (`6C139049`, `28/11`, Đã kết thúc, `7/16`, Host: Santo)\n' +
        '  - `FTCsim F3DN` (`00D65244`, `26/11`, Đã hủy, `16/16`, Host: Thắng Nguyễn)',
      English:
        '**F3Sim Events** on `https://sim.25152.vn/` runs online FTC tournaments under **BIOBUZZ Game Manual (TU10), Section 13**:\n' +
        '- **Scale & Qualifications**: 4–64 teams, 2v2 matches, 2–10 qualification matches per team across 1–2 fields; ranked by **RP / RS** with **CSV export**.\n' +
        '- **Alliances & Playoffs**: Fixed 2-team alliances paired by rank (`#1` with `#2A`, etc., per **Table 13-2**) competing in a **Double-Elimination** playoff bracket.\n' +
        '- **Winner Badges**: Champion (`Vô địch`), Finalist (`Á quân`), and Qualification Rank 1 (`Hạng 1 vòng loại`).\n' +
        '- **Listed Tournaments**: `Asia Event 2026` (`84821D1D`, Host Vũ Nguyễn), `F3 Event` (`A878340B`, Host Santo), `King Cup 2026` (`6C139049`, finished, 7/16, Host Santo), and `FTCsim F3DN` (`00D65244`, cancelled, 16/16, Host Thắng Nguyễn).',
    },
  },
  {
    id: 'pb-f3sim-biobuzz-rules-fouls',
    category: 'rules',
    tags: [
      'BIOBUZZ',
      'F3Sim',
      'G402',
      'G405',
      'G408',
      'G410',
      'G417',
      'G421',
      'NECTAR',
      'FLOWER',
      'HIVE',
      'POLLEN',
      'MINOR FOUL',
      'MAJOR FOUL',
      'YELLOW CARD',
      'RED CARD',
      'luat',
    ],
    title: {
      Vietnamese: 'Luật thi đấu, Lỗi & Thẻ phạt sân BIOBUZZ trên F3Sim 1.0',
      English: 'BIOBUZZ Match Rules, Fouls & Cards on F3Sim 1.0',
    },
    content: {
      Vietnamese:
        'Trên **F3Sim 1.0** (`Cài đặt → Luật`), mỗi trận đấu **BIOBUZZ** (`Trận 2:30`) gồm **AUTO 30 giây**, **chuyển tiếp 8 giây** và **TELEOP 2 phút**.\n' +
        '- **Điểm phạt & Thẻ**:\n' +
        '  - `MINOR FOUL`: cộng **+5 điểm** cho đối thủ.\n' +
        '  - `MAJOR FOUL`: cộng **+20 điểm** cho đối thủ.\n' +
        '  - Nhận **YELLOW CARD thứ 2** → thành **RED CARD** (**0 điểm** trận đó).\n' +
        '- **Các điều luật BIOBUZZ được mô phỏng tự động**:\n' +
        '  - `G402`: Trong AUTO, không chạm bóng hoặc robot đối phương bên phần sân của họ → `MAJOR FOUL`.\n' +
        '  - `G405`: Không bắn bóng ra ngoài sân (trừ cú bắn trượt mục tiêu) → `MAJOR FOUL` cho mỗi quả bóng.\n' +
        '  - `G408`: Không giữ `NECTAR` của đối phương → `VERBAL WARNING`, tái phạm nhận `YELLOW CARD`.\n' +
        '  - `G410`: Chỉ được đặt `NECTAR` vào `FLOWER` trong phút cuối trận → `MAJOR FOUL` cho mỗi `NECTAR`.\n' +
        '  - `G417`: Không đâm mạnh vào khung `HIVE` → `VERBAL WARNING`, tái phạm `MAJOR FOUL` + `YELLOW CARD`.\n' +
        '  - `G421`: Không ép/khóa (pin/trap) robot đối phương quá 3 giây → `MAJOR FOUL`, cộng thêm lỗi mỗi 3 giây tiếp theo.\n' +
        '- **Tùy chọn luật/vật lý khi luyện tập**: Bật/tắt `Lỗi`, `Nhắc nhở và thẻ`, `Pin` (hao pin thực tế) và `Vừa chạy vừa bắn` (turret tự ngắm). Trong giải đấu chính thức, luật BIOBUZZ bị khóa đầy đủ.',
      English:
        'In **F3Sim 1.0** (`Settings → Rules`), a **BIOBUZZ** match (`2:30`) consists of **30s AUTO**, **8s transition**, and **2:00 TELEOP**.\n' +
        '- **Penalties & Cards**: `MINOR FOUL` = **+5 pts** to opponent; `MAJOR FOUL` = **+20 pts** to opponent; 2nd `YELLOW CARD` = `RED CARD` (**0 pts** for that match).\n' +
        '- **Enforced BIOBUZZ Rules**:\n' +
        '  - `G402`: No contacting opponent balls/robots in their half during AUTO → `MAJOR FOUL`.\n' +
        '  - `G405`: Do not shoot balls out of the field (missed shots excluded) → `MAJOR FOUL` per ball.\n' +
        '  - `G408`: Do not hold opponent `NECTAR` → `VERBAL WARNING`, then `YELLOW CARD`.\n' +
        '  - `G410`: Only place `NECTAR` into `FLOWER` during the final minute → `MAJOR FOUL` per `NECTAR`.\n' +
        '  - `G417`: Do not ram the `HIVE` frame → `VERBAL WARNING`, then `MAJOR FOUL` + `YELLOW CARD`.\n' +
        '  - `G421`: Do not pin/trap an opponent for >3 seconds → `MAJOR FOUL`, plus another foul every 3s.\n' +
        '- **Practice Toggles**: Fouls, Warnings & Cards, Battery drain, and Shoot-while-moving auto-aim turret (locked to full BIOBUZZ rules in official tournaments).',
    },
  },
  {
    id: 'pb-f3sim-platform-robots-controls',
    category: 'hardware',
    tags: [
      'F3Sim',
      'sim.25152.vn',
      'UrSim',
      'URAN V2',
      'Bumble V',
      'Silver Bullet Blaster',
      'Sirius Shadow',
      'Ri3D',
      'Mechatronics',
      'DHB',
      'Flower Mode',
      'Auto Lab',
      'Xuong robot',
      'Chien thuat',
      'dieu khien',
      'controls',
      'gamepad',
      'WASD',
    ],
    title: {
      Vietnamese: 'Tính năng nền tảng F3Sim 1.0, Danh sách Robot & Phím điều khiển',
      English: 'F3Sim 1.0 Platform Features, Robots & Controls',
    },
    content: {
      Vietnamese:
        '**F3Sim 1.0** (`https://sim.25152.vn/`) là nền tảng mô phỏng FTC toàn diện do **F3DN.43 · FTC #25152** phát triển (dựa trên `UrSim` của `URAN92`):\n' +
        '- **Các phân hệ chính**: `Chơi` (1v1, 2v2, Luyện tập, đấu AI Dễ/Vừa/Khó), `Online` (phòng đấu qua mạng), `Giải đấu` (F3Sim Events), `Xưởng robot` (lắp khối hoặc mô hình 3D), `Chiến thuật` (sa bàn vẽ chiến thuật & scout), `Học` (Lập trình, Linh kiện, CAD Onshape, In 3D), `Auto Lab` (viết code autonomous của đội), `Góc giải trí`, `Kỷ lục`, `Bạn bè`, hỗ trợ song ngữ Việt/Anh.\n' +
        '- **Danh sách Robot mẫu**: **URAN V2** (`URAN92 · #25300 · 518 RPM · mecanum 82 mm`, nặng 9 kg, tốc độ 2.2 m/s, turret ±200°, bắn 4 bóng/0.2s, hút `POLLEN` + `Flower Mode`), **Bumble V**, **Silver Bullet Blaster**, **Sirius Shadow**, **Ri3D**, **Mechatronics**, **DHB**, và **`+ Robot của bạn`**.\n' +
        '- **Tùy chọn trận đấu**: Chế độ `Trận 2:30` / `Luyện tập`, liên minh `Đỏ`/`Xanh`, Auto (`Người lái`/`Đứng yên`/`Chạy tự động`), Camera (`Góc người lái`/`Góc khán giả`/`Theo robot`), kiểu lái `Field-centric`/`Robot-centric`, hỗ trợ 2 tay cầm hoặc Driver + Operator chuẩn FTC.\n' +
        '- **Phím điều khiển mặc định (Tay cầm / Bàn phím)**:\n' +
        '  - Di chuyển (Tiến/Lùi/Ngang): `Left Stick` / `W`, `S`, `A`, `D` · Xoay: `Right Stick` / `Q`, `E`\n' +
        '  - Hút bóng (giữ): `L1` / `F` · Nhả bóng (giữ): `↓` / `K` · Đẩy bóng lên nòng (giữ): `R1` / `Space`\n' +
        '  - Bật / Tắt súng bắn: `L2` / `Z` và `R2` / `V`\n' +
        '  - Bật `Flower Mode` (lấy `POLLEN` từ đế `FLOWER`) / Tắt (nâng tay): `✕` / `X` và `△` / `Y`\n' +
        '  - Chuyển `Field-centric ↔ Robot-centric`: `Share` / `Tab` · Reset góc IMU: `Options` / `Enter`\n' +
        '  - Zoom camera theo robot: `R3` / `C` · Tạm dừng: `PS` / `Esc` · Chơi lại: `R`',
      English:
        '**F3Sim 1.0** (`https://sim.25152.vn/`) is an all-in-one browser FTC simulator by **F3DN.43 · FTC #25152** (based on `UrSim` by `URAN92`):\n' +
        '- **Modules**: `Play` (AI/local 1v1, 2v2, Practice), `Online` rooms, `Tournaments` (F3Sim Events), `Robot Workshop` (block/3D builder), `Strategy` (tactical whiteboard & scouting), `Learn` (Programming, Parts, Onshape CAD, 3D Printing), `Auto Lab` (autonomous code), `Fun Corner`, `Records`, `Friends`, bilingual VN/EN.\n' +
        '- **Robots**: **URAN V2** (`URAN92 · #25300 · 518 RPM · 82mm mecanum`, 9 kg, 2.2 m/s, ±200° turret, 4 balls/0.2s, `POLLEN` intake + `Flower Mode`), **Bumble V**, **Silver Bullet Blaster**, **Sirius Shadow**, **Ri3D**, **Mechatronics**, **DHB**, plus **`+ Your Robot`**.\n' +
        '- **Default Controls (Gamepad / Keyboard)**:\n' +
        '  - Drive / Strafe: `Left Stick` / `W, S, A, D` · Rotate: `Right Stick` / `Q, E`\n' +
        '  - Intake (hold): `L1` / `F` · Outtake (hold): `↓` / `K` · Feed shooter (hold): `R1` / `Space`\n' +
        '  - Shooter On / Off: `L2` / `Z` and `R2` / `V`\n' +
        '  - Flower Mode On / Off (lift arm): `✕` / `X` and `△` / `Y`\n' +
        '  - Toggle Field/Robot-centric: `Share` / `Tab` · Reset IMU: `Options` / `Enter` · Zoom: `R3` / `C` · Pause: `PS` / `Esc` · Restart: `R`',
    },
  },
];

const STOP_WORDS = new Set([
  // Vietnamese common stop words
  'la', 'gi', 'cua', 'va', 'cac', 'cho', 'voi', 'trong', 'nhu', 'the', 'nao', 'co', 'khong',
  'duoc', 'mot', 'nhung', 'nay', 'kia', 'khi', 'de', 'thi', 've', 'hay', 'hoac', 'tai', 'sao',
  'ban', 'toi', 'minh', 'giup', 'hoi', 'dap', 'biet', 'lam', 'can', 'muon', 'nhieu', 'it', 'ra',
  'vao', 'len', 'xuong', 'bang', 'tu', 'den', 'o', 'bi', 'ma', 'se', 'da', 'dang', 'rat',
  // English common stop words
  'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'a', 'an', 'and', 'or', 'but',
  'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as', 'about', 'what', 'how',
  'why', 'when', 'where', 'who', 'which', 'can', 'could', 'should', 'would', 'do', 'does',
  'did', 'have', 'has', 'had', 'this', 'that', 'these', 'those', 'it', 'its', 'my', 'your',
  'we', 'you', 'they', 'me', 'tell', 'explain', 'please', 'help',
]);

export function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function tokenizeText(input: string): string[] {
  const clean = stripDiacritics(input).replace(/[^a-z0-9#+]+/g, ' ').trim();
  if (!clean) return [];
  return clean
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));
}

function buildBigrams(tokens: string[]): string[] {
  const bigrams: string[] = [];
  for (let i = 0; i < tokens.length - 1; i += 1) {
    bigrams.push(`${tokens[i]} ${tokens[i + 1]}`);
  }
  return bigrams;
}

export function buildKnowledgeCorpus(lang: Language): KnowledgeDoc[] {
  const docs: KnowledgeDoc[] = [];

  // 1. Pre-Trained Curated FTC & F3DN Playbook
  for (const item of FTC_PLAYBOOK) {
    docs.push({
      id: item.id,
      title: item.title[lang],
      content: item.content[lang],
      category: item.category,
      tags: item.tags,
      origin: item.category === 'team' ? 'team' : 'playbook',
      weight: 1.2,
    });
  }

  // 2. All 30 FTC Deck Cards (bilingual searchable)
  for (const card of FTC_CARDS) {
    const otherLang: Language = lang === 'Vietnamese' ? 'English' : 'Vietnamese';
    docs.push({
      id: `deck-${card.id}`,
      title: card.term[lang],
      content: `${card.shortDef[lang]}\n${card.detail[lang]}`,
      category: card.category,
      tags: [card.tag, card.term[otherLang]],
      origin: 'ftc-deck',
      weight: 1.0,
    });
  }

  // 3. Site FAQ items
  const faqItems = CONTENT[lang].faqPage.items;
  faqItems.forEach((item, idx) => {
    docs.push({
      id: `faq-${idx}`,
      title: item.q,
      content: item.a,
      category: 'team',
      tags: ['FAQ', 'F3DN', '25152'],
      origin: 'team',
      weight: 1.05,
    });
  });

  // 4. Full F3Sim "Góc giải trí" dataset (93 FTC/BIOBUZZ terms, 31 rules/fouls/scoring situations, 13 field components)
  docs.push(...buildF3SimFunCornerDocs(lang));

  return docs;
}

export function retrieveRelevantDocs(
  query: string,
  corpus: KnowledgeDoc[],
  topK = 5
): RagMatch[] {
  const normalizedQuery = stripDiacritics(query).trim();
  const queryTokens = tokenizeText(query);
  const queryBigrams = buildBigrams(queryTokens);

  if (!normalizedQuery) return [];

  const matches: RagMatch[] = [];

  for (const doc of corpus) {
    const normTitle = stripDiacritics(doc.title);
    const normTags = stripDiacritics(doc.tags.join(' '));
    const normContent = stripDiacritics(doc.content);
    const combined = `${normTitle} ${normTags} ${normContent}`;

    let score = 0;
    const matchedTerms = new Set<string>();

    // Exact phrase match bonus
    if (normalizedQuery.length >= 4 && normTitle.includes(normalizedQuery)) {
      score += 18;
      matchedTerms.add(normalizedQuery);
    } else if (normalizedQuery.length >= 5 && normContent.includes(normalizedQuery)) {
      score += 11;
      matchedTerms.add(normalizedQuery);
    }

    // Token matches with field weights
    for (const token of queryTokens) {
      if (normTitle.includes(token)) {
        score += 4.5;
        matchedTerms.add(token);
      } else if (normTags.includes(token)) {
        score += 3.6;
        matchedTerms.add(token);
      } else if (normContent.includes(token)) {
        score += 1.8;
        matchedTerms.add(token);
      }
    }

    // Bigram matches (strong signal for compound terms like "control hub", "inspire award", "luat thi")
    for (const bigram of queryBigrams) {
      if (normTitle.includes(bigram)) {
        score += 6.5;
        matchedTerms.add(bigram);
      } else if (combined.includes(bigram)) {
        score += 3.5;
        matchedTerms.add(bigram);
      }
    }

    if (score > 0) {
      // Coverage ratio bonus so multi-word queries prefer docs matching more query words
      const coverage = queryTokens.length > 0 ? matchedTerms.size / Math.max(queryTokens.length, 1) : 0;
      const finalScore = (score + coverage * 4) * doc.weight;
      matches.push({
        doc,
        score: Number(finalScore.toFixed(2)),
        matchedTerms: Array.from(matchedTerms).slice(0, 6),
      });
    }
  }

  return matches
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

export function formatRagContextForPrompt(matches: RagMatch[], lang: Language): string {
  if (matches.length === 0) return '';
  const header =
    lang === 'Vietnamese'
      ? 'KIẾN THỨC NỀN FTC & F3DN ĐƯỢC TRUY XUẤT:'
      : 'RETRIEVED FTC & F3DN KNOWLEDGE:';

  const body = matches
    .map((m, i) => `${i + 1}. ${m.doc.title}\n${m.doc.content}`)
    .join('\n\n');

  return `${header}\n\n${body}`;
}

export function generateOfflineFtcAnswer(
  query: string,
  matches: RagMatch[],
  lang: Language
): string {
  const isVi = lang === 'Vietnamese';
  const greetingPattern = /^(hi|hello|hey|xin chao|chao|alo|yo|test)\b/i;

  if (greetingPattern.test(stripDiacritics(query)) && matches.length === 0) {
    return isVi
      ? 'Xin chào! Mình là **F3DN FTC AI** — trợ lý hỏi đáp về **FIRST Tech Challenge (FTC)** và đội **FPT 3 Da Nang #25152**.\n\n' +
          'Bạn có thể hỏi mình về:\n' +
          '- Luật thi đấu, cấu trúc trận 2:30, kiểm định robot (18×18×18", 42 lb)\n' +
          '- Phần cứng & cơ khí: Control Hub, Mecanum, Linear Slides, Odometry, chống ESD\n' +
          '- Lập trình Java FTC: LinearOpMode, PID/PIDF, Road Runner / Pedro Pathing, AprilTags\n' +
          '- Giải thưởng: Engineering Portfolio, Inspire Award, phỏng vấn Judges và thông tin đội F3DN #25152'
      : 'Hello! I am **F3DN FTC AI** — your Q&A assistant for **FIRST Tech Challenge (FTC)** and **Team F3DN #25152**.\n\n' +
          'Ask me about:\n' +
          '- Match rules, 2:30 structure, Robot Inspection (18×18×18", 42 lb)\n' +
          '- Hardware & CAD: Control Hub, Mecanum, Linear Slides, Odometry, ESD wiring\n' +
          '- FTC Java SDK: LinearOpMode, PID/PIDF, Road Runner / Pedro Pathing, AprilTags\n' +
          '- Awards: Engineering Portfolio, Inspire Award, Judges Interview, and Team F3DN #25152';
  }

  if (matches.length === 0 || matches[0].score < 2.2) {
    return isVi
      ? 'Mình chưa rõ ý câu hỏi này lắm. Bạn hãy hỏi cụ thể hơn về các chủ đề FTC như `luật kiểm định`, `Mecanum`, `PIDF`, `Linear Slides`, `Pedro Pathing`, `AprilTags`, `Inspire Award`, `F3Sim 1.0`, `BIOBUZZ`, giải `FTCsim F3DN (00D65244)`, hoặc về đội `F3DN #25152` nhé!'
      : 'Could you share a bit more detail? Feel free to ask about FTC topics like `Robot Inspection`, `Mecanum`, `PIDF`, `Linear Slides`, `Pedro Pathing`, `AprilTags`, `Inspire Award`, `F3Sim 1.0`, `BIOBUZZ`, tournament `FTCsim F3DN (00D65244)`, or `Team F3DN #25152`!';
  }

  const top = matches[0];
  const secondary = matches.slice(1, 3).filter((m) => m.score >= top.score * 0.42);
  const lines: string[] = [`**${top.doc.title}**`, top.doc.content];

  if (secondary.length > 0) {
    lines.push('');
    lines.push(isVi ? '**Thông tin liên quan:**' : '**Related FTC Context:**');
    for (const item of secondary) {
      const snippet = item.doc.content.length > 260 ? `${item.doc.content.slice(0, 260).trim()}…` : item.doc.content;
      lines.push(`- **${item.doc.title}**: ${snippet.replace(/\n+/g, ' ')}`);
    }
  }

  return lines.join('\n');
}

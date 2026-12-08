import type { Language } from '../../types';

export type FtcCategoryId = 'all' | 'rules' | 'hardware' | 'programming';
export type GameModeId = 'flashcards' | 'learn' | 'match' | 'blast';

export interface BilingualText {
  Vietnamese: string;
  English: string;
}

export interface FtcCard {
  id: string;
  category: Exclude<FtcCategoryId, 'all'>;
  tag: string;
  term: BilingualText;
  shortDef: BilingualText;
  detail: BilingualText;
}

export interface FtcCategoryMeta {
  id: FtcCategoryId;
  label: BilingualText;
  description: BilingualText;
}

export const FTC_CATEGORIES: FtcCategoryMeta[] = [
  {
    id: 'all',
    label: { Vietnamese: 'Tất cả chủ đề', English: 'All Topics' },
    description: {
      Vietnamese: 'Trọn bộ 30 thuật ngữ cốt lõi của FIRST Tech Challenge.',
      English: 'Complete 30-card deck covering all core FIRST Tech Challenge concepts.',
    },
  },
  {
    id: 'rules',
    label: { Vietnamese: 'Luật thi & Giải thưởng', English: 'Rules & Awards' },
    description: {
      Vietnamese: 'Cấu trúc trận đấu, kiểm định robot, lỗi phạt và hệ thống giải thưởng FTC.',
      English: 'Match structure, robot inspection, penalties, and FTC judged awards.',
    },
  },
  {
    id: 'hardware',
    label: { Vietnamese: 'Phần cứng & Điện tử', English: 'Hardware & Electronics' },
    description: {
      Vietnamese: 'Control Hub, bánh Mecanum, cảm biến, tỉ số truyền và hệ thống nguồn.',
      English: 'Control Hub, Mecanum drivetrain, sensors, gear ratios, and power systems.',
    },
  },
  {
    id: 'programming',
    label: { Vietnamese: 'Lập trình & Điều khiển', English: 'Programming & Control' },
    description: {
      Vietnamese: 'OpMode, PID, AprilTags, Odometry và kỹ thuật điều khiển tự hành.',
      English: 'OpMode, PID control, AprilTags vision, odometry, and autonomous pathing.',
    },
  },
];

export const FTC_CARDS: FtcCard[] = [
  // ===================== RULES & AWARDS (10) =====================
  {
    id: 'rules-gp',
    category: 'rules',
    tag: 'Core Value',
    term: { Vietnamese: 'Gracious Professionalism', English: 'Gracious Professionalism' },
    shortDef: {
      Vietnamese: 'Thi đấu hết mình nhưng luôn tôn trọng, tử tế và hỗ trợ đối thủ.',
      English: 'Competing fiercely while treating everyone with respect, kindness, and integrity.',
    },
    detail: {
      Vietnamese:
        'Triết lý cốt lõi của FIRST do tiến sĩ Woodie Flowers khởi xướng: khuyến khích chất lượng công việc cao, tôn trọng giá trị người khác và không bao giờ hạ thấp đối thủ.',
      English:
        'Core FIRST ethos coined by Dr. Woodie Flowers: encouraging high-quality work while emphasizing the value of others and mutual respect on and off the field.',
    },
  },
  {
    id: 'rules-coopertition',
    category: 'rules',
    tag: 'Core Value',
    term: { Vietnamese: 'Coopertition', English: 'Coopertition' },
    shortDef: {
      Vietnamese: 'Hợp tác và chia sẻ kinh nghiệm ngay cả khi đang là đối thủ trên sân.',
      English: 'Cooperating and learning from teammates and opponents even while competing.',
    },
    detail: {
      Vietnamese:
        'Kết hợp giữa Cooperation và Competition: các đội có thể mượn linh kiện, hỗ trợ sửa robot trong khu Pit rồi bước ra sân thi đấu hết mình.',
      English:
        'A blend of Cooperation and Competition: teams share spare parts, debug together in the pits, and still compete intensely during matches.',
    },
  },
  {
    id: 'rules-inspire',
    category: 'rules',
    tag: 'Top Award',
    term: { Vietnamese: 'Inspire Award', English: 'Inspire Award' },
    shortDef: {
      Vietnamese: 'Giải thưởng danh giá nhất FTC cho đội toàn diện về kỹ thuật, cộng đồng và tinh thần FIRST.',
      English: 'The highest judged award in FTC for an all-around role-model team.',
    },
    detail: {
      Vietnamese:
        'Trao cho đội xuất sắc đồng đều ở thiết kế robot, Engineering Portfolio, lan tỏa STEM cộng đồng và thể hiện trọn vẹn Gracious Professionalism.',
      English:
        'Awarded to the team that best embodies the challenge of FTC across robot performance, Engineering Portfolio, outreach, and Gracious Professionalism.',
    },
  },
  {
    id: 'rules-think',
    category: 'rules',
    tag: 'Judged Award',
    term: { Vietnamese: 'Think Award', English: 'Think Award' },
    shortDef: {
      Vietnamese: 'Giải thưởng tôn vinh quy trình kỹ thuật và Engineering Portfolio xuất sắc nhất.',
      English: 'Recognizes the team with the best engineering design process and portfolio.',
    },
    detail: {
      Vietnamese:
        'Đánh giá cách đội ghi chép hành trình thử nghiệm, tính toán toán học, phân tích thất bại và cải tiến lặp lại (iteration) trong Engineering Portfolio.',
      English:
        'Celebrates clear documentation of math, CAD iterations, testing data, and lessons learned throughout the season in the Engineering Portfolio.',
    },
  },
  {
    id: 'rules-control-award',
    category: 'rules',
    tag: 'Judged Award',
    term: { Vietnamese: 'Control Award', English: 'Control Award' },
    shortDef: {
      Vietnamese: 'Giải thưởng cho việc ứng dụng cảm biến, thuật toán và lập trình tự động xuất sắc.',
      English: 'Honors innovative use of sensors, algorithms, and software to improve robot control.',
    },
    detail: {
      Vietnamese:
        'Đội nộp thêm Control Award Submission Form trình bày về Autonomous, cảm biến, vòng lặp PID, Vision hoặc tự động hóa hỗ trợ tài xế (Driver Enhancement).',
      English:
        'Teams document autonomous routines, sensor fusion, PID loops, vision pipelines, and driver-assist automation on a dedicated Control Award submission.',
    },
  },
  {
    id: 'rules-auto',
    category: 'rules',
    tag: '30 Seconds',
    term: { Vietnamese: 'Autonomous Period', English: 'Autonomous Period' },
    shortDef: {
      Vietnamese: '30 giây đầu trận khi robot tự vận hành hoàn toàn bằng code, không chạm tay cầm.',
      English: 'The opening 30-second phase where robots operate solely on pre-programmed code.',
    },
    detail: {
      Vietnamese:
        'Trong 30 giây Autonomous, Drive Team không được chạm vào gamepad. Robot dựa vào cảm biến, camera và đường chạy lập trình sẵn để ghi điểm sớm.',
      English:
        'During the first 30 seconds, drivers must keep hands off controllers while the robot executes pre-programmed routines using sensors and vision.',
    },
  },
  {
    id: 'rules-teleop',
    category: 'rules',
    tag: '2 Minutes',
    term: { Vietnamese: 'TeleOp & Endgame', English: 'TeleOp & Endgame' },
    shortDef: {
      Vietnamese: '2 phút điều khiển trực tiếp; 30 giây cuối là Endgame có nhiệm vụ thưởng điểm lớn.',
      English: '2-minute driver-controlled period; the final 30 seconds form the high-scoring Endgame.',
    },
    detail: {
      Vietnamese:
        'Sau khi kết thúc Autonomous, hai tài xế điều khiển robot trong 120 giây. Khi còn 30 giây cuối (Endgame), các nhiệm vụ đặc biệt như leo xà hoặc đỗ vùng thưởng được mở khóa.',
      English:
        'Following Autonomous, drivers take control for 120 seconds. The last 30 seconds (Endgame) unlock special high-value tasks such as hanging or parking.',
    },
  },
  {
    id: 'rules-sizing',
    category: 'rules',
    tag: '18×18×18 in',
    term: { Vietnamese: 'Robot Sizing Cube', English: 'Robot Sizing Cube' },
    shortDef: {
      Vietnamese: 'Kích thước khởi đầu tối đa của robot FTC là khối lập phương 18 × 18 × 18 inch.',
      English: 'Maximum starting robot footprint must fit inside an 18 × 18 × 18 inch sizing cube.',
    },
    detail: {
      Vietnamese:
        'Tương đương khoảng 45.7 cm mỗi cạnh. Robot phải lọt gọn vào khung kiểm định khi khởi đầu trận đấu mà không cần ép lực, sau đó có thể mở rộng theo giới hạn mùa giải.',
      English:
        'Roughly 45.7 cm per side. The robot must fit cleanly inside the inspection sizing tool at match start without forcing, though it may expand during play within season limits.',
    },
  },
  {
    id: 'rules-portfolio',
    category: 'rules',
    tag: 'Max 15 Pages',
    term: { Vietnamese: 'Engineering Portfolio', English: 'Engineering Portfolio' },
    shortDef: {
      Vietnamese: 'Tài liệu kỹ thuật tối đa 15 trang (+ bìa) tóm tắt thiết kế, lập trình và hoạt động đội.',
      English: 'A concise document (max 15 pages + cover) summarizing engineering, code, and outreach.',
    },
    detail: {
      Vietnamese:
        'Ban giám khảo dùng Engineering Portfolio để đánh giá hầu hết giải thưởng. Một cuốn Portfolio tốt cần ngắn gọn, có số liệu kiểm thử, hình CAD và lộ trình phát triển rõ ràng.',
      English:
        'Judges rely on the Engineering Portfolio for almost all judged awards. Strong portfolios highlight CAD, test metrics, trade-off tables, and team sustainability.',
    },
  },
  {
    id: 'rules-alliance',
    category: 'rules',
    tag: '2v2 Format',
    term: { Vietnamese: 'Alliance Selection', English: 'Alliance Selection' },
    shortDef: {
      Vietnamese: 'Vòng các đội đầu bảng chọn đồng minh để lập liên minh thi đấu loại trực tiếp.',
      English: 'Top-ranked teams pick alliance partners to compete together in Playoff matches.',
    },
    detail: {
      Vietnamese:
        'FTC thi đấu theo thể thức 2 vs 2 (Liên minh Đỏ vs Liên minh Xanh). Sau vòng loại (Qualification), các đội trưởng liên minh dựa vào dữ liệu scouting để chọn đồng đội bù trừ chiến thuật.',
      English:
        'FTC matches are 2v2 (Red vs Blue Alliance). After Qualification matches, top captains use scouting data to select complementary partners for Playoffs.',
    },
  },

  // ===================== HARDWARE & ELECTRONICS (10) =====================
  {
    id: 'hw-control-hub',
    category: 'hardware',
    tag: 'REV Robotics',
    term: { Vietnamese: 'REV Control Hub', English: 'REV Control Hub' },
    shortDef: {
      Vietnamese: 'Bộ não chính tích hợp Android trên robot, điều khiển động cơ, servo và cảm biến.',
      English: 'The robot’s main Android-based brain that runs code and drives motors, servos, and sensors.',
    },
    detail: {
      Vietnamese:
        'Control Hub tích hợp sẵn Wi-Fi phát trực tiếp tới Driver Hub, 4 cổng DC motor, 6 cổng servo, các cổng I2C/Digital/Analog và cảm biến IMU bên trong.',
      English:
        'Features built-in Wi-Fi for Driver Hub pairing, 4 DC motor ports, 6 servo ports, I2C/Digital/Analog sensor ports, and an onboard IMU.',
    },
  },
  {
    id: 'hw-expansion-hub',
    category: 'hardware',
    tag: 'REV Robotics',
    term: { Vietnamese: 'REV Expansion Hub', English: 'REV Expansion Hub' },
    shortDef: {
      Vietnamese: 'Module mở rộng kết nối qua cáp RS485 để tăng gấp đôi số cổng động cơ và servo.',
      English: 'Secondary hub linked via RS485 to double available motor, servo, and sensor ports.',
    },
    detail: {
      Vietnamese:
        'Khi robot cần hơn 4 động cơ DC hoặc 6 servo, đội gắn thêm Expansion Hub nối dây RS485 và XT30 với Control Hub để đạt tối đa 8 động cơ DC và 12 servo.',
      English:
        'When a robot needs more than 4 DC motors or 6 servos, an Expansion Hub connects via RS485 and XT30 power to reach FTC’s legal maximum of 8 motors and 12 servos.',
    },
  },
  {
    id: 'hw-mecanum',
    category: 'hardware',
    tag: 'Drivetrain',
    term: { Vietnamese: 'Mecanum Wheels', English: 'Mecanum Wheels' },
    shortDef: {
      Vietnamese: 'Bánh xe có con lăn nghiêng 45° giúp robot đi ngang (strafe) và xoay tại chỗ linh hoạt.',
      English: 'Wheels with 45° angled rollers enabling omnidirectional strafing and in-place rotation.',
    },
    detail: {
      Vietnamese:
        'Hệ truyền động phổ biến nhất trong FTC. Khi lắp đúng mô hình chữ X nhìn từ trên xuống, 4 bánh Mecanum cho phép robot di chuyển theo mọi hướng mà không cần quay đầu.',
      English:
        'The most popular FTC drivetrain. Mounted in an X-pattern from above, four Mecanum wheels let the robot translate in any direction while rotating simultaneously.',
    },
  },
  {
    id: 'hw-odometry',
    category: 'hardware',
    tag: 'Localization',
    term: { Vietnamese: 'Odometry Pods (Dead Wheels)', English: 'Odometry Pods (Dead Wheels)' },
    shortDef: {
      Vietnamese: 'Bánh xe tự do gắn encoder không nối động cơ để đo chính xác vị trí robot trên sân.',
      English: 'Unpowered free-spinning encoder wheels that track exact robot position without wheel slip.',
    },
    detail: {
      Vietnamese:
        'Vì bánh Mecanum dễ trượt khi tăng tốc hoặc va chạm, 2 hoặc 3 bánh Odometry ép nhẹ xuống thảm giúp thuật toán tính tọa độ (X, Y, Heading) chuẩn xác đến từng centimet.',
      English:
        'Because Mecanum wheels slip during acceleration or collisions, 2- or 3-wheel spring-loaded odometry pods measure true (X, Y, Heading) pose accurately.',
    },
  },
  {
    id: 'hw-encoder',
    category: 'hardware',
    tag: 'Sensor',
    term: { Vietnamese: 'Motor Encoder', English: 'Motor Encoder' },
    shortDef: {
      Vietnamese: 'Cảm biến đếm số xung (ticks) trên trục quay để biết góc quay và tốc độ động cơ.',
      English: 'Sensor that counts shaft ticks to measure exact rotational position and velocity.',
    },
    detail: {
      Vietnamese:
        'Encoder cho phép lập trình tay nâng dừng đúng chiều cao (RUN_TO_POSITION) hoặc giữ tốc độ bánh bắn ổn định bất kể mức pin.',
      English:
        'Encoders enable precise lift heights (RUN_TO_POSITION) and consistent flywheel speeds regardless of battery voltage drop.',
    },
  },
  {
    id: 'hw-imu',
    category: 'hardware',
    tag: 'Sensor',
    term: { Vietnamese: 'IMU (Inertial Measurement Unit)', English: 'IMU (Inertial Measurement Unit)' },
    shortDef: {
      Vietnamese: 'Cảm biến con quay hồi chuyển & gia tốc tích hợp trong Hub để đo góc hướng (Heading).',
      English: 'Built-in gyroscope and accelerometer inside the Hub that tracks robot heading angle.',
    },
    detail: {
      Vietnamese:
        'IMU rất quan trọng để robot quay đúng góc 90°, giữ thẳng hướng khi chạy ngang và làm nền tảng cho chế độ lái Field-Centric.',
      English:
        'Essential for accurate 90° turns, heading hold while strafing, and powering Field-Centric teleop driving.',
    },
  },
  {
    id: 'hw-gear-ratio',
    category: 'hardware',
    tag: 'Mechanics',
    term: { Vietnamese: 'Gear Ratio (Tỉ số truyền)', English: 'Gear Ratio' },
    shortDef: {
      Vietnamese: 'Tỉ lệ giữa số răng bánh bị dẫn và bánh dẫn, quyết định đánh đổi giữa tốc độ và lực kéo.',
      English: 'Ratio of driven to driving gear teeth, trading rotational speed for torque.',
    },
    detail: {
      Vietnamese:
        'Tỉ số truyền lớn (ví dụ 20:1) tạo lực kéo (torque) mạnh cho tay nâng hoặc cơ cấu leo; tỉ số nhỏ (ví dụ 3:1) giúp tăng tốc độ quay cho bánh xe hoặc intake.',
      English:
        'Higher ratios (e.g., 20:1) deliver high torque for lifts and climbers; lower ratios (e.g., 3:1) prioritize speed for drivetrains or intakes.',
    },
  },
  {
    id: 'hw-servo-vs-dc',
    category: 'hardware',
    tag: 'Actuator',
    term: { Vietnamese: 'Servo vs DC Motor', English: 'Servo vs DC Motor' },
    shortDef: {
      Vietnamese: 'DC Motor quay liên tục lực mạnh; Servo nhỏ gọn dùng điều khiển góc chính xác (0–1).',
      English: 'DC motors provide high-power continuous rotation; servos offer compact position control.',
    },
    detail: {
      Vietnamese:
        'Trong FTC, DC Motor dùng cho khung gầm, trượt tuyến tính (linear slides) và bánh bắn; Servo thường dùng cho ngàm kẹp (claw), cổ tay (wrist) và cơ cấu gạt nhỏ.',
      English:
        'In FTC, DC motors power drivetrains, linear slides, and launchers, while servos actuate claws, wrists, and lightweight scoring gates.',
    },
  },
  {
    id: 'hw-limit-switch',
    category: 'hardware',
    tag: 'Sensor',
    term: { Vietnamese: 'Limit Switch / Magnetic Limit', English: 'Limit Switch / Magnetic Limit' },
    shortDef: {
      Vietnamese: 'Công tắc giới hạn giúp robot biết tay nâng đã chạm đáy hoặc chạm đỉnh để tự dừng.',
      English: 'Digital switch that detects when a mechanism hits its physical end-stop to prevent damage.',
    },
    detail: {
      Vietnamese:
        'Gắn công tắc hành trình hoặc cảm biến từ ở cuối thanh trượt giúp tự động reset encoder về 0 và tránh cháy động cơ do kéo quá hành trình.',
      English:
        'Placing a physical or magnetic limit switch at slide zero lets code automatically reset encoders and stop motors before snapping strings.',
    },
  },
  {
    id: 'hw-power-switch',
    category: 'hardware',
    tag: 'Safety',
    term: { Vietnamese: 'Main Power Switch & 12V Battery', English: 'Main Power Switch & 12V Battery' },
    shortDef: {
      Vietnamese: 'Công tắc nguồn chính dễ thấy kèm pin 12V NiMH (cầu chì 20A) bắt buộc trên mọi robot.',
      English: 'Accessible main power switch and 12V NiMH battery (20A fuse) required on every FTC robot.',
    },
    detail: {
      Vietnamese:
        'Công tắc nguồn phải được gắn ở vị trí dễ nhìn, có nhãn "Main Power Switch" để trọng tài hoặc đội có thể ngắt điện khẩn cấp ngay lập tức.',
      English:
        'The main switch must be mounted in an accessible, clearly labeled spot so referees or pit crew can cut power instantly in an emergency.',
    },
  },

  // ===================== PROGRAMMING & CONTROL (10) =====================
  {
    id: 'prog-opmode',
    category: 'programming',
    tag: 'FTC SDK',
    term: { Vietnamese: 'OpMode & LinearOpMode', English: 'OpMode & LinearOpMode' },
    shortDef: {
      Vietnamese: 'Hai kiểu chương trình chính trong FTC SDK: vòng lặp sự kiện (OpMode) và tuần tự (LinearOpMode).',
      English: 'The two core FTC SDK program types: loop-based OpMode and sequential LinearOpMode.',
    },
    detail: {
      Vietnamese:
        'LinearOpMode dùng `waitForStart()` và vòng lặp `while (opModeIsActive())`, rất trực quan cho cả Autonomous lẫn TeleOp. Iterative OpMode tách sẵn `init()` và `loop()`.',
      English:
        'LinearOpMode uses `waitForStart()` and `while (opModeIsActive())`, ideal for sequential Autonomous and clean TeleOp. Iterative OpMode splits lifecycle into `init()` and `loop()`.',
    },
  },
  {
    id: 'prog-pid',
    category: 'programming',
    tag: 'Control Theory',
    term: { Vietnamese: 'PID Controller', English: 'PID Controller' },
    shortDef: {
      Vietnamese: 'Thuật toán điều khiển vòng kín dùng 3 thành phần P, I, D để đưa cơ cấu tới đích êm và chuẩn.',
      English: 'Closed-loop feedback algorithm using Proportional, Integral, and Derivative terms for accuracy.',
    },
    detail: {
      Vietnamese:
        'P kéo về đích theo sai số hiện tại, I triệt tiêu sai số tĩnh (ví dụ trọng lực kéo tay nâng), còn D hãm phanh để giảm rung lắc (overshoot).',
      English:
        'P corrects current error, I removes steady-state error (like gravity sag), and D dampens velocity to prevent overshoot and oscillation.',
    },
  },
  {
    id: 'prog-telemetry',
    category: 'programming',
    tag: 'Debugging',
    term: { Vietnamese: 'Telemetry', English: 'Telemetry' },
    shortDef: {
      Vietnamese: 'Cơ chế gửi dữ liệu trực tiếp từ robot lên màn hình Driver Station để theo dõi và debug.',
      English: 'Live data stream sent from the robot to the Driver Station screen for monitoring and debugging.',
    },
    detail: {
      Vietnamese:
        'Gọi `telemetry.addData()` và `telemetry.update()` giúp đội xem ngay giá trị encoder, góc IMU, điện áp pin hoặc trạng thái cảm biến theo thời gian thực.',
      English:
        'Calling `telemetry.addData()` and `telemetry.update()` displays real-time encoder ticks, IMU heading, battery voltage, and state info on the Driver Hub.',
    },
  },
  {
    id: 'prog-apriltags',
    category: 'programming',
    tag: 'Computer Vision',
    term: { Vietnamese: 'AprilTags & VisionPortal', English: 'AprilTags & VisionPortal' },
    shortDef: {
      Vietnamese: 'Mã hình vuông trên sân giúp camera xác định chính xác vị trí và khoảng cách của robot.',
      English: 'Fiducial square markers on the field used by VisionPortal to compute robot pose and distance.',
    },
    detail: {
      Vietnamese:
        'FTC SDK tích hợp sẵn VisionPortal và AprilTagProcessor, cho phép nhận diện ID thẻ và tính tọa độ 3D (x, y, z, yaw) chỉ với một webcam USB.',
      English:
        'Built into the FTC SDK, VisionPortal + AprilTagProcessor detects tag IDs and estimates 3D pose (x, y, z, yaw) using a standard USB webcam.',
    },
  },
  {
    id: 'prog-field-centric',
    category: 'programming',
    tag: 'TeleOp',
    term: { Vietnamese: 'Field-Centric Drive', English: 'Field-Centric Drive' },
    shortDef: {
      Vietnamese: 'Chế độ lái lấy sân làm chuẩn: đẩy cần lên luôn khiến robot đi về phía trước sân bất kể đầu quay đâu.',
      English: 'Driving mode relative to the field: pushing forward always moves away from the driver regardless of robot heading.',
    },
    detail: {
      Vietnamese:
        'Bằng cách xoay vector tay cầm theo góc âm của IMU (`-botHeading`), tài xế điều khiển Mecanum cực kỳ tự nhiên mà không bị loạn hướng khi robot xoay 180°.',
      English:
        'By rotating joystick vectors by the inverse IMU heading (`-botHeading`), drivers control Mecanum robots intuitively even when the robot faces backward.',
    },
  },
  {
    id: 'prog-fsm',
    category: 'programming',
    tag: 'Architecture',
    term: { Vietnamese: 'Finite State Machine (FSM)', English: 'Finite State Machine (FSM)' },
    shortDef: {
      Vietnamese: 'Mô hình chia hành động robot thành các trạng thái rõ ràng để tránh chặn vòng lặp TeleOp.',
      English: 'Design pattern splitting robot actions into discrete states without blocking the main loop.',
    },
    detail: {
      Vietnamese:
        'Thay vì dùng `sleep()` làm đơ toàn bộ robot trong TeleOp, FSM chuyển trạng thái (IDLE → EXTEND → SCORE → RETRACT) mượt mà trong khi tài xế vẫn lái xe bình thường.',
      English:
        'Instead of blocking with `sleep()` during TeleOp, an FSM transitions cleanly (IDLE → EXTEND → SCORE → RETRACT) while keeping drivetrain controls responsive.',
    },
  },
  {
    id: 'prog-pathing',
    category: 'programming',
    tag: 'Autonomous',
    term: { Vietnamese: 'Road Runner / Pedro Pathing', English: 'Road Runner / Pedro Pathing' },
    shortDef: {
      Vietnamese: 'Các thư viện lập kế hoạch đường chạy cong mượt mà cho giai đoạn Autonomous trong FTC.',
      English: 'Popular FTC motion-planning libraries for smooth, fast curved Autonomous trajectories.',
    },
    detail: {
      Vietnamese:
        'Kết hợp với Odometry hoặc cảm biến định vị, các thư viện này giúp robot đi theo đường spline/Bézier liên tục, tiết kiệm hàng giây quý giá trong 30s Autonomous.',
      English:
        'Paired with odometry or Pinpoint localizers, these libraries execute continuous spline or Bézier paths to save precious seconds in 30s Autonomous.',
    },
  },
  {
    id: 'prog-zero-power',
    category: 'programming',
    tag: 'Motor Mode',
    term: { Vietnamese: 'ZeroPowerBehavior (BRAKE vs FLOAT)', English: 'ZeroPowerBehavior (BRAKE vs FLOAT)' },
    shortDef: {
      Vietnamese: 'Cấu hình hành vi khi công suất motor bằng 0: BRAKE giữ phanh chặt, FLOAT cho trôi tự do.',
      English: 'Defines motor behavior at 0 power: BRAKE actively resists motion, FLOAT coasts freely.',
    },
    detail: {
      Vietnamese:
        'Khung gầm Mecanum và tay nâng thường đặt chế độ `BRAKE` để dừng dứt khoát và chống trượt; bánh bắn (flywheel) thường đặt `FLOAT` để giảm sốc cơ khí.',
      English:
        'Drivetrains and lifts typically use `BRAKE` for crisp stops and holding position, while high-RPM flywheels use `FLOAT` to coast smoothly without gear stress.',
    },
  },
  {
    id: 'prog-deadzone',
    category: 'programming',
    tag: 'TeleOp',
    term: { Vietnamese: 'Gamepad Deadzone', English: 'Gamepad Deadzone' },
    shortDef: {
      Vietnamese: 'Ngưỡng lọc nhiễu nhỏ quanh tâm cần analog để robot không tự nhích khi tài xế thả tay.',
      English: 'Small threshold around joystick center that ignores minor stick drift when released.',
    },
    detail: {
      Vietnamese:
        'Cần analog sau thời gian dùng thường lệch 0.02–0.05. Thiết lập deadzone (ví dụ 0.05) giúp động cơ không bị rít hoặc nóng máy khi robot đứng yên.',
      English:
        'Worn analog sticks often rest at 0.02–0.05 instead of 0. Applying a small deadzone prevents motors from whining or creeping while idle.',
    },
  },
  {
    id: 'prog-ftc-sdk',
    category: 'programming',
    tag: 'Development',
    term: { Vietnamese: 'FTC SDK (Java / OnBot / Blocks)', English: 'FTC SDK (Java / OnBot / Blocks)' },
    shortDef: {
      Vietnamese: 'Bộ công cụ lập trình chính thức của FIRST hỗ trợ kéo thả Blocks, OnBot Java và Android Studio.',
      English: 'Official FIRST software kit supporting Blocks, browser-based OnBot Java, and Android Studio.',
    },
    detail: {
      Vietnamese:
        'Đội mới có thể bắt đầu nhanh với Blocks hoặc OnBot Java qua Wi-Fi, còn các đội chuyên sâu dùng Android Studio (Java/Kotlin) để tích hợp Git và thư viện ngoài.',
      English:
        'Rookie teams can start quickly with Blocks or Wi-Fi OnBot Java, while advanced teams use Android Studio (Java/Kotlin) for Git workflows and external libraries.',
    },
  },
];

export interface GamesProgressState {
  knownIds: string[];
  learningIds: string[];
  bestQuizScore: number;
  bestQuizAccuracy: number;
  bestMatchTimes: Record<string, number>; // key: `${category}-${pairs}` -> seconds
  bestBlastScore: number;
  totalSessions: number;
}

const STORAGE_KEY = 'f3dn-ftc-games-progress-v1';

export const DEFAULT_PROGRESS: GamesProgressState = {
  knownIds: [],
  learningIds: [],
  bestQuizScore: 0,
  bestQuizAccuracy: 0,
  bestMatchTimes: {},
  bestBlastScore: 0,
  totalSessions: 0,
};

export function loadGamesProgress(): GamesProgressState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<GamesProgressState>;
    return {
      knownIds: Array.isArray(parsed.knownIds) ? parsed.knownIds : [],
      learningIds: Array.isArray(parsed.learningIds) ? parsed.learningIds : [],
      bestQuizScore: typeof parsed.bestQuizScore === 'number' ? parsed.bestQuizScore : 0,
      bestQuizAccuracy: typeof parsed.bestQuizAccuracy === 'number' ? parsed.bestQuizAccuracy : 0,
      bestMatchTimes:
        parsed.bestMatchTimes && typeof parsed.bestMatchTimes === 'object'
          ? parsed.bestMatchTimes
          : {},
      bestBlastScore: typeof parsed.bestBlastScore === 'number' ? parsed.bestBlastScore : 0,
      totalSessions: typeof parsed.totalSessions === 'number' ? parsed.totalSessions : 0,
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export function saveGamesProgress(next: GamesProgressState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCardsByCategory(category: FtcCategoryId): FtcCard[] {
  if (category === 'all') return FTC_CARDS;
  return FTC_CARDS.filter((c) => c.category === category);
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function pickText(text: BilingualText, lang: Language): string {
  return text[lang];
}

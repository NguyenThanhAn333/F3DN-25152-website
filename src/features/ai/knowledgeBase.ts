import { CONTENT } from '../../data/content';
import { FTC_CARDS } from '../games/ftcDeckData';
import type { Language } from '../../types';
import type { KnowledgeDoc, RagMatch, TrainingCategory, TrainingEntry } from './types';

interface PlaybookItem {
  id: string;
  category: TrainingCategory;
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

export function buildKnowledgeCorpus(lang: Language, trainingEntries: TrainingEntry[]): KnowledgeDoc[] {
  const docs: KnowledgeDoc[] = [];

  // 1. User Self-Trained Knowledge (highest priority weight)
  for (const entry of trainingEntries) {
    docs.push({
      id: entry.id,
      title: entry.title,
      content: entry.question && entry.question !== entry.title
        ? `${entry.question}\n${entry.answer}`
        : entry.answer,
      category: entry.category,
      tags: entry.tags,
      origin: 'trained',
      weight: 1.68,
    });
  }

  // 2. Curated FTC Playbook
  for (const item of FTC_PLAYBOOK) {
    docs.push({
      id: item.id,
      title: item.title[lang],
      content: item.content[lang],
      category: item.category,
      tags: item.tags,
      origin: item.category === 'team' ? 'team' : 'playbook',
      weight: 1.15,
    });
  }

  // 3. All 30 FTC Deck Cards (bilingual searchable!)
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

  // 4. Site FAQ items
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
      ? 'KIẾN THỨC NỀN & DỮ LIỆU TỰ TRAIN ĐƯỢC TRUY XUẤT (ưu tiên tuyệt đối các mục [TỰ TRAIN] nếu có):'
      : 'RETRIEVED KNOWLEDGE & SELF-TRAINED DATA (strictly prioritize [USER TRAINED] entries when relevant):';

  const body = matches
    .map((m, i) => {
      const badge =
        m.doc.origin === 'trained'
          ? lang === 'Vietnamese'
            ? '[TỰ TRAIN]'
            : '[USER TRAINED]'
          : `[${m.doc.origin.toUpperCase()}]`;
      return `${i + 1}. ${badge} ${m.doc.title}\n${m.doc.content}`;
    })
    .join('\n\n');

  return `${header}\n\n${body}`;
}

export function generateOfflineFtcAnswer(
  query: string,
  matches: RagMatch[],
  lang: Language,
  fallbackReason?: string
): string {
  const isVi = lang === 'Vietnamese';
  const greetingPattern = /^(hi|hello|hey|xin chao|chao|alo|yo|test)\b/i;

  if (greetingPattern.test(stripDiacritics(query)) && matches.length === 0) {
    return isVi
      ? 'Xin chào! Mình là **F3DN FTC AI** — trợ lý hỏi đáp chuyên sâu về **FIRST Tech Challenge (FTC)** và đội **FPT 3 Da Nang #25152**.\n\n' +
          'Bạn có thể hỏi mình về:\n' +
          '- Luật thi đấu, cấu trúc trận 2:30, kiểm định robot (18×18×18", 42 lb)\n' +
          '- Phần cứng: Control Hub, Expansion Hub, Mecanum, Odometry, chống ESD\n' +
          '- Lập trình: Java OpMode, PID/PIDF, Road Runner / Pedro Pathing, AprilTags\n' +
          '- Giải thưởng: Engineering Portfolio, Inspire Award, phỏng vấn Judges\n' +
          '- Hoặc mở tab **Tự Train AI** để nạp thêm luật mùa giải & ghi chú riêng của đội!'
      : 'Hello! I am **F3DN FTC AI** — your dedicated assistant for **FIRST Tech Challenge (FTC)** and **Team F3DN #25152**.\n\n' +
          'Ask me about:\n' +
          '- Match rules, 2:30 structure, Robot Inspection (18×18×18", 42 lb)\n' +
          '- Hardware: Control Hub, Expansion Hub, Mecanum, Odometry, ESD wiring\n' +
          '- Programming: Java OpMode, PID/PIDF, Road Runner / Pedro Pathing, AprilTags\n' +
          '- Awards: Engineering Portfolio, Inspire Award, Judges Interview\n' +
          '- Or open the **Self-Train AI** tab to teach me your team notes & season rules!';
  }

  if (matches.length === 0 || matches[0].score < 2.2) {
    return isVi
      ? 'Hiện tại mình chưa tìm thấy kiến thức trùng khớp trực tiếp trong kho dữ liệu offline cho câu hỏi này.\n\n' +
          '**Gợi ý nhanh:**\n' +
          '1. Thử hỏi cụ thể hơn với từ khóa FTC như: `Mecanum`, `PIDF`, `Inspection`, `Inspire Award`, `AprilTags`, `Control Hub`, `F3DN`.\n' +
          '2. Mở tab **Tự Train AI** để nạp kiến thức mới — ngay sau khi lưu, mình sẽ trả lời chính xác câu hỏi này ở cả chế độ Online lẫn Offline!\n' +
          '3. Hoặc chọn model Online miễn phí (Pollinations / Gemini / OpenRouter / Groq) trong tab **Models & API**.'
      : 'I could not find an exact offline knowledge match for that question yet.\n\n' +
          '**Quick tips:**\n' +
          '1. Try specific FTC keywords like `Mecanum`, `PIDF`, `Inspection`, `Inspire Award`, `AprilTags`, `Control Hub`, or `F3DN`.\n' +
          '2. Open the **Self-Train AI** tab to add this knowledge — it immediately powers both Online and Offline answers!\n' +
          '3. Or switch to a free online model (Pollinations / Gemini / OpenRouter / Groq) in the **Models & API** tab.';
  }

  const top = matches[0];
  const secondary = matches.slice(1, 3).filter((m) => m.score >= top.score * 0.42);
  const lines: string[] = [];

  if (top.doc.origin === 'trained') {
    lines.push(
      isVi
        ? `**Theo dữ liệu bạn đã Tự Train — ${top.doc.title}**`
        : `**From Your Self-Trained Knowledge — ${top.doc.title}**`
    );
  } else {
    lines.push(`**${top.doc.title}**`);
  }

  lines.push(top.doc.content);

  if (secondary.length > 0) {
    lines.push('');
    lines.push(isVi ? '**Thông tin liên quan:**' : '**Related FTC Context:**');
    for (const item of secondary) {
      const tag = item.doc.origin === 'trained' ? (isVi ? ' *(Tự train)*' : ' *(Trained)*') : '';
      const snippet = item.doc.content.length > 260 ? `${item.doc.content.slice(0, 260).trim()}…` : item.doc.content;
      lines.push(`- **${item.doc.title}**${tag}: ${snippet.replace(/\n+/g, ' ')}`);
    }
  }

  if (fallbackReason) {
    lines.push('');
    lines.push(
      isVi
        ? `_⚡ Đã tự động chuyển sang bộ máy F3DN FTC Offline RAG (${fallbackReason}) để trả lời ngay không gián đoạn._`
        : `_⚡ Automatically switched to F3DN FTC Offline RAG (${fallbackReason}) for uninterrupted answers._`
    );
  }

  return lines.join('\n');
}

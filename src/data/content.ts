import type { Language, LocalizedContent } from '../types';

export const ASSET_BASE = './Images/Web%20images';

export function teamMemberImage(id: number): string {
  return `${ASSET_BASE}/About%20us%20-%20Team%20members/${id}.png`;
}

export function teamMemberAltImage(id: number): string {
  return `${ASSET_BASE}/About%20us%20-%20Team%20members/${id}-2.png`;
}

export function achievementImage(file: string): string {
  return `${ASSET_BASE}/Our%20achievements/${encodeURIComponent(file)}`;
}

export const CONTENT: Record<Language, LocalizedContent> = {
  Vietnamese: {
    nav: {
      home: 'Trang chủ',
      about: 'Về chúng tôi',
      achievements: 'Thành tích',
      contact: 'Liên hệ',
      faq: 'Hỏi đáp',
      community: 'Cộng đồng',
      games: 'Trò chơi',
      homeSubtitle: 'Chào mừng bạn đến với đội',
    },
    hero: {
      badge: 'FIRST Tech Challenge · Team #25152 · THPT FPT Đà Nẵng',
      ctaPrimary: 'Khám phá đội F3DN',
      ctaSecondary: 'Xem thành tích',
      scrollHint: 'Cuộn xuống để khám phá',
    },
    about: {
      eyebrow: 'Về chúng tôi',
      heading: 'Tập thể F3DN · 25152',
      intro:
        'Đội F3DN (Đội 25152) là đội tuyển FIRST Tech Challenge đến từ Trường THPT FPT Đà Nẵng, với sự tham gia của các học sinh đại diện cho nhiều trường học trên khắp các thành phố của Việt Nam.\n\nTrong các mùa giải, đội F3DN đã mang theo tinh thần nhiệt huyết, ham học hỏi và niềm đam mê kết nối, hướng tới xây dựng một tập thể đoàn kết, thân thiện cùng nhau lớn mạnh và phát triển.',
      leadersTitle: 'Ban điều hành',
      membersTitle: 'Thành viên đội tuyển',
      membersSubtitle: 'Bấm vào từng thành viên để xem ảnh rõ hơn.',
    },
    achievements: {
      heading: 'Hãy chọn một bức ảnh ngẫu nhiên!',
      subheadingPrefix: 'Hoặc tìm hiểu về thành tích của chúng tôi ',
      subheadingLink: 'tại đây',
      randomSelectionLabel: 'Chọn ảnh ngẫu nhiên',
      pickedFromPrefix: 'Bức ảnh này thuộc mục ',
      pickedFromSuffix: ', nhấn vào để xem thêm các ảnh liên quan!',
      pickedOrPrefix: 'hoặc quay lại ',
      pickedOrLink: 'chọn ảnh ngẫu nhiên',
      prevImageLabel: 'Ảnh trước',
      nextImageLabel: 'Ảnh tiếp theo',
      categories: [
        {
          id: 'cat-1',
          name: 'Đấu trường FTC & Quốc tế',
          images: [
            {
              file: 'ftc-enjoyai-global.jpg',
              description:
                'ENJOY AI 2025 Global Final — F3DN tự hào giương cao lá cờ Việt Nam và cờ đội trên đấu trường Robotics quốc tế.',
            },
            {
              file: 'ftc-vietnam-team.jpg',
              description:
                'FIRST Tech Challenge Vietnam mùa giải INTO THE DEEP — đội hình F3DN #25152 hội quân sẵn sàng bứt phá.',
            },
            {
              file: 'ftc-cheer-arena.jpg',
              description:
                'Khán đài xanh rực lửa — tinh thần cổ vũ cuồng nhiệt tiếp thêm sức mạnh cho từng lượt thi đấu của đội.',
            },
            {
              file: 'ftc-stands-spirit.jpg',
              description:
                'Ngọn cờ F3DN tung bay trên khán đài — nơi gắn kết nhiệt huyết và bản sắc của tập thể 25152.',
            },
            {
              file: 'ftc-decode-fans.jpg',
              description:
                'Mùa giải 2025–2026 DECODE — cả đội cháy hết mình cổ vũ cùng các liên minh trước giờ bước vào trận.',
            },
            {
              file: 'ftc-match-field.jpg',
              description:
                'Khoảnh khắc tập trung cao độ trên sân đấu chính thức — phối hợp nhịp nhàng giữa Driver và Coach.',
            },
          ],
        },
        {
          id: 'cat-2',
          name: 'Kỹ thuật, Robot & Pit Lab',
          images: [
            {
              file: 'eng-pit-lab.jpg',
              description:
                'Không gian Pit & sa bàn tập luyện DECODE — tổ chức khoa học với hệ thống linh kiện và sân tập chuẩn FTC.',
            },
            {
              file: 'eng-robot-build.jpg',
              description:
                'Hoàn thiện khung cơ khí & cơ cấu truyền động của robot — từng chi tiết được lắp ráp và kiểm tra tỉ mỉ.',
            },
            {
              file: 'eng-field-setup.jpg',
              description:
                'Lắp dựng sa bàn và căn chỉnh mục tiêu AprilTag phục vụ kiểm thử thuật toán tự hành (Autonomous).',
            },
            {
              file: 'eng-robot-testing.jpg',
              description:
                'Chạy thử nghiệm thực tế trên sân — cả nhóm kỹ thuật cùng đo đạc, tối ưu tốc độ và độ ổn định của robot.',
            },
            {
              file: 'eng-tool-cart.jpg',
              description:
                'Trạm dụng cụ cơ khí chuẩn Pit — sẵn sàng bảo trì nhanh chóng trong mọi tình huống giữa các vòng đấu.',
            },
            {
              file: 'eng-wiring-tune.jpg',
              description:
                'Tinh chỉnh phần cứng và hệ thống dây điện tử — đảm bảo kết nối ổn định cho toàn bộ cảm biến và động cơ.',
            },
          ],
        },
        {
          id: 'cat-3',
          name: 'FanRoC & Sân chơi Robotics',
          images: [
            {
              file: 'fanroc-group-hero.jpg',
              description:
                'Đại hội Robotics FanRoC tại THPT FPT Đà Nẵng — quy tụ đông đảo các đội thi và bạn trẻ yêu công nghệ.',
            },
            {
              file: 'fanroc-aerial-arena.jpg',
              description:
                'Toàn cảnh đấu trường FanRoC nhìn từ trên cao — hàng chục khu vực kỹ thuật sôi nổi vây quanh sân đấu trung tâm.',
            },
            {
              file: 'fanroc-victory.jpg',
              description:
                'Niềm vui vỡ òa khi nâng cao bảng giải thưởng FanRoC — thành quả xứng đáng cho những giờ luyện tập không ngừng nghỉ.',
            },
            {
              file: 'fanroc-award-stage.jpg',
              description:
                'Khoảnh khắc vinh danh trên sân khấu FanRoC — lan tỏa tinh thần Gracious Professionalism đến các thí sinh trẻ.',
            },
            {
              file: 'fanroc-coding-pit.jpg',
              description:
                'Tối ưu thuật toán và chiến thuật ngay tại khu vực kỹ thuật — áp lực cao nhưng luôn giữ vững sự bình tĩnh.',
            },
          ],
        },
        {
          id: 'cat-4',
          name: 'Cộng đồng, STEM & Workshop',
          images: [
            {
              file: 'outreach-stemday-qn.jpg',
              description:
                'Ngày hội STEM Day Quảng Ngãi — F3DN đồng hành cùng thầy cô và học sinh địa phương mang Robotics đến gần hơn với cộng đồng.',
            },
            {
              file: 'outreach-stemday-demo.jpg',
              description:
                'Hàng trăm em học sinh hào hứng vây quanh sân đấu mini để trực tiếp trải nghiệm điều khiển robot cùng F3DN.',
            },
            {
              file: 'outreach-hope-group.jpg',
              description:
                'Khóa đào tạo thiết kế 3D CAD tại Trường Hy Vọng (Hope School) — gieo mầm sáng tạo và niềm vui công nghệ.',
            },
            {
              file: 'outreach-hope-cad.jpg',
              description:
                'Thành viên F3DN hướng dẫn từng em nhỏ làm quen với phần mềm thiết kế 3D và tư duy kỹ thuật trực quan.',
            },
            {
              file: 'outreach-workshop-yale.jpg',
              description:
                'Workshop học thuật & chia sẻ kỹ năng — mở rộng góc nhìn về tư duy sáng tạo, lãnh đạo và làm việc nhóm.',
            },
          ],
        },
        {
          id: 'extra',
          name: 'Hậu trường & Gắn kết F3DN',
          images: [
            {
              file: 'life-kickoff-orange.jpg',
              description:
                'Buổi gặp mặt & ra quân mùa giải mới — đại gia đình F3DN trong sắc áo cam rạng rỡ cùng thầy cô đồng hành.',
            },
            {
              file: 'life-team-jersey.jpg',
              description:
                'Đội hình chính thức trong màu áo F3DN #25152 — mỗi cá nhân là một mảnh ghép không thể thiếu của tập thể.',
            },
            {
              file: 'life-cad-meeting.jpg',
              description:
                'Phiên họp trực tuyến review bản vẽ CAD 3D — giữ nhịp tiến độ xuyên suốt dù các thành viên ở nhiều thành phố khác nhau.',
            },
            {
              file: 'life-charity-midautumn.jpg',
              description:
                'Chương trình thiện nguyện Trung Thu Cho Em — F3DN chung tay quyên góp, sẻ chia yêu thương tới cộng đồng.',
            },
            {
              file: 'life-team-lunch.jpg',
              description:
                'Bữa trưa nạp năng lượng sau những giờ tập căng thẳng — tiếng cười ấm áp gắn kết tình bạn bền chặt của cả đội.',
            },
          ],
        },
      ],
    },
    contact: {
      title: 'Liên hệ đội F3DN',
      emailLabel: 'Email:',
      email: 'f3dn43.25152@gmail.com',
      emailCopiedNotice: 'Đã sao chép địa chỉ email',
      addressLabel: 'Địa chỉ:',
      address:
        'FPT UNIVERSITY Đà Nẵng, tòa Beta - Khu đô thị FPT City, Ngũ Hành Sơn, Đà Nẵng 550000.',
      addressUrl: 'https://maps.app.goo.gl/UbBvYmT2rk2XgQhY8',
      socialTitle: 'Mạng xã hội của chúng tôi',
      youtube: 'https://www.youtube.com/@turtle.F3DN.43',
      facebook: 'https://www.facebook.com/FTCF3DN25152',
      tiktok: 'https://www.tiktok.com/@ftc.f3dn.25152',
      instagram: 'https://www.instagram.com/f3dn.43_25152',
    },
    // Leave name or role empty ("") — or remove the item — to hide a member from the board.
    // IDs 1-3 appear in the top leader layer; IDs 4-15 appear in the second layer.
    members: [
      { id: 1, name: 'Họ và tên', role: 'Vai trò' },
      { id: 2, name: 'Họ và tên', role: 'Vai trò' },
      { id: 3, name: 'Họ và tên', role: 'Vai trò' },
      { id: 4, name: 'Họ và tên', role: 'Vai trò' },
      { id: 5, name: 'Họ và tên', role: 'Vai trò' },
      { id: 6, name: 'Họ và tên', role: 'Vai trò' },
      { id: 7, name: 'Họ và tên', role: 'Vai trò' },
      { id: 8, name: 'Họ và tên', role: 'Vai trò' },
      { id: 9, name: 'Họ và tên', role: 'Vai trò' },
      { id: 10, name: 'Họ và tên', role: 'Vai trò' },
      { id: 11, name: 'Họ và tên', role: 'Vai trò' },
      { id: 12, name: 'Họ và tên', role: 'Vai trò' },
      { id: 13, name: 'Họ và tên', role: 'Vai trò' },
      { id: 14, name: 'Họ và tên', role: 'Vai trò' },
      { id: 15, name: 'Họ và tên', role: 'Vai trò' },
    ],
    faqPage: {
      eyebrow: 'Hỏi đáp · FAQ',
      title: 'Câu hỏi thường gặp về F3DN',
      subtitle:
        'Những thông tin cơ bản về đội tuyển FTC #25152, hoạt động kỹ thuật, truyền thông và cách đồng hành cùng chúng mình.',
      items: [
        {
          q: 'Đội F3DN (25152) là ai?',
          a: 'F3DN là đội tuyển FIRST Tech Challenge (mã đội 25152) đến từ Trường THPT FPT Đà Nẵng, quy tụ các học sinh yêu thích Robotics và STEM đến từ nhiều trường học trên khắp Việt Nam.',
        },
        {
          q: 'FIRST Tech Challenge (FTC) là gì?',
          a: 'FTC là sân chơi Robotics quốc tế dành cho học sinh trung học, nơi các đội tự thiết kế, chế tạo, lập trình robot và xây dựng các hoạt động lan tỏa STEM tới cộng đồng.',
        },
        {
          q: 'Làm sao để liên hệ hợp tác hoặc tài trợ cho đội?',
          a: 'Bạn có thể gửi email trực tiếp đến f3dn43.25152@gmail.com hoặc nhắn tin qua Facebook / Instagram chính thức của đội tại mục Liên hệ.',
        },
        {
          q: 'Trang Hỏi đáp có thể cập nhật thêm câu hỏi mới không?',
          a: 'Có — toàn bộ nội dung song ngữ VI/EN nằm gọn trong tệp src/data/content.ts để đội dễ dàng chỉnh sửa và bổ sung theo từng mùa giải.',
        },
      ],
    },
    communityPage: {
      eyebrow: 'Cộng đồng · Community',
      title: 'Không gian kết nối F3DN',
      subtitle:
        'Nơi chia sẻ hành trình mùa giải, nhật ký chế tạo robot, hoạt động outreach STEM và kết nối cùng các đội bạn FTC.',
      statusBadge: 'Đang mở rộng nội dung',
      highlights: [
        {
          title: 'Nhật ký mùa giải',
          body: 'Tổng hợp tiến độ cơ khí, lập trình Autonomous/TeleOp và câu chuyện hậu trường trước mỗi giải đấu.',
        },
        {
          title: 'Lan tỏa STEM',
          body: 'Các buổi workshop, giao lưu học sinh và tài liệu chia sẻ kinh nghiệm cho cộng đồng Robotics Việt Nam.',
        },
        {
          title: 'Kết nối đội bạn',
          body: 'Trao đổi chiến thuật, thiết kế và tinh thần Gracious Professionalism cùng các đội FTC trên toàn quốc.',
        },
      ],
      ctaSocial: 'Theo dõi kênh mạng xã hội',
    },
    gamesPage: {
      eyebrow: 'Trò chơi · FTC Quizlet Lab',
      title: 'Học kiến thức FTC qua 4 chế độ Quizlet',
      subtitle:
        'Luyện tập 30 thuật ngữ cốt lõi về luật thi, phần cứng và lập trình FIRST Tech Challenge với Flashcards 3D, Learn Quiz, Match tốc độ và FTC Blast.',
      statusBadge: '4 Chế độ Quizlet · Đang hoạt động',
      highlights: [
        {
          title: 'Flashcards 3D',
          body: 'Lật thẻ thuật ngữ FTC hai mặt, đánh dấu Đã thuộc / Chưa nhớ và hỗ trợ phím tắt nhanh.',
        },
        {
          title: 'Learn Quiz',
          body: 'Trắc nghiệm 4 đáp án kiểu Quizlet Learn kèm chuỗi streak, giải thích chuyên sâu và ôn câu sai.',
        },
        {
          title: 'Match Tốc Độ',
          body: 'Ghép đôi Thuật ngữ & Định nghĩa chạy đua thời gian thực và lưu kỷ lục ngay trên trình duyệt.',
        },
      ],
      ctaBack: 'Quay lại trang chủ',
    },
    ui: {
      commandPlaceholder: 'Đi tới mục, đổi ngôn ngữ hoặc giao diện Sáng/Tối...',
      commandEmpty: 'Không tìm thấy lệnh phù hợp.',
      switchToLight: 'Chuyển sang giao diện Sáng (Moonlight)',
      switchToDark: 'Chuyển sang giao diện Tối (Oxford Blue)',
      switchLang: 'Chuyển ngôn ngữ sang English',
      copyEmail: 'Sao chép email đội F3DN',
      backToTop: 'Lên đầu trang',
      loading: 'Đang chuyển không gian...',
      notFoundTitle: 'Không tìm thấy trang',
      notFoundBody: 'Đường dẫn bạn vừa mở không tồn tại trên website của đội F3DN 25152.',
      notFoundCta: 'Về trang chủ',
      footerNote: 'FPT 3 Da Nang · FTC Team #25152 · Moonlight & Oxford Edition',
      close: 'Đóng',
      backToList: 'Xem tất cả danh mục',
    },
  },

  English: {
    nav: {
      home: 'Home',
      about: 'About Us',
      achievements: 'Our Achievements',
      contact: 'Contact us',
      faq: 'FAQ',
      community: 'Community',
      games: 'Games',
      homeSubtitle: 'Welcome to team',
    },
    hero: {
      badge: 'FIRST Tech Challenge · Team #25152 · FPT High School Da Nang',
      ctaPrimary: 'Meet Team F3DN',
      ctaSecondary: 'Explore Achievements',
      scrollHint: 'Scroll to explore',
    },
    about: {
      eyebrow: 'About Us',
      heading: 'Team F3DN · 25152',
      intro:
        'F3DN (Team 25152) is a FIRST Tech Challenge team from FPT High School Da Nang, featuring students representing various schools across cities in Vietnam.\n\nThroughout the seasons, Team F3DN has brought a spirit of enthusiasm, eagerness to learn, and a passion for connection, aiming to build a united, friendly collective that grows and develops together.',
      leadersTitle: 'Leadership',
      membersTitle: 'Team Members',
      membersSubtitle: 'Click any member card to view a larger portrait.',
    },
    achievements: {
      heading: 'Choose a random photo!',
      subheadingPrefix: 'Or find out about our achievement ',
      subheadingLink: 'here',
      randomSelectionLabel: 'Random image selection',
      pickedFromPrefix: 'This photo came from ',
      pickedFromSuffix: ', click on it to find more related images!',
      pickedOrPrefix: 'or go back to the ',
      pickedOrLink: 'random picture selection',
      prevImageLabel: 'Previous image',
      nextImageLabel: 'Next image',
      categories: [
        {
          id: 'cat-1',
          name: 'FTC & Global Arena',
          images: [
            {
              file: 'ftc-enjoyai-global.jpg',
              description:
                'ENJOY AI 2025 Global Final — F3DN proudly waving the Vietnamese flag and team banner on the international robotics stage.',
            },
            {
              file: 'ftc-vietnam-team.jpg',
              description:
                'FIRST Tech Challenge Vietnam (INTO THE DEEP) — Team F3DN #25152 united and ready to compete.',
            },
            {
              file: 'ftc-cheer-arena.jpg',
              description:
                'Electric blue stands — roaring team spirit fueling every single match from the bleachers.',
            },
            {
              file: 'ftc-stands-spirit.jpg',
              description:
                'Raising the F3DN flag high in the arena — celebrating teamwork, pride, and the 25152 identity.',
            },
            {
              file: 'ftc-decode-fans.jpg',
              description:
                '2025–2026 DECODE Season — cheering alongside alliance partners before stepping onto the field.',
            },
            {
              file: 'ftc-match-field.jpg',
              description:
                'Locked-in focus at the official competition field — tight coordination between Drive Team and Coach.',
            },
          ],
        },
        {
          id: 'cat-2',
          name: 'Engineering, Robot & Pit',
          images: [
            {
              file: 'eng-pit-lab.jpg',
              description:
                'DECODE Pit & Practice Lab — organized hardware racks, competition robot, and regulation FTC field elements.',
            },
            {
              file: 'eng-robot-build.jpg',
              description:
                'Chassis and drivetrain assembly — every bracket, shaft, and mechanism fine-tuned by hand.',
            },
            {
              file: 'eng-field-setup.jpg',
              description:
                'Field assembly and AprilTag calibration to test autonomous vision tracking and scoring accuracy.',
            },
            {
              file: 'eng-robot-testing.jpg',
              description:
                'Live field trials — engineers testing intake speed, cycle reliability, and sensor feedback together.',
            },
            {
              file: 'eng-tool-cart.jpg',
              description:
                'Competition-ready Pit tool cart — structured for rapid turnaround and field repairs between matches.',
            },
            {
              file: 'eng-wiring-tune.jpg',
              description:
                'Hardware tuning and clean electronics wiring — ensuring rock-solid signal and power delivery.',
            },
          ],
        },
        {
          id: 'cat-3',
          name: 'FanRoC & Robotics Arena',
          images: [
            {
              file: 'fanroc-group-hero.jpg',
              description:
                'FanRoC Robotics Festival at FPT High School Da Nang — bringing together hundreds of young innovators.',
            },
            {
              file: 'fanroc-aerial-arena.jpg',
              description:
                'Aerial view of the bustling FanRoC arena surrounded by dozens of active team pit tables.',
            },
            {
              file: 'fanroc-victory.jpg',
              description:
                'Celebrating hard-earned awards at FanRoC — rewarding weeks of iteration and teamwork.',
            },
            {
              file: 'fanroc-award-stage.jpg',
              description:
                'On-stage recognition at FanRoC — sharing Gracious Professionalism with emerging robotics students.',
            },
            {
              file: 'fanroc-coding-pit.jpg',
              description:
                'Refining autonomous code and match strategy right inside the pit between qualification rounds.',
            },
          ],
        },
        {
          id: 'cat-4',
          name: 'Community, STEM & Outreach',
          images: [
            {
              file: 'outreach-stemday-qn.jpg',
              description:
                'STEM Day Quang Ngai — F3DN partnering with local educators to spark curiosity in robotics and science.',
            },
            {
              file: 'outreach-stemday-demo.jpg',
              description:
                'Students crowding the demo arena to try driving our robots hands-on during STEM Day.',
            },
            {
              file: 'outreach-hope-group.jpg',
              description:
                '3D CAD Design Training at Hope School — empowering younger students with hands-on engineering skills.',
            },
            {
              file: 'outreach-hope-cad.jpg',
              description:
                'One-on-one mentoring as F3DN members guide students through their very first 3D models.',
            },
            {
              file: 'outreach-workshop-yale.jpg',
              description:
                'Interactive academic & leadership workshop — expanding perspectives beyond engineering.',
            },
          ],
        },
        {
          id: 'extra',
          name: 'Behind the Scenes & Spirit',
          images: [
            {
              file: 'life-kickoff-orange.jpg',
              description:
                'Season kickoff gathering — the F3DN family in bright orange alongside our mentors and teachers.',
            },
            {
              file: 'life-team-jersey.jpg',
              description:
                'Official F3DN #25152 jersey lineup — every member bringing unique strengths to one united team.',
            },
            {
              file: 'life-cad-meeting.jpg',
              description:
                'Online 3D CAD design review — collaborating seamlessly across cities to keep our robot on schedule.',
            },
            {
              file: 'life-charity-midautumn.jpg',
              description:
                'Mid-Autumn Charity Drive — F3DN giving back and sharing warmth with the local community.',
            },
            {
              file: 'life-team-lunch.jpg',
              description:
                'Refueling together over lunch after long build sessions — laughter and lifelong friendships.',
            },
          ],
        },
      ],
    },
    contact: {
      title: 'Contact team F3DN',
      emailLabel: 'Email:',
      email: 'f3dn43.25152@gmail.com',
      emailCopiedNotice: 'Email address copied',
      addressLabel: 'Address:',
      address:
        'Beta Building, FPT University Da Nang – FPT City Urban Area, Ngu Hanh Son District, Da Nang 550000, Vietnam.',
      addressUrl: 'https://maps.app.goo.gl/UbBvYmT2rk2XgQhY8',
      socialTitle: 'Our social media',
      youtube: 'https://www.youtube.com/@turtle.F3DN.43',
      facebook: 'https://www.facebook.com/FTCF3DN25152',
      tiktok: 'https://www.tiktok.com/@ftc.f3dn.25152',
      instagram: 'https://www.instagram.com/f3dn.43_25152',
    },
    members: [
      { id: 1, name: 'Name', role: 'Role' },
      { id: 2, name: 'Name', role: 'Role' },
      { id: 3, name: 'Name', role: 'Role' },
      { id: 4, name: 'Name', role: 'Role' },
      { id: 5, name: 'Name', role: 'Role' },
      { id: 6, name: 'Name', role: 'Role' },
      { id: 7, name: 'Name', role: 'Role' },
      { id: 8, name: 'Name', role: 'Role' },
      { id: 9, name: 'Name', role: 'Role' },
      { id: 10, name: 'Name', role: 'Role' },
      { id: 11, name: 'Name', role: 'Role' },
      { id: 12, name: 'Name', role: 'Role' },
      { id: 13, name: 'Name', role: 'Role' },
      { id: 14, name: 'Name', role: 'Role' },
      { id: 15, name: 'Name', role: 'Role' },
    ],
    faqPage: {
      eyebrow: 'FAQ · Questions',
      title: 'Frequently Asked Questions',
      subtitle:
        'Key answers about FTC Team #25152, our engineering journey, STEM outreach, and how to connect with F3DN.',
      items: [
        {
          q: 'Who is Team F3DN (25152)?',
          a: 'F3DN (Team 25152) is a FIRST Tech Challenge robotics team from FPT High School Da Nang, uniting students from schools across Vietnam.',
        },
        {
          q: 'What is FIRST Tech Challenge (FTC)?',
          a: 'FTC is an international robotics program where students design, build, and program competition robots while sharing STEM impact with their community.',
        },
        {
          q: 'How can we partner with or sponsor F3DN?',
          a: 'Reach out directly via f3dn43.25152@gmail.com or message us through our official Facebook and Instagram channels in the Contact section.',
        },
        {
          q: 'Can the team easily update FAQ entries?',
          a: 'Yes — all Vietnamese and English copy lives cleanly in src/data/content.ts so updates take seconds.',
        },
      ],
    },
    communityPage: {
      eyebrow: 'Community · Hub',
      title: 'F3DN Community Space',
      subtitle:
        'A home for season build logs, STEM outreach stories, and collaboration with fellow FIRST Tech Challenge teams.',
      statusBadge: 'Expanding Soon',
      highlights: [
        {
          title: 'Season Build Logs',
          body: 'Mechanical iterations, Autonomous & TeleOp software milestones, and behind-the-scenes competition stories.',
        },
        {
          title: 'STEM Outreach',
          body: 'Student workshops, mentoring sessions, and open guides for the Vietnamese robotics community.',
        },
        {
          title: 'Team Collaboration',
          body: 'Sharing ideas, strategies, and Gracious Professionalism with FTC teams nationwide.',
        },
      ],
      ctaSocial: 'Follow Our Social Channels',
    },
    gamesPage: {
      eyebrow: 'Games · FTC Quizlet Lab',
      title: 'Master FTC with 4 Quizlet-Style Games',
      subtitle:
        'Study 30 essential FIRST Tech Challenge concepts across rules, hardware, and programming with 3D Flashcards, Learn Quiz, Speed Match, and FTC Blast.',
      statusBadge: '4 Quizlet Modes · Live',
      highlights: [
        {
          title: '3D Flashcards',
          body: 'Flip interactive FTC study cards, track Know It vs Still Learning mastery, and use keyboard shortcuts.',
        },
        {
          title: 'Learn Quiz',
          body: 'Adaptive 4-option multiple-choice rounds with streaks, detailed FTC explanations, and missed-term review.',
        },
        {
          title: 'Speed Match',
          body: 'Race the clock pairing FTC Terms and Definitions with live local best-time tracking.',
        },
      ],
      ctaBack: 'Back to Home',
    },
    ui: {
      commandPlaceholder: 'Jump to section, switch language or Light/Dark mode...',
      commandEmpty: 'No matching commands found.',
      switchToLight: 'Switch to Light mode (Moonlight)',
      switchToDark: 'Switch to Dark mode (Oxford Blue)',
      switchLang: 'Switch language to Tiếng Việt',
      copyEmail: 'Copy F3DN team email',
      backToTop: 'Back to top',
      loading: 'Switching view...',
      notFoundTitle: 'Page not found',
      notFoundBody: 'The link you opened does not exist on the F3DN 25152 website.',
      notFoundCta: 'Back to Home',
      footerNote: 'FPT 3 Da Nang · FTC Team #25152 · Moonlight & Oxford Edition',
      close: 'Close',
      backToList: 'All categories',
    },
  },
};

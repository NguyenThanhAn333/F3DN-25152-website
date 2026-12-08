import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { useAppStore } from '../store/appStore';

interface LegalPageProps {
  doc: 'terms' | 'privacy';
}

interface LegalSection {
  id: string;
  num: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export const LegalPage: React.FC<LegalPageProps> = ({ doc }) => {
  const { lang, navigate } = useAppStore();
  const isVi = lang === 'Vietnamese';
  const isTerms = doc === 'terms';

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [doc]);

  const sections: LegalSection[] = isTerms
    ? isVi
      ? [
          {
            id: 'gp',
            num: '01',
            title: 'Tinh thần Gracious Professionalism®',
            paragraphs: [
              'Chào mừng bạn đến với trang web và không gian Cộng đồng trực tuyến của đội tuyển FIRST Tech Challenge #25152 — FPT 3 Da Nang (F3DN). Khi truy cập hoặc tạo tài khoản, bạn đồng ý đồng hành cùng tinh thần văn minh, tôn trọng và hợp tác của cộng đồng FIRST®.',
            ],
            bullets: [
              'Tôn trọng mọi thành viên, cố vấn, giáo viên và các đội tuyển Robotics khác.',
              'Không đăng tải nội dung xúc phạm, công kích cá nhân, phân biệt đối xử, spam hoặc vi phạm pháp luật.',
              'Hệ thống kiểm duyệt tự động có quyền từ chối hoặc ẩn các bài viết, bình luận không phù hợp.',
            ],
          },
          {
            id: 'account',
            num: '02',
            title: 'Tài khoản & Nội dung người dùng',
            paragraphs: [
              'Mỗi thành viên tự chịu trách nhiệm bảo mật thông tin đăng nhập và mọi hoạt động phát sinh từ tài khoản của mình trong Cộng đồng F3DN.',
            ],
            bullets: [
              'Nội dung chia sẻ (bài viết, câu hỏi kỹ thuật, hình ảnh, bản vẽ CAD) cần mang tính xây dựng và trung thực về nguồn trích dẫn.',
              'Không mạo danh thành viên đội tuyển, ban tổ chức giải đấu hoặc cố vấn.',
            ],
          },
          {
            id: 'ip',
            num: '03',
            title: 'Quyền sở hữu trí tuệ',
            paragraphs: [
              'Hình ảnh thi đấu, logo F3DN, tài liệu kỹ thuật và thiết kế giao diện trên website thuộc quyền quản lý của đội tuyển FPT 3 Da Nang (FTC #25152), trừ các nhãn hiệu thuộc FIRST® và đối tác liên quan.',
            ],
            bullets: [
              'Khuyến khích chia sẻ tài liệu học thuật cho cộng đồng STEM với ghi chú nguồn: FPT 3 Da Nang · FTC #25152.',
              'Không sử dụng hình ảnh hoặc nhận diện thương hiệu của đội cho mục đích thương mại khi chưa có sự đồng ý.',
            ],
          },
          {
            id: 'contact',
            num: '04',
            title: 'Liên hệ & Cập nhật điều khoản',
            paragraphs: [
              'Đội tuyển có thể cập nhật Điều khoản sử dụng theo từng mùa giải FIRST Tech Challenge. Mọi thắc mắc hoặc góp ý, vui lòng liên hệ trực tiếp qua email f3dn43.25152@gmail.com.',
            ],
          },
        ]
      : [
          {
            id: 'gp',
            num: '01',
            title: 'Gracious Professionalism®',
            paragraphs: [
              'Welcome to the official website and online Community of FIRST Tech Challenge Team #25152 — FPT 3 Da Nang (F3DN). By accessing or creating an account, you agree to uphold the spirit of respect, collaboration, and integrity of FIRST®.',
            ],
            bullets: [
              'Treat all students, mentors, educators, and fellow robotics teams with respect.',
              'Harassment, hate speech, personal attacks, spam, or unlawful content is strictly prohibited.',
              'Automated moderation may decline or hide posts and comments that violate community standards.',
            ],
          },
          {
            id: 'account',
            num: '02',
            title: 'Accounts & User Content',
            paragraphs: [
              'You are responsible for keeping your credentials secure and for any content published under your account in the F3DN Community.',
            ],
            bullets: [
              'Shared posts, technical discussions, photos, and CAD insights should be constructive and properly attributed.',
              'Impersonating team members, mentors, or tournament officials is not permitted.',
            ],
          },
          {
            id: 'ip',
            num: '03',
            title: 'Intellectual Property',
            paragraphs: [
              'Team photography, F3DN branding, engineering showcases, and site assets are managed by FPT 3 Da Nang (FTC #25152), excluding third-party trademarks such as FIRST®.',
            ],
            bullets: [
              'Educational and STEM sharing is warmly encouraged with attribution to FPT 3 Da Nang · FTC #25152.',
              'Commercial reuse of team media or branding requires prior written consent.',
            ],
          },
          {
            id: 'contact',
            num: '04',
            title: 'Contact & Updates',
            paragraphs: [
              'These terms may be updated as new FTC seasons progress. For questions or feedback, please contact us at f3dn43.25152@gmail.com.',
            ],
          },
        ]
    : isVi
      ? [
          {
            id: 'collect',
            num: '01',
            title: 'Thông tin chúng tôi thu thập',
            paragraphs: [
              'Đội tuyển FPT 3 Da Nang (FTC #25152) tôn trọng và bảo vệ quyền riêng tư của mọi người dùng truy cập trang web và tham gia Cộng đồng F3DN.',
            ],
            bullets: [
              'Thông tin tài khoản cơ bản: tên hiển thị, địa chỉ email và ảnh đại diện khi bạn chủ động đăng ký hoặc đăng nhập.',
              'Tùy chọn giao diện: chế độ sáng/tối (Dark/Light mode) và ngôn ngữ hiển thị (Tiếng Việt / English).',
              'Nội dung cộng đồng: bài viết, bình luận và tương tác do bạn chủ động đăng tải.',
            ],
          },
          {
            id: 'storage',
            num: '02',
            title: 'Cách lưu trữ & Sử dụng dữ liệu',
            paragraphs: [
              'Phiên đăng nhập, tùy chọn giao diện và trạng thái cộng đồng được lưu cục bộ ngay trên trình duyệt của bạn (localStorage / BroadcastChannel) nhằm mang lại tốc độ tải tức thì và trải nghiệm mượt mà.',
            ],
            bullets: [
              'Chúng tôi KHÔNG bán, KHÔNG cho thuê và KHÔNG chia sẻ dữ liệu cá nhân cho bất kỳ bên thứ ba nào vì mục đích thương mại.',
              'Không theo dõi quảng cáo hay thu thập dữ liệu nhạy cảm ngoài phạm vi sử dụng của website.',
            ],
          },
          {
            id: 'rights',
            num: '03',
            title: 'Quyền kiểm soát của người dùng',
            paragraphs: [
              'Bạn toàn quyền chủ động quản lý dữ liệu của mình trên website F3DN bất cứ lúc nào.',
            ],
            bullets: [
              'Đăng xuất, chỉnh sửa hoặc xóa toàn bộ dữ liệu cục bộ ngay trong phần cài đặt trình duyệt.',
              'Gửi yêu cầu gỡ bỏ hình ảnh hoặc nội dung liên quan tới cá nhân bạn trên website của đội.',
            ],
          },
          {
            id: 'privacy-contact',
            num: '04',
            title: 'Liên hệ về quyền riêng tư',
            paragraphs: [
              'Nếu bạn có câu hỏi hoặc yêu cầu hỗ trợ liên quan đến quyền riêng tư và dữ liệu cá nhân, vui lòng liên hệ: f3dn43.25152@gmail.com.',
            ],
          },
        ]
      : [
          {
            id: 'collect',
            num: '01',
            title: 'Information We Collect',
            paragraphs: [
              'FPT 3 Da Nang (FTC Team #25152) respects and protects the privacy of visitors and community members.',
            ],
            bullets: [
              'Basic account info: display name, email address, and avatar when you choose to sign up or sign in.',
              'UI preferences: Dark/Light theme selection and display language (Vietnamese / English).',
              'Community activity: posts, replies, and interactions you voluntarily publish.',
            ],
          },
          {
            id: 'storage',
            num: '02',
            title: 'Data Storage & Usage',
            paragraphs: [
              'Session state, UI preferences, and community interactions are stored locally in your browser (localStorage / BroadcastChannel) for fast, responsive performance.',
            ],
            bullets: [
              'We NEVER sell, rent, or share personal information with third parties for commercial purposes.',
              'No ad tracking or intrusive telemetry is collected.',
            ],
          },
          {
            id: 'rights',
            num: '03',
            title: 'Your Privacy Controls',
            paragraphs: [
              'You remain in full control of your data whenever you visit or participate on the F3DN website.',
            ],
            bullets: [
              'Sign out or clear browser local storage at any time to erase local session data.',
              'Request removal of any team-published photo or content involving you.',
            ],
          },
          {
            id: 'privacy-contact',
            num: '04',
            title: 'Privacy Contact',
            paragraphs: [
              'For privacy inquiries or takedown requests, please email us at f3dn43.25152@gmail.com.',
            ],
          },
        ];

  const githubUrl = isTerms
    ? 'https://github.com/Shinooz2High/f3dn-25152-website/blob/main/TERMS.md'
    : 'https://github.com/Shinooz2High/f3dn-25152-website/blob/main/PRIVACY.md';

  const scrollToSection = (id: string) => {
    const el = document.getElementById(`legal-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <section
      className="min-h-screen pb-24"
      style={{ paddingTop: 'calc(var(--nav-h) + 36px)' }}
    >
      <div className="f3-container max-w-5xl">
        <motion.div
          key={doc}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
          className="f3-stage-panel space-y-8"
        >
          {/* Top Bar: Back + Terms/Privacy Switcher */}
          <div
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b"
            style={{ borderColor: 'var(--line)' }}
          >
            <button
              type="button"
              onClick={() => navigate('home', 'home')}
              className="f3-btn f3-btn-line text-xs py-2 px-4 self-start"
            >
              ← {isVi ? 'Quay lại trang chủ' : 'Back to Home'}
            </button>

            <div
              className="inline-flex items-center p-1 rounded-full border self-start sm:self-auto"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line-strong)' }}
            >
              <button
                type="button"
                onClick={() => navigate('terms')}
                className="px-4 py-1.5 rounded-full text-xs font-semibold border-0 cursor-pointer transition-all"
                style={{
                  background: isTerms ? 'var(--accent-fill)' : 'transparent',
                  color: isTerms ? 'var(--on-accent)' : 'var(--fg-muted)',
                }}
              >
                {isVi ? 'Điều khoản sử dụng' : 'Terms of Service'}
              </button>
              <button
                type="button"
                onClick={() => navigate('privacy')}
                className="px-4 py-1.5 rounded-full text-xs font-semibold border-0 cursor-pointer transition-all"
                style={{
                  background: !isTerms ? 'var(--accent-fill)' : 'transparent',
                  color: !isTerms ? 'var(--on-accent)' : 'var(--fg-muted)',
                }}
              >
                {isVi ? 'Chính sách bảo mật' : 'Privacy Policy'}
              </button>
            </div>
          </div>

          {/* Document Header */}
          <header className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className="px-3 py-1 rounded-full font-mono text-[11px] uppercase tracking-[0.14em] border"
                style={{
                  background: 'var(--accent-soft)',
                  borderColor: 'var(--line-strong)',
                  color: 'var(--fg)',
                }}
              >
                FPT 3 DA NANG · FTC #25152
              </span>
              <span className="font-mono text-xs" style={{ color: 'var(--fg-faint)' }}>
                {isVi ? 'Cập nhật: 2026' : 'Updated: 2026'}
              </span>
            </div>

            <h1
              className="f3-display m-0"
              style={{ fontSize: 'clamp(2.2rem, 1.5rem + 2.6vw, 3.5rem)', color: 'var(--fg)' }}
            >
              {isTerms
                ? isVi
                  ? 'Điều khoản sử dụng'
                  : 'Terms of Service'
                : isVi
                  ? 'Chính sách bảo mật'
                  : 'Privacy Policy'}
            </h1>

            <p className="text-sm sm:text-base m-0 max-w-2xl" style={{ color: 'var(--fg-muted)' }}>
              {isTerms
                ? isVi
                  ? 'Quy chuẩn hoạt động, tinh thần Gracious Professionalism® và trách nhiệm khi tham gia website & Cộng đồng F3DN.'
                  : 'Community standards, Gracious Professionalism®, and usage guidelines across the F3DN website.'
                : isVi
                  ? 'Cam kết minh bạch về cách website F3DN lưu trữ tùy chọn, tài khoản cục bộ và bảo vệ quyền riêng tư của bạn.'
                  : 'Clear commitment on how the F3DN website stores preferences, local sessions, and protects your privacy.'}
            </p>
          </header>

          {/* 2-Column Editorial Layout: Sticky TOC + Document Body */}
          <div className="grid grid-cols-1 lg:grid-cols-[230px_1fr] gap-8 lg:gap-10 items-start pt-2">
            {/* Sticky Table of Contents */}
            <aside
              className="lg:sticky lg:top-24 rounded-2xl p-4 border space-y-4"
              style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
            >
              <p className="f3-eyebrow m-0 text-[10px]">
                {isVi ? 'Mục lục tài liệu' : 'On this page'}
              </p>
              <nav className="flex flex-col gap-1">
                {sections.map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    onClick={() => scrollToSection(sec.id)}
                    className="flex items-baseline gap-2.5 px-2.5 py-2 rounded-xl border-0 bg-transparent text-left text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--accent-soft)]"
                    style={{ color: 'var(--fg-muted)' }}
                  >
                    <span className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>
                      {sec.num}
                    </span>
                    <span className="leading-snug">{sec.title}</span>
                  </button>
                ))}
              </nav>

              <div className="pt-3 border-t" style={{ borderColor: 'var(--line)' }}>
                <a
                  href={githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  <span>{isVi ? 'Xem bản GitHub' : 'View on GitHub'}</span>
                  <span aria-hidden="true">↗</span>
                </a>
              </div>
            </aside>

            {/* Main Legal Sections */}
            <div className="space-y-5">
              {sections.map((sec) => (
                <article
                  key={sec.id}
                  id={`legal-${sec.id}`}
                  className="scroll-mt-28 rounded-2xl p-6 sm:p-7 border space-y-3.5"
                  style={{
                    background: 'var(--bg-raised)',
                    borderColor: 'var(--line)',
                  }}
                >
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                      {sec.num}
                    </span>
                    <h2 className="f3-display text-2xl sm:text-3xl m-0" style={{ color: 'var(--fg)' }}>
                      {sec.title}
                    </h2>
                  </div>

                  {sec.paragraphs.map((p, idx) => (
                    <p
                      key={idx}
                      className="text-sm sm:text-[15px] leading-relaxed m-0"
                      style={{ color: 'var(--fg-muted)' }}
                    >
                      {p}
                    </p>
                  ))}

                  {sec.bullets && sec.bullets.length > 0 && (
                    <ul className="m-0 pl-5 space-y-2 text-sm sm:text-[15px]" style={{ color: 'var(--fg-muted)' }}>
                      {sec.bullets.map((b, bIdx) => (
                        <li key={bIdx} className="leading-relaxed">
                          {b}
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}

              {/* Highlighted Footer Contact Callout */}
              <div
                className="rounded-2xl p-5 sm:p-6 border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                style={{
                  background: 'var(--accent-soft)',
                  borderColor: 'var(--line-strong)',
                }}
              >
                <div className="space-y-1">
                  <p className="font-semibold text-sm m-0" style={{ color: 'var(--fg)' }}>
                    {isVi ? 'Cần hỗ trợ hoặc giải đáp thêm?' : 'Need help or have questions?'}
                  </p>
                  <p className="text-xs m-0" style={{ color: 'var(--fg-muted)' }}>
                    {isVi
                      ? 'Liên hệ trực tiếp ban quản trị đội tuyển FPT 3 Da Nang · FTC #25152.'
                      : 'Reach out directly to the FPT 3 Da Nang · FTC #25152 team.'}
                  </p>
                </div>
                <a
                  href="mailto:f3dn43.25152@gmail.com"
                  className="f3-btn f3-btn-primary text-xs py-2.5 px-5 shrink-0"
                >
                  f3dn43.25152@gmail.com
                </a>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
};

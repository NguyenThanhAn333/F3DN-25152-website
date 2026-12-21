import React from 'react';
import { ASSET_BASE } from '../data/content';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';
import { MinimalIllust } from '../components/MinimalIllustrations';

interface SponsorItem {
  id: string;
  name: string;
  tierVi: string;
  tierEn: string;
  tierColor: string;
  badgeText: string;
  logoSrc?: string;
  introVi: string;
  introEn: string;
  url: string;
}

const SPONSORS: SponsorItem[] = [
  {
    id: 'fpt-education',
    name: 'FPT Education · THPT FPT Đà Nẵng',
    tierVi: 'Nhà tài trợ Kim cương',
    tierEn: 'Diamond Sponsor',
    tierColor: '#60a5fa',
    badgeText: 'FPT',
    introVi:
      'Đơn vị bảo trợ chính, đồng hành tài trợ không gian Pit Lab, cơ sở vật chất, trang thiết bị STEM và tạo điều kiện cho F3DN #25152 phát triển toàn diện.',
    introEn:
      'Primary institutional patron providing our Pit Lab workspace, STEM facilities, and continuous support for F3DN #25152.',
    url: 'https://fpt.edu.vn',
  },
  {
    id: 'biobuzz',
    name: 'BioBuzz',
    tierVi: 'Nhà tài trợ Vàng',
    tierEn: 'Gold Sponsor',
    tierColor: '#fbbf24',
    badgeText: 'BB',
    introVi:
      'Đồng hành hỗ trợ nguồn lực truyền thông, kết nối hệ sinh thái đối tác và cổ vũ các dự án lan tỏa khoa học – công nghệ của thế hệ trẻ.',
    introEn:
      'Supporting our media outreach, partnership network, and youth-led science & robotics community initiatives.',
    url: 'https://www.facebook.com/FTCF3DN25152',
  },
  {
    id: 'fpt-university-dn',
    name: 'Đại học FPT Đà Nẵng (Beta Lab)',
    tierVi: 'Nhà tài trợ Bạc',
    tierEn: 'Silver Sponsor',
    tierColor: '#cbd5e1',
    badgeText: 'FUDN',
    introVi:
      'Hỗ trợ sân tập sa bàn chuẩn FTC, không gian giao lưu thi đấu Scrimmage và cố vấn chuyên môn kỹ thuật – lập trình.',
    introEn:
      'Supporting our FTC practice field, scrimmage venue at Beta Building, and technical engineering mentorship.',
    url: 'https://dnuni.fpt.edu.vn',
  },
  {
    id: 'first-tech-challenge',
    name: 'FIRST Tech Challenge Vietnam',
    tierVi: 'Đối tác đồng hành',
    tierEn: 'Official Program Partner',
    tierColor: '#a78bfa',
    badgeText: 'FTC',
    logoSrc: `${ASSET_BASE}/FIRST-logo.jpg`,
    introVi:
      'Sân chơi Robotics quốc tế kết nối học sinh trung học với tinh thần Gracious Professionalism và đổi mới sáng tạo STEM.',
    introEn:
      'The international robotics competition uniting high school teams through Gracious Professionalism and STEM innovation.',
    url: 'https://www.firstinspires.org/robotics/ftc',
  },
];

export const SponsorsSection: React.FC = () => {
  const { lang, navigate } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const benefits = isVi
    ? [
        {
          title: 'Hiện diện thương hiệu nổi bật',
          desc: 'Logo đối tác xuất hiện trên thân robot thi đấu, áo đồng phục đội, backdrop sự kiện FANROC và website chính thức của F3DN.',
        },
        {
          title: 'Đồng hành lan tỏa giáo dục STEM',
          desc: 'Cùng F3DN triển khai chuỗi workshop CAD 3D, STEM Day cho hàng trăm học sinh miền Trung và cộng đồng FTC Việt Nam.',
        },
        {
          title: 'Kết nối tài năng trẻ công nghệ',
          desc: 'Giao lưu trực tiếp với mạng lưới học sinh đam mê kỹ thuật, cơ khí, lập trình AI và truyền thông năng động.',
        },
      ]
    : [
        {
          title: 'High-Visibility Brand Placement',
          desc: 'Partner logo featured on our competition robot, team jerseys, FANROC event backdrops, and official F3DN website.',
        },
        {
          title: 'Shared STEM Education Impact',
          desc: 'Co-host 3D CAD workshops and STEM Days reaching hundreds of students across Central Vietnam and the FTC community.',
        },
        {
          title: 'Direct Access to Young Tech Talent',
          desc: 'Engage with passionate high school engineers, programmers, and creative STEM communicators.',
        },
      ];

  return (
    <section
      id="sponsors"
      className="py-20 sm:py-28 border-t scroll-mt-20"
      style={{ borderColor: 'var(--line)' }}
    >
      <div className="f3-container max-w-6xl space-y-12">
        <Reveal className="f3-stage-pill text-center space-y-2.5 max-w-2xl mx-auto">
          <p className="f3-eyebrow">
            {isVi ? 'Nhà tài trợ & Đối tác' : 'Our Sponsors & Partners'}
          </p>
          <h2 className="f3-display" style={{ fontSize: 'var(--text-3xl)' }}>
            {isVi ? 'Đồng hành cùng hành trình F3DN #25152' : 'Powering the F3DN #25152 Journey'}
          </h2>
          <p className="text-sm sm:text-base" style={{ color: 'var(--fg-muted)' }}>
            {isVi
              ? 'Sự tin tưởng và hỗ trợ từ các đơn vị giáo dục, doanh nghiệp và đối tác cộng đồng là động lực giúp F3DN chinh phục đấu trường FIRST Tech Challenge.'
              : 'Support from educational institutions, businesses, and community partners empowers F3DN to innovate and compete in FIRST Tech Challenge.'}
          </p>
        </Reveal>

        {/* Tiered Sponsor Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {SPONSORS.map((sp, idx) => (
            <Reveal key={sp.id} delay={idx * 0.06}>
              <a
                href={sp.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group block h-full rounded-3xl p-6 border transition-all duration-300 hover:-translate-y-1 no-underline"
                style={{
                  background: 'var(--bg-raised)',
                  borderColor: 'var(--line-strong)',
                  boxShadow: 'var(--shadow-1)',
                }}
              >
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div className="flex items-center gap-3.5">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center font-mono font-bold text-sm shrink-0 overflow-hidden border"
                      style={{
                        background: sp.logoSrc ? '#ffffff' : 'var(--bg-high)',
                        borderColor: 'var(--line-strong)',
                        color: sp.tierColor,
                      }}
                    >
                      {sp.logoSrc ? (
                        <img
                          src={sp.logoSrc}
                          alt={sp.name}
                          loading="lazy"
                          decoding="async"
                          className="w-10 h-10 object-contain"
                        />
                      ) : (
                        sp.badgeText
                      )}
                    </div>
                    <div>
                      <span
                        className="inline-block px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold uppercase tracking-wider mb-1 border"
                        style={{
                          color: sp.tierColor,
                          borderColor: `${sp.tierColor}44`,
                          background: `${sp.tierColor}14`,
                        }}
                      >
                        {isVi ? sp.tierVi : sp.tierEn}
                      </span>
                      <h3 className="text-lg font-bold leading-snug" style={{ color: 'var(--fg)' }}>
                        {sp.name}
                      </h3>
                    </div>
                  </div>
                  <span
                    className="text-sm transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    style={{ color: 'var(--fg-faint)' }}
                  >
                    ↗
                  </span>
                </div>

                <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                  {isVi ? sp.introVi : sp.introEn}
                </p>
              </a>
            </Reveal>
          ))}
        </div>

        {/* Sponsor Benefits & Prominent CTA */}
        <Reveal delay={0.1}>
          <div
            className="f3-surface rounded-3xl p-6 sm:p-9 border space-y-6"
            style={{ borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-2)' }}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-6 border-b" style={{ borderColor: 'var(--line)' }}>
              <div className="space-y-1.5 max-w-2xl">
                <p className="f3-eyebrow">{isVi ? 'Quyền lợi Nhà tài trợ' : 'Sponsorship Privileges'}</p>
                <h3 className="f3-display text-2xl sm:text-3xl" style={{ color: 'var(--fg)' }}>
                  {isVi ? 'Trở thành đối tác đồng hành cùng F3DN #25152' : 'Become a Partner of Team F3DN #25152'}
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('home', 'contact')}
                  className="f3-btn f3-btn-primary px-6 py-3 text-sm font-bold"
                >
                  <span className="inline-flex items-center gap-1.5"><MinimalIllust name="handshake" size={15} /> {isVi ? 'Tài trợ cho đội' : 'Sponsor Our Team'}</span>
                </button>
                <a
                  href="mailto:f3dn43.25152@gmail.com?subject=Sponsorship%20Inquiry%20-%20FTC%20Team%20F3DN%20%2325152"
                  className="f3-btn f3-btn-line px-5 py-3 text-sm"
                >
                  {isVi ? 'Gửi Email trực tiếp' : 'Email Directly'}
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {benefits.map((b, i) => (
                <div
                  key={b.title}
                  className="rounded-2xl p-4 border space-y-1.5"
                  style={{ background: 'var(--bg-high)', borderColor: 'var(--line)' }}
                >
                  <span className="font-mono text-xs font-bold" style={{ color: 'var(--accent)' }}>
                    0{i + 1}
                  </span>
                  <h4 className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                    {b.title}
                  </h4>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                    {b.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
};

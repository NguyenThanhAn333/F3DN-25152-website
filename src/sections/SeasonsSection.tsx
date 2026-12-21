import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { achievementImage } from '../data/content';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';
import { ImageLightboxModal, type LightboxImage } from '../components/ImageLightboxModal';
import { MinimalIllust } from '../components/MinimalIllustrations';

interface SeasonAward {
  nameVi: string;
  nameEn: string;
  descVi: string;
  descEn: string;
  photo: string;
}

interface SeasonItem {
  id: string;
  year: string;
  name: string;
  taglineVi: string;
  taglineEn: string;
  topAwardVi: string;
  topAwardEn: string;
  coverPhoto: string;
  overviewVi: string;
  overviewEn: string;
  awards: SeasonAward[];
  activities: Array<{ name: string; descVi: string; descEn: string }>;
  stats: {
    meetingHours: string;
    teamsConnected: string;
    outreachCount: string;
  };
}

const SEASONS: SeasonItem[] = [
  {
    id: 'decode-2025-2026',
    year: '2025 – 2026',
    name: 'DECODE',
    taglineVi: 'Mùa giải bứt phá toàn diện về kỹ thuật, chiến thuật & lan tỏa cộng đồng',
    taglineEn: 'Breakthrough season in engineering excellence, strategy & STEM outreach',
    topAwardVi: '2nd Place – Inspire Award',
    topAwardEn: '2nd Place – Inspire Award',
    coverPhoto: 'f3dn-019.jpg',
    overviewVi:
      'Mùa giải DECODE 2025–2026 đánh dấu bước trưởng thành vượt bậc của F3DN #25152 cả trên sân đấu lẫn hoạt động cộng đồng. Đội hoàn thiện hệ sinh thái học liệu mở, tổ chức sân chơi Robotics FANROC, xây dựng sa bàn chiến thuật vật lý và kết nối sâu rộng cùng mạng lưới các đội FTC Đông Nam Á.',
    overviewEn:
      'The DECODE 2025–2026 season marked a major leap forward for F3DN #25152 on and off the field. The team expanded its open STEM resource ecosystem, hosted FANROC, built a physical strategy field board, and deepened collaboration across Southeast Asian FTC teams.',
    awards: [
      {
        nameVi: '2nd Place – Inspire Award (FIRST Tech Challenge Vietnam 2025–2026)',
        nameEn: '2nd Place – Inspire Award (FIRST Tech Challenge Vietnam 2025–2026)',
        descVi:
          'Giải thưởng danh giá ghi nhận đội tuyển xuất sắc toàn diện về kỹ thuật robot, sổ tay kỹ thuật Engineering Portfolio, tinh thần Gracious Professionalism và tác động lan tỏa STEM bền vững.',
        descEn:
          'Prestigious recognition honoring all-around excellence across robot design, Engineering Portfolio, Gracious Professionalism, and lasting STEM community impact.',
        photo: 'f3dn-019.jpg',
      },
      {
        nameVi: 'ENJOY AI 2025 Global Final — Đại diện Việt Nam vươn tầm quốc tế',
        nameEn: 'ENJOY AI 2025 Global Final — Representing Vietnam on the Global Stage',
        descVi:
          'Các thành viên F3DN #25152 tự hào giương cao lá cờ Việt Nam tại đấu trường Robotics quốc tế, tích lũy kinh nghiệm thi đấu và kết bạn với các đội tuyển toàn cầu.',
        descEn:
          'F3DN #25152 proudly carried the Vietnamese flag on the international robotics stage, sharpening competitive skills and connecting with global teams.',
        photo: 'f3dn-018.jpg',
      },
    ],
    activities: [
      {
        name: 'FTC News',
        descVi: 'Bản tin cập nhật luật thi đấu, chiến thuật & câu chuyện các đội FTC Việt Nam.',
        descEn: 'Regular bulletins covering game rules, strategies & Vietnamese FTC team stories.',
      },
      {
        name: 'SEA+',
        descVi: 'Mạng lưới giao lưu, scrimmage và chia sẻ kinh nghiệm cùng các đội FTC Đông Nam Á.',
        descEn: 'Southeast Asia+ alliance network for scrimmages and cross-border knowledge sharing.',
      },
      {
        name: 'FTC Dictionary',
        descVi: 'Từ điển thuật ngữ Robotics & FTC song ngữ giúp tân binh tiếp cận nhanh chóng.',
        descEn: 'Bilingual Robotics & FTC glossary helping rookie students ramp up quickly.',
      },
      {
        name: 'FTC Resource',
        descVi: 'Kho tài liệu mở về CAD Onshape, lập trình Java SDK và hướng dẫn kiểm định robot.',
        descEn: 'Open resource library for Onshape CAD, Java SDK programming, and robot inspection.',
      },
      {
        name: 'CAD 3D',
        descVi: 'Khóa đào tạo thiết kế cơ khí 3D cho học sinh và Trường Hy Vọng (Hope School).',
        descEn: 'Hands-on 3D mechanical CAD training workshops for students and Hope School.',
      },
      {
        name: 'Sa bàn chiến thuật vật lý',
        descVi: 'Mô hình sa bàn chiến thuật thu nhỏ hỗ trợ lập kế hoạch Autonomous & phối hợp liên minh.',
        descEn: 'Physical mini tactical field board for Autonomous planning and alliance coordination.',
      },
      {
        name: 'FANROC',
        descVi: 'Đại hội Robotics do F3DN đồng tổ chức & làm Mentor tại THPT FPT Đà Nẵng.',
        descEn: 'Signature Robotics competition co-organized and mentored by F3DN at FPT High School Da Nang.',
      },
    ],
    stats: {
      meetingHours: '420+ giờ',
      teamsConnected: '35+ đội FTC',
      outreachCount: '18+ sự kiện',
    },
  },
  {
    id: 'into-the-deep-2024-2025',
    year: '2024 – 2025',
    name: 'INTO THE DEEP',
    taglineVi: 'Khẳng định bản lĩnh kỹ thuật, tối ưu cơ cấu & kết nối liên minh toàn quốc',
    taglineEn: 'Engineering resilience, precision mechanisms & nationwide alliance spirit',
    topAwardVi: 'FTC Vietnam Qualifier · Alliance Contender',
    topAwardEn: 'FTC Vietnam Qualifier · Alliance Contender',
    coverPhoto: 'f3dn-011.jpg',
    overviewVi:
      'Trong mùa giải INTO THE DEEP 2024–2025, F3DN #25152 xây dựng quy trình thiết kế CAD – gia công – kiểm thử bài bản tại Pit Lab Beta Building, đồng thời mang Robotics đến STEM Day Quảng Ngãi và cộng đồng học sinh miền Trung.',
    overviewEn:
      'During INTO THE DEEP 2024–2025, F3DN #25152 established a disciplined CAD–build–test workflow at the Beta Building Pit Lab while bringing hands-on Robotics to Quang Ngai STEM Day and Central Vietnam students.',
    awards: [
      {
        nameVi: 'Dấu ấn thi đấu FIRST Tech Challenge Vietnam — INTO THE DEEP',
        nameEn: 'FIRST Tech Challenge Vietnam — INTO THE DEEP Competition Milestone',
        descVi:
          'Hoàn thiện robot hệ truyền động Mecanum kết hợp cơ cấu nâng chính xác, phối hợp ăn ý cùng các đội liên minh qua nhiều lượt đấu kịch tính.',
        descEn:
          'Fielded a refined Mecanum drivetrain with precision lift mechanisms, collaborating smoothly with alliance partners across intense matches.',
        photo: 'f3dn-011.jpg',
      },
      {
        nameVi: 'Chuỗi Workshop STEM Day Quảng Ngãi & Hope School',
        nameEn: 'Quang Ngai STEM Day & Hope School Outreach Series',
        descVi:
          'Lan tỏa niềm đam mê công nghệ cho hàng trăm học sinh phổ thông thông qua trải nghiệm điều khiển robot trực tiếp và đào tạo CAD 3D.',
        descEn:
          'Inspired hundreds of students through live robot driving demos and introductory 3D CAD workshops.',
        photo: 'f3dn-067.jpg',
      },
    ],
    activities: [
      {
        name: 'STEM Day Quảng Ngãi',
        descVi: 'Gian hàng trải nghiệm lái robot FTC thực tế cho học sinh khu vực miền Trung.',
        descEn: 'Interactive FTC robot driving booth for Central Vietnam high school students.',
      },
      {
        name: 'CAD 3D Hope School',
        descVi: 'Đồng hành hướng dẫn thiết kế 3D cơ bản cho các bạn học sinh Trường Hy Vọng.',
        descEn: 'Guided 3D design mentorship sessions for students at Hope School.',
      },
      {
        name: 'Pit Lab & Sa bàn tập luyện',
        descVi: 'Xây dựng không gian Pit & sân tập chuẩn FTC ngay tại Đà Nẵng.',
        descEn: 'Built a dedicated FTC-standard Pit and practice field in Da Nang.',
      },
    ],
    stats: {
      meetingHours: '310+ giờ',
      teamsConnected: '22+ đội FTC',
      outreachCount: '12+ sự kiện',
    },
  },
];

export const SeasonsSection: React.FC = () => {
  const { lang } = useAppStore();
  const isVi = lang === 'Vietnamese';
  const [selectedSeason, setSelectedSeason] = useState<SeasonItem | null>(null);
  const [lightbox, setLightbox] = useState<LightboxImage | null>(null);

  useEffect(() => {
    if (!selectedSeason) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !lightbox) {
        setSelectedSeason(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [selectedSeason, lightbox]);

  return (
    <section
      id="seasons"
      className="py-20 sm:py-28 border-t scroll-mt-20"
      style={{ borderColor: 'var(--line)' }}
    >
      <div className="f3-container max-w-6xl space-y-10">
        <Reveal className="f3-stage-pill text-center space-y-2.5 max-w-2xl mx-auto">
          <p className="f3-eyebrow">
            {isVi ? 'Hành trình & Giải thưởng theo mùa giải' : 'Season Journey & Awards'}
          </p>
          <h2 className="f3-display" style={{ fontSize: 'var(--text-3xl)' }}>
            {isVi ? 'Dấu ấn F3DN #25152 qua từng mùa giải' : 'F3DN #25152 Through the Seasons'}
          </h2>
          <p className="text-sm sm:text-base" style={{ color: 'var(--fg-muted)' }}>
            {isVi
              ? 'Bấm vào từng mùa giải để khám phá tổng quan, bảng giải thưởng, chuỗi hoạt động cộng đồng và thống kê chi tiết.'
              : 'Click any season card to explore the full season overview, awards, outreach programs, and statistics.'}
          </p>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {SEASONS.map((season, idx) => (
            <Reveal key={season.id} delay={idx * 0.08}>
              <button
                type="button"
                onClick={() => setSelectedSeason(season)}
                className="group w-full text-left rounded-3xl overflow-hidden border p-0 cursor-pointer transition-all duration-300 hover:-translate-y-1 flex flex-col"
                style={{
                  background: 'var(--bg-raised)',
                  borderColor: 'var(--line-strong)',
                  boxShadow: 'var(--shadow-2)',
                }}
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden" style={{ background: 'var(--bg-high)' }}>
                  <img
                    src={achievementImage(season.coverPhoto)}
                    alt={`${season.name} ${season.year}`}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(2,18,47,0.12) 0%, rgba(2,18,47,0.82) 100%)',
                    }}
                  />
                  <div className="absolute top-3.5 left-3.5 flex items-center gap-2">
                    <span
                      className="px-3 py-1 rounded-full font-mono text-[11px] font-bold tracking-wider text-white border"
                      style={{
                        background: 'rgba(10, 18, 36, 0.78)',
                        borderColor: 'rgba(255,255,255,0.22)',
                      }}
                    >
                      {season.year}
                    </span>
                  </div>
                  <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-2">
                    <div>
                      <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-blue-200">
                        FIRST Tech Challenge
                      </p>
                      <h3 className="f3-display text-3xl sm:text-4xl text-white leading-none mt-0.5">
                        {season.name}
                      </h3>
                    </div>
                    <span
                      className="px-3 py-1.5 rounded-full text-xs font-bold shrink-0"
                      style={{
                        background: 'linear-gradient(135deg, #f59e0b 0%, #fbbf24 100%)',
                        color: '#1e1b08',
                        boxShadow: '0 4px 14px rgba(245, 158, 11, 0.38)',
                      }}
                    >
                      <MinimalIllust name="trophy" size={13} /> {isVi ? season.topAwardVi : season.topAwardEn}
                    </span>
                  </div>
                </div>

                <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                    {isVi ? season.taglineVi : season.taglineEn}
                  </p>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t" style={{ borderColor: 'var(--line)' }}>
                    <div>
                      <p className="font-mono text-sm font-bold" style={{ color: 'var(--fg)' }}>
                        {season.stats.meetingHours}
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                        {isVi ? 'Giờ họp & Lab' : 'Lab Hours'}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-sm font-bold" style={{ color: 'var(--fg)' }}>
                        {season.stats.teamsConnected}
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                        {isVi ? 'Đội kết nối' : 'Teams'}
                      </p>
                    </div>
                    <div>
                      <p className="font-mono text-sm font-bold" style={{ color: 'var(--fg)' }}>
                        {season.stats.outreachCount}
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--fg-faint)' }}>
                        {isVi ? 'Hoạt động' : 'Outreach'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                    <span>{isVi ? 'Xem chi tiết mùa giải' : 'Inspect season details'}</span>
                    <span className="transition-transform group-hover:translate-x-1">→</span>
                  </div>
                </div>
              </button>
            </Reveal>
          ))}
        </div>
      </div>

      {/* Season Detail Modal */}
      <AnimatePresence>
        {selectedSeason && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedSeason.name} ${selectedSeason.year}`}
            data-lenis-prevent
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedSeason(null)}
            className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
            style={{
              background: 'rgba(2, 12, 30, 0.82)',
              backdropFilter: 'blur(14px)',
              WebkitBackdropFilter: 'blur(14px)',
            }}
          >
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl border p-5 sm:p-8 space-y-7"
              style={{
                background: 'var(--bg-raised)',
                borderColor: 'var(--line-strong)',
                boxShadow: 'var(--shadow-3)',
              }}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-4 pb-4 border-b" style={{ borderColor: 'var(--line)' }}>
                <div className="space-y-1">
                  <p className="font-mono text-xs uppercase tracking-[0.18em]" style={{ color: 'var(--accent)' }}>
                    FTC SEASON · {selectedSeason.year}
                  </p>
                  <h3 className="f3-display text-3xl sm:text-4xl" style={{ color: 'var(--fg)' }}>
                    {selectedSeason.name}
                  </h3>
                  <p className="text-sm font-semibold text-amber-400">
                    <MinimalIllust name="trophy" size={14} /> {isVi ? selectedSeason.topAwardVi : selectedSeason.topAwardEn}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSeason(null)}
                  className="f3-btn f3-btn-line text-xs py-1.5 px-3.5 shrink-0"
                >
                  {isVi ? 'Đóng' : 'Close'} · ESC
                </button>
              </div>

              {/* Season Statistics */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  {
                    val: selectedSeason.stats.meetingHours,
                    label: isVi ? 'Giờ họp & chế tạo' : 'Meeting & Build Hours',
                  },
                  {
                    val: selectedSeason.stats.teamsConnected,
                    label: isVi ? 'Đội FTC kết nối' : 'Teams Connected',
                  },
                  {
                    val: selectedSeason.stats.outreachCount,
                    label: isVi ? 'Hoạt động Outreach' : 'Outreach Events',
                  },
                ].map((st) => (
                  <div
                    key={st.label}
                    className="rounded-2xl p-4 border text-center"
                    style={{ background: 'var(--bg-high)', borderColor: 'var(--line)' }}
                  >
                    <p className="f3-display text-2xl sm:text-3xl" style={{ color: 'var(--fg)' }}>
                      {st.val}
                    </p>
                    <p className="text-xs mt-1" style={{ color: 'var(--fg-muted)' }}>
                      {st.label}
                    </p>
                  </div>
                ))}
              </div>

              {/* Season Overview */}
              <div className="space-y-2">
                <h4 className="font-mono text-xs uppercase tracking-[0.16em]" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? '01 · Tổng quan mùa giải' : '01 · Season Overview'}
                </h4>
                <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--fg)' }}>
                  {isVi ? selectedSeason.overviewVi : selectedSeason.overviewEn}
                </p>
              </div>

              {/* Achievements */}
              <div className="space-y-3">
                <h4 className="font-mono text-xs uppercase tracking-[0.16em]" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? '02 · Giải thưởng & Cột mốc' : '02 · Awards & Milestones'}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {selectedSeason.awards.map((award) => (
                    <div
                      key={award.nameEn}
                      className="rounded-2xl overflow-hidden border flex flex-col"
                      style={{ background: 'var(--bg-high)', borderColor: 'var(--line)' }}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({
                            src: achievementImage(award.photo),
                            alt: isVi ? award.nameVi : award.nameEn,
                            caption: isVi ? award.nameVi : award.nameEn,
                            subtitle: isVi ? award.descVi : award.descEn,
                          })
                        }
                        className="relative aspect-[16/10] w-full overflow-hidden p-0 border-0 cursor-zoom-in bg-transparent"
                      >
                        <img
                          src={achievementImage(award.photo)}
                          alt={isVi ? award.nameVi : award.nameEn}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover transition-transform duration-300 hover:scale-105"
                        />
                      </button>
                      <div className="p-4 space-y-1.5">
                        <p className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                          {isVi ? award.nameVi : award.nameEn}
                        </p>
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                          {isVi ? award.descVi : award.descEn}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Activities & Outreach */}
              <div className="space-y-3">
                <h4 className="font-mono text-xs uppercase tracking-[0.16em]" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? '03 · Hoạt động & Dự án cộng đồng (Outreach)' : '03 · Activities & Outreach'}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {selectedSeason.activities.map((act) => (
                    <div
                      key={act.name}
                      className="rounded-2xl p-4 border space-y-1"
                      style={{ background: 'var(--bg-high)', borderColor: 'var(--line)' }}
                    >
                      <p className="text-sm font-bold" style={{ color: 'var(--fg)' }}>
                        {act.name}
                      </p>
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-muted)' }}>
                        {isVi ? act.descVi : act.descEn}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ImageLightboxModal image={lightbox} onClose={() => setLightbox(null)} isVi={isVi} />
    </section>
  );
};

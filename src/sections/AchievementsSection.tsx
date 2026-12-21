import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { achievementImage } from '../data/content';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';
import { ImageLightboxModal, type LightboxImage } from '../components/ImageLightboxModal';
import { MinimalIllust } from '../components/MinimalIllustrations';

type AchievementViewMode = 'picker' | 'picked' | 'list' | 'workspace';
type GalleryLayoutMode = 'bento' | 'grid';

interface PickedItem {
  categoryId: string;
  imageIndex: number;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export const AchievementsSection: React.FC = () => {
  const { content, lang } = useAppStore();
  const data = content.achievements;
  const isEn = lang === 'English';

  const [view, setView] = useState<AchievementViewMode>('picker');
  const [picked, setPicked] = useState<PickedItem | null>(null);
  const [activeCategoryId, setActiveCategoryId] = useState<string>(data.categories[0]?.id ?? '');
  const [detailIndex, setDetailIndex] = useState<number | null>(null);
  const [layoutMode, setLayoutMode] = useState<GalleryLayoutMode>('bento');
  const [lightboxImage, setLightboxImage] = useState<LightboxImage | null>(null);

  const flatEntries = useMemo(() => {
    const items: Array<{ categoryId: string; imageIndex: number; file: string; description: string }> = [];
    data.categories.forEach((cat) => {
      cat.images.forEach((img, idx) => {
        items.push({ categoryId: cat.id, imageIndex: idx, file: img.file, description: img.description });
      });
    });
    return items;
  }, [data.categories]);

  const totalPhotos = flatEntries.length;

  const row1 = useMemo(() => flatEntries.filter((_, i) => i % 3 === 0), [flatEntries]);
  const row2 = useMemo(() => flatEntries.filter((_, i) => i % 3 === 1), [flatEntries]);
  const row3 = useMemo(() => flatEntries.filter((_, i) => i % 3 === 2), [flatEntries]);

  const activeCategory = useMemo(
    () => data.categories.find((c) => c.id === activeCategoryId) ?? data.categories[0],
    [data.categories, activeCategoryId]
  );

  const activeCategoryIndex = useMemo(
    () => Math.max(0, data.categories.findIndex((c) => c.id === activeCategory?.id)),
    [data.categories, activeCategory]
  );

  const pickedCategory = useMemo(
    () => (picked ? data.categories.find((c) => c.id === picked.categoryId) ?? null : null),
    [data.categories, picked]
  );

  const pickedImage = pickedCategory && picked ? pickedCategory.images[picked.imageIndex] : null;

  // Lock background page scroll while full-screen archive overlay is open
  useEffect(() => {
    const isOverlay = view === 'workspace' || view === 'list';
    if (!isOverlay) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [view]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (detailIndex !== null) {
          setDetailIndex(null);
        } else if (view !== 'picker') {
          setView('picker');
        }
      } else if (view === 'workspace' && detailIndex !== null && activeCategory) {
        if (e.key === 'ArrowRight') {
          setDetailIndex((prev) => ((prev ?? 0) + 1) % activeCategory.images.length);
        } else if (e.key === 'ArrowLeft') {
          setDetailIndex((prev) => ((prev ?? 0) - 1 + activeCategory.images.length) % activeCategory.images.length);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCategory, detailIndex, view]);

  const openCategory = (catId: string, imgIdx: number | null = null) => {
    setActiveCategoryId(catId);
    setDetailIndex(imgIdx);
    setView('workspace');
  };

  return (
    <section
      id="achievements"
      className="py-20 sm:py-28 border-t overflow-hidden"
      style={{ borderColor: 'var(--line)' }}
    >
      <div className="f3-container mb-10 space-y-8">
        <Reveal className="f3-stage-pill text-center space-y-3 max-w-2xl mx-auto">
          <p className="f3-eyebrow">{content.nav.achievements}</p>
          <h2 className="f3-display" style={{ fontSize: 'var(--text-3xl)' }}>
            {data.heading}
          </h2>
          <p className="text-base" style={{ color: 'var(--fg-muted)' }}>
            {data.subheadingPrefix}
            <button
              type="button"
              onClick={() => setView('list')}
              className="border-0 bg-transparent p-0 font-semibold underline underline-offset-4 cursor-pointer"
              style={{ color: 'var(--fg)' }}
            >
              {data.subheadingLink}
            </button>
          </p>
        </Reveal>

        {/* Real Team Awards & Stats Summary Strip */}
        <Reveal delay={0.05} className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 max-w-5xl mx-auto">
          {[
            {
              icon: 'trophy' as const,
              badge: 'DECODE 2025–2026',
              value: '2nd Place – Inspire Award',
              sub: isEn ? 'FTC Vietnam Championship' : 'Giải thưởng danh giá FTC Việt Nam',
            },
            {
              icon: 'globe' as const,
              badge: 'INTERNATIONAL',
              value: 'ENJOY AI 2025 Final',
              sub: isEn ? 'Global Robotics Stage' : 'Đấu trường Robotics Quốc tế',
            },
            {
              icon: 'handshake' as const,
              badge: 'OUTREACH',
              value: '35+ FTC Teams · 18+ Events',
              sub: isEn ? 'FANROC, SEA+, Hope School CAD' : 'FANROC, SEA+, CAD Hope School',
            },
            {
              icon: 'camera' as const,
              badge: 'ARCHIVE VAULT',
              value: `${totalPhotos} ${isEn ? 'Photos' : 'Bức ảnh'}`,
              sub: isEn ? `${data.categories.length} curated collections` : `${data.categories.length} danh mục lưu trữ`,
              onClick: () => setView('list'),
            },
          ].map((stat) => (
            <div
              key={stat.badge}
              onClick={stat.onClick}
              role={stat.onClick ? 'button' : undefined}
              tabIndex={stat.onClick ? 0 : undefined}
              onKeyDown={(e) => {
                if (stat.onClick && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  stat.onClick();
                }
              }}
              className={`rounded-2xl p-4 border space-y-1 transition ${
                stat.onClick ? 'cursor-pointer hover:-translate-y-0.5' : ''
              }`}
              style={{
                background: 'var(--bg-raised)',
                borderColor: 'var(--line-strong)',
                boxShadow: 'var(--shadow-1)',
              }}
            >
              <p className="font-mono text-[10px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                <MinimalIllust name={stat.icon} size={13} />
                <span>{stat.badge}</span>
              </p>
              <p className="text-sm sm:text-base font-bold leading-snug" style={{ color: 'var(--fg)' }}>
                {stat.value}
              </p>
              <p className="text-[11px]" style={{ color: 'var(--fg-muted)' }}>
                {stat.sub}
              </p>
            </div>
          ))}
        </Reveal>
      </div>

      {/* View 1: Triple-row Diagonal Tilted Infinite Marquee Picker */}
      {view === 'picker' && (
        <div className="f3-marquee-viewport">
          <div className="f3-marquee-stage">
            {[
              { items: row1, dir: 'left' as const, secPerCard: 6.2 },
              { items: row2, dir: 'right' as const, secPerCard: 7.0 },
              { items: row3, dir: 'left' as const, secPerCard: 7.6 },
            ].map((row, rowIdx) => {
              const base = row.items.length < 5 ? [...row.items, ...row.items] : row.items;
              const loopItems = [...base, ...base];
              const duration = `${Math.max(48, Math.round(base.length * row.secPerCard))}s`;
              return (
                <div key={rowIdx} className="f3-marquee-row overflow-hidden py-1.5">
                  <div
                    className={`flex items-center gap-4 w-max hover:[animation-play-state:paused] ${
                      row.dir === 'left' ? 'f3-marquee-track-left' : 'f3-marquee-track-right'
                    }`}
                    style={{ animationDuration: duration }}
                  >
                    {loopItems.map((entry, idx) => (
                      <button
                        key={`${rowIdx}-${idx}-${entry.file}`}
                        type="button"
                        onClick={() => {
                          setPicked({ categoryId: entry.categoryId, imageIndex: entry.imageIndex });
                          setView('picked');
                        }}
                        className="group relative w-[210px] sm:w-[268px] aspect-[16/10] rounded-2xl overflow-hidden border p-0 cursor-pointer shrink-0 transition-transform duration-300 hover:scale-[1.04]"
                        style={{
                          borderColor: 'var(--line-strong)',
                          background: 'var(--bg-high)',
                          boxShadow: 'var(--shadow-2)',
                        }}
                      >
                        <img
                          src={achievementImage(entry.file)}
                          alt={entry.description}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* View 2: Picked random photo spotlight */}
      {view === 'picked' && pickedCategory && pickedImage && (
        <div className="f3-container">
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="f3-surface rounded-[28px] p-5 sm:p-8 max-w-3xl mx-auto space-y-6"
            style={{ boxShadow: 'var(--shadow-3)' }}
          >
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <span
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full font-mono text-[11px] uppercase tracking-[0.14em] border"
                style={{
                  background: 'var(--accent-soft)',
                  borderColor: 'var(--line-strong)',
                  color: 'var(--fg)',
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--accent)' }} />
                {pickedCategory.name} · #{pad2((picked?.imageIndex ?? 0) + 1)}
              </span>
              <button
                type="button"
                onClick={() => setView('picker')}
                className="f3-btn f3-btn-line text-xs py-1.5 px-3.5"
              >
                ← {isEn ? 'Back' : 'Quay về'}
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                setLightboxImage({
                  src: achievementImage(pickedImage.file),
                  alt: pickedImage.description,
                  caption: pickedImage.description,
                  subtitle: pickedCategory.name,
                })
              }
              className="group relative block aspect-[16/10] w-full rounded-2xl overflow-hidden border p-0 bg-transparent cursor-zoom-in"
              style={{ borderColor: 'var(--line-strong)', background: 'var(--bg-high)', boxShadow: 'var(--shadow-2)' }}
            >
              <img
                src={achievementImage(pickedImage.file)}
                alt={pickedImage.description}
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <span
                className="absolute bottom-3 right-3 px-3 py-1 rounded-full text-xs font-semibold border"
                style={{
                  background: 'rgba(2, 18, 47, 0.78)',
                  borderColor: 'rgba(255,255,255,0.22)',
                  color: '#f0ecdd',
                }}
              >
                <MinimalIllust name="search" size={13} /> {isEn ? 'Zoom' : 'Xem ảnh lớn'}
              </span>
            </button>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
              <div className="space-y-1 text-left">
                <p className="text-lg sm:text-xl font-bold" style={{ color: 'var(--fg)' }}>
                  {pickedImage.description}
                </p>
                <p className="text-sm" style={{ color: 'var(--fg-muted)' }}>
                  {data.pickedFromPrefix}
                  <strong style={{ color: 'var(--fg)' }}>{pickedCategory.name}</strong>
                  {data.pickedFromSuffix}
                </p>
              </div>

              <button
                type="button"
                onClick={() => openCategory(pickedCategory.id, null)}
                className="f3-btn f3-btn-primary shrink-0"
              >
                {isEn ? `Explore ${pickedCategory.name}` : `Mở ${pickedCategory.name}`} ↗
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {/* View 3: Full-screen Curated Category Exhibition Directory */}
      <AnimatePresence>
        {view === 'list' && (
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-[90] overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            style={{
              background: 'var(--bg)',
              backgroundImage: 'var(--mesh-bg)',
            }}
          >
            <div className="max-w-4xl mx-auto px-5 sm:px-8 py-10 sm:py-14 space-y-8">
              {/* Directory Header */}
              <div
                className="flex items-end justify-between gap-4 pb-6 border-b"
                style={{ borderColor: 'var(--line)' }}
              >
                <div className="space-y-2">
                  <p className="f3-eyebrow">
                    F3DN #25152 · {isEn ? 'ARCHIVE DIRECTORY' : 'DANH MỤC LƯU TRỮ'}
                  </p>
                  <h3 className="f3-display" style={{ fontSize: 'var(--text-3xl)', color: 'var(--fg)' }}>
                    {content.nav.achievements}
                  </h3>
                  <p className="text-sm font-mono" style={{ color: 'var(--fg-faint)' }}>
                    {data.categories.length} {isEn ? 'collections' : 'danh mục'} · {totalPhotos}{' '}
                    {isEn ? 'photos' : 'bức ảnh'}
                  </p>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setView('picker')}
                    className="f3-btn f3-btn-line text-xs"
                  >
                    {content.ui.close}
                    <span className="font-mono text-[10px] opacity-65 ml-1">ESC</span>
                  </button>
                </div>
              </div>

              {/* Exhibition Rows */}
              <div className="divide-y" style={{ borderColor: 'var(--line)' }}>
                {data.categories.map((cat, idx) => (
                  <motion.button
                    key={cat.id}
                    type="button"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.045, duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                    onClick={() => openCategory(cat.id, null)}
                    className="group w-full py-5 sm:py-6 px-3 sm:px-4 -mx-3 sm:-mx-4 rounded-2xl border-0 bg-transparent flex items-center justify-between gap-4 cursor-pointer text-left transition-colors duration-200 hover:bg-[var(--accent-soft)]"
                    style={{ borderColor: 'var(--line)' }}
                  >
                    <div className="flex items-baseline gap-4 sm:gap-6 min-w-0">
                      <span
                        className="font-mono text-xs sm:text-sm shrink-0 transition-colors group-hover:text-[var(--fg)]"
                        style={{ color: 'var(--fg-faint)' }}
                      >
                        {pad2(idx + 1)}
                      </span>
                      <div className="min-w-0">
                        <span
                          className="f3-display block text-xl sm:text-2xl lg:text-3xl leading-snug transition-transform duration-300 group-hover:translate-x-1.5"
                          style={{ color: 'var(--fg)' }}
                        >
                          {cat.name}
                        </span>
                        <span
                          className="font-mono text-xs mt-1 inline-block"
                          style={{ color: 'var(--fg-faint)' }}
                        >
                          {cat.images.length} {isEn ? 'items' : 'ảnh'}
                        </span>
                      </div>
                    </div>

                    {/* Stacked mini-preview fan */}
                    <div className="flex items-center gap-4 shrink-0">
                      <div className="hidden sm:flex items-center -space-x-5 pr-2">
                        {cat.images.slice(0, 3).map((preview, pIdx) => (
                          <div
                            key={`${cat.id}-prev-${pIdx}`}
                            className="w-16 h-11 rounded-lg overflow-hidden border shadow-md transition-transform duration-300 group-hover:translate-x-0"
                            style={{
                              borderColor: 'var(--line-strong)',
                              background: 'var(--bg-high)',
                              transform: `rotate(${(pIdx - 1) * 5}deg)`,
                              zIndex: 3 - pIdx,
                            }}
                          >
                            <img
                              src={achievementImage(preview.file)}
                              alt=""
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                      <span
                        className="w-10 h-10 rounded-full border flex items-center justify-center text-base transition-all duration-200 group-hover:scale-110 group-hover:bg-[var(--fg)] group-hover:text-[var(--fg-inverse)]"
                        style={{ borderColor: 'var(--line-strong)', color: 'var(--fg)' }}
                      >
                        ↗
                      </span>
                    </div>
                  </motion.button>
                ))}
              </div>

              {/* Footer quick return */}
              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() => setView('picker')}
                  className="f3-btn f3-btn-primary"
                >
                  ← {isEn ? 'Back' : 'Quay về'}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* View 4 & 5: Museum-Grade Editorial Archive Studio + Lightbox */}
      <AnimatePresence>
        {view === 'workspace' && activeCategory && (
          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
            className="fixed inset-0 z-[90] grid grid-cols-1 md:grid-cols-[276px_1fr] grid-rows-[auto_1fr] md:grid-rows-1 overflow-hidden"
            style={{
              background: 'var(--bg)',
              backgroundImage: 'var(--mesh-bg)',
            }}
          >
            {/* Ambient radial glow layer */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 right-1/4 w-[520px] h-[520px] rounded-full opacity-25 blur-3xl"
              style={{
                background: 'radial-gradient(circle, var(--accent) 0%, transparent 70%)',
              }}
            />

            {/* Editorial Archive Sidebar */}
            <aside
              data-lenis-prevent
              className="relative z-10 border-b md:border-b-0 md:border-r flex flex-col justify-between min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              style={{
                borderColor: 'var(--line)',
                background: 'var(--bg-glass)',
                backdropFilter: 'blur(20px)',
              }}
            >
              <div className="p-4 sm:p-5 space-y-5">
                {/* Brand Archive Header */}
                <div className="hidden md:flex items-center justify-between pb-4 border-b" style={{ borderColor: 'var(--line)' }}>
                  <div>
                    <p className="f3-eyebrow text-[10px]">F3DN · #25152</p>
                    <h4 className="f3-display text-2xl mt-0.5" style={{ color: 'var(--fg)' }}>
                      {isEn ? 'Archive Vault' : 'Kho lưu trữ'}
                    </h4>
                  </div>
                  <span
                    className="px-2.5 py-1 rounded-full font-mono text-[11px] border"
                    style={{
                      background: 'var(--accent-soft)',
                      borderColor: 'var(--line-strong)',
                      color: 'var(--fg)',
                    }}
                  >
                    {totalPhotos}
                  </span>
                </div>

                {/* Category Navigation */}
                <nav
                  aria-label={content.nav.achievements}
                  className="flex md:flex-col gap-1.5 overflow-x-auto md:overflow-x-visible pb-1 md:pb-0"
                >
                  {data.categories.map((cat, idx) => {
                    const active = cat.id === activeCategory.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setActiveCategoryId(cat.id);
                          setDetailIndex(null);
                        }}
                        className="group relative flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-semibold text-left border cursor-pointer transition-all duration-200 shrink-0"
                        style={{
                          background: active ? 'transparent' : 'transparent',
                          color: active ? 'var(--fg)' : 'var(--fg-muted)',
                          borderColor: active ? 'var(--line-strong)' : 'transparent',
                        }}
                      >
                        {active && (
                          <motion.span
                            layoutId="ach-active-cat"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-2xl -z-10"
                            style={{
                              background:
                                'linear-gradient(135deg, var(--accent-soft) 0%, rgba(139,163,197,0.08) 100%)',
                              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12), var(--shadow-1)',
                            }}
                          />
                        )}

                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="font-mono text-[11px] tabular-nums"
                            style={{ color: active ? 'var(--accent)' : 'var(--fg-faint)' }}
                          >
                            {pad2(idx + 1)}
                          </span>
                          <span className="truncate">{cat.name}</span>
                        </span>

                        <span
                          className="font-mono text-[11px] px-2 py-0.5 rounded-full tabular-nums transition-colors"
                          style={{
                            background: active ? 'var(--accent-fill)' : 'var(--bg-high)',
                            color: active ? 'var(--on-accent)' : 'var(--fg-faint)',
                          }}
                        >
                          {cat.images.length}
                        </span>
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Sidebar Footer Actions */}
              <div
                className="hidden md:flex flex-col gap-2.5 p-5 border-t"
                style={{ borderColor: 'var(--line)' }}
              >
                <button
                  type="button"
                  onClick={() => setView('picker')}
                  className="w-full px-4 py-2.5 rounded-2xl text-sm font-semibold flex items-center justify-between border cursor-pointer transition-all duration-200 hover:-translate-y-0.5"
                  style={{
                    background: 'var(--bg-high)',
                    color: 'var(--fg)',
                    borderColor: 'var(--line-strong)',
                    boxShadow: 'var(--shadow-1)',
                  }}
                >
                  <span>← {isEn ? 'Back' : 'Quay về'}</span>
                </button>
                <p className="font-mono text-[11px] px-1 flex items-center justify-between" style={{ color: 'var(--fg-faint)' }}>
                  <span>{isEn ? 'Shortcuts' : 'Phím tắt'}</span>
                  <span>← → · ESC</span>
                </p>
              </div>
            </aside>

            {/* Main Showcase Canvas */}
            <div
              data-lenis-prevent
              className="relative z-10 min-h-0 h-full overflow-y-auto overscroll-contain px-5 sm:px-8 lg:px-10 py-6 sm:py-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <AnimatePresence mode="wait">
                {detailIndex === null ? (
                  <motion.div
                    key={`grid-${activeCategory.id}-${layoutMode}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    className="max-w-6xl mx-auto space-y-6 pb-8"
                  >
                    {/* Editorial Top Header */}
                    <div
                      className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b"
                      style={{ borderColor: 'var(--line)' }}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: 'var(--fg-faint)' }}>
                          <span>{content.nav.achievements}</span>
                          <span>/</span>
                          <span style={{ color: 'var(--accent)' }}>{pad2(activeCategoryIndex + 1)}</span>
                        </div>
                        <div className="flex items-baseline gap-3.5 flex-wrap">
                          <h3
                            className="f3-display"
                            style={{ fontSize: 'clamp(2rem, 1.5rem + 2vw, 3rem)', color: 'var(--fg)' }}
                          >
                            {activeCategory.name}
                          </h3>
                          <span
                            className="px-3 py-1 rounded-full font-mono text-xs border"
                            style={{
                              background: 'var(--accent-soft)',
                              borderColor: 'var(--line)',
                              color: 'var(--fg-muted)',
                            }}
                          >
                            {activeCategory.images.length} {isEn ? 'photos' : 'bức ảnh'}
                          </span>
                        </div>
                      </div>

                      {/* Toolbar: Layout Switcher + All Categories + Close */}
                      <div className="flex items-center gap-2.5 flex-wrap">
                        {/* Segmented Layout Switcher */}
                        <div
                          className="inline-flex items-center p-1 rounded-full border"
                          style={{ background: 'var(--bg-raised)', borderColor: 'var(--line)' }}
                        >
                          {(
                            [
                              { id: 'bento', label: 'Bento' },
                              { id: 'grid', label: isEn ? 'Grid' : 'Lưới' },
                            ] as const
                          ).map((mode) => {
                            const selected = layoutMode === mode.id;
                            return (
                              <button
                                key={mode.id}
                                type="button"
                                onClick={() => setLayoutMode(mode.id)}
                                className="px-3 py-1 rounded-full text-xs font-semibold border-0 cursor-pointer transition-all"
                                style={{
                                  background: selected ? 'var(--accent-fill)' : 'transparent',
                                  color: selected ? 'var(--on-accent)' : 'var(--fg-muted)',
                                }}
                              >
                                {mode.label}
                              </button>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => setView('list')}
                          className="f3-btn f3-btn-line text-xs py-2 px-4"
                        >
                          {content.ui.backToList}
                        </button>

                        <button
                          type="button"
                          onClick={() => setView('picker')}
                          aria-label={content.ui.close}
                          title={content.ui.close}
                          className="w-9 h-9 rounded-full border flex items-center justify-center text-sm cursor-pointer transition-transform hover:scale-105"
                          style={{
                            background: 'var(--bg-raised)',
                            borderColor: 'var(--line-strong)',
                            color: 'var(--fg)',
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {/* Curated Bento or Uniform Editorial Photo Grid */}
                    <div
                      className={
                        layoutMode === 'bento'
                          ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 auto-rows-[210px] sm:auto-rows-[230px]'
                          : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5'
                      }
                    >
                      {activeCategory.images.map((img, idx) => {
                        const isHero = layoutMode === 'bento' && idx === 0 && activeCategory.images.length >= 4;
                        const isWide =
                          layoutMode === 'bento' && idx === 3 && activeCategory.images.length >= 6;

                        return (
                          <motion.button
                            key={`${activeCategory.id}-${idx}-${img.file}`}
                            type="button"
                            initial={{ opacity: 0, y: 16, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{
                              delay: Math.min(idx * 0.04, 0.28),
                              duration: 0.36,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            onClick={() => setDetailIndex(idx)}
                            className={`group relative rounded-[22px] overflow-hidden border p-0 cursor-pointer text-left transition-all duration-300 hover:-translate-y-1 ${
                              layoutMode === 'grid' ? 'aspect-[16/10]' : 'h-full'
                            } ${isHero ? 'sm:col-span-2 sm:row-span-2' : ''} ${
                              isWide ? 'lg:col-span-2' : ''
                            }`}
                            style={{
                              borderColor: 'var(--line-strong)',
                              background: 'var(--bg-high)',
                              boxShadow: 'var(--shadow-2)',
                            }}
                          >
                            <img
                              src={achievementImage(img.file)}
                              alt={img.description}
                              loading="lazy"
                              className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.06]"
                            />

                            {/* Subtle top sheen & bottom editorial gradient scrim */}
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 transition-opacity duration-300"
                              style={{
                                background:
                                  'linear-gradient(180deg, rgba(2,18,47,0.22) 0%, rgba(2,18,47,0.02) 42%, rgba(2,18,47,0.78) 100%)',
                              }}
                            />

                            {/* Top floating metadata badges */}
                            <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                              <span
                                className="px-2.5 py-1 rounded-full font-mono text-[11px] font-medium backdrop-blur-md border"
                                style={{
                                  background: 'rgba(2, 18, 47, 0.54)',
                                  borderColor: 'rgba(240, 236, 221, 0.24)',
                                  color: '#f0ecdd',
                                }}
                              >
                                #{pad2(idx + 1)}
                              </span>

                              {isHero ? (
                                <span
                                  className="px-2.5 py-1 rounded-full font-mono text-[10px] uppercase tracking-[0.14em] backdrop-blur-md border"
                                  style={{
                                    background: 'rgba(240, 236, 221, 0.18)',
                                    borderColor: 'rgba(240, 236, 221, 0.36)',
                                    color: '#f0ecdd',
                                  }}
                                >
                                  ✦ {isEn ? 'Featured' : 'Nổi bật'}
                                </span>
                              ) : (
                                <span
                                  className="w-8 h-8 rounded-full flex items-center justify-center text-xs backdrop-blur-md border opacity-0 translate-y-1 transition-all duration-200 group-hover:opacity-100 group-hover:translate-y-0"
                                  style={{
                                    background: 'rgba(240, 236, 221, 0.2)',
                                    borderColor: 'rgba(240, 236, 221, 0.36)',
                                    color: '#f0ecdd',
                                  }}
                                >
                                  ↗
                                </span>
                              )}
                            </div>

                            {/* Bottom Editorial Caption Overlay */}
                            <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex items-end justify-between gap-3">
                              <div className="min-w-0 space-y-0.5">
                                <p
                                  className="font-mono text-[10px] uppercase tracking-[0.14em] opacity-80"
                                  style={{ color: '#c2cfe2' }}
                                >
                                  {activeCategory.name}
                                </p>
                                <p
                                  className={`font-semibold truncate ${
                                    isHero ? 'text-lg sm:text-2xl f3-display' : 'text-sm sm:text-base'
                                  }`}
                                  style={{ color: '#f0ecdd' }}
                                >
                                  {img.description}
                                </p>
                              </div>

                              <span
                                className="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium backdrop-blur-md border opacity-0 translate-y-1.5 transition-all duration-200 group-hover:opacity-100 group-hover:translate-y-0"
                                style={{
                                  background: 'rgba(2, 18, 47, 0.62)',
                                  borderColor: 'rgba(240, 236, 221, 0.28)',
                                  color: '#f0ecdd',
                                }}
                              >
                                {isEn ? 'Inspect' : 'Xem'} ↗
                              </span>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>

                    {/* Mobile quick return button */}
                    <div className="flex md:hidden justify-center pt-2">
                      <button
                        type="button"
                        onClick={() => setView('picker')}
                        className="f3-btn f3-btn-line text-xs"
                      >
                        ← {data.randomSelectionLabel}
                      </button>
                    </div>
                  </motion.div>
                ) : (
                  /* View 5: Cinematic Spotlight Lightbox with Filmstrip */
                  <motion.div
                    key={`detail-${activeCategory.id}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.24 }}
                    className="max-w-4xl mx-auto flex flex-col justify-between min-h-full gap-5 pb-4"
                  >
                    {/* Lightbox Top Bar */}
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setDetailIndex(null)}
                        className="f3-btn f3-btn-line text-xs py-2 px-4"
                      >
                        ← {activeCategory.name}
                      </button>

                      <div className="flex items-center gap-2.5">
                        <span
                          className="px-3 py-1 rounded-full font-mono text-xs border tabular-nums"
                          style={{
                            background: 'var(--accent-soft)',
                            borderColor: 'var(--line-strong)',
                            color: 'var(--fg)',
                          }}
                        >
                          {pad2(detailIndex + 1)} / {pad2(activeCategory.images.length)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setView('picker')}
                          aria-label={content.ui.close}
                          className="w-9 h-9 rounded-full border flex items-center justify-center text-sm cursor-pointer"
                          style={{
                            background: 'var(--bg-raised)',
                            borderColor: 'var(--line-strong)',
                            color: 'var(--fg)',
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {/* Spotlight Stage */}
                    <div className="relative flex items-center justify-center my-auto">
                      {/* Prev Floating Button */}
                      <button
                        type="button"
                        aria-label={data.prevImageLabel}
                        onClick={() =>
                          setDetailIndex(
                            (detailIndex - 1 + activeCategory.images.length) % activeCategory.images.length
                          )
                        }
                        className="hidden sm:flex absolute left-3 z-20 w-11 h-11 rounded-full border items-center justify-center text-lg cursor-pointer backdrop-blur-md transition-transform hover:scale-110"
                        style={{
                          background: 'rgba(2, 18, 47, 0.62)',
                          borderColor: 'rgba(240, 236, 221, 0.32)',
                          color: '#f0ecdd',
                        }}
                      >
                        ←
                      </button>

                      <AnimatePresence mode="wait">
                        <motion.div
                          key={`${activeCategory.id}-img-${detailIndex}`}
                          initial={{ opacity: 0, scale: 0.97 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 1.02 }}
                          transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                          className="w-full aspect-[16/10] rounded-[26px] overflow-hidden border"
                          style={{
                            borderColor: 'var(--line-strong)',
                            background: 'var(--bg-high)',
                            boxShadow: 'var(--shadow-3)',
                          }}
                        >
                          <img
                            src={achievementImage(activeCategory.images[detailIndex].file)}
                            alt={activeCategory.images[detailIndex].description}
                            className="w-full h-full object-cover"
                          />
                        </motion.div>
                      </AnimatePresence>

                      {/* Next Floating Button */}
                      <button
                        type="button"
                        aria-label={data.nextImageLabel}
                        onClick={() =>
                          setDetailIndex((detailIndex + 1) % activeCategory.images.length)
                        }
                        className="hidden sm:flex absolute right-3 z-20 w-11 h-11 rounded-full border items-center justify-center text-lg cursor-pointer backdrop-blur-md transition-transform hover:scale-110"
                        style={{
                          background: 'rgba(2, 18, 47, 0.62)',
                          borderColor: 'rgba(240, 236, 221, 0.32)',
                          color: '#f0ecdd',
                        }}
                      >
                        →
                      </button>
                    </div>

                    {/* Caption + Controls */}
                    <div className="space-y-4">
                      <div
                        className="rounded-2xl px-5 py-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        style={{
                          background: 'var(--bg-raised)',
                          borderColor: 'var(--line)',
                        }}
                      >
                        <div className="text-left">
                          <p className="font-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: 'var(--fg-faint)' }}>
                            {activeCategory.name} · #{pad2(detailIndex + 1)}
                          </p>
                          <p className="text-base sm:text-lg font-semibold mt-0.5" style={{ color: 'var(--fg)' }}>
                            {activeCategory.images[detailIndex].description}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 sm:hidden">
                          <button
                            type="button"
                            className="f3-btn f3-btn-line text-xs flex-1"
                            onClick={() =>
                              setDetailIndex(
                                (detailIndex - 1 + activeCategory.images.length) % activeCategory.images.length
                              )
                            }
                          >
                            ← {data.prevImageLabel}
                          </button>
                          <button
                            type="button"
                            className="f3-btn f3-btn-primary text-xs flex-1"
                            onClick={() =>
                              setDetailIndex((detailIndex + 1) % activeCategory.images.length)
                            }
                          >
                            {data.nextImageLabel} →
                          </button>
                        </div>
                      </div>

                      {/* Interactive Thumbnail Filmstrip */}
                      <div className="flex items-center justify-center gap-2 overflow-x-auto py-1">
                        {activeCategory.images.map((thumb, tIdx) => {
                          const isCurrent = tIdx === detailIndex;
                          return (
                            <button
                              key={`${activeCategory.id}-thumb-${tIdx}`}
                              type="button"
                              onClick={() => setDetailIndex(tIdx)}
                              aria-label={`${activeCategory.name} #${tIdx + 1}`}
                              className="relative w-16 sm:w-20 aspect-[16/10] rounded-xl overflow-hidden border p-0 cursor-pointer shrink-0 transition-all duration-200"
                              style={{
                                borderColor: isCurrent ? 'var(--fg)' : 'var(--line)',
                                opacity: isCurrent ? 1 : 0.52,
                                transform: isCurrent ? 'scale(1.06)' : 'scale(1)',
                                boxShadow: isCurrent ? 'var(--shadow-2)' : 'none',
                              }}
                            >
                              <img
                                src={achievementImage(thumb.file)}
                                alt={thumb.description}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <ImageLightboxModal image={lightboxImage} onClose={() => setLightboxImage(null)} isVi={!isEn} />
    </section>
  );
};

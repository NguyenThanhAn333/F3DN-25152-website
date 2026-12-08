import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { achievementImage } from '../data/content';
import { useAppStore } from '../store/appStore';
import { Reveal } from '../ui/Reveal';

type AchievementViewMode = 'picker' | 'picked' | 'list' | 'workspace';

interface PickedItem {
  categoryId: string;
  imageIndex: number;
}

export const AchievementsSection: React.FC = () => {
  const { content } = useAppStore();
  const data = content.achievements;

  const [view, setView] = useState<AchievementViewMode>('picker');
  const [picked, setPicked] = useState<PickedItem | null>(null);
  const [activeCategoryId, setActiveCategoryId] = useState<string>(data.categories[0]?.id ?? '');
  const [detailIndex, setDetailIndex] = useState<number | null>(null);

  const flatEntries = useMemo(() => {
    const items: Array<{ categoryId: string; imageIndex: number; file: string; description: string }> = [];
    data.categories.forEach((cat) => {
      cat.images.forEach((img, idx) => {
        items.push({ categoryId: cat.id, imageIndex: idx, file: img.file, description: img.description });
      });
    });
    return items;
  }, [data.categories]);

  const row1 = useMemo(() => flatEntries.filter((_, i) => i % 3 === 0), [flatEntries]);
  const row2 = useMemo(() => flatEntries.filter((_, i) => i % 3 === 1), [flatEntries]);
  const row3 = useMemo(() => flatEntries.filter((_, i) => i % 3 === 2), [flatEntries]);

  const activeCategory = useMemo(
    () => data.categories.find((c) => c.id === activeCategoryId) ?? data.categories[0],
    [data.categories, activeCategoryId]
  );

  const pickedCategory = useMemo(
    () => (picked ? data.categories.find((c) => c.id === picked.categoryId) ?? null : null),
    [data.categories, picked]
  );

  const pickedImage = pickedCategory && picked ? pickedCategory.images[picked.imageIndex] : null;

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
      <div className="f3-container mb-10">
        <Reveal className="f3-stage-pill text-center space-y-3 max-w-2xl mx-auto">
          <p className="f3-eyebrow m-0">{content.nav.achievements}</p>
          <h2 className="f3-display m-0" style={{ fontSize: 'var(--text-3xl)' }}>
            {data.heading}
          </h2>
          <p className="text-base m-0" style={{ color: 'var(--fg-muted)' }}>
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
      </div>

      {/* View 1: Triple-row Diagonal Tilted Infinite Marquee Picker (f_forumv3 style) */}
      {view === 'picker' && (
        <div className="f3-marquee-viewport">
          <div className="f3-marquee-stage">
            {[
              { items: row1, dir: 'left' as const, duration: '38s' },
              { items: row2, dir: 'right' as const, duration: '44s' },
              { items: row3, dir: 'left' as const, duration: '48s' },
            ].map((row, rowIdx) => {
              const base = row.items.length < 5 ? [...row.items, ...row.items] : row.items;
              const loopItems = [...base, ...base];
              return (
                <div key={rowIdx} className="f3-marquee-row overflow-hidden py-1.5">
                  <div
                    className={`flex items-center gap-4 w-max ${
                      row.dir === 'left' ? 'f3-marquee-track-left' : 'f3-marquee-track-right'
                    }`}
                    style={{ animationDuration: row.duration }}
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

      {/* View 2: Picked random photo detail */}
      {view === 'picked' && pickedCategory && pickedImage && (
        <div className="f3-container">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="f3-surface rounded-3xl p-6 sm:p-10 max-w-3xl mx-auto text-center space-y-5"
          >
            <div
              className="aspect-[16/10] w-full rounded-2xl overflow-hidden border"
              style={{ borderColor: 'var(--line-strong)', background: 'var(--bg-high)' }}
            >
              <img
                src={achievementImage(pickedImage.file)}
                alt={pickedImage.description}
                className="w-full h-full object-cover"
              />
            </div>

            <p className="text-lg sm:text-xl font-bold m-0">{pickedImage.description}</p>

            <div className="space-y-2 text-sm sm:text-base" style={{ color: 'var(--fg-muted)' }}>
              <p className="m-0">
                {data.pickedFromPrefix}
                <button
                  type="button"
                  onClick={() => openCategory(pickedCategory.id, null)}
                  className="border-0 bg-transparent p-0 font-bold underline underline-offset-4 cursor-pointer"
                  style={{ color: 'var(--fg)' }}
                >
                  {pickedCategory.name}
                </button>
                {data.pickedFromSuffix}
              </p>
              <p className="m-0">
                {data.pickedOrPrefix}
                <button
                  type="button"
                  onClick={() => setView('picker')}
                  className="border-0 bg-transparent p-0 font-bold underline underline-offset-4 cursor-pointer"
                  style={{ color: 'var(--fg)' }}
                >
                  {data.pickedOrLink}
                </button>
              </p>
            </div>
          </motion.div>
        </div>
      )}

      {/* View 3: Full-screen Category List Overlay */}
      <AnimatePresence>
        {view === 'list' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[75] flex items-center justify-center p-6 overflow-y-auto"
            style={{
              top: 'var(--nav-h)',
              background: 'var(--bg-veil)',
              backdropFilter: 'blur(22px)',
            }}
          >
            <div className="max-w-xl w-full space-y-4">
              <div className="flex items-center justify-between">
                <p className="f3-eyebrow m-0">{content.nav.achievements}</p>
                <button type="button" onClick={() => setView('picker')} className="f3-btn f3-btn-line text-xs">
                  {content.ui.close}
                </button>
              </div>
              <div className="flex flex-col items-start gap-2">
                {data.categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => openCategory(cat.id, null)}
                    className="f3-display text-3xl sm:text-5xl border-0 bg-transparent p-1 cursor-pointer transition-opacity hover:opacity-70 text-left"
                    style={{ color: 'var(--fg)' }}
                  >
                    {cat.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setView('picker')}
                  className="f3-display text-2xl sm:text-4xl border-0 bg-transparent p-1 mt-2 cursor-pointer transition-opacity hover:opacity-70 text-left"
                  style={{ color: 'var(--accent)' }}
                >
                  {data.randomSelectionLabel}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* View 4 & 5: Sidebar + Collage / Single Image Viewer */}
      <AnimatePresence>
        {view === 'workspace' && activeCategory && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[75] grid grid-cols-1 md:grid-cols-[240px_1fr] overflow-hidden"
            style={{
              top: 'var(--nav-h)',
              background: 'var(--bg)',
            }}
          >
            {/* Sidebar */}
            <aside
              className="border-b md:border-b-0 md:border-r p-4 sm:p-6 flex md:flex-col flex-wrap gap-2 overflow-y-auto"
              style={{ borderColor: 'var(--line)', background: 'var(--bg-raised)' }}
            >
              {data.categories.map((cat) => {
                const active = cat.id === activeCategory.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setActiveCategoryId(cat.id);
                      setDetailIndex(null);
                    }}
                    className="px-3.5 py-2 rounded-xl text-sm font-semibold text-left border cursor-pointer transition"
                    style={{
                      background: active ? 'var(--accent-fill)' : 'transparent',
                      color: active ? 'var(--on-accent)' : 'var(--fg-muted)',
                      borderColor: active ? 'transparent' : 'var(--line)',
                    }}
                  >
                    {cat.name}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setView('picker')}
                className="px-3.5 py-2 rounded-xl text-sm font-semibold text-left border cursor-pointer md:mt-auto"
                style={{
                  background: 'var(--accent-soft)',
                  color: 'var(--fg)',
                  borderColor: 'var(--line-strong)',
                }}
              >
                ← {data.randomSelectionLabel}
              </button>
            </aside>

            {/* Workspace main */}
            <div className="p-5 sm:p-8 overflow-y-auto">
              {detailIndex === null ? (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-4">
                    <h3 className="f3-display text-3xl m-0">{activeCategory.name}</h3>
                    <button type="button" onClick={() => setView('list')} className="f3-btn f3-btn-line text-xs">
                      {content.ui.backToList}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {activeCategory.images.map((img, idx) => (
                      <button
                        key={`${activeCategory.id}-${idx}`}
                        type="button"
                        onClick={() => setDetailIndex(idx)}
                        className="group relative aspect-[16/10] rounded-2xl overflow-hidden border p-0 cursor-pointer transition-transform duration-200 hover:scale-[1.02]"
                        style={{
                          borderColor: 'var(--line-strong)',
                          background: 'var(--bg-high)',
                        }}
                      >
                        <img
                          src={achievementImage(img.file)}
                          alt={img.description}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="max-w-3xl mx-auto flex flex-col items-center justify-center min-h-full gap-5 text-center">
                  <div
                    className="w-full aspect-[16/10] rounded-2xl overflow-hidden border"
                    style={{ borderColor: 'var(--line-strong)', boxShadow: 'var(--shadow-2)' }}
                  >
                    <img
                      src={achievementImage(activeCategory.images[detailIndex].file)}
                      alt={activeCategory.images[detailIndex].description}
                      className="w-full h-full object-cover"
                    />
                  </div>

                  <p className="text-lg font-semibold m-0">
                    {activeCategory.images[detailIndex].description}
                  </p>

                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      className="f3-btn f3-btn-primary"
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
                      className="f3-btn f3-btn-line"
                      onClick={() => setDetailIndex(null)}
                    >
                      {activeCategory.name}
                    </button>
                    <button
                      type="button"
                      className="f3-btn f3-btn-primary"
                      onClick={() => setDetailIndex((detailIndex + 1) % activeCategory.images.length)}
                    >
                      {data.nextImageLabel} →
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

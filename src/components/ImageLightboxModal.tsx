import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';

export interface LightboxImage {
  src: string;
  alt: string;
  caption?: string;
  subtitle?: string;
}

interface ImageLightboxModalProps {
  image: LightboxImage | null;
  onClose: () => void;
  isVi?: boolean;
}

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({
  image,
  onClose,
  isVi = true,
}) => {
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setZoomed(false);
  }, [image?.src]);

  useEffect(() => {
    if (!image) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [image, onClose]);

  return (
    <AnimatePresence>
      {image && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={image.alt}
          data-lenis-prevent
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={onClose}
          className="fixed inset-0 z-[130] flex flex-col items-center justify-center p-4 sm:p-8"
          style={{
            background: 'rgba(2, 10, 26, 0.88)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
          }}
        >
          {/* Top toolbar */}
          <div
            className="w-full max-w-5xl flex items-center justify-between gap-3 mb-3"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="font-mono text-xs text-white/75">
              {isVi
                ? zoomed
                  ? 'Bấm vào ảnh để thu nhỏ · ESC để đóng'
                  : 'Bấm vào ảnh để phóng to · ESC để đóng'
                : zoomed
                  ? 'Click image to reset zoom · ESC to close'
                  : 'Click image to zoom in · ESC to close'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer text-white transition hover:bg-white/15"
                style={{ background: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.22)' }}
              >
                {zoomed ? (isVi ? 'Thu nhỏ (−)' : 'Zoom out (−)') : isVi ? 'Phóng to (+)' : 'Zoom in (+)'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold border cursor-pointer text-white transition hover:bg-white/15"
                style={{ background: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.24)' }}
              >
                {isVi ? 'Đóng' : 'Close'} · ESC
              </button>
            </div>
          </div>

          {/* Image stage */}
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.96, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => {
              e.stopPropagation();
              setZoomed((z) => !z);
            }}
            className="relative max-w-5xl max-h-[78vh] overflow-auto rounded-2xl border shadow-2xl"
            style={{
              borderColor: 'rgba(255,255,255,0.18)',
              background: 'rgba(6, 14, 30, 0.95)',
              cursor: zoomed ? 'zoom-out' : 'zoom-in',
            }}
          >
            <img
              src={image.src}
              alt={image.alt}
              decoding="async"
              className="block max-w-full max-h-[76vh] object-contain transition-transform duration-300"
              style={{
                transform: zoomed ? 'scale(1.65)' : 'scale(1)',
                transformOrigin: 'center center',
              }}
            />
          </motion.div>

          {(image.caption || image.subtitle) && (
            <div
              className="mt-3 max-w-3xl text-center space-y-1 px-4"
              onClick={(e) => e.stopPropagation()}
            >
              {image.caption && <p className="text-sm sm:text-base font-semibold text-white">{image.caption}</p>}
              {image.subtitle && <p className="text-xs text-white/70">{image.subtitle}</p>}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};

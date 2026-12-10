import React, { useMemo, useState } from 'react';

export interface F3dnStickerDef {
  id: string;
  labelVi: string;
  labelEn: string;
}

export const F3DN_STICKERS: F3dnStickerDef[] = [
  { id: 'turtle-vn', labelVi: 'Rùa F3DN Nón Lá', labelEn: 'F3DN Turtle Nón Lá' },
  { id: 'turtle-hello', labelVi: 'We are F3DN.43 25152', labelEn: 'We are F3DN.43 25152' },
  { id: 'turtle-swim', labelVi: 'Rùa bơi bong bóng', labelEn: 'Swimming Turtle' },
  { id: 'turtle-thanks', labelVi: 'Thank You thả tim', labelEn: 'Thank You Hearts' },
  { id: 'turtle-drool', labelVi: 'Rùa chibi hóng hớt', labelEn: 'Chibi Turtle Excited' },
  { id: 'ftc-trophy', labelVi: 'FTC #25152 Inspire', labelEn: 'FTC #25152 Inspire' },
];

const CURATED_GIFS = [
  {
    id: 'g-robot',
    label: 'Robot Dance',
    tags: 'robot dance ftc vui',
    url: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExaXJqNjQ0eHpsYW43cTFxMndvNjR6ZXJ0M3d2M3Z2N3F5d2s3Z2h0bCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/3o7abKhOpu0NwenH3O/200w.gif',
  },
  {
    id: 'g-party',
    label: 'Chúc mừng / Celebrate',
    tags: 'party celebrate win chuc mung',
    url: 'https://media.giphy.com/media/g9582DNuQppxC/200w.gif',
  },
  {
    id: 'g-cat-vibing',
    label: 'Cat Vibing',
    tags: 'cat vibe chill meo',
    url: 'https://media.giphy.com/media/GeimqsH0TLDt4tScGw/200w.gif',
  },
  {
    id: 'g-coding',
    label: 'Coding Fast',
    tags: 'code dev java lập trình',
    url: 'https://media.giphy.com/media/13HgwGsXF0aiGY/200w.gif',
  },
  {
    id: 'g-mindblown',
    label: 'Mind Blown',
    tags: 'wow mind blown bat ngo',
    url: 'https://media.giphy.com/media/xT0xeJpnrWC4XWblEk/200w.gif',
  },
  {
    id: 'g-thumbsup',
    label: 'Tuyệt vời / OK',
    tags: 'ok thumbs up great tuyet',
    url: 'https://media.giphy.com/media/111ebonMs90YLu/200w.gif',
  },
  {
    id: 'g-turtle',
    label: 'Turtle Cute',
    tags: 'turtle rua cute f3dn',
    url: 'https://media.giphy.com/media/MUo4mQl2AkQiQ/200w.gif',
  },
  {
    id: 'g-clap',
    label: 'Vỗ tay / Bravo',
    tags: 'clap bravo vo tay hay',
    url: 'https://media.giphy.com/media/l3q2XhfQ8oCkm1Ts4/200w.gif',
  },
];

const EMOJI_GROUPS = [
  {
    labelVi: 'Phổ biến',
    labelEn: 'Popular',
    items: ['😀', '😂', '🥹', '🥰', '😎', '🤩', '🤔', '😭', '🔥', '✨', '❤️', '💯', '👏', '🙌', '👍', '🤝'],
  },
  {
    labelVi: 'F3DN & Robotics',
    labelEn: 'F3DN & Robotics',
    items: ['🐢', '🤖', '⚙️', '🛠️', '⚡', '🏆', '🎯', '🚀', '💻', '📐', '🔋', '📡', '🎉', '🇻🇳', '🌟', '💡'],
  },
];

export const F3dnStickerArt: React.FC<{ id: string; size?: number }> = ({ id, size = 112 }) => {
  const ink = '#172B3A';

  if (id === 'turtle-vn') {
    return (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden="true">
        {/* Vietnam Flag */}
        <path d="M84 54 L78 96" stroke="#64748B" strokeWidth="3.5" strokeLinecap="round" />
        <path
          d="M84 54 C94 50, 102 58, 112 54 L108 77 C98 81, 90 73, 80 77 Z"
          fill="#C9353B"
          stroke={ink}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <polygon
          points="95,59 97,64.5 102.5,64.5 98,68 99.8,73.5 95,70 90.2,73.5 92,68 87.5,64.5 93,64.5"
          fill="#FACC15"
        />
        {/* Body & Stripes */}
        <ellipse cx="52" cy="86" rx="18" ry="15" fill="#D2F2C6" stroke={ink} strokeWidth="3.2" />
        <path d="M36 81 Q52 77 68 81 M35 88 Q52 84 69 88 M40 95 Q52 92 64 95" stroke="#5BA860" strokeWidth="2.5" strokeLinecap="round" />
        {/* Arms & Feet */}
        <ellipse cx="32" cy="82" rx="7" ry="4.5" transform="rotate(-24 32 82)" fill="#9CE090" stroke={ink} strokeWidth="3" />
        <ellipse cx="72" cy="82" rx="7" ry="4.5" transform="rotate(24 72 82)" fill="#9CE090" stroke={ink} strokeWidth="3" />
        <ellipse cx="42" cy="103" rx="6.5" ry="4.5" transform="rotate(-25 42 103)" fill="#9CE090" stroke={ink} strokeWidth="3" />
        <ellipse cx="62" cy="103" rx="6.5" ry="4.5" transform="rotate(25 62 103)" fill="#9CE090" stroke={ink} strokeWidth="3" />
        {/* Head */}
        <ellipse cx="52" cy="56" rx="26" ry="21" fill="#A0E193" stroke={ink} strokeWidth="3.4" />
        <circle cx="58" cy="40" r="4" fill="#4B9A54" />
        <circle cx="49" cy="41" r="2.2" fill="#4B9A54" />
        {/* Nón Lá */}
        <path d="M18 49 L52 16 L86 49 Q52 38 18 49 Z" fill="#F2CB61" stroke={ink} strokeWidth="3.2" strokeLinejoin="round" />
        {/* Face */}
        <circle cx="38" cy="57" r="2.8" fill={ink} />
        <circle cx="66" cy="57" r="2.8" fill={ink} />
        <ellipse cx="34" cy="61" rx="4" ry="2.6" fill="#F49B82" />
        <ellipse cx="70" cy="61" rx="4" ry="2.6" fill="#F49B82" />
        <path d="M43 58 L52 64 L61 58" stroke={ink} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (id === 'turtle-hello') {
    return (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden="true">
        {/* Speech Bubble */}
        <rect x="8" y="8" width="104" height="44" rx="22" fill="#FCD4B4" stroke={ink} strokeWidth="3" />
        <text x="60" y="26" textAnchor="middle" fill="#6B2E26" fontSize="10.5" fontWeight="800" fontFamily="sans-serif">
          We are
        </text>
        <text x="60" y="42" textAnchor="middle" fill="#6B2E26" fontSize="11.5" fontWeight="900" fontFamily="monospace">
          F3DN.43 25152
        </text>
        {/* Turtle */}
        <ellipse cx="60" cy="94" rx="16" ry="14" fill="#D2F2C6" stroke={ink} strokeWidth="3" />
        <path d="M46 90 Q60 87 74 90 M46 96 Q60 93 74 96" stroke="#5BA860" strokeWidth="2.4" strokeLinecap="round" />
        <ellipse cx="42" cy="86" rx="6.5" ry="4" transform="rotate(-40 42 86)" fill="#9CE090" stroke={ink} strokeWidth="2.8" />
        <ellipse cx="78" cy="91" rx="6.5" ry="4" transform="rotate(30 78 91)" fill="#9CE090" stroke={ink} strokeWidth="2.8" />
        <ellipse cx="60" cy="68" rx="22" ry="17" fill="#A0E193" stroke={ink} strokeWidth="3.2" />
        <circle cx="66" cy="56" r="3.4" fill="#4B9A54" />
        <path d="M47 68 Q50 65 53 68 M67 68 Q70 65 73 68" stroke={ink} strokeWidth="2.8" strokeLinecap="round" />
        <ellipse cx="45" cy="72" rx="3.4" ry="2.2" fill="#F49B82" />
        <ellipse cx="75" cy="72" rx="3.4" ry="2.2" fill="#F49B82" />
        <path d="M53 69 L60 74 L67 69" stroke={ink} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (id === 'turtle-thanks') {
    return (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <text x="60" y="22" textAnchor="middle" fill="#8BA3C5" fontSize="13" fontWeight="900" letterSpacing="1.5">
          THANK YOU
        </text>
        {/* Hearts */}
        <path d="M22 72 C16 66 12 72 22 80 C32 72 28 66 22 72 Z" fill="#F48C82" stroke="#7A2E3A" strokeWidth="2.4" />
        <path d="M98 62 C92 56 88 62 98 70 C108 62 104 56 98 62 Z" fill="#F48C82" stroke="#7A2E3A" strokeWidth="2.4" />
        <path d="M96 82 C92 78 90 82 96 87 C102 82 100 78 96 82 Z" fill="#F48C82" stroke="#7A2E3A" strokeWidth="2" />
        {/* Turtle */}
        <ellipse cx="60" cy="88" rx="18" ry="15" fill="#D2F2C6" stroke={ink} strokeWidth="3.2" />
        <path d="M44 84 Q60 80 76 84 M44 91 Q60 88 76 91" stroke="#5BA860" strokeWidth="2.5" strokeLinecap="round" />
        <ellipse cx="38" cy="80" rx="8" ry="4.5" transform="rotate(-25 38 80)" fill="#9CE090" stroke={ink} strokeWidth="3" />
        <ellipse cx="82" cy="78" rx="8" ry="4.5" transform="rotate(-30 82 78)" fill="#9CE090" stroke={ink} strokeWidth="3" />
        <ellipse cx="60" cy="56" rx="26" ry="21" fill="#A0E193" stroke={ink} strokeWidth="3.4" />
        <circle cx="67" cy="40" r="4" fill="#4B9A54" />
        <circle cx="57" cy="41" r="2.2" fill="#4B9A54" />
        <circle cx="46" cy="56" r="2.8" fill={ink} />
        <circle cx="74" cy="56" r="2.8" fill={ink} />
        <ellipse cx="42" cy="61" rx="4" ry="2.6" fill="#F49B82" />
        <ellipse cx="78" cy="61" rx="4" ry="2.6" fill="#F49B82" />
        <path d="M50 57 L60 64 L70 57" stroke={ink} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }

  if (id === 'turtle-drool') {
    return (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <ellipse cx="66" cy="76" rx="22" ry="24" fill="#4B9A54" stroke={ink} strokeWidth="3.2" />
        <ellipse cx="60" cy="80" rx="20" ry="20" fill="#D2F2C6" stroke={ink} strokeWidth="3.2" />
        <ellipse cx="58" cy="44" rx="29" ry="23" fill="#A0E193" stroke={ink} strokeWidth="3.4" />
        <circle cx="64" cy="28" r="4.2" fill="#4B9A54" />
        <circle cx="53" cy="29" r="2.3" fill="#4B9A54" />
        <circle cx="38" cy="48" r="2.8" fill={ink} />
        <circle cx="72" cy="40" r="2.8" fill={ink} />
        <ellipse cx="36" cy="53" rx="4" ry="2.6" fill="#F49B82" />
        <ellipse cx="76" cy="44" rx="4" ry="2.6" fill="#F49B82" />
        {/* Sparkling cyan water splash/drool */}
        <path
          d="M44 48 Q56 43 68 44 C72 64 66 84 48 86 C36 86 38 66 44 48 Z"
          fill="#C2F4FA"
          stroke={ink}
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        <path d="M58 64 Q56 74 48 77" stroke="#6BB8C4" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }

  if (id === 'ftc-trophy') {
    return (
      <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <circle cx="60" cy="60" r="46" fill="rgba(59,108,240,0.16)" stroke="#60A5FA" strokeWidth="2.2" strokeDasharray="5 4" />
        <path d="M40 32 H80 V52 C80 65 71 74 60 74 C49 74 40 65 40 52 Z" fill="#FACC15" stroke={ink} strokeWidth="3.2" />
        <path d="M40 38 H29 C29 50 34 56 41 56 M80 38 H91 C91 50 86 56 79 56" stroke={ink} strokeWidth="3.2" strokeLinecap="round" />
        <path d="M60 74 V88 M45 88 H75" stroke={ink} strokeWidth="4" strokeLinecap="round" />
        <text x="60" y="54" textAnchor="middle" fill={ink} fontSize="12" fontWeight="900" fontFamily="monospace">
          25152
        </text>
        <text x="60" y="103" textAnchor="middle" fill="#F0ECDD" fontSize="10" fontWeight="800" fontFamily="monospace">
          F3DN INSPIRE
        </text>
      </svg>
    );
  }

  // Default: turtle-swim
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" fill="none" aria-hidden="true">
      {/* Bubbles */}
      <circle cx="24" cy="48" r="6" fill="#8FE3EE" stroke={ink} strokeWidth="2.5" />
      <circle cx="30" cy="30" r="4" fill="#8FE3EE" stroke={ink} strokeWidth="2.2" />
      <circle cx="76" cy="98" r="5" fill="#8FE3EE" stroke={ink} strokeWidth="2.4" />
      <circle cx="64" cy="106" r="3.5" fill="#8FE3EE" stroke={ink} strokeWidth="2" />
      {/* Shell */}
      <ellipse cx="78" cy="70" rx="20" ry="15" transform="rotate(24 78 70)" fill="#4B9A54" stroke={ink} strokeWidth="3.2" />
      {/* Belly */}
      <ellipse cx="62" cy="76" rx="20" ry="13" transform="rotate(-10 62 76)" fill="#D2F2C6" stroke={ink} strokeWidth="3.2" />
      <path d="M46 74 Q62 70 78 74 M48 81 Q62 78 76 81" stroke="#5BA860" strokeWidth="2.4" strokeLinecap="round" />
      {/* Head */}
      <ellipse cx="54" cy="54" rx="27" ry="22" fill="#A0E193" stroke={ink} strokeWidth="3.4" />
      <circle cx="62" cy="38" r="4" fill="#4B9A54" />
      <circle cx="52" cy="39" r="2.2" fill="#4B9A54" />
      <circle cx="39" cy="55" r="2.8" fill={ink} />
      <circle cx="68" cy="53" r="2.8" fill={ink} />
      <ellipse cx="35" cy="60" rx="4" ry="2.6" fill="#F49B82" />
      <ellipse cx="72" cy="58" rx="4" ry="2.6" fill="#F49B82" />
      <path d="M44 56 L54 62 L63 55" stroke={ink} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

interface DmMediaPickerProps {
  isVi: boolean;
  initialTab?: 'emoji' | 'sticker' | 'gif';
  onPickEmoji: (emoji: string) => void;
  onPickSticker: (sticker: { id: string; label: string }) => void;
  onPickGif: (url: string) => void;
  onClose: () => void;
}

export const DmMediaPicker: React.FC<DmMediaPickerProps> = ({
  isVi,
  initialTab = 'emoji',
  onPickEmoji,
  onPickSticker,
  onPickGif,
  onClose,
}) => {
  const [tab, setTab] = useState<'emoji' | 'sticker' | 'gif'>(initialTab);
  const [gifQuery, setGifQuery] = useState('');

  const filteredGifs = useMemo(() => {
    const q = gifQuery.trim().toLowerCase();
    if (!q) return CURATED_GIFS;
    return CURATED_GIFS.filter(
      (g) => g.label.toLowerCase().includes(q) || g.tags.toLowerCase().includes(q)
    );
  }, [gifQuery]);

  return (
    <div
      className="f3-dm-picker"
      role="dialog"
      aria-label={isVi ? 'Chọn Emoji, Sticker hoặc GIF' : 'Pick Emoji, Sticker, or GIF'}
      data-lenis-prevent
      onWheel={(e) => e.stopPropagation()}
    >
      <div className="f3-dm-picker-tabs">
        {(
          [
            { id: 'emoji', label: 'Emoji' },
            { id: 'sticker', label: isVi ? 'Stickers F3DN' : 'F3DN Stickers' },
            { id: 'gif', label: 'GIF' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            className={`f3-dm-ptab ${tab === t.id ? 'is-on' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
        <button
          type="button"
          className="f3-dm-pclose"
          aria-label={isVi ? 'Đóng' : 'Close'}
          onClick={onClose}
        >
          ×
        </button>
      </div>

      <div className="f3-dm-picker-body" data-lenis-prevent>
        {tab === 'emoji' && (
          <div className="space-y-3">
            {EMOJI_GROUPS.map((grp) => (
              <div key={grp.labelEn}>
                <div className="text-[10.5px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--fg-faint)' }}>
                  {isVi ? grp.labelVi : grp.labelEn}
                </div>
                <div className="grid grid-cols-8 gap-1">
                  {grp.items.map((em) => (
                    <button
                      key={em}
                      type="button"
                      className="f3-dm-em-btn"
                      onClick={() => onPickEmoji(em)}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'sticker' && (
          <div className="grid grid-cols-3 gap-2">
            {F3DN_STICKERS.map((st) => (
              <button
                key={st.id}
                type="button"
                className="f3-dm-st-btn"
                title={isVi ? st.labelVi : st.labelEn}
                onClick={() => {
                  onPickSticker({ id: st.id, label: isVi ? st.labelVi : st.labelEn });
                  onClose();
                }}
              >
                <F3dnStickerArt id={st.id} size={74} />
                <span>{isVi ? st.labelVi : st.labelEn}</span>
              </button>
            ))}
          </div>
        )}

        {tab === 'gif' && (
          <div className="space-y-2.5">
            <input
              type="text"
              value={gifQuery}
              onChange={(e) => setGifQuery(e.target.value)}
              placeholder={isVi ? 'Tìm GIF (robot, turtle, ok, code...)' : 'Search GIFs (robot, turtle, ok...)'}
              className="w-full h-8 px-3 rounded-lg text-xs border outline-none"
              style={{
                background: 'var(--bg)',
                borderColor: 'var(--line-strong)',
                color: 'var(--fg)',
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              {filteredGifs.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className="f3-dm-gif-btn"
                  onClick={() => {
                    onPickGif(g.url);
                    onClose();
                  }}
                >
                  <img src={g.url} alt={g.label} loading="lazy" />
                  <span>{g.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

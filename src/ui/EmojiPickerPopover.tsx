import React, { useMemo, useState } from 'react';

interface EmojiPickerPopoverProps {
  onSelect: (emoji: string) => void;
  isVi: boolean;
}

const NAMES = ['Smileys', 'Gestures', 'Hearts', 'Food', 'Activity'];

const EMO = [
  '😀 😃 😄 😁 😆 😅 😂 🤣 😊 😇 🙂 😉 😍 🥰 😘 😋 😎 🤩 🥳 🤔 😮 😢 😭 😴',
  '👍 👎 👏 🙌 🙏 👋 🤝 ✌️ 🤞 🤟 👌 🤙 👊 ✊ 💪 🤲 👀 🙋 🙆 🙅 🤷 🤦 💁 🙇',
  '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💖 💕 💞 💔 💯 ✨ 🔥 ⭐ 🌟 💫 ✅ ❗ ❓ 💤 🎵 💬',
  '🍎 🍓 🍑 🍉 🍋 🥑 🍕 🍔 🍟 🌮 🍣 🍜 🍙 🍗 🥟 🍰 🍩 🍪 🍫 🍦 ☕ 🧋 🍺 🥂',
  '🎉 🎊 🎁 🎂 🎈 🏆 🥇 ⚽ 🏀 ⚾ 🎾 🎮 🎧 🎨 📷 🎬 📚 💻 ✈️ 🚗 🏖️ ⛺ 🌙 ☀️',
];

const KW = [
  'grin smile|smile big|happy smile|beam|laugh|sweat phew|joy tears laugh|rofl laugh|blush smile|angel halo|slight smile|wink|heart eyes love|love hearts|kiss|yum tasty|cool sunglasses|star struck|party celebrate|thinking hmm|wow surprised|sad tear|sob cry|sleepy sleep',
  'thumbs up like|thumbs down dislike|clap applause|raise hands hooray|pray thanks please|wave hello|handshake|victory peace|fingers crossed luck|love you|ok fine|call me|fist bump|fist cheer|muscle strong|open hands|eyes look|raise hand|ok gesture yes|no gesture|shrug|facepalm|info desk|bow sorry',
  'red heart love|orange heart|yellow heart|green heart|blue heart|purple heart|black heart|white heart|sparkling heart|two hearts|revolving hearts|broken heart|hundred perfect|sparkles shine|fire lit|star|glowing star|dizzy star|check done|exclamation important|question|zzz sleep|music note song|speech bubble chat',
  'apple|strawberry|peach|watermelon|lemon|avocado|pizza|burger|fries|taco|sushi|ramen noodles|rice ball|chicken|dumpling|cake|donut|cookie|chocolate|ice cream|coffee|bubble tea boba|beer|cheers toast',
  'party popper celebrate|confetti|gift present|birthday cake|balloon|trophy win|gold medal first|soccer|basketball|baseball|tennis|game|music headphones|art paint|photo camera|movie film|books study|laptop work|plane travel|car|beach vacation|camping|moon night|sun sunny',
];

const ALL_EMOJIS = EMO.flatMap((row, c) => {
  const ks = KW[c].split('|');
  return row.split(' ').map((e, k) => ({ e, c, k: ks[k] || '' }));
});

const TAB_ICONS = [
  <svg key="0" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M8.5 14.2a4.2 4.2 0 0 0 7 0" />
    <path d="M9.2 9.6v.6M14.8 9.6v.6" />
  </svg>,
  <svg key="1" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 11.5V6a1.5 1.5 0 0 1 3 0v5M11 10.5V4.6a1.5 1.5 0 0 1 3 0v6M14 10.5V6.2a1.5 1.5 0 0 1 3 0v7.3c0 3.9-2.6 6.5-6 6.5-2.4 0-3.9-1.2-5.2-3.2L4.2 14a1.5 1.5 0 0 1 2.4-1.8L8 13.6" />
  </svg>,
  <svg key="2" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 19.5s-7.5-4.4-7.5-9.8A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.3c0 5.4-7.5 9.8-7.5 9.8Z" />
  </svg>,
  <svg key="3" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5.5 9.5h11v4.5a5.5 5.5 0 0 1-11 0Z" />
    <path d="M16.5 10.5h1.2a2.3 2.3 0 0 1 0 4.6h-1.6M8.5 3.8c-.8 1 .8 1.6 0 2.8M12 3.8c-.8 1 .8 1.6 0 2.8" />
  </svg>,
  <svg key="4" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 3.5c-2.3 2.3-3.4 5.1-3.4 8.5s1.1 6.2 3.4 8.5M12 3.5c2.3 2.3 3.4 5.1 3.4 8.5s-1.1 6.2-3.4 8.5M3.8 9.5h16.4M3.8 14.5h16.4" />
  </svg>,
];

export const EmojiPickerPopover: React.FC<EmojiPickerPopoverProps> = ({ onSelect, isVi }) => {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState(0);
  const [recent, setRecent] = useState<string[]>(['👍', '🔥', '❤️', '🏆', '🎉', '😂', '🤖']);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_EMOJIS.filter((item) => item.c === tab);
    return ALL_EMOJIS.filter(
      (item) => item.k.toLowerCase().includes(q) || NAMES[item.c].toLowerCase().includes(q)
    ).slice(0, 24);
  }, [query, tab]);

  const handlePick = (emoji: string) => {
    setRecent((prev) => [emoji, ...prev.filter((x) => x !== emoji)].slice(0, 7));
    onSelect(emoji);
  };

  return (
    <div className="f3-u477-pk" role="group" aria-label={isVi ? 'Chọn biểu cảm' : 'Emoji picker'}>
      <label className="f3-u477-sr">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m15.5 15.5 4.5 4.5" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={isVi ? 'Tìm emoji (VD: fire, heart, win)...' : 'Search emoji...'}
          autoComplete="off"
          spellCheck={false}
          className="f3-u477-q"
        />
      </label>

      <div className="f3-u477-rc">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 2" />
        </svg>
        <div className="f3-u477-rl">
          {recent.map((e, idx) => (
            <button
              key={`r-${e}-${idx}`}
              type="button"
              onClick={() => handlePick(e)}
              className="f3-u477-e"
              aria-label={e}
            >
              <span aria-hidden="true">{e}</span>
            </button>
          ))}
        </div>
      </div>

      <div
        className={`f3-u477-tabs ${query.trim() ? 'is-off' : ''}`}
        role="tablist"
        aria-label="Categories"
        style={{ '--u477-i': tab } as React.CSSProperties}
      >
        <span className="f3-u477-ind" aria-hidden="true" />
        {NAMES.map((name, idx) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-label={name}
            aria-selected={!query.trim() && tab === idx}
            className="f3-u477-tab"
            onClick={() => {
              setQuery('');
              setTab(idx);
            }}
          >
            {TAB_ICONS[idx]}
          </button>
        ))}
      </div>

      <div key={`${tab}-${query}`} className="f3-u477-g is-in" role="tabpanel">
        {list.length === 0 ? (
          <p className="f3-u477-no">{isVi ? 'Không tìm thấy emoji' : 'No emoji found'}</p>
        ) : (
          list.map((item, idx) => (
            <button
              key={`${item.e}-${idx}`}
              type="button"
              className="f3-u477-e"
              style={{ '--u477-d': idx } as React.CSSProperties}
              aria-label={item.e}
              onClick={() => handlePick(item.e)}
            >
              <span aria-hidden="true">{item.e}</span>
            </button>
          ))
        )}
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { askFtcAi } from '../features/ai/providers';
import './quick-ai-prompt-card.css';

const EXAMPLES = {
  Vietnamese: [
    'Robot FTC tối đa nặng bao nhiêu kg?',
    'Cách tune PIDF cho tay nâng Linear Slides?',
    'Đội F3DN #25152 có những thành tích gì?',
  ],
  English: [
    'What is the FTC robot size & weight limit?',
    'How to tune PIDF for Linear Slides?',
    'Tell me about Team F3DN #25152 achievements',
  ],
};

const CHIPS = {
  Vietnamese: ['Luật FTC', 'Code Mecanum', 'Đội F3DN'],
  English: ['FTC Rules', 'Mecanum Code', 'Team F3DN'],
};

const FILLS = {
  Vietnamese: [
    'Quy chuẩn kiểm định kích thước và cân nặng robot FTC?',
    'Cho mình xin công thức code Mecanum Drive trong Java FTC',
    'Giới thiệu về đội tuyển F3DN #25152 và các giải đấu đã tham gia',
  ],
  English: [
    'What are the FTC Robot Inspection size and weight limits?',
    'Show me the Java Mecanum Drive kinematics code for FTC',
    'Tell me about Team F3DN #25152 and their competition highlights',
  ],
};

function stripMarkdownForPreview(md: string): string {
  return md
    .replace(/```[\w+-]*\n?/g, '')
    .replace(/```/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,4}\s+/gm, '')
    .trim();
}

export const QuickAiPromptCard: React.FC = () => {
  const { lang } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [value, setValue] = useState('');
  const [placeholderText, setPlaceholderText] = useState('');
  const [phase, setPhase] = useState<'idle' | 'run' | 'done'>('idle');
  const [result, setResult] = useState<{
    question: string;
    answer: string;
    latencyMs?: number;
    thoughts?: string[];
  } | null>(null);

  const txRef = useRef<HTMLTextAreaElement | null>(null);
  const chipTimerRef = useRef<number>(0);
  const abortRef = useRef<AbortController | null>(null);

  // Lucian #233 animated typewriter placeholder loop
  useEffect(() => {
    if (value || phase !== 'idle') {
      setPlaceholderText('');
      return undefined;
    }

    const list = EXAMPLES[lang];
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let ex = 0;
    let pos = 0;
    let dir = 1;
    let timer = 0;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const chars = Array.from(list[ex]);
      if (reduced) {
        setPlaceholderText(list[ex]);
        ex = (ex + 1) % list.length;
        timer = window.setTimeout(tick, 2600);
        return;
      }

      pos += dir;
      setPlaceholderText(chars.slice(0, pos).join(''));

      let wait = 55;
      if (dir > 0 && pos >= chars.length) {
        dir = -1;
        wait = 1500;
      } else if (dir < 0 && pos <= 0) {
        dir = 1;
        ex = (ex + 1) % list.length;
        wait = 350;
      } else if (dir < 0) {
        wait = 22;
      }
      timer = window.setTimeout(tick, wait);
    };

    tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [value, phase, lang]);

  useEffect(
    () => () => {
      window.clearTimeout(chipTimerRef.current);
      abortRef.current?.abort();
    },
    []
  );

  const handleChipClick = (idx: number) => {
    window.clearTimeout(chipTimerRef.current);
    const full = FILLS[lang][idx] || '';
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      setValue(full);
      txRef.current?.focus({ preventScroll: true });
      return;
    }

    const chars = Array.from(full);
    let k = 0;
    setValue('');
    const step = () => {
      k += 1;
      setValue(chars.slice(0, k).join(''));
      if (k < chars.length) {
        chipTimerRef.current = window.setTimeout(step, 28);
      } else {
        txRef.current?.focus({ preventScroll: true });
      }
    };
    step();
  };

  const handleSubmit = async () => {
    const trimmed = value.trim();
    if (!trimmed || phase === 'run') return;

    window.clearTimeout(chipTimerRef.current);
    abortRef.current?.abort();

    const controller = new AbortController();
    abortRef.current = controller;

    setPhase('run');
    setResult({ question: trimmed, answer: '' });

    try {
      const res = await askFtcAi({
        prompt: trimmed,
        history: [],
        lang,
        modelId: 'openai-fast',
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setResult({
        question: trimmed,
        answer: res.content,
        latencyMs: res.meta.latencyMs,
        thoughts: res.meta.thoughts,
      });
      setPhase('done');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setPhase('idle');
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  const handleReset = () => {
    abortRef.current?.abort();
    setPhase('idle');
    setValue('');
    setResult(null);
    window.requestAnimationFrame(() => {
      txRef.current?.focus({ preventScroll: true });
    });
  };

  const handleOpenFullChat = () => {
    window.dispatchEvent(
      new CustomEvent('f3dn:open-ai', {
        detail: result?.answer ? { seedPair: result } : undefined,
      })
    );
  };

  const canGo = Boolean(value.trim()) && phase !== 'run';

  return (
    <div
      className={`f3-u233${phase === 'run' ? ' is-run' : ''}${phase === 'done' ? ' is-done' : ''}`}
    >
      <div className="f3-u233-g">
        <h3 className="f3-u233-h">
          {isVi ? 'Bạn muốn hỏi gì về FTC?' : 'Got an FTC question?'}
        </h3>
        <div className="f3-u233-s">
          {isVi
            ? 'Hỏi nhanh trợ lý AI của F3DN #25152'
            : 'Ask F3DN #25152 AI right here'}
        </div>

        <div className="f3-u233-bx">
          <div className="f3-u233-in">
            <textarea
              ref={txRef}
              className="f3-u233-tx"
              rows={2}
              value={value}
              data-lenis-prevent
              aria-label={isVi ? 'Nhập câu hỏi về FTC' : 'Ask an FTC question'}
              onChange={(e) => {
                window.clearTimeout(chipTimerRef.current);
                setValue(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
            />
            {!value && phase === 'idle' && (
              <span className="f3-u233-ph" aria-hidden="true">
                {placeholderText}
              </span>
            )}
            <button
              type="button"
              className="f3-u233-go"
              aria-label={isVi ? 'Gửi câu hỏi' : 'Send question'}
              disabled={!canGo}
              onClick={() => void handleSubmit()}
            >
              <svg viewBox="0 0 14 14" aria-hidden="true">
                <path
                  d="M7 12V2M2.5 6.5 7 2l4.5 4.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="f3-u233-sp" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          className="f3-u233-chs"
          role="group"
          aria-label={isVi ? 'Câu hỏi gợi ý' : 'Suggested prompts'}
        >
          {CHIPS[lang].map((label, idx) => (
            <button
              key={label}
              type="button"
              className="f3-u233-ch"
              onClick={() => handleChipClick(idx)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="f3-u233-gen-wrap">
        <div className="f3-u233-gen-inner">
          <div className="f3-u233-gen" aria-live="polite">
            <div className="f3-u233-gh">
              <i aria-hidden="true" />
              <span>
                {phase === 'run'
                  ? isVi
                    ? 'Đang suy nghĩ…'
                    : 'Thinking…'
                  : isVi
                    ? 'F3DN FTC AI đã trả lời'
                    : 'F3DN FTC AI answered'}
              </span>
            </div>
            <div className="f3-u233-gs">{result?.question || ''}</div>

            {phase === 'run' && (
              <>
                <div className="f3-u233-ln" style={{ width: '92%' }} />
                <div className="f3-u233-ln" style={{ width: '74%' }} />
                <div className="f3-u233-ln" style={{ width: '84%' }} />
              </>
            )}

            {phase === 'done' && result?.answer && (
              <>
                <div className="f3-u233-ans" data-lenis-prevent>
                  {stripMarkdownForPreview(result.answer)}
                </div>
                <div className="f3-u233-foot">
                  <button
                    type="button"
                    className="f3-u233-chat"
                    onClick={handleOpenFullChat}
                  >
                    {isVi ? 'Mở khung chat' : 'Open full chat'}
                  </button>
                  <button
                    type="button"
                    className="f3-u233-nw"
                    onClick={handleReset}
                  >
                    {isVi ? 'Câu hỏi mới' : 'New question'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

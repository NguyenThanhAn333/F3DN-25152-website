import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface ComposerModelOption {
  modelId: string;
  label: string;
}

export interface AiPromptComposerProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: (finalPrompt: string) => void;
  onStop: () => void;
  isGenerating: boolean;
  placeholder: string;
  isVi: boolean;
  models: ComposerModelOption[];
  activeModelId: string;
  activeFallbackLabel: string;
  onSelectModel: (modelId: string) => void;
  onOpenModelsTab: () => void;
}

interface AttachedFile {
  name: string;
  content: string;
}

const LINE_HEIGHT = 22;
const MAX_HEIGHT = LINE_HEIGHT * 4;

export const AiPromptComposer: React.FC<AiPromptComposerProps> = ({
  value,
  onChange,
  onSubmit,
  onStop,
  isGenerating,
  placeholder,
  isVi,
  models,
  activeModelId,
  activeFallbackLabel,
  onSelectModel,
  onOpenModelsTab,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const sendRef = useRef<HTMLButtonElement | null>(null);
  const mvRef = useRef<HTMLSpanElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const prevReadyRef = useRef(false);
  const prevGenRef = useRef(isGenerating);
  const prevLabelRef = useRef<string>('');

  const [attachedFile, setAttachedFile] = useState<AttachedFile | null>(null);
  const [liveText, setLiveText] = useState('');

  const activeIdx = models.findIndex((m) => m.modelId === activeModelId);
  const resolvedLabel =
    activeIdx >= 0
      ? models[activeIdx].label
      : models[0]?.label || activeFallbackLabel;

  const isReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const grow = useCallback(() => {
    const ta = taRef.current;
    if (!ta) return;
    const h0 = ta.offsetHeight || LINE_HEIGHT;
    ta.style.transition = 'none';
    ta.style.height = '0px';
    const sh = ta.scrollHeight;
    const nextH = Math.max(LINE_HEIGHT, Math.min(MAX_HEIGHT, sh));
    ta.style.height = `${h0}px`;
    void ta.offsetHeight;
    ta.style.transition = '';
    ta.style.height = `${nextH}px`;
    ta.style.overflowY = sh > MAX_HEIGHT ? 'auto' : 'hidden';
  }, []);

  const bump = useCallback((scaleDip: number) => {
    const btn = sendRef.current;
    if (!btn || isReducedMotion() || typeof btn.animate !== 'function') return;
    btn.animate(
      [
        { transform: 'scale(1)' },
        { transform: `scale(${scaleDip})`, offset: 0.35 },
        { transform: 'scale(1.06)', offset: 0.7 },
        { transform: 'scale(1)' },
      ],
      { duration: 460, easing: 'ease-out' }
    );
  }, []);

  const fly = useCallback((text: string) => {
    const root = rootRef.current;
    const box = boxRef.current;
    const ta = taRef.current;
    if (!root || !box || !ta || !text.trim() || isReducedMotion()) return;
    const ghost = document.createElement('div');
    ghost.className = 'f3-u452-fly';
    ghost.textContent = text.slice(0, 220);
    ghost.style.left = `${box.offsetLeft + ta.offsetLeft}px`;
    ghost.style.top = `${box.offsetTop + ta.offsetTop}px`;
    ghost.style.width = `${ta.clientWidth}px`;
    root.appendChild(ghost);
    if (typeof ghost.animate === 'function') {
      const anim = ghost.animate(
        [
          { opacity: 1, transform: 'none', filter: 'blur(0)' },
          {
            opacity: 0,
            transform: 'translateY(-22px) scale(.97)',
            filter: 'blur(3px)',
          },
        ],
        {
          duration: 420,
          easing: 'cubic-bezier(.3,.6,.3,1)',
          fill: 'forwards',
        }
      );
      anim.onfinish = () => ghost.remove();
    } else {
      ghost.remove();
    }
  }, []);

  // Re-measure textarea height when value changes
  useEffect(() => {
    grow();
  }, [value, grow]);

  const canSend = Boolean(value.trim() || attachedFile);

  // Micro-bounce send button when transitioning from empty -> ready
  useEffect(() => {
    if (canSend && !prevReadyRef.current && !isGenerating) {
      bump(0.86);
    }
    prevReadyRef.current = canSend;
  }, [canSend, isGenerating, bump]);

  // Micro-bounce and live status when generation finishes
  useEffect(() => {
    if (prevGenRef.current && !isGenerating) {
      bump(0.9);
      setLiveText(isVi ? 'Đã hoàn tất phản hồi' : 'Response complete');
    } else if (!prevGenRef.current && isGenerating) {
      setLiveText(isVi ? 'Đang tạo phản hồi…' : 'Generating a response');
    }
    prevGenRef.current = isGenerating;
  }, [isGenerating, isVi, bump]);

  // Lucian #452 vertical rolling model switcher + animated width
  const fitModelWidth = useCallback((el?: HTMLElement | null) => {
    const mv = mvRef.current;
    if (!mv) return;
    const target = el || (mv.querySelector('b:not(.is-out)') as HTMLElement | null);
    if (target && target.offsetWidth) {
      mv.style.width = `${target.offsetWidth}px`;
    }
  }, []);

  useEffect(() => {
    const mv = mvRef.current;
    if (!mv) return;

    if (!prevLabelRef.current) {
      mv.textContent = '';
      const b = document.createElement('b');
      b.textContent = resolvedLabel;
      mv.appendChild(b);
      fitModelWidth(b);
      prevLabelRef.current = resolvedLabel;
      if (document.fonts?.ready) {
        document.fonts.ready.then(() => {
          if (rootRef.current?.isConnected) fitModelWidth();
        });
      }
      return;
    }

    if (prevLabelRef.current === resolvedLabel) return;
    prevLabelRef.current = resolvedLabel;

    const old = mv.querySelector('b:not(.is-out)') as HTMLElement | null;
    const nb = document.createElement('b');
    nb.textContent = resolvedLabel;
    nb.className = 'is-in';
    mv.appendChild(nb);
    fitModelWidth(nb);
    void nb.offsetWidth;
    nb.className = '';

    if (old) {
      old.className = 'is-out';
      const rm = isReducedMotion();
      window.setTimeout(() => {
        old.remove();
      }, rm ? 0 : 500);
    }
  }, [resolvedLabel, fitModelWidth]);

  const handleModelPillClick = () => {
    if (models.length <= 1) {
      onOpenModelsTab();
      return;
    }
    const nextIdx = (activeIdx >= 0 ? activeIdx + 1 : 0) % models.length;
    const next = models[nextIdx];
    onSelectModel(next.modelId);
    setLiveText(`${isVi ? 'Model: ' : 'Model: '}${next.label}`);
  };

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setAttachedFile({
        name: file.name,
        content: text.slice(0, 8000),
      });
      taRef.current?.focus({ preventScroll: true });
    } catch {
      // Ignore unreadable file
    }
  };

  const handleTriggerSubmit = () => {
    if (isGenerating) {
      bump(0.9);
      setLiveText(isVi ? 'Đã dừng phản hồi' : 'Generation stopped');
      onStop();
      return;
    }
    if (!canSend) return;

    const rawInput = value.trim();
    const ext = attachedFile?.name.split('.').pop()?.toLowerCase() || '';
    const langTag =
      ext === 'java' || ext === 'kt' || ext === 'json' || ext === 'xml' || ext === 'md'
        ? ext
        : '';

    let finalPrompt = rawInput;
    if (attachedFile) {
      const lead =
        rawInput ||
        (isVi
          ? `Hãy phân tích tệp đính kèm \`${attachedFile.name}\`:`
          : `Please analyze the attached file \`${attachedFile.name}\`:`);
      finalPrompt = `${lead}\n\n\`\`\`${langTag}\n// File: ${attachedFile.name}\n${attachedFile.content}\n\`\`\``;
    }

    if (rawInput) {
      fly(rawInput);
    }
    setAttachedFile(null);
    onChange('');
    bump(0.82);
    onSubmit(finalPrompt);
  };

  return (
    <div ref={rootRef} className={`f3-u452${isGenerating ? ' is-gen' : ''}`}>
      <div
        ref={boxRef}
        className="f3-u452-box"
        onMouseDown={(e) => {
          if (e.target === boxRef.current) {
            e.preventDefault();
            taRef.current?.focus({ preventScroll: true });
          }
        }}
      >
        <i className="f3-u452-glow" aria-hidden="true" />

        {attachedFile && (
          <div className="f3-u452-file">
            <span className="f3-u452-file__name" title={attachedFile.name}>
              {attachedFile.name}
            </span>
            <button
              type="button"
              className="f3-u452-file__rm"
              aria-label={isVi ? 'Bỏ tệp đính kèm' : 'Remove attachment'}
              onClick={() => setAttachedFile(null)}
            >
              ×
            </button>
          </div>
        )}

        <textarea
          ref={taRef}
          className="f3-u452-ta"
          rows={1}
          value={value}
          spellCheck={false}
          aria-label={isVi ? 'Câu hỏi FTC' : 'FTC Prompt'}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!isGenerating) handleTriggerSubmit();
            } else if (e.key === 'Escape' && isGenerating) {
              e.preventDefault();
              e.stopPropagation();
              onStop();
            }
          }}
        />

        <input
          ref={fileInputRef}
          type="file"
          accept=".java,.kt,.txt,.md,.json,.csv,.xml,.gradle"
          hidden
          onChange={(e) => void handleAttachFile(e)}
        />

        <div className="f3-u452-bar">
          <button
            type="button"
            className="f3-u452-add"
            aria-label={isVi ? 'Đính kèm file code / ghi chú' : 'Attach code or notes file'}
            title={isVi ? 'Đính kèm file (.java, .kt, .txt, .md, .json)' : 'Attach file (.java, .kt, .txt, .md, .json)'}
            onClick={() => fileInputRef.current?.click()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>

          <button
            type="button"
            className="f3-u452-md"
            aria-label={`Model: ${resolvedLabel}`}
            title={
              models.length > 1
                ? isVi
                  ? 'Bấm để đổi nhanh model AI'
                  : 'Click to cycle AI model'
                : isVi
                  ? 'Mở cài đặt Models & API'
                  : 'Open Models & API settings'
            }
            onClick={handleModelPillClick}
          >
            <span ref={mvRef} className="f3-u452-mv" />
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m7 10 5 5 5-5" />
            </svg>
          </button>

          <button
            ref={sendRef}
            type="button"
            className="f3-u452-send"
            aria-label={
              isGenerating
                ? isVi
                  ? 'Dừng tạo phản hồi'
                  : 'Stop generating'
                : isVi
                  ? 'Gửi câu hỏi'
                  : 'Send'
            }
            aria-disabled={isGenerating || canSend ? 'false' : 'true'}
            onClick={handleTriggerSubmit}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 19V5.5M6 11l6-6 6 6" />
            </svg>
            <i className="f3-u452-sq" aria-hidden="true" />
          </button>
        </div>
      </div>

      <p className="f3-u452-live" role="status">
        {liveText}
      </p>
    </div>
  );
};

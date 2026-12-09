import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  PaperPlaneSendButton,
  PaperPlaneSky,
  usePaperPlaneFlight,
} from './PaperPlaneFlight';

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
  onSelectModel: (modelId: string) => void;
  autoFocusOpen?: boolean;
}

interface AttachedChatFile {
  id: string;
  name: string;
  size: number;
  ext: string;
  textContent?: string;
  previewUrl?: string;
}

const LINE_HEIGHT = 22;
const MAX_HEIGHT = LINE_HEIGHT * 4;
const MAX_FILES = 4;
const MAX_TEXT_CHARS = 8000;

const TEXT_EXTENSIONS = new Set([
  'java',
  'kt',
  'kts',
  'py',
  'c',
  'cpp',
  'cc',
  'h',
  'hpp',
  'ts',
  'tsx',
  'js',
  'jsx',
  'txt',
  'md',
  'json',
  'csv',
  'xml',
  'gradle',
  'yml',
  'yaml',
  'log',
  'html',
  'css',
  'properties',
  'toml',
]);

function formatFileSize(bytes: number): string {
  return bytes >= 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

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
  onSelectModel,
  autoFocusOpen = false,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const sendRef = useRef<HTMLButtonElement | null>(null);
  const mvRef = useRef<HTMLSpanElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const flight = usePaperPlaneFlight();
  const setRootRef = useCallback(
    (el: HTMLDivElement | null) => {
      rootRef.current = el;
      (flight.stageRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
    },
    [flight.stageRef]
  );

  const prevReadyRef = useRef(false);
  const prevGenRef = useRef(isGenerating);
  const prevLabelRef = useRef<string>('');

  const [attachedFiles, setAttachedFiles] = useState<AttachedChatFile[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [liveText, setLiveText] = useState('');

  const activeIdx = models.findIndex((m) => m.modelId === activeModelId);
  const resolvedLabel =
    activeIdx >= 0 ? models[activeIdx].label : models[0]?.label || 'GPT-6 Fast';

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

  useEffect(() => {
    grow();
  }, [value, grow]);

  useEffect(() => {
    if (!autoFocusOpen) return undefined;
    const rm = isReducedMotion();
    const timer = window.setTimeout(() => {
      taRef.current?.focus({ preventScroll: true });
    }, rm ? 0 : 320);
    return () => window.clearTimeout(timer);
  }, [autoFocusOpen]);

  const canSend = Boolean(value.trim() || attachedFiles.length > 0);

  useEffect(() => {
    if (canSend && !prevReadyRef.current && !isGenerating) {
      bump(0.86);
    }
    prevReadyRef.current = canSend;
  }, [canSend, isGenerating, bump]);

  useEffect(() => {
    if (prevGenRef.current && !isGenerating) {
      bump(0.9);
      setLiveText(isVi ? 'Đã hoàn tất phản hồi' : 'Response complete');
    } else if (!prevGenRef.current && isGenerating) {
      setLiveText(isVi ? 'Đang tạo phản hồi…' : 'Generating a response');
    }
    prevGenRef.current = isGenerating;
  }, [isGenerating, isVi, bump]);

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

  const ingestFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const incoming = Array.from(fileList).slice(0, MAX_FILES);
      const parsed: AttachedChatFile[] = await Promise.all(
        incoming.map(async (file) => {
          const id = `af-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const ext = (file.name.split('.').pop() || 'file').toLowerCase();
          const isTextLike =
            TEXT_EXTENSIONS.has(ext) ||
            file.type.startsWith('text/') ||
            file.type === 'application/json' ||
            file.type === 'application/xml';

          let textContent: string | undefined;
          let previewUrl: string | undefined;

          if (isTextLike && file.size <= 512 * 1024) {
            try {
              const txt = await file.text();
              textContent = txt.slice(0, MAX_TEXT_CHARS);
            } catch {
              textContent = undefined;
            }
          } else if (file.type.startsWith('image/') && file.size <= 4 * 1024 * 1024) {
            previewUrl = await new Promise<string | undefined>((resolve) => {
              const reader = new FileReader();
              reader.onload = () =>
                resolve(typeof reader.result === 'string' ? reader.result : undefined);
              reader.onerror = () => resolve(undefined);
              reader.readAsDataURL(file);
            });
          }

          return {
            id,
            name: file.name,
            size: file.size || 1024,
            ext,
            textContent,
            previewUrl,
          };
        })
      );

      setAttachedFiles((prev) => [...prev, ...parsed].slice(-MAX_FILES));
      setLiveText(
        isVi
          ? `Đã tải lên ${parsed.length} tệp`
          : `Uploaded ${parsed.length} file${parsed.length > 1 ? 's' : ''}`
      );
      taRef.current?.focus({ preventScroll: true });
    },
    [isVi]
  );

  const handleModelPillClick = () => {
    if (models.length <= 1) return;
    const nextIdx = (activeIdx >= 0 ? activeIdx + 1 : 0) % models.length;
    const next = models[nextIdx];
    onSelectModel(next.modelId);
    setLiveText(`Model: ${next.label}`);
  };

  const handleTriggerSubmit = () => {
    if (isGenerating) {
      bump(0.9);
      setLiveText(isVi ? 'Đã dừng phản hồi' : 'Generation stopped');
      onStop();
      return;
    }
    const trimmed = value.trim();
    if (!trimmed && attachedFiles.length === 0) return;

    let finalPrompt = trimmed;
    if (attachedFiles.length > 0) {
      const lead =
        trimmed ||
        (isVi
          ? `Hãy phân tích ${attachedFiles.length} tệp mình vừa tải lên:`
          : `Please analyze the ${attachedFiles.length} uploaded file(s):`);

      const blocks = attachedFiles.map((f) => {
        if (f.textContent !== undefined) {
          const langTag = TEXT_EXTENSIONS.has(f.ext) ? f.ext : '';
          return `\`\`\`${langTag}\n// File: ${f.name} (${formatFileSize(f.size)})\n${f.textContent}\n\`\`\``;
        }
        return `- **${f.name}** (${f.ext.toUpperCase()} · ${formatFileSize(f.size)})`;
      });

      finalPrompt = `${lead}\n\n${blocks.join('\n\n')}`;
    }

    if (trimmed) {
      fly(trimmed);
    }
    void flight.launch();
    setAttachedFiles([]);
    onChange('');
    bump(0.82);
    onSubmit(finalPrompt);
  };

  return (
    <div
      ref={setRootRef}
      className={`f3-u452${isGenerating ? ' is-gen' : ''}${isDragOver ? ' is-drag' : ''}`}
    >
      <PaperPlaneSky controller={flight} />
      <div
        ref={boxRef}
        className="f3-u452-box"
        onMouseDown={(e) => {
          if (e.target === boxRef.current) {
            e.preventDefault();
            taRef.current?.focus({ preventScroll: true });
          }
        }}
        onDragEnter={(e) => {
          e.preventDefault();
          dragDepthRef.current += 1;
          setIsDragOver(true);
        }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => {
          dragDepthRef.current -= 1;
          if (dragDepthRef.current <= 0) {
            dragDepthRef.current = 0;
            setIsDragOver(false);
          }
        }}
        onDrop={(e) => {
          e.preventDefault();
          dragDepthRef.current = 0;
          setIsDragOver(false);
          void ingestFiles(e.dataTransfer.files);
        }}
      >
        <i className="f3-u452-glow" aria-hidden="true" />

        {attachedFiles.length > 0 && (
          <div className="f3-u452-files" aria-label={isVi ? 'Tệp đính kèm' : 'Attached files'}>
            {attachedFiles.map((file) => (
              <div key={file.id} className="f3-u452-file">
                {file.previewUrl ? (
                  <img
                    src={file.previewUrl}
                    alt={file.name}
                    className="f3-u452-file__thumb"
                  />
                ) : (
                  <span className="f3-u452-file__ext" aria-hidden="true">
                    {file.ext.slice(0, 4).toUpperCase()}
                  </span>
                )}
                <span className="f3-u452-file__meta">
                  <span className="f3-u452-file__name" title={file.name}>
                    {file.name}
                  </span>
                  <small>{formatFileSize(file.size)}</small>
                </span>
                <button
                  type="button"
                  className="f3-u452-file__rm"
                  aria-label={isVi ? `Bỏ tệp ${file.name}` : `Remove ${file.name}`}
                  onClick={() =>
                    setAttachedFiles((prev) => prev.filter((item) => item.id !== file.id))
                  }
                >
                  ×
                </button>
              </div>
            ))}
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
          multiple
          hidden
          aria-hidden="true"
          onChange={(e) => {
            void ingestFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="f3-u452-bar">
          <button
            type="button"
            className="f3-u452-add"
            aria-label={isVi ? 'Tải tệp lên' : 'Upload files'}
            title={isVi ? 'Tải tệp lên (.java, .kt, .txt, .pdf, ảnh...)' : 'Upload files (.java, .kt, .txt, .pdf, images...)'}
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
            title={isVi ? 'Bấm để đổi model miễn phí' : 'Click to switch free model'}
            onClick={handleModelPillClick}
          >
            <span ref={mvRef} className="f3-u452-mv" />
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m7 10 5 5 5-5" />
            </svg>
          </button>

          {!isGenerating && (
            <span className="f3-u452-plane" data-ready={canSend ? 'true' : 'false'}>
              <PaperPlaneSendButton
                controller={flight}
                type="button"
                disabled={!canSend}
                ariaLabel={isVi ? 'Gửi câu hỏi' : 'Send'}
                onClick={handleTriggerSubmit}
              />
            </span>
          )}
          <button
            ref={sendRef}
            type="button"
            hidden={!isGenerating}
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

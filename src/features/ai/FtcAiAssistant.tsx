import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ASSET_BASE } from '../../data/content';
import { apiClient } from '../../services/apiClient';
import { useAppStore } from '../../store/appStore';
import { buildKnowledgeCorpus, retrieveRelevantDocs } from './knowledgeBase';
import { askFtcAi, FREE_AI_MODELS } from './providers';
import { AiPromptComposer } from '../../ui/AiPromptComposer';
import { ThinkingTrace } from '../../ui/ThinkingTrace';
import type { AiChatMessage, AiMessageMeta, FreeModelId } from './types';
import './ftc-ai-assistant.css';

const CHAT_STORAGE_KEY = 'f3dn_ftc_ai_chat_v2';
const FAB_POS_STORAGE_KEY = 'f3dn_ftc_ai_fab_pos_v1';
const FAB_WIDTH = 156;
const FAB_HEIGHT = 52;
const FAB_EDGE_PAD = 10;
const F3DN_LOGO_URL = `${ASSET_BASE}/F3DN%20logo.jpg`;

interface FabPos {
  x: number;
  y: number;
}

function clampFabPos(pos: FabPos): FabPos {
  if (typeof window === 'undefined') return pos;
  const maxX = Math.max(FAB_EDGE_PAD, window.innerWidth - FAB_WIDTH - FAB_EDGE_PAD);
  const maxY = Math.max(FAB_EDGE_PAD, window.innerHeight - FAB_HEIGHT - FAB_EDGE_PAD);
  return {
    x: Math.min(Math.max(FAB_EDGE_PAD, pos.x), maxX),
    y: Math.min(Math.max(FAB_EDGE_PAD, pos.y), maxY),
  };
}

function loadInitialFabPos(): FabPos | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FAB_POS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FabPos>;
    if (typeof parsed.x === 'number' && typeof parsed.y === 'number' && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
      return clampFabPos({ x: parsed.x, y: parsed.y });
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

const QUICK_PROMPTS = {
  Vietnamese: [
    'Luật kiểm định kích thước & cân nặng robot FTC?',
    'Cách tune PIDF cho tay nâng Linear Slides?',
    'Công thức code Mecanum Drive trong Java FTC?',
    'Bí quyết đạt Inspire Award & viết Engineering Portfolio?',
    'Đội F3DN #25152 có hoạt động & thành tích gì?',
  ],
  English: [
    'FTC Robot Inspection size & weight limits?',
    'How to tune PIDF for Linear Slides?',
    'Java Mecanum Drive code for FTC?',
    'How to win Inspire Award & structure Engineering Portfolio?',
    'Tell me about Team F3DN #25152',
  ],
};

interface StreamState {
  id: string;
  fullText: string;
  visibleText: string;
  createdAt: string;
  meta: AiMessageMeta;
}

function loadInitialMessages(): AiChatMessage[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as AiChatMessage[]).slice(-30) : [];
  } catch {
    return [];
  }
}

function renderPlainRun(text: string, animateWords: boolean, keyRef: { current: number }): React.ReactNode[] {
  if (!animateWords) return [text];
  return text.split(/(\s+)/).map((part) => {
    const key = keyRef.current++;
    if (!part) return null;
    if (/^\s+$/.test(part)) return <React.Fragment key={key}>{part}</React.Fragment>;
    return (
      <span key={key} className="f3-u086-w">
        {part}
      </span>
    );
  });
}

function renderInlineMarkdown(text: string, animateWords = false): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*|(?<![\w])_[^_\n]+_(?![\w]))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = pattern.exec(text);
  const keyRef = { current: 0 };

  while (match) {
    if (match.index > lastIndex) {
      nodes.push(...renderPlainRun(text.slice(lastIndex, match.index), animateWords, keyRef));
    }
    const token = match[0];
    const key = keyRef.current++;
    const cls = animateWords ? 'f3-u086-w' : undefined;
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className={cls}>
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={key} className={cls}>
          {token.slice(1, -1)}
        </code>
      );
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      nodes.push(
        <em key={key} className={cls}>
          {token.slice(1, -1)}
        </em>
      );
    } else {
      nodes.push(token);
    }
    lastIndex = match.index + token.length;
    match = pattern.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(...renderPlainRun(text.slice(lastIndex), animateWords, keyRef));
  }
  return nodes;
}

const MarkdownContent: React.FC<{
  text: string;
  onCopyCode: (code: string) => void;
  isVi: boolean;
  isStreaming?: boolean;
  isStopped?: boolean;
}> = ({ text, onCopyCode, isVi, isStreaming = false, isStopped = false }) => {
  const balancedText = useMemo(() => {
    if (!isStreaming) return text;
    const fenceCount = (text.match(/```/g) || []).length;
    return fenceCount % 2 === 1 ? `${text}\n\`\`\`` : text;
  }, [text, isStreaming]);

  const segments = useMemo(() => {
    const out: Array<{ type: 'text' | 'code'; lang?: string; body: string }> = [];
    const fence = /```([\w+-]*)\n([\s\S]*?)```/g;
    let last = 0;
    let m: RegExpExecArray | null = fence.exec(balancedText);

    while (m) {
      if (m.index > last) {
        out.push({ type: 'text', body: balancedText.slice(last, m.index) });
      }
      out.push({ type: 'code', lang: m[1] || 'code', body: m[2].trimEnd() });
      last = m.index + m[0].length;
      m = fence.exec(balancedText);
    }
    if (last < balancedText.length) {
      out.push({ type: 'text', body: balancedText.slice(last) });
    }
    return out;
  }, [balancedText]);

  return (
    <div className="ftc-ai-md">
      {segments.map((seg, idx) => {
        const isLastSeg = idx === segments.length - 1;
        if (seg.type === 'code') {
          return (
            <div key={idx} className="ftc-ai-codeblock">
              <div className="ftc-ai-codeblock__bar">
                <span>{seg.lang}</span>
                <button
                  type="button"
                  className="ftc-ai-mini-btn"
                  onClick={() => onCopyCode(seg.body)}
                >
                  {isVi ? 'Chép code' : 'Copy code'}
                </button>
              </div>
              <pre>
                <code>
                  {seg.body}
                  {isStreaming && isLastSeg && (
                    <span className="f3-u086-caret" aria-hidden="true" />
                  )}
                </code>
              </pre>
            </div>
          );
        }

        const lines = seg.body.split('\n');
        const blocks: React.ReactNode[] = [];
        let listItems: string[] = [];
        let listOrdered = false;

        const nonEmptyLineIndices: number[] = [];
        lines.forEach((raw, i) => {
          if (raw.trim()) nonEmptyLineIndices.push(i);
        });
        const lastNonEmptyIdx = nonEmptyLineIndices[nonEmptyLineIndices.length - 1] ?? -1;

        const flushList = (keyPrefix: string, appendCaret = false) => {
          if (listItems.length === 0) return;
          if (listOrdered) {
            blocks.push(
              <ol key={`${keyPrefix}-ol`}>
                {listItems.map((item, li) => (
                  <li key={li}>
                    {renderInlineMarkdown(item, isStreaming)}
                    {appendCaret && li === listItems.length - 1 && (
                      <span className="f3-u086-caret" aria-hidden="true" />
                    )}
                  </li>
                ))}
              </ol>
            );
          } else {
            blocks.push(
              <ul key={`${keyPrefix}-ul`}>
                {listItems.map((item, li) => (
                  <li key={li}>
                    {renderInlineMarkdown(item, isStreaming)}
                    {appendCaret && li === listItems.length - 1 && (
                      <span className="f3-u086-caret" aria-hidden="true" />
                    )}
                  </li>
                ))}
              </ul>
            );
          }
          listItems = [];
        };

        lines.forEach((rawLine, li) => {
          const line = rawLine.trim();
          const showCaretHere = isStreaming && isLastSeg && li === lastNonEmptyIdx;
          if (!line) {
            flushList(`${idx}-${li}`);
            return;
          }
          if (/^#{1,4}\s+/.test(line)) {
            flushList(`${idx}-${li}`);
            blocks.push(
              <p key={`${idx}-${li}`} className="ftc-ai-md__heading">
                <strong>{renderInlineMarkdown(line.replace(/^#{1,4}\s+/, ''), isStreaming)}</strong>
                {showCaretHere && <span className="f3-u086-caret" aria-hidden="true" />}
              </p>
            );
          } else if (/^[-*•]\s+/.test(line)) {
            if (listItems.length > 0 && listOrdered) flushList(`${idx}-${li}-sw`);
            listOrdered = false;
            listItems.push(line.replace(/^[-*•]\s+/, ''));
          } else if (/^\d+\.\s+/.test(line)) {
            if (listItems.length > 0 && !listOrdered) flushList(`${idx}-${li}-sw`);
            listOrdered = true;
            listItems.push(line.replace(/^\d+\.\s+/, ''));
          } else {
            flushList(`${idx}-${li}`);
            blocks.push(
              <p key={`${idx}-${li}`}>
                {renderInlineMarkdown(line, isStreaming)}
                {showCaretHere && <span className="f3-u086-caret" aria-hidden="true" />}
              </p>
            );
          }
        });
        flushList(`${idx}-end`, isStreaming && isLastSeg && listItems.length > 0);

        return <React.Fragment key={idx}>{blocks}</React.Fragment>;
      })}

      {isStopped && (
        <span className="f3-u086-stop">
          {isVi ? '— Đã dừng tại đây' : '— Stopped here'}
        </span>
      )}
    </div>
  );
};

export const FtcAiAssistant: React.FC = () => {
  const { lang, pushToast, user } = useAppStore();
  const isVi = lang === 'Vietnamese';
  const panelId = useId();
  const hydratedRef = useRef(false);
  const skipNextRemoteSaveRef = useRef(false);

  const [open, setOpen] = useState(false);
  const [wide, setWide] = useState(false);
  const [modelId, setModelId] = useState<FreeModelId>('openai-fast');
  const [messages, setMessages] = useState<AiChatMessage[]>(() => loadInitialMessages());
  const [fabPos, setFabPos] = useState<FabPos | null>(() => loadInitialFabPos());
  const [isDragging, setIsDragging] = useState(false);

  const [input, setInput] = useState('');
  const [activePrompt, setActivePrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [streamState, setStreamState] = useState<StreamState | null>(null);

  const fabRef = useRef<HTMLDivElement | null>(null);
  const openBtnRef = useRef<HTMLButtonElement | null>(null);
  const dragMovedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const streamTimerRef = useRef<number>(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const isBusy = loading || streamState !== null;

  useEffect(() => {
    if (!fabPos) return;
    try {
      window.localStorage.setItem(FAB_POS_STORAGE_KEY, JSON.stringify(fabPos));
    } catch {
      // ignore storage errors
    }
  }, [fabPos]);

  useEffect(() => {
    const onResize = () => {
      setFabPos((prev) => (prev ? clampFabPos(prev) : null));
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const startFabDrag = (e: React.PointerEvent<HTMLElement>, allowOpenPanel = false) => {
    if (e.button !== 0) return;
    if (allowOpenPanel && (e.target as HTMLElement).closest('button, a, input, textarea')) return;
    const fabEl = fabRef.current;
    if (!fabEl) return;

    const rect = fabEl.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = rect.left;
    const origY = rect.top;
    const maxW = allowOpenPanel ? rect.width : FAB_WIDTH;
    const maxH = allowOpenPanel ? rect.height : FAB_HEIGHT;
    let moved = false;
    dragMovedRef.current = false;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.hypot(dx, dy) > 5) {
        moved = true;
        dragMovedRef.current = true;
        setIsDragging(true);
      }
      if (!moved) return;
      const nextX = Math.min(
        Math.max(FAB_EDGE_PAD, origX + dx),
        Math.max(FAB_EDGE_PAD, window.innerWidth - maxW - FAB_EDGE_PAD)
      );
      const nextY = Math.min(
        Math.max(FAB_EDGE_PAD, origY + dy),
        Math.max(FAB_EDGE_PAD, window.innerHeight - maxH - FAB_EDGE_PAD)
      );
      setFabPos({ x: Math.round(nextX), y: Math.round(nextY) });
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setIsDragging(false);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { once: true });
    window.addEventListener('pointercancel', onUp, { once: true });
  };

  const fabInlineStyle = useMemo<React.CSSProperties | undefined>(() => {
    if (!fabPos) return undefined;
    if (typeof window === 'undefined') return undefined;
    if (!open) {
      return {
        left: `${fabPos.x}px`,
        top: `${fabPos.y}px`,
        right: 'auto',
        bottom: 'auto',
      };
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw <= 640) return undefined;
    const panelW = wide ? Math.min(700, vw - 32) : Math.min(410, vw - 28);
    const panelH = wide ? Math.min(700, vh - 44) : Math.min(580, vh - 44);
    const clampedLeft = Math.min(
      Math.max(12, fabPos.x - (panelW - FAB_WIDTH)),
      Math.max(12, vw - panelW - 12)
    );
    const clampedTop = Math.min(
      Math.max(12, fabPos.y - (panelH - FAB_HEIGHT)),
      Math.max(12, vh - panelH - 12)
    );
    return {
      left: `${Math.round(clampedLeft)}px`,
      top: `${Math.round(clampedTop)}px`,
      right: 'auto',
      bottom: 'auto',
    };
  }, [fabPos, open, wide]);

  // Sync open state to documentElement so Lucian #450 paired BackToTop ring hides smoothly
  useEffect(() => {
    document.documentElement.dataset.aiOpen = open ? 'true' : 'false';
    return () => {
      document.documentElement.dataset.aiOpen = 'false';
    };
  }, [open]);

  const handleClose = () => {
    setOpen(false);
    window.requestAnimationFrame(() => {
      openBtnRef.current?.focus({ preventScroll: true });
    });
  };

  // Hydrate AI bot conversation history from backend (merged with local cache)
  useEffect(() => {
    let active = true;
    hydratedRef.current = false;
    apiClient
      .getAiHistory()
      .then((res) => {
        if (!active) return;
        const remote = Array.isArray(res.messages) ? res.messages : [];
        if (remote.length > 0) {
          skipNextRemoteSaveRef.current = true;
          setMessages((prev) => {
            const seen = new Set<string>();
            const merged: AiChatMessage[] = [];
            for (const m of [...remote, ...prev]) {
              if (!seen.has(m.id)) {
                seen.add(m.id);
                merged.push(m);
              }
            }
            merged.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
            return merged.slice(-60);
          });
        }
        hydratedRef.current = true;
      })
      .catch(() => {
        hydratedRef.current = true;
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const recent = messages.slice(-60);
    try {
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(recent));
    } catch {
      // noop
    }
    if (!hydratedRef.current) return;
    if (skipNextRemoteSaveRef.current) {
      skipNextRemoteSaveRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      void apiClient.saveAiHistory(recent).catch(() => {});
    }, 350);
    return () => window.clearTimeout(timer);
  }, [messages]);

  useEffect(
    () => () => {
      window.clearTimeout(streamTimerRef.current);
      abortRef.current?.abort();
    },
    []
  );

  // Keyboard shortcuts: Alt+A toggle, Esc close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // Programmatic open trigger (from Ctrl+K Command Palette or FAQ Quick AI Card)
  useEffect(() => {
    const onOpenAi = (e: Event) => {
      const detail = (e as CustomEvent<{
        seedPair?: {
          question: string;
          answer: string;
          latencyMs?: number;
          thoughts?: string[];
        };
      }>).detail;
      if (detail?.seedPair) {
        const { question, answer, latencyMs, thoughts } = detail.seedPair;
        const now = new Date().toISOString();
        const stamp = Date.now();
        setMessages((prev) => {
          const last = prev[prev.length - 1];
          if (last?.role === 'assistant' && last.content === answer) return prev;
          return [
            ...prev,
            { id: `msg_${stamp}_u`, role: 'user', content: question, createdAt: now },
            {
              id: `msg_${stamp}_a`,
              role: 'assistant',
              content: answer,
              createdAt: now,
              meta: { model: 'openai-fast', latencyMs, thoughts },
            },
          ];
        });
      }
      setOpen(true);
    };
    window.addEventListener('f3dn:open-ai', onOpenAi);
    return () => window.removeEventListener('f3dn:open-ai', onOpenAi);
  }, []);

  // Auto-scroll messages
  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, loading, streamState?.visibleText, open]);

  const liveThinkingSteps = useMemo(() => {
    if (!loading) return [];
    const corpus = buildKnowledgeCorpus(lang);
    const matches = activePrompt ? retrieveRelevantDocs(activePrompt, corpus, 2) : [];
    const step1 = isVi
      ? 'Phân tích câu hỏi về FTC & đội tuyển F3DN #25152'
      : 'Analyzing FTC & Team F3DN #25152 question';
    const step2 =
      matches.length > 0
        ? isVi
          ? `Đối chiếu kiến thức: ${matches.map((m) => m.doc.title).join(' · ')}`
          : `Matching knowledge: ${matches.map((m) => m.doc.title).join(' · ')}`
        : isVi
          ? 'Tra cứu kiến thức chuyên môn FIRST Tech Challenge'
          : 'Searching FIRST Tech Challenge domain knowledge';
    const step3 = isVi ? 'Đang soạn câu trả lời…' : 'Composing answer…';
    return [step1, step2, step3];
  }, [loading, activePrompt, lang, isVi]);

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast({
        type: 'success',
        title: isVi ? 'Đã sao chép' : 'Copied',
      });
    } catch {
      pushToast({
        type: 'error',
        title: isVi ? 'Không thể sao chép' : 'Copy failed',
      });
    }
  };

  const startWordStream = (
    fullText: string,
    meta: AiMessageMeta,
    createdAt: string
  ) => {
    window.clearTimeout(streamTimerRef.current);
    const msgId = `msg_${Date.now()}_a`;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduced) {
      setMessages((prev) => [
        ...prev,
        { id: msgId, role: 'assistant', content: fullText, createdAt, meta },
      ]);
      return;
    }

    const chunks = fullText.match(/\S+\s*/g) || [fullText];
    const stepSize = Math.max(2, Math.ceil(chunks.length / 60));
    let cursor = Math.min(stepSize, chunks.length);

    const initialVisible = chunks.slice(0, cursor).join('');
    setStreamState({
      id: msgId,
      fullText,
      visibleText: initialVisible,
      createdAt,
      meta,
    });

    if (cursor >= chunks.length) {
      streamTimerRef.current = window.setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          { id: msgId, role: 'assistant', content: fullText, createdAt, meta },
        ]);
        setStreamState(null);
      }, 220);
      return;
    }

    const tick = () => {
      cursor = Math.min(cursor + stepSize, chunks.length);
      const nextVisible = chunks.slice(0, cursor).join('');
      if (cursor >= chunks.length) {
        setStreamState((prev) => (prev ? { ...prev, visibleText: fullText } : null));
        streamTimerRef.current = window.setTimeout(() => {
          setMessages((prev) => [
            ...prev,
            { id: msgId, role: 'assistant', content: fullText, createdAt, meta },
          ]);
          setStreamState(null);
        }, 280);
      } else {
        setStreamState((prev) => (prev ? { ...prev, visibleText: nextVisible } : null));
        streamTimerRef.current = window.setTimeout(tick, 34);
      }
    };

    streamTimerRef.current = window.setTimeout(tick, 34);
  };

  const runPrompt = async (prompt: string, baseHistory: AiChatMessage[]) => {
    setActivePrompt(prompt);
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await askFtcAi({
        prompt,
        history: baseHistory,
        lang,
        modelId,
        signal: controller.signal,
      });

      abortRef.current = null;
      setActivePrompt('');
      setLoading(false);
      startWordStream(response.content, response.meta, new Date().toISOString());
    } catch (err) {
      abortRef.current = null;
      setActivePrompt('');
      setLoading(false);
      if (err instanceof DOMException && err.name === 'AbortError') {
        pushToast({
          type: 'info',
          title: isVi ? 'Đã dừng phản hồi' : 'Generation stopped',
        });
      }
    }
  };

  const handleSend = async (overridePrompt?: string) => {
    const prompt = (overridePrompt ?? input).trim();
    if (!prompt || isBusy) return;

    const userMsg: AiChatMessage = {
      id: `msg_${Date.now()}_u`,
      role: 'user',
      content: prompt,
      createdAt: new Date().toISOString(),
    };

    const historyBefore = messages;
    setMessages((prev) => [...prev, userMsg]);
    if (!overridePrompt) setInput('');
    await runPrompt(prompt, historyBefore);
  };

  const handleStop = () => {
    if (loading) {
      abortRef.current?.abort();
      return;
    }
    if (streamState) {
      window.clearTimeout(streamTimerRef.current);
      const frozen = streamState;
      setStreamState(null);
      setMessages((prev) => [
        ...prev,
        {
          id: frozen.id,
          role: 'assistant',
          content: frozen.visibleText.trimEnd(),
          createdAt: frozen.createdAt,
          meta: { ...frozen.meta, stopped: true },
        },
      ]);
      pushToast({
        type: 'info',
        title: isVi ? 'Đã dừng phản hồi' : 'Generation stopped',
      });
    }
  };

  const handleRegenerate = () => {
    if (isBusy) return;
    let lastUserIdx = -1;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx < 0) return;

    const lastUser = messages[lastUserIdx];
    const historyBefore = messages.slice(0, lastUserIdx);
    const trimmedMessages = messages.slice(0, lastUserIdx + 1);
    setMessages(trimmedMessages);
    void runPrompt(lastUser.content, historyBefore);
  };

  const lastAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i].role === 'assistant') return messages[i].id;
    }
    return null;
  }, [messages]);

  return (
    <div
      className={`f3-u450${open ? ' is-open' : ''}${isDragging ? ' is-dragging' : ''}`}
      data-wide={wide ? 'true' : 'false'}
    >
      <div
        ref={fabRef}
        className="f3-u450-fab"
        style={fabInlineStyle}
      >
        <button
          ref={openBtnRef}
          type="button"
          className="f3-u450-open"
          aria-expanded={open ? 'true' : 'false'}
          aria-controls={panelId}
          aria-label={isVi ? 'Mở trợ lý hỏi đáp F3DN FTC AI (Alt+A)' : 'Open F3DN FTC AI Assistant (Alt+A)'}
          title={isVi ? 'F3DN FTC AI · Kéo để di chuyển · Alt+A' : 'F3DN FTC AI · Drag to move · Alt+A'}
          onPointerDown={(e) => startFabDrag(e, false)}
          onClick={() => {
            if (dragMovedRef.current) {
              dragMovedRef.current = false;
              return;
            }
            setOpen(true);
          }}
        >
          <span className="f3-u450-open__avatar">
            <img src={F3DN_LOGO_URL} alt="F3DN AI" draggable={false} />
            <span className="f3-u450-open__dot" aria-hidden="true" />
          </span>
          <span className="f3-u450-open__label">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 11.5a8.4 8.4 0 0 1-8.5 8.5 8.6 8.6 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 1 1 16.1-3.8Z" />
            </svg>
            <span>{isVi ? 'Hỏi đáp AI' : 'Ask AI'}</span>
          </span>
        </button>

        <section
          id={panelId}
          className="f3-u450-p"
          role="dialog"
          aria-hidden={!open}
          aria-label={isVi ? 'Trợ lý hỏi đáp FTC F3DN' : 'F3DN FTC Q&A Assistant'}
        >
          <header
            className="f3-u215-wh"
            style={{ '--i': 0 } as React.CSSProperties}
            onPointerDown={(e) => startFabDrag(e, true)}
          >
            <div className="f3-u215-wh-top">
              <div className="f3-u215-fs" aria-hidden="true">
                <span className="f3-u215-fs-logo">
                  <img src={F3DN_LOGO_URL} alt="" />
                </span>
                <i style={{ background: '#495B7D' }}>F3</i>
                <i style={{ background: '#23354D' }}>AI</i>
              </div>

              <div className="ftc-ai-header-actions">
                {(messages.length > 0 || streamState) && (
                  <button
                    type="button"
                    className="ftc-ai-icon-btn f3-u215-hbtn"
                    tabIndex={open ? 0 : -1}
                    onClick={() => {
                      window.clearTimeout(streamTimerRef.current);
                      abortRef.current?.abort();
                      setStreamState(null);
                      setLoading(false);
                      setMessages([]);
                      void apiClient.clearAiHistory().catch(() => {});
                    }}
                    title={isVi ? 'Xoá đoạn chat' : 'Clear chat'}
                    aria-label={isVi ? 'Xoá đoạn chat' : 'Clear chat'}
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                      <path
                        d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                )}
                <button
                  type="button"
                  className="ftc-ai-icon-btn f3-u215-hbtn"
                  tabIndex={open ? 0 : -1}
                  onClick={() => setWide((w) => !w)}
                  title={wide ? (isVi ? 'Thu gọn' : 'Compact') : isVi ? 'Mở rộng' : 'Expand'}
                  aria-label={wide ? 'Compact view' : 'Expand view'}
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                    {wide ? (
                      <path
                        d="M9 9H4V4M15 9h5V4M9 15H4v5M15 15h5v5"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    ) : (
                      <path
                        d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}
                  </svg>
                </button>
                <button
                  type="button"
                  className="ftc-ai-icon-btn f3-u215-hbtn"
                  tabIndex={open ? 0 : -1}
                  onClick={handleClose}
                  title={isVi ? 'Đóng (Esc)' : 'Close (Esc)'}
                  aria-label={isVi ? 'Đóng' : 'Close'}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M6 6l12 12M18 6L6 18"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>
            </div>

            <b className="f3-u215-title">
              {isVi ? 'F3DN FTC AI có thể giúp gì?' : 'How can F3DN AI help?'}
            </b>
            <small className="f3-u215-sub">
              {isVi
                ? 'Trực tuyến · Giải đáp FTC & F3DN #25152'
                : 'Online · FTC & F3DN #25152 Q&A'}
            </small>
          </header>

          <div
            className="ftc-ai-messages"
            aria-live="polite"
            data-lenis-prevent
            style={{ '--i': 1 } as React.CSSProperties}
          >
            {messages.length === 0 && !loading && !streamState && (
              <div className="f3-u215-welcome">
                <div className="f3-u215-b bt">
                  {isVi
                    ? 'Xin chào! Chọn nhanh một câu hỏi bên dưới hoặc nhắn trực tiếp về luật FTC, kiểm định robot, cơ khí, Java SDK & hành trình F3DN #25152.'
                    : 'Hi there! Pick a quick topic below or ask anything about FTC rules, inspection, mechanics, Java SDK, or Team F3DN #25152.'}
                </div>
                <div className="f3-u215-qs">
                  {QUICK_PROMPTS[lang].map((q) => (
                    <button
                      key={q}
                      type="button"
                      className="f3-u215-qk"
                      tabIndex={open ? 0 : -1}
                      disabled={isBusy}
                      onClick={() => void handleSend(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="ftc-ai-msg" data-role="user">
                    <div className="ftc-ai-bubble">
                      <span>{msg.content}</span>
                    </div>
                  </div>
                );
              }

              const traceSteps = msg.meta?.thoughts ?? [];
              const isLatestAssistant = msg.id === lastAssistantId && !isBusy;

              return (
                <div key={msg.id} className="ftc-ai-msg" data-role="assistant">
                  <div className="f3-u086-a">
                    <span className="f3-u086-av" aria-hidden="true">
                      <img src={F3DN_LOGO_URL} alt="" />
                    </span>
                    <div className="f3-u086-col">
                      {traceSteps.length > 0 && (
                        <ThinkingTrace
                          status="done"
                          steps={traceSteps}
                          durationMs={msg.meta?.latencyMs}
                          isVi={isVi}
                          defaultExpanded={false}
                        />
                      )}
                      <div className="ftc-ai-bubble">
                        <MarkdownContent
                          text={msg.content}
                          onCopyCode={(code) => void handleCopyText(code)}
                          isVi={isVi}
                          isStopped={Boolean(msg.meta?.stopped)}
                        />
                      </div>
                      {isLatestAssistant && (
                        <button
                          type="button"
                          className="f3-u086-regen"
                          onClick={handleRegenerate}
                        >
                          <svg viewBox="0 0 14 14" aria-hidden="true">
                            <path d="M11.5 7a4.5 4.5 0 1 1-1.3-3.2M11.5 2v2.5H9" />
                          </svg>
                          <span>{isVi ? 'Tạo lại' : 'Regenerate'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="ftc-ai-msg" data-role="assistant">
                <div className="f3-u086-a">
                  <span className="f3-u086-av is-gen" aria-hidden="true">
                    <img src={F3DN_LOGO_URL} alt="" />
                  </span>
                  <div className="f3-u086-col">
                    <ThinkingTrace
                      status="thinking"
                      steps={liveThinkingSteps}
                      isVi={isVi}
                      defaultExpanded
                    />
                  </div>
                </div>
              </div>
            )}

            {streamState && (
              <div className="ftc-ai-msg" data-role="assistant">
                <div className="f3-u086-a">
                  <span className="f3-u086-av is-gen" aria-hidden="true">
                    <img src={F3DN_LOGO_URL} alt="" />
                  </span>
                  <div className="f3-u086-col">
                    {streamState.meta.thoughts && streamState.meta.thoughts.length > 0 && (
                      <ThinkingTrace
                        status="done"
                        steps={streamState.meta.thoughts}
                        durationMs={streamState.meta.latencyMs}
                        isVi={isVi}
                        defaultExpanded={false}
                      />
                    )}
                    <div className="ftc-ai-bubble">
                      <MarkdownContent
                        text={streamState.visibleText}
                        onCopyCode={(code) => void handleCopyText(code)}
                        isVi={isVi}
                        isStreaming
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <div className="ftc-ai-composer" style={{ '--i': 2 } as React.CSSProperties}>
            <AiPromptComposer
              value={input}
              onChange={setInput}
              onSubmit={(finalPrompt) => void handleSend(finalPrompt)}
              onStop={handleStop}
              isGenerating={isBusy}
              autoFocusOpen={open}
              placeholder={
                isVi
                  ? 'Hỏi bất cứ điều gì về FTC hoặc F3DN...'
                  : 'Ask anything about FTC or F3DN...'
              }
              isVi={isVi}
              models={FREE_AI_MODELS}
              activeModelId={modelId}
              onSelectModel={(next) => setModelId(next as FreeModelId)}
            />
          </div>
        </section>
      </div>
    </div>
  );
};

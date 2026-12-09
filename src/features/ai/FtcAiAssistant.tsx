import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '../../store/appStore';
import { buildKnowledgeCorpus, retrieveRelevantDocs } from './knowledgeBase';
import { askFtcAi, FREE_AI_MODELS } from './providers';
import { AiPromptComposer } from '../../ui/AiPromptComposer';
import { ThinkingTrace } from '../../ui/ThinkingTrace';
import type { AiChatMessage, FreeModelId } from './types';
import './ftc-ai-assistant.css';

const CHAT_STORAGE_KEY = 'f3dn_ftc_ai_chat_v2';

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

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*\n]+\*\*|`[^`\n]+`|\*[^*\n]+\*|(?<![\w])_[^_\n]+_(?![\w]))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null = pattern.exec(text);
  let keyIdx = 0;

  while (match) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={keyIdx++}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(<code key={keyIdx++}>{token.slice(1, -1)}</code>);
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      nodes.push(<em key={keyIdx++}>{token.slice(1, -1)}</em>);
    } else {
      nodes.push(token);
    }
    lastIndex = match.index + token.length;
    match = pattern.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

const MarkdownContent: React.FC<{
  text: string;
  onCopyCode: (code: string) => void;
  isVi: boolean;
}> = ({ text, onCopyCode, isVi }) => {
  const segments = useMemo(() => {
    const out: Array<{ type: 'text' | 'code'; lang?: string; body: string }> = [];
    const fence = /```([\w+-]*)\n([\s\S]*?)```/g;
    let last = 0;
    let m: RegExpExecArray | null = fence.exec(text);

    while (m) {
      if (m.index > last) {
        out.push({ type: 'text', body: text.slice(last, m.index) });
      }
      out.push({ type: 'code', lang: m[1] || 'code', body: m[2].trimEnd() });
      last = m.index + m[0].length;
      m = fence.exec(text);
    }
    if (last < text.length) {
      out.push({ type: 'text', body: text.slice(last) });
    }
    return out;
  }, [text]);

  return (
    <div className="ftc-ai-md">
      {segments.map((seg, idx) => {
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
                <code>{seg.body}</code>
              </pre>
            </div>
          );
        }

        const lines = seg.body.split('\n');
        const blocks: React.ReactNode[] = [];
        let listItems: string[] = [];
        let listOrdered = false;

        const flushList = (keyPrefix: string) => {
          if (listItems.length === 0) return;
          if (listOrdered) {
            blocks.push(
              <ol key={`${keyPrefix}-ol`}>
                {listItems.map((item, li) => (
                  <li key={li}>{renderInlineMarkdown(item)}</li>
                ))}
              </ol>
            );
          } else {
            blocks.push(
              <ul key={`${keyPrefix}-ul`}>
                {listItems.map((item, li) => (
                  <li key={li}>{renderInlineMarkdown(item)}</li>
                ))}
              </ul>
            );
          }
          listItems = [];
        };

        lines.forEach((rawLine, li) => {
          const line = rawLine.trim();
          if (!line) {
            flushList(`${idx}-${li}`);
            return;
          }
          if (/^#{1,4}\s+/.test(line)) {
            flushList(`${idx}-${li}`);
            blocks.push(
              <p key={`${idx}-${li}`} className="ftc-ai-md__heading">
                <strong>{renderInlineMarkdown(line.replace(/^#{1,4}\s+/, ''))}</strong>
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
            blocks.push(<p key={`${idx}-${li}`}>{renderInlineMarkdown(line)}</p>);
          }
        });
        flushList(`${idx}-end`);

        return <React.Fragment key={idx}>{blocks}</React.Fragment>;
      })}
    </div>
  );
};

export const FtcAiAssistant: React.FC = () => {
  const { lang, pushToast } = useAppStore();
  const isVi = lang === 'Vietnamese';

  const [open, setOpen] = useState(false);
  const [wide, setWide] = useState(false);
  const [modelId, setModelId] = useState<FreeModelId>('openai-fast');
  const [messages, setMessages] = useState<AiChatMessage[]>(() => loadInitialMessages());

  const [input, setInput] = useState('');
  const [activePrompt, setActivePrompt] = useState('');
  const [loading, setLoading] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // noop
    }
  }, [messages]);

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
  }, [messages, loading, open]);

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

  const handleSend = async (overridePrompt?: string) => {
    const prompt = (overridePrompt ?? input).trim();
    if (!prompt || loading) return;

    const userMsg: AiChatMessage = {
      id: `msg_${Date.now()}_u`,
      role: 'user',
      content: prompt,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!overridePrompt) setInput('');
    setActivePrompt(prompt);
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await askFtcAi({
        prompt,
        history: messages,
        lang,
        modelId,
        signal: controller.signal,
      });

      const assistantMsg: AiChatMessage = {
        id: `msg_${Date.now()}_a`,
        role: 'assistant',
        content: response.content,
        createdAt: new Date().toISOString(),
        meta: response.meta,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        pushToast({
          type: 'info',
          title: isVi ? 'Đã dừng phản hồi' : 'Generation stopped',
        });
      }
    } finally {
      abortRef.current = null;
      setActivePrompt('');
      setLoading(false);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          className="ftc-ai-fab"
          onClick={() => setOpen(true)}
          aria-label={isVi ? 'Mở trợ lý hỏi đáp FTC AI (Alt+A)' : 'Open FTC Q&A AI Assistant (Alt+A)'}
          title={isVi ? 'Hỏi đáp FTC AI · Alt+A' : 'FTC Q&A AI · Alt+A'}
        >
          <span className="ftc-ai-fab__orb" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 3l2.2 5.4L20 10.6l-5.8 2.2L12 18.2l-2.2-5.4L4 10.6l5.8-2.2L12 3z"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <circle cx="19" cy="5" r="1.6" fill="currentColor" />
            </svg>
            <span className="ftc-ai-fab__dot" />
          </span>
          <span className="ftc-ai-fab__label">
            <span className="ftc-ai-fab__title">F3DN FTC AI</span>
            <span className="ftc-ai-fab__sub">{isVi ? 'Hỏi đáp FTC' : 'FTC Q&A'}</span>
          </span>
        </button>
      )}

      {open && (
        <section
          className="ftc-ai-panel"
          data-wide={wide ? 'true' : 'false'}
          role="dialog"
          aria-label={isVi ? 'Trợ lý hỏi đáp FTC F3DN' : 'F3DN FTC Q&A Assistant'}
        >
          <header className="ftc-ai-header">
            <div className="ftc-ai-brand">
              <div className="ftc-ai-brand__icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 3l2.2 5.4L20 10.6l-5.8 2.2L12 18.2l-2.2-5.4L4 10.6l5.8-2.2L12 3z"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <div className="ftc-ai-brand__text">
                <h2 className="ftc-ai-brand__name">F3DN FTC AI · #25152</h2>
                <div className="ftc-ai-brand__meta">
                  <span className="ftc-ai-status-dot" data-mode="online" />
                  <span>{isVi ? 'Hỏi đáp FTC & Robotics' : 'FTC & Robotics Q&A'}</span>
                </div>
              </div>
            </div>

            <div className="ftc-ai-header-actions">
              {messages.length > 0 && (
                <button
                  type="button"
                  className="ftc-ai-icon-btn"
                  onClick={() => setMessages([])}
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
                className="ftc-ai-icon-btn"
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
                className="ftc-ai-icon-btn"
                onClick={() => setOpen(false)}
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
          </header>

          <div className="ftc-ai-body">
            <div className="ftc-ai-messages">
              {messages.length === 0 && (
                <div className="ftc-ai-card">
                  <p className="ftc-ai-card__title">
                    {isVi
                      ? 'Xin chào! Bạn cần hỏi gì về FTC hoặc đội F3DN #25152?'
                      : 'Hi! What would you like to ask about FTC or Team F3DN #25152?'}
                  </p>
                  <p className="ftc-ai-card__sub">
                    {isVi
                      ? 'Mình hỗ trợ giải đáp nhanh về luật thi, kiểm định robot, cơ khí, lập trình Java FTC, Engineering Portfolio và hành trình của F3DN.'
                      : 'Ask anything about FTC rules, robot inspection, mechanics, Java programming, Engineering Portfolio, or Team F3DN.'}
                  </p>
                  <div className="ftc-ai-quickbar" style={{ padding: 0 }}>
                    {QUICK_PROMPTS[lang].map((q) => (
                      <button
                        key={q}
                        type="button"
                        className="ftc-ai-chip"
                        onClick={() => void handleSend(q)}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((msg) => {
                const traceSteps = msg.meta?.thoughts ?? [];
                return (
                  <div key={msg.id} className="ftc-ai-msg" data-role={msg.role}>
                    {msg.role === 'assistant' && traceSteps.length > 0 && (
                      <ThinkingTrace
                        status="done"
                        steps={traceSteps}
                        durationMs={msg.meta?.latencyMs}
                        isVi={isVi}
                        defaultExpanded={false}
                      />
                    )}
                    <div className="ftc-ai-bubble">
                      {msg.role === 'assistant' ? (
                        <MarkdownContent
                          text={msg.content}
                          onCopyCode={(code) => void handleCopyText(code)}
                          isVi={isVi}
                        />
                      ) : (
                        <span>{msg.content}</span>
                      )}
                    </div>
                  </div>
                );
              })}

              {loading && (
                <div className="ftc-ai-msg" data-role="assistant">
                  <ThinkingTrace
                    status="thinking"
                    steps={liveThinkingSteps}
                    isVi={isVi}
                    defaultExpanded
                  />
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            <div className="ftc-ai-composer">
              <AiPromptComposer
                value={input}
                onChange={setInput}
                onSubmit={(finalPrompt) => void handleSend(finalPrompt)}
                onStop={handleStop}
                isGenerating={loading}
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
          </div>
        </section>
      )}
    </>
  );
};

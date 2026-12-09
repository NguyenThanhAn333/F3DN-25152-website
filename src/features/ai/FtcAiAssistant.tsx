import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAppStore } from '../../store/appStore';
import { buildKnowledgeCorpus, retrieveRelevantDocs } from './knowledgeBase';
import { ThinkingTrace } from '../../ui/ThinkingTrace';
import {
  askFtcAi,
  getPresetsForProvider,
  loadAiConfig,
  saveAiConfig,
  testAiConnection,
} from './providers';
import {
  createEntryId,
  exportTrainingJson,
  extractAutoTags,
  loadTrainingEntries,
  mergeTrainingEntries,
  parseBulkTrainingText,
  parseImportedTrainingJson,
  saveTrainingEntries,
  subscribeTrainingSync,
} from './trainingStore';
import type {
  AiChatMessage,
  AiProviderConfig,
  AiProviderId,
  TrainingCategory,
  TrainingEntry,
} from './types';
import './ftc-ai-assistant.css';

const CHAT_STORAGE_KEY = 'f3dn_ftc_ai_chat_v1';

type TabId = 'chat' | 'train' | 'models';
type TrainSubTab = 'list' | 'form' | 'bulk';

const PROVIDER_CARDS: Array<{
  id: AiProviderId;
  name: string;
  tagVi: string;
  tagEn: string;
  keyUrl?: string;
  keyField?: keyof AiProviderConfig['apiKeys'];
}> = [
  {
    id: 'auto-free',
    name: 'Auto Smart Free',
    tagVi: 'FREE VĨNH VIỄN · KHÔNG KEY',
    tagEn: 'FREE FOREVER · NO KEY',
  },
  {
    id: 'pollinations',
    name: 'Pollinations (GPT/Mistral)',
    tagVi: 'FREE VĨNH VIỄN · NO KEY',
    tagEn: 'FREE FOREVER · NO KEY',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    tagVi: 'FREE API KEY · AI STUDIO',
    tagEn: 'FREE API KEY · AI STUDIO',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyField: 'gemini',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter (Claude/Codex/:free)',
    tagVi: 'CLAUDE · CODEX · :FREE',
    tagEn: 'CLAUDE · CODEX · :FREE',
    keyUrl: 'https://openrouter.ai/keys',
    keyField: 'openrouter',
  },
  {
    id: 'groq',
    name: 'Groq (Llama 3.3 / Qwen)',
    tagVi: 'SIÊU NHANH · FREE KEY',
    tagEn: 'ULTRA-FAST · FREE KEY',
    keyUrl: 'https://console.groq.com/keys',
    keyField: 'groq',
  },
  {
    id: 'custom',
    name: 'Custom / Any Model',
    tagVi: 'CLAUDE · ANTI · OLLAMA...',
    tagEn: 'CLAUDE · ANTI · OLLAMA...',
    keyField: 'custom',
  },
  {
    id: 'offline',
    name: 'F3DN Offline FTC RAG',
    tagVi: '100% OFFLINE · TỨC THÌ',
    tagEn: '100% OFFLINE · INSTANT',
  },
];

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

const CATEGORY_LABELS: Record<TrainingCategory, { Vietnamese: string; English: string }> = {
  rules: { Vietnamese: 'Luật thi', English: 'Rules' },
  hardware: { Vietnamese: 'Phần cứng', English: 'Hardware' },
  programming: { Vietnamese: 'Lập trình', English: 'Programming' },
  strategy: { Vietnamese: 'Chiến thuật & Giải thưởng', English: 'Strategy & Awards' },
  team: { Vietnamese: 'Đội F3DN', English: 'Team F3DN' },
  custom: { Vietnamese: 'Ghi chú riêng', English: 'Custom' },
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
  // Guard underscore italics so FTC snake_case identifiers like RUN_TO_POSITION or left_stick_y are never corrupted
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

const MarkdownContent: React.FC<{ text: string; onCopyCode: (code: string) => void; isVi: boolean }> = ({
  text,
  onCopyCode,
  isVi,
}) => {
  const segments = useMemo(() => {
    const normalized = text.replace(/\r\n/g, '\n');
    const out: Array<{ type: 'text' | 'code'; lang?: string; body: string }> = [];
    const fence = /```([\w+-]*)[ \t]*\n([\s\S]*?)```/g;
    let last = 0;
    let match: RegExpExecArray | null = fence.exec(normalized);
    while (match) {
      if (match.index > last) {
        out.push({ type: 'text', body: normalized.slice(last, match.index) });
      }
      out.push({ type: 'code', lang: match[1] || 'code', body: match[2].trimEnd() });
      last = match.index + match[0].length;
      match = fence.exec(normalized);
    }
    if (last < normalized.length) {
      out.push({ type: 'text', body: normalized.slice(last) });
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
                  {isVi ? 'Chép code' : 'Copy'}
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
  const [tab, setTab] = useState<TabId>('chat');
  const [trainSubTab, setTrainSubTab] = useState<TrainSubTab>('list');

  const [config, setConfig] = useState<AiProviderConfig>(() => loadAiConfig());
  const [trainingEntries, setTrainingEntries] = useState<TrainingEntry[]>(() => loadTrainingEntries());
  const [messages, setMessages] = useState<AiChatMessage[]>(() => loadInitialMessages());

  const [input, setInput] = useState('');
  const [activePrompt, setActivePrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Train form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formQuestion, setFormQuestion] = useState('');
  const [formCategory, setFormCategory] = useState<TrainingCategory>('rules');
  const [formTags, setFormTags] = useState('');
  const [formAnswer, setFormAnswer] = useState('');
  const [trainSearch, setTrainSearch] = useState('');

  // Bulk paste state
  const [bulkText, setBulkText] = useState('');
  const [bulkCategory, setBulkCategory] = useState<TrainingCategory>('rules');

  // Settings state
  const [showKey, setShowKey] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [connStatus, setConnStatus] = useState<{ ok: boolean; message: string } | null>(null);

  // Persist config
  useEffect(() => {
    saveAiConfig(config);
  }, [config]);

  // Persist chat history
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // noop
    }
  }, [messages]);

  // Cross-tab training sync
  useEffect(() => {
    return subscribeTrainingSync((updated) => {
      setTrainingEntries(updated);
    });
  }, []);

  // Keyboard shortcuts: Alt+A toggle, Esc close
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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

  // Programmatic open trigger (e.g. from Ctrl+K Command Palette)
  useEffect(() => {
    const onOpenAi = (e: Event) => {
      const detail = (e as CustomEvent<{ tab?: TabId }>).detail;
      if (detail?.tab) setTab(detail.tab);
      setOpen(true);
    };
    window.addEventListener('f3dn:open-ai', onOpenAi);
    return () => window.removeEventListener('f3dn:open-ai', onOpenAi);
  }, []);

  // Auto-scroll messages
  useEffect(() => {
    if (open && tab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, loading, open, tab]);

  const totalIndexedDocs = useMemo(
    () => buildKnowledgeCorpus(lang, trainingEntries).length,
    [lang, trainingEntries]
  );

  const bulkPreview = useMemo(
    () => parseBulkTrainingText(bulkText, bulkCategory),
    [bulkText, bulkCategory]
  );

  const filteredTraining = useMemo(() => {
    const q = trainSearch.trim().toLowerCase();
    if (!q) return trainingEntries;
    return trainingEntries.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.question.toLowerCase().includes(q) ||
        e.answer.toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [trainingEntries, trainSearch]);

  const activeProviderCard = useMemo(
    () => PROVIDER_CARDS.find((p) => p.id === config.provider) ?? PROVIDER_CARDS[0],
    [config.provider]
  );

  const providerPresets = useMemo(
    () => getPresetsForProvider(config.provider),
    [config.provider]
  );

  const commitTrainingEntries = (next: TrainingEntry[]) => {
    setTrainingEntries(next);
    saveTrainingEntries(next);
  };

  const handleCopyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast({
        type: 'success',
        title: isVi ? 'Đã sao chép' : 'Copied',
      });
    } catch {
      pushToast({
        type: 'warning',
        title: isVi ? 'Không thể sao chép tự động' : 'Clipboard unavailable',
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

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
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
        config,
        trainingEntries,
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
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        setMessages((prev) => [
          ...prev,
          {
            id: `msg_${Date.now()}_err`,
            role: 'assistant',
            content: isVi
              ? `⚠️ Không thể kết nối provider đã chọn: \`${msg}\`.\nHãy bật **Tự động dự phòng (Auto-Fallback)** trong tab **Models & API** hoặc kiểm tra lại API key.`
              : `⚠️ Could not reach selected provider: \`${msg}\`.\nEnable **Auto-Fallback** in the **Models & API** tab or verify your API key.`,
            createdAt: new Date().toISOString(),
            meta: { provider: 'Error', model: config.modelId, isOffline: true },
          },
        ]);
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

  const handleSaveAnswerToTraining = (assistantMsg: AiChatMessage, msgIndex: number) => {
    const prevUser = [...messages.slice(0, msgIndex)].reverse().find((m) => m.role === 'user');
    const title = prevUser?.content.slice(0, 110) || (isVi ? 'Kiến thức FTC đã lưu' : 'Saved FTC Knowledge');
    const now = new Date().toISOString();
    const entry: TrainingEntry = {
      id: createEntryId(),
      title,
      question: prevUser?.content || title,
      answer: assistantMsg.content,
      category: 'custom',
      tags: extractAutoTags(`${title} ${assistantMsg.content}`),
      createdAt: now,
      updatedAt: now,
      source: 'user',
    };
    commitTrainingEntries([entry, ...trainingEntries]);
    pushToast({
      type: 'success',
      title: isVi ? 'Đã lưu vào kho Tự Train AI!' : 'Saved to Self-Training Knowledge!',
    });
  };

  const resetTrainForm = () => {
    setEditingId(null);
    setFormTitle('');
    setFormQuestion('');
    setFormCategory('rules');
    setFormTags('');
    setFormAnswer('');
  };

  const handleSaveTrainingForm = (e: React.FormEvent) => {
    e.preventDefault();
    const title = formTitle.trim() || formQuestion.trim();
    const answer = formAnswer.trim();
    if (!title || !answer) {
      pushToast({
        type: 'warning',
        title: isVi ? 'Vui lòng nhập tiêu đề và nội dung kiến thức' : 'Please enter a title and knowledge content',
      });
      return;
    }

    const now = new Date().toISOString();
    const manualTags = formTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const tags = extractAutoTags(`${title} ${formQuestion} ${answer}`, manualTags);

    if (editingId) {
      const next = trainingEntries.map((item) =>
        item.id === editingId
          ? {
              ...item,
              title,
              question: formQuestion.trim() || title,
              answer,
              category: formCategory,
              tags,
              updatedAt: now,
            }
          : item
      );
      commitTrainingEntries(next);
      pushToast({
        type: 'success',
        title: isVi ? 'Đã cập nhật kiến thức' : 'Knowledge updated',
      });
    } else {
      const entry: TrainingEntry = {
        id: createEntryId(),
        title,
        question: formQuestion.trim() || title,
        answer,
        category: formCategory,
        tags,
        createdAt: now,
        updatedAt: now,
        source: 'user',
      };
      commitTrainingEntries([entry, ...trainingEntries]);
      pushToast({
        type: 'success',
        title: isVi ? 'Đã train kiến thức mới cho AI!' : 'Trained AI with new knowledge!',
      });
    }

    resetTrainForm();
    setTrainSubTab('list');
  };

  const handleStartEdit = (entry: TrainingEntry) => {
    setEditingId(entry.id);
    setFormTitle(entry.title);
    setFormQuestion(entry.question);
    setFormCategory(entry.category);
    setFormTags(entry.tags.join(', '));
    setFormAnswer(entry.answer);
    setTrainSubTab('form');
  };

  const handleDeleteEntry = (id: string) => {
    commitTrainingEntries(trainingEntries.filter((item) => item.id !== id));
    pushToast({
      type: 'info',
      title: isVi ? 'Đã xoá mục kiến thức' : 'Deleted training entry',
    });
  };

  const handleBulkImport = () => {
    if (bulkPreview.length === 0) {
      pushToast({
        type: 'warning',
        title: isVi ? 'Chưa nhận diện được mục kiến thức nào' : 'No entries detected in text',
      });
      return;
    }
    const merged = mergeTrainingEntries(trainingEntries, bulkPreview);
    const addedCount = merged.length - trainingEntries.length;
    commitTrainingEntries(merged);
    setBulkText('');
    setTrainSubTab('list');
    pushToast({
      type: addedCount > 0 ? 'success' : 'info',
      title:
        addedCount > 0
          ? isVi
            ? `Đã nạp ${addedCount} mục mới vào bộ nhớ AI!`
            : `Trained AI with ${addedCount} new entries!`
          : isVi
            ? 'Tất cả các mục đã tồn tại trong kho Tự Train'
            : 'All detected entries already exist in Self-Training',
    });
  };

  const handleExportJson = () => {
    const json = exportTrainingJson(trainingEntries);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `f3dn-ftc-ai-training-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({
      type: 'success',
      title: isVi ? 'Đã xuất file JSON tự train' : 'Exported training JSON',
    });
  };

  const handleImportJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const { entries, error } = parseImportedTrainingJson(text);
      if (error || entries.length === 0) {
        pushToast({
          type: 'error',
          title: isVi ? 'File JSON không hợp lệ' : 'Invalid JSON file',
          message: error,
        });
        return;
      }
      const merged = mergeTrainingEntries(trainingEntries, entries);
      const addedCount = merged.length - trainingEntries.length;
      commitTrainingEntries(merged);
      pushToast({
        type: addedCount > 0 ? 'success' : 'info',
        title:
          addedCount > 0
            ? isVi
              ? `Đã nhập ${addedCount} mục mới từ JSON`
              : `Imported ${addedCount} new entries from JSON`
            : isVi
              ? 'Các mục trong file JSON đã tồn tại'
              : 'All entries from JSON already exist',
      });
    } catch {
      pushToast({
        type: 'error',
        title: isVi ? 'Không đọc được tệp JSON' : 'Could not read JSON file',
      });
    }
  };

  const handleProviderSelect = (providerId: AiProviderId) => {
    const presets = getPresetsForProvider(providerId);
    setConfig((prev) => ({
      ...prev,
      provider: providerId,
      modelId: presets[0]?.modelId ?? prev.modelId,
      customModelId: '',
    }));
    setConnStatus(null);
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    setConnStatus(null);
    const res = await testAiConnection(config, lang);
    setConnStatus({ ok: res.ok, message: res.message });
    setTestingConn(false);
  };

  const activeBadgeText = useMemo(() => {
    if (config.provider === 'auto-free') return isVi ? 'Free Vĩnh Viễn' : 'Free Forever';
    if (config.provider === 'offline') return 'Offline RAG';
    return config.customModelId.trim() || config.modelId;
  }, [config, isVi]);

  const liveThinkingSteps = useMemo(() => {
    if (!loading) return [];
    const activeTrained = config.useTrainedContext ? trainingEntries : [];
    const corpus = buildKnowledgeCorpus(lang, activeTrained);
    const matches = activePrompt ? retrieveRelevantDocs(activePrompt, corpus, 2) : [];
    const step1 = isVi
      ? `Quét ${corpus.length} tài liệu FTC${activeTrained.length > 0 ? ` (ưu tiên ${activeTrained.length} mục Tự Train)` : ''}`
      : `Scanning ${corpus.length} FTC docs${activeTrained.length > 0 ? ` (prioritizing ${activeTrained.length} Self-Trained)` : ''}`;
    const step2 =
      matches.length > 0
        ? isVi
          ? `Đối chiếu ngữ cảnh: ${matches.map((m) => (m.doc.origin === 'trained' ? `[Tự Train] ${m.doc.title}` : m.doc.title)).join(' · ')}`
          : `Matching context: ${matches.map((m) => (m.doc.origin === 'trained' ? `[Trained] ${m.doc.title}` : m.doc.title)).join(' · ')}`
        : isVi
          ? 'Phân tích câu hỏi bằng kiến thức nền FIRST Tech Challenge'
          : 'Analyzing query with FIRST Tech Challenge domain knowledge';
    const step3 = isVi
      ? `Đang tổng hợp phản hồi qua ${activeBadgeText}…`
      : `Synthesizing answer via ${activeBadgeText}…`;
    return [step1, step2, step3];
  }, [loading, activePrompt, config.useTrainedContext, trainingEntries, lang, isVi, activeBadgeText]);

  return (
    <>
      {!open && (
        <button
          type="button"
          className="ftc-ai-fab"
          onClick={() => setOpen(true)}
          aria-label={isVi ? 'Mở trợ lý F3DN FTC AI (Alt+A)' : 'Open F3DN FTC AI Assistant (Alt+A)'}
          title={isVi ? 'Trợ lý F3DN FTC AI · Alt+A' : 'F3DN FTC AI Assistant · Alt+A'}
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
            <span className="ftc-ai-fab__sub">{activeBadgeText}</span>
          </span>
        </button>
      )}

      {open && (
        <section
          className="ftc-ai-panel"
          data-wide={wide ? 'true' : 'false'}
          role="dialog"
          aria-label={isVi ? 'Trợ lý AI Hỏi đáp FTC F3DN' : 'F3DN FTC AI Assistant'}
        >
          {/* Header */}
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
                  <span
                    className="ftc-ai-status-dot"
                    data-mode={config.provider === 'offline' ? 'offline' : 'online'}
                  />
                  <span>{activeBadgeText}</span>
                  <span>·</span>
                  <span>
                    {trainingEntries.length} {isVi ? 'tự train' : 'trained'}
                  </span>
                </div>
              </div>
            </div>

            <div className="ftc-ai-header-actions">
              <button
                type="button"
                className="ftc-ai-icon-btn"
                onClick={() => setWide((w) => !w)}
                title={wide ? (isVi ? 'Thu gọn cửa sổ' : 'Compact view') : (isVi ? 'Mở rộng cửa sổ' : 'Expand view')}
                aria-label={wide ? 'Compact view' : 'Expand view'}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                  {wide ? (
                    <path d="M9 9H4V4M15 9h5V4M9 15H4v5M15 15h5v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  ) : (
                    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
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
                  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          </header>

          {/* Navigation Tabs */}
          <nav className="ftc-ai-tabs" aria-label="AI sections">
            <button
              type="button"
              className="ftc-ai-tab"
              data-active={tab === 'chat' ? 'true' : 'false'}
              onClick={() => setTab('chat')}
            >
              <span>{isVi ? 'Hỏi đáp FTC' : 'FTC Chat'}</span>
            </button>
            <button
              type="button"
              className="ftc-ai-tab"
              data-active={tab === 'train' ? 'true' : 'false'}
              onClick={() => setTab('train')}
            >
              <span>{isVi ? 'Tự Train AI' : 'Self-Train'}</span>
              <span className="ftc-ai-tab__count">{trainingEntries.length}</span>
            </button>
            <button
              type="button"
              className="ftc-ai-tab"
              data-active={tab === 'models' ? 'true' : 'false'}
              onClick={() => setTab('models')}
            >
              <span>{isVi ? 'Models & API' : 'Models & API'}</span>
            </button>
          </nav>

          {/* Body */}
          <div className="ftc-ai-body">
            {/* ================= TAB 1: CHAT ================= */}
            {tab === 'chat' && (
              <>
                <div className="ftc-ai-messages">
                  {messages.length === 0 && (
                    <div className="ftc-ai-card">
                      <p className="ftc-ai-card__title">
                        {isVi
                          ? 'Xin chào! Mình là trợ lý AI chuyên sâu FTC của F3DN #25152'
                          : 'Welcome! I am the F3DN #25152 FTC AI Assistant'}
                      </p>
                      <p className="ftc-ai-card__sub">
                        {isVi
                          ? `Chạy miễn phí vĩnh viễn (tự tích hợp Pollinations + Offline RAG ${totalIndexedDocs} tài liệu FTC), hỗ trợ thêm Claude, Gemini, Codex, OpenRouter, Groq và kho Tự Train riêng của bạn.`
                          : `Free forever out of the box (auto-integrated Pollinations + ${totalIndexedDocs}-doc Offline FTC RAG), plus support for Claude, Gemini, Codex, OpenRouter, Groq, and your own Self-Training base.`}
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

                  {messages.map((msg, idx) => {
                    const fallbackSteps =
                      msg.role === 'assistant' && msg.meta
                        ? [
                            ...(msg.meta.sources && msg.meta.sources.length > 0
                              ? [
                                  isVi
                                    ? `Đối chiếu ngữ cảnh: ${msg.meta.sources.map((s) => (s.origin === 'trained' ? `[Tự Train] ${s.title}` : s.title)).join(' · ')}`
                                    : `Matched context: ${msg.meta.sources.map((s) => (s.origin === 'trained' ? `[Trained] ${s.title}` : s.title)).join(' · ')}`,
                                ]
                              : []),
                            isVi
                              ? `Tổng hợp câu trả lời qua ${msg.meta.provider} · ${msg.meta.model}`
                              : `Synthesized response via ${msg.meta.provider} · ${msg.meta.model}`,
                          ]
                        : [];
                    const traceSteps =
                      msg.meta?.thoughts && msg.meta.thoughts.length > 0
                        ? msg.meta.thoughts
                        : fallbackSteps;

                    return (
                    <div key={msg.id} className="ftc-ai-msg" data-role={msg.role}>
                      {msg.role === 'assistant' && msg.meta && !msg.id.endsWith('_err') && traceSteps.length > 0 && (
                        <ThinkingTrace
                          status="done"
                          steps={traceSteps}
                          durationMs={msg.meta.latencyMs}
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

                      {msg.role === 'assistant' && msg.meta && (
                        <div className="ftc-ai-msg-meta">
                          <span>
                            {msg.meta.provider} · {msg.meta.model}
                            {msg.meta.latencyMs ? ` · ${msg.meta.latencyMs}ms` : ''}
                          </span>
                          {msg.meta.sources && msg.meta.sources.length > 0 && (
                            <>
                              {msg.meta.sources.map((src, sIdx) => (
                                <span
                                  key={sIdx}
                                  className="ftc-ai-source-pill"
                                  data-origin={src.origin}
                                  title={src.title}
                                >
                                  {src.origin === 'trained'
                                    ? isVi
                                      ? '★ Tự train'
                                      : '★ Trained'
                                    : src.title.slice(0, 24)}
                                </span>
                              ))}
                            </>
                          )}
                          <div className="ftc-ai-msg-actions">
                            <button
                              type="button"
                              className="ftc-ai-mini-btn"
                              onClick={() => void handleCopyText(msg.content)}
                            >
                              {isVi ? 'Chép' : 'Copy'}
                            </button>
                            <button
                              type="button"
                              className="ftc-ai-mini-btn"
                              onClick={() => handleSaveAnswerToTraining(msg, idx)}
                            >
                              {isVi ? '+ Lưu Tự Train' : '+ Save to Train'}
                            </button>
                          </div>
                        </div>
                      )}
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
                  <div className="ftc-ai-composer__row">
                    <textarea
                      className="ftc-ai-textarea"
                      rows={1}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSend();
                        }
                      }}
                      placeholder={
                        isVi
                          ? 'Hỏi về luật FTC, Mecanum, PIDF, Portfolio, F3DN... (Enter để gửi)'
                          : 'Ask about FTC rules, Mecanum, PIDF, Portfolio, F3DN... (Enter to send)'
                      }
                    />
                    {loading ? (
                      <button
                        type="button"
                        className="ftc-ai-send-btn"
                        data-danger="true"
                        onClick={handleStop}
                      >
                        {isVi ? 'Dừng' : 'Stop'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="ftc-ai-send-btn"
                        disabled={!input.trim()}
                        onClick={() => void handleSend()}
                      >
                        {isVi ? 'Gửi' : 'Send'}
                      </button>
                    )}
                  </div>
                  <div className="ftc-ai-composer__foot">
                    <span>
                      {isVi
                        ? `RAG: ${totalIndexedDocs} tài liệu (${trainingEntries.length} tự train)`
                        : `RAG: ${totalIndexedDocs} docs (${trainingEntries.length} trained)`}
                    </span>
                    <div className="ftc-ai-msg-actions">
                      <button
                        type="button"
                        className="ftc-ai-mini-btn"
                        onClick={() => setTab('models')}
                      >
                        {activeBadgeText}
                      </button>
                      {messages.length > 0 && (
                        <button
                          type="button"
                          className="ftc-ai-mini-btn"
                          onClick={() => setMessages([])}
                        >
                          {isVi ? 'Xoá chat' : 'Clear'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* ================= TAB 2: SELF-TRAIN ================= */}
            {tab === 'train' && (
              <div className="ftc-ai-scroll">
                <div className="ftc-ai-card">
                  <p className="ftc-ai-card__title">
                    {isVi ? 'Tự Train AI theo luật & ghi chú riêng của đội' : 'Self-Train AI with Your Team Rules & Notes'}
                  </p>
                  <p className="ftc-ai-card__sub">
                    {isVi
                      ? 'Mọi kiến thức bạn thêm ở đây được lưu trên trình duyệt, đồng bộ realtime giữa các tab và tự động ưu tiên nạp vào cả AI Online lẫn Offline RAG.'
                      : 'Entries are saved in your browser, synced live across tabs, and automatically injected with top priority into both Online AI prompts and Offline RAG.'}
                  </p>
                  <div className="ftc-ai-subtabs">
                    <button
                      type="button"
                      className="ftc-ai-subtab"
                      data-active={trainSubTab === 'list' ? 'true' : 'false'}
                      onClick={() => setTrainSubTab('list')}
                    >
                      {isVi ? `Kho (${trainingEntries.length})` : `Library (${trainingEntries.length})`}
                    </button>
                    <button
                      type="button"
                      className="ftc-ai-subtab"
                      data-active={trainSubTab === 'form' ? 'true' : 'false'}
                      onClick={() => {
                        resetTrainForm();
                        setTrainSubTab('form');
                      }}
                    >
                      {editingId ? (isVi ? 'Đang sửa' : 'Editing') : isVi ? '+ Thêm mới' : '+ Add Entry'}
                    </button>
                    <button
                      type="button"
                      className="ftc-ai-subtab"
                      data-active={trainSubTab === 'bulk' ? 'true' : 'false'}
                      onClick={() => setTrainSubTab('bulk')}
                    >
                      {isVi ? 'Dán hàng loạt' : 'Bulk Paste'}
                    </button>
                  </div>
                </div>

                {trainSubTab === 'form' && (
                  <form className="ftc-ai-card" onSubmit={handleSaveTrainingForm}>
                    <p className="ftc-ai-card__title">
                      {editingId
                        ? isVi
                          ? 'Chỉnh sửa kiến thức'
                          : 'Edit Knowledge Entry'
                        : isVi
                          ? 'Nạp kiến thức mới cho AI'
                          : 'Teach AI New Knowledge'}
                    </p>
                    <div className="ftc-ai-field">
                      <label className="ftc-ai-label">
                        {isVi ? 'Tiêu đề / Chủ đề *' : 'Title / Topic *'}
                      </label>
                      <input
                        className="ftc-ai-input"
                        value={formTitle}
                        onChange={(e) => setFormTitle(e.target.value)}
                        placeholder={isVi ? 'VD: Luật ghi điểm mùa DECODE 2025-2026' : 'e.g. DECODE 2025-2026 Scoring Rules'}
                      />
                    </div>
                    <div className="ftc-ai-field">
                      <label className="ftc-ai-label">
                        {isVi ? 'Câu hỏi mẫu (tuỳ chọn)' : 'Sample Question (optional)'}
                      </label>
                      <input
                        className="ftc-ai-input"
                        value={formQuestion}
                        onChange={(e) => setFormQuestion(e.target.value)}
                        placeholder={isVi ? 'VD: Cách tính điểm Endgame mùa mới?' : 'e.g. How are Endgame points scored?'}
                      />
                    </div>
                    <div className="ftc-ai-field">
                      <label className="ftc-ai-label">{isVi ? 'Danh mục' : 'Category'}</label>
                      <select
                        className="ftc-ai-select"
                        value={formCategory}
                        onChange={(e) => setFormCategory(e.target.value as TrainingCategory)}
                      >
                        {(Object.keys(CATEGORY_LABELS) as TrainingCategory[]).map((cat) => (
                          <option key={cat} value={cat}>
                            {CATEGORY_LABELS[cat][lang]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="ftc-ai-field">
                      <label className="ftc-ai-label">
                        {isVi ? 'Từ khóa / Tags (phân tách bằng dấu phẩy)' : 'Keywords / Tags (comma-separated)'}
                      </label>
                      <input
                        className="ftc-ai-input"
                        value={formTags}
                        onChange={(e) => setFormTags(e.target.value)}
                        placeholder="DECODE, Autonomous, PID, F3DN"
                      />
                    </div>
                    <div className="ftc-ai-field">
                      <label className="ftc-ai-label">
                        {isVi ? 'Nội dung câu trả lời / Kiến thức chuẩn *' : 'Answer / Knowledge Content *'}
                      </label>
                      <textarea
                        rows={5}
                        value={formAnswer}
                        onChange={(e) => setFormAnswer(e.target.value)}
                        placeholder={
                          isVi
                            ? 'Nhập luật chi tiết, thông số robot, hệ số PID của đội hoặc đoạn code mẫu...'
                            : 'Enter detailed rules, robot specs, tuned PID constants, or sample code...'
                        }
                      />
                    </div>
                    <div className="ftc-ai-btn-row">
                      <button type="submit" className="ftc-ai-btn" data-primary="true">
                        {editingId ? (isVi ? 'Lưu cập nhật' : 'Save Changes') : isVi ? 'Train ngay' : 'Train Now'}
                      </button>
                      <button
                        type="button"
                        className="ftc-ai-btn"
                        onClick={() => {
                          resetTrainForm();
                          setTrainSubTab('list');
                        }}
                      >
                        {isVi ? 'Huỷ' : 'Cancel'}
                      </button>
                    </div>
                  </form>
                )}

                {trainSubTab === 'bulk' && (
                  <div className="ftc-ai-card">
                    <p className="ftc-ai-card__title">
                      {isVi ? 'Dán hàng loạt luật FTC / ghi chú đội' : 'Bulk-Paste FTC Rules / Team Notes'}
                    </p>
                    <p className="ftc-ai-card__sub">
                      {isVi
                        ? 'Hỗ trợ định dạng Q: / A:, Hỏi: / Đáp:, tiêu đề Markdown (# ...), hoặc các đoạn văn cách nhau bằng dòng trống.'
                        : 'Supports Q: / A: pairs, Markdown headings (# ...), or blank-line separated paragraphs.'}
                    </p>
                    <div className="ftc-ai-field">
                      <label className="ftc-ai-label">{isVi ? 'Danh mục mặc định' : 'Default Category'}</label>
                      <select
                        className="ftc-ai-select"
                        value={bulkCategory}
                        onChange={(e) => setBulkCategory(e.target.value as TrainingCategory)}
                      >
                        {(Object.keys(CATEGORY_LABELS) as TrainingCategory[]).map((cat) => (
                          <option key={cat} value={cat}>
                            {CATEGORY_LABELS[cat][lang]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="ftc-ai-field">
                      <textarea
                        rows={8}
                        value={bulkText}
                        onChange={(e) => setBulkText(e.target.value)}
                        placeholder={
                          isVi
                            ? 'Hỏi: Hệ số PID tay nâng của F3DN là bao nhiêu?\nĐáp: kP = 0.012, kI = 0, kD = 0.0008, kF = 0.14.\n\nHỏi: Pin tối thiểu trước trận loại trực tiếp?\nĐáp: Luôn dùng pin > 13.1V đã kiểm tra bằng Battery Beak.'
                            : 'Q: What are our team lift PIDF gains?\nA: kP = 0.012, kI = 0, kD = 0.0008, kF = 0.14.\n\nQ: Minimum battery voltage before playoffs?\nA: Always load a fresh >13.1V battery verified on Battery Beak.'
                        }
                      />
                    </div>
                    <div className="ftc-ai-banner" data-tone={bulkPreview.length > 0 ? 'ok' : undefined}>
                      {isVi
                        ? `Nhận diện tự động: ${bulkPreview.length} mục kiến thức sẵn sàng nạp.`
                        : `Auto-detected: ${bulkPreview.length} knowledge entries ready to train.`}
                    </div>
                    <div className="ftc-ai-btn-row">
                      <button
                        type="button"
                        className="ftc-ai-btn"
                        data-primary="true"
                        disabled={bulkPreview.length === 0}
                        onClick={handleBulkImport}
                      >
                        {isVi ? `Nạp ${bulkPreview.length} mục vào AI` : `Train ${bulkPreview.length} Entries`}
                      </button>
                      <button type="button" className="ftc-ai-btn" onClick={() => setBulkText('')}>
                        {isVi ? 'Xoá ô nhập' : 'Clear'}
                      </button>
                    </div>
                  </div>
                )}

                {trainSubTab === 'list' && (
                  <div className="ftc-ai-card">
                    <div className="ftc-ai-btn-row" style={{ justifyContent: 'space-between' }}>
                      <input
                        className="ftc-ai-input"
                        style={{ flex: 1, minWidth: 150 }}
                        value={trainSearch}
                        onChange={(e) => setTrainSearch(e.target.value)}
                        placeholder={isVi ? 'Tìm kiến thức đã train...' : 'Search trained entries...'}
                      />
                      <button type="button" className="ftc-ai-btn" onClick={handleExportJson}>
                        {isVi ? 'Xuất JSON' : 'Export JSON'}
                      </button>
                      <button
                        type="button"
                        className="ftc-ai-btn"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {isVi ? 'Nhập JSON' : 'Import JSON'}
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json,application/json"
                        style={{ display: 'none' }}
                        onChange={(e) => void handleImportJsonFile(e)}
                      />
                    </div>

                    {filteredTraining.length === 0 ? (
                      <div className="ftc-ai-banner">
                        {trainingEntries.length === 0
                          ? isVi
                            ? 'Chưa có mục tự train nào. Bấm "+ Thêm mới" hoặc "Dán hàng loạt" để dạy thêm luật mùa giải & thông số robot của đội cho AI!'
                            : 'No custom training entries yet. Click "+ Add Entry" or "Bulk Paste" to teach the AI your team’s rules and robot specs!'
                          : isVi
                            ? 'Không tìm thấy mục nào khớp từ khoá.'
                            : 'No entries match your search.'}
                      </div>
                    ) : (
                      filteredTraining.map((entry) => (
                        <article key={entry.id} className="ftc-ai-entry">
                          <div className="ftc-ai-entry__head">
                            <h3 className="ftc-ai-entry__title">{entry.title}</h3>
                            <div className="ftc-ai-msg-actions">
                              <button
                                type="button"
                                className="ftc-ai-mini-btn"
                                onClick={() => {
                                  setTab('chat');
                                  void handleSend(entry.question || entry.title);
                                }}
                              >
                                {isVi ? 'Thử hỏi' : 'Test'}
                              </button>
                              <button
                                type="button"
                                className="ftc-ai-mini-btn"
                                onClick={() => handleStartEdit(entry)}
                              >
                                {isVi ? 'Sửa' : 'Edit'}
                              </button>
                              <button
                                type="button"
                                className="ftc-ai-mini-btn"
                                onClick={() => handleDeleteEntry(entry.id)}
                              >
                                {isVi ? 'Xoá' : 'Del'}
                              </button>
                            </div>
                          </div>
                          <p className="ftc-ai-entry__body">{entry.answer}</p>
                          <div className="ftc-ai-tags">
                            <span className="ftc-ai-tag">{CATEGORY_LABELS[entry.category][lang]}</span>
                            {entry.tags.map((tag) => (
                              <span key={tag} className="ftc-ai-tag">
                                #{tag}
                              </span>
                            ))}
                          </div>
                        </article>
                      ))
                    )}

                    {trainingEntries.length > 0 && (
                      <div className="ftc-ai-btn-row" style={{ justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="ftc-ai-btn"
                          data-danger="true"
                          onClick={() => {
                            if (
                              window.confirm(
                                isVi
                                  ? 'Xoá toàn bộ dữ liệu Tự Train?'
                                  : 'Clear all custom training entries?'
                              )
                            ) {
                              commitTrainingEntries([]);
                            }
                          }}
                        >
                          {isVi ? 'Xoá tất cả' : 'Clear All'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ================= TAB 3: MODELS & API ================= */}
            {tab === 'models' && (
              <div className="ftc-ai-scroll">
                <div className="ftc-ai-card">
                  <p className="ftc-ai-card__title">
                    {isVi ? 'Chọn AI Provider & Model (Free vĩnh viễn hoặc BYOK)' : 'Choose AI Provider & Model (Free Forever or BYOK)'}
                  </p>
                  <p className="ftc-ai-card__sub">
                    {isVi
                      ? 'Mặc định Auto Smart Free chạy miễn phí vĩnh viễn không cần key. Bạn cũng có thể gắn key miễn phí của Gemini, OpenRouter (Claude/Codex/DeepSeek :free), Groq hoặc bất kỳ API tương thích OpenAI nào.'
                      : 'Auto Smart Free works forever with zero API key. Optionally connect free personal keys for Gemini, OpenRouter (Claude/Codex/DeepSeek :free), Groq, or any OpenAI-compatible API.'}
                  </p>

                  <div className="ftc-ai-provider-grid">
                    {PROVIDER_CARDS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="ftc-ai-provider-btn"
                        data-active={config.provider === p.id ? 'true' : 'false'}
                        onClick={() => handleProviderSelect(p.id)}
                      >
                        <span className="ftc-ai-provider-btn__name">{p.name}</span>
                        <span className="ftc-ai-provider-btn__tag">
                          {isVi ? p.tagVi : p.tagEn}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {config.provider !== 'offline' && (
                  <div className="ftc-ai-card">
                    <p className="ftc-ai-card__title">
                      {isVi ? `Cấu hình ${activeProviderCard.name}` : `Configure ${activeProviderCard.name}`}
                    </p>

                    {providerPresets.length > 0 && config.provider !== 'custom' && (
                      <div className="ftc-ai-field">
                        <label className="ftc-ai-label">{isVi ? 'Model thịnh hành' : 'Model Preset'}</label>
                        <select
                          className="ftc-ai-select"
                          value={config.modelId}
                          onChange={(e) => setConfig((prev) => ({ ...prev, modelId: e.target.value }))}
                        >
                          {providerPresets.map((preset) => (
                            <option key={preset.id} value={preset.modelId}>
                              {preset.label} [{preset.badge}]
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {config.provider === 'custom' && (
                      <div className="ftc-ai-field">
                        <label className="ftc-ai-label">
                          {isVi ? 'Base URL (tương thích OpenAI API)' : 'Base URL (OpenAI-Compatible API)'}
                        </label>
                        <input
                          className="ftc-ai-input"
                          value={config.customBaseUrl}
                          onChange={(e) =>
                            setConfig((prev) => ({ ...prev, customBaseUrl: e.target.value }))
                          }
                          placeholder="https://api.openai.com/v1 hoặc http://localhost:11434/v1"
                        />
                      </div>
                    )}

                    <div className="ftc-ai-field">
                      <label className="ftc-ai-label">
                        {isVi
                          ? 'Model ID tuỳ chỉnh (để trống nếu dùng preset trên)'
                          : 'Custom Model ID override (optional)'}
                      </label>
                      <input
                        className="ftc-ai-input"
                        value={config.customModelId}
                        onChange={(e) =>
                          setConfig((prev) => ({ ...prev, customModelId: e.target.value }))
                        }
                        placeholder="VD: anthropic/claude-3.5-sonnet, gemini-2.5-flash, gpt-4o-mini..."
                      />
                    </div>

                    {activeProviderCard.keyField && (
                      <div className="ftc-ai-field">
                        <label className="ftc-ai-label">
                          <span>API Key </span>
                          {activeProviderCard.keyUrl && (
                            <a
                              href={activeProviderCard.keyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ color: 'var(--accent)', textDecoration: 'underline' }}
                            >
                              ({isVi ? 'Lấy key miễn phí tại đây ↗' : 'Get free key here ↗'})
                            </a>
                          )}
                        </label>
                        <div className="ftc-ai-btn-row">
                          <input
                            className="ftc-ai-input"
                            style={{ flex: 1 }}
                            type={showKey ? 'text' : 'password'}
                            value={config.apiKeys[activeProviderCard.keyField]}
                            onChange={(e) => {
                              const field = activeProviderCard.keyField!;
                              const val = e.target.value;
                              setConfig((prev) => ({
                                ...prev,
                                apiKeys: { ...prev.apiKeys, [field]: val },
                              }));
                            }}
                            placeholder={
                              isVi
                                ? 'Lưu cục bộ trên trình duyệt của bạn (localStorage)...'
                                : 'Stored locally in your browser (localStorage) only...'
                            }
                          />
                          <button
                            type="button"
                            className="ftc-ai-btn"
                            onClick={() => setShowKey((s) => !s)}
                          >
                            {showKey ? (isVi ? 'Ẩn' : 'Hide') : isVi ? 'Hiện' : 'Show'}
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="ftc-ai-btn-row">
                      <button
                        type="button"
                        className="ftc-ai-btn"
                        data-primary="true"
                        disabled={testingConn}
                        onClick={() => void handleTestConnection()}
                      >
                        {testingConn
                          ? isVi
                            ? 'Đang kiểm tra...'
                            : 'Testing...'
                          : isVi
                            ? 'Test kết nối API'
                            : 'Test API Connection'}
                      </button>
                    </div>

                    {connStatus && (
                      <div className="ftc-ai-banner" data-tone={connStatus.ok ? 'ok' : 'err'}>
                        {connStatus.ok ? '✓ ' : '✗ '}
                        {connStatus.message}
                      </div>
                    )}
                  </div>
                )}

                <div className="ftc-ai-card">
                  <p className="ftc-ai-card__title">
                    {isVi ? 'Tối ưu & An toàn' : 'Reliability & RAG'}
                  </p>
                  <label className="ftc-ai-toggle">
                    <span>
                      {isVi
                        ? 'Tự động dự phòng sang Free / Offline RAG nếu API lỗi hoặc hết hạn mức'
                        : 'Auto-fallback to Free / Offline RAG on API error or rate limit'}
                    </span>
                    <input
                      type="checkbox"
                      checked={config.autoFallback}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, autoFallback: e.target.checked }))
                      }
                    />
                  </label>
                  <label className="ftc-ai-toggle">
                    <span>
                      {isVi
                        ? 'Tự động nạp kiến thức Tự Train + kho FTC vào prompt (RAG)'
                        : 'Inject Self-Trained + FTC knowledge into prompts (RAG)'}
                    </span>
                    <input
                      type="checkbox"
                      checked={config.useTrainedContext}
                      onChange={(e) =>
                        setConfig((prev) => ({ ...prev, useTrainedContext: e.target.checked }))
                      }
                    />
                  </label>
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </>
  );
};

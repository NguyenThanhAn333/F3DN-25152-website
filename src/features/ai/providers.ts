import type { Language } from '../../types';
import {
  buildKnowledgeCorpus,
  formatRagContextForPrompt,
  generateOfflineFtcAnswer,
  retrieveRelevantDocs,
} from './knowledgeBase';
import type {
  AiChatRequest,
  AiChatResponse,
  AiMessageSource,
  AiModelPreset,
  AiProviderConfig,
  AiProviderId,
  RagMatch,
} from './types';

export const AI_CONFIG_STORAGE_KEY = 'f3dn_ftc_ai_config_v1';

export const AI_MODEL_PRESETS: AiModelPreset[] = [
  // Free Forever — Zero API Key (Pollinations)
  {
    id: 'pollinations:openai-fast',
    provider: 'pollinations',
    modelId: 'openai-fast',
    label: 'GPT / Codex Fast (Pollinations)',
    badge: 'FREE FOREVER · NO KEY',
    requiresKey: false,
    description: {
      Vietnamese: 'Chạy miễn phí vĩnh viễn không cần API key, phản hồi nhanh cho câu hỏi FTC & code Java.',
      English: 'Free forever with zero API key; fast responses for FTC Q&A and Java code.',
    },
  },
  {
    id: 'pollinations:openai',
    provider: 'pollinations',
    modelId: 'openai',
    label: 'OpenAI GPT (Pollinations)',
    badge: 'FREE FOREVER · NO KEY',
    requiresKey: false,
    description: {
      Vietnamese: 'Model GPT tổng quát miễn phí vĩnh viễn, giải thích luật FTC & chiến thuật rõ ràng.',
      English: 'General-purpose free-forever GPT model for rules, strategy, and judging advice.',
    },
  },
  {
    id: 'pollinations:gpt-oss',
    provider: 'pollinations',
    modelId: 'gpt-oss',
    label: 'GPT-OSS Reasoning (Pollinations)',
    badge: 'FREE FOREVER · NO KEY',
    requiresKey: false,
    description: {
      Vietnamese: 'Suy luận logic sâu cho bài toán PID, cơ khí và Autonomous.',
      English: 'Reasoning-capable free model for PID tuning, mechanics, and Autonomous logic.',
    },
  },
  {
    id: 'pollinations:mistral',
    provider: 'pollinations',
    modelId: 'mistral',
    label: 'Mistral AI (Pollinations)',
    badge: 'FREE FOREVER · NO KEY',
    requiresKey: false,
    description: {
      Vietnamese: 'Model dự phòng tốc độ cao miễn phí không cần key.',
      English: 'Fast keyless fallback model via Pollinations.',
    },
  },

  // Google Gemini (Free Tier Personal Key)
  {
    id: 'gemini:gemini-2.5-flash',
    provider: 'gemini',
    modelId: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    badge: 'GEMINI · FREE KEY',
    requiresKey: true,
    description: {
      Vietnamese: 'Model mới nhất của Google, tiếng Việt tự nhiên, miễn phí từ Google AI Studio.',
      English: 'Google’s fast modern model with strong reasoning and generous AI Studio free tier.',
    },
  },
  {
    id: 'gemini:gemini-2.0-flash',
    provider: 'gemini',
    modelId: 'gemini-2.0-flash',
    label: 'Gemini 2.0 Flash',
    badge: 'GEMINI · FREE KEY',
    requiresKey: true,
    description: {
      Vietnamese: 'Tốc độ phản hồi cực nhanh, ổn định cao cho hỏi đáp FTC hàng ngày.',
      English: 'Ultra-responsive and reliable for everyday FTC Q&A.',
    },
  },
  {
    id: 'gemini:gemini-2.5-pro',
    provider: 'gemini',
    modelId: 'gemini-2.5-pro',
    label: 'Gemini 2.5 Pro',
    badge: 'GEMINI · PRO',
    requiresKey: true,
    description: {
      Vietnamese: 'Chuyên sâu kiến trúc phần mềm, Road Runner / Pedro Pathing và Engineering Portfolio.',
      English: 'Deep reasoning for software architecture, trajectory planning, and Engineering Portfolios.',
    },
  },

  // OpenRouter (Free :free models + Claude / Codex / DeepSeek)
  {
    id: 'openrouter:google/gemini-2.0-flash-exp:free',
    provider: 'openrouter',
    modelId: 'google/gemini-2.0-flash-exp:free',
    label: 'Gemini 2.0 Flash (:free)',
    badge: 'OPENROUTER · FREE',
    requiresKey: true,
    description: {
      Vietnamese: 'Chạy miễn phí qua OpenRouter (:free).',
      English: 'Free-tier Gemini access through OpenRouter.',
    },
  },
  {
    id: 'openrouter:deepseek/deepseek-chat-v3-0324:free',
    provider: 'openrouter',
    modelId: 'deepseek/deepseek-chat-v3-0324:free',
    label: 'DeepSeek V3 (:free)',
    badge: 'OPENROUTER · FREE',
    requiresKey: true,
    description: {
      Vietnamese: 'Lập trình Java FTC & tư duy kỹ thuật cực mạnh, miễn phí trên OpenRouter.',
      English: 'Strong technical & Java FTC coding model on OpenRouter free tier.',
    },
  },
  {
    id: 'openrouter:qwen/qwen-2.5-coder-32b-instruct:free',
    provider: 'openrouter',
    modelId: 'qwen/qwen-2.5-coder-32b-instruct:free',
    label: 'Qwen 2.5 Coder 32B (:free)',
    badge: 'CODEX-CLASS · FREE',
    requiresKey: true,
    description: {
      Vietnamese: 'Chuyên viết & debug code FTC Java / Kotlin / PIDF miễn phí.',
      English: 'Specialized coding model for FTC Java / Kotlin / PIDF debugging.',
    },
  },
  {
    id: 'openrouter:meta-llama/llama-3.3-70b-instruct:free',
    provider: 'openrouter',
    modelId: 'meta-llama/llama-3.3-70b-instruct:free',
    label: 'Llama 3.3 70B (:free)',
    badge: 'OPENROUTER · FREE',
    requiresKey: true,
    description: {
      Vietnamese: 'Model mã nguồn mở 70B mạnh mẽ miễn phí qua OpenRouter.',
      English: 'Powerful 70B open-weight model on OpenRouter free tier.',
    },
  },
  {
    id: 'openrouter:anthropic/claude-3.5-sonnet',
    provider: 'openrouter',
    modelId: 'anthropic/claude-3.5-sonnet',
    label: 'Claude 3.5 Sonnet (Anthropic)',
    badge: 'CLAUDE · OPENROUTER',
    requiresKey: true,
    description: {
      Vietnamese: 'Model Claude thịnh hành hàng đầu cho viết Portfolio & lập trình FTC.',
      English: 'Top Anthropic Claude model for Engineering Portfolio writing and FTC software.',
    },
  },
  {
    id: 'openrouter:openai/gpt-4o-mini',
    provider: 'openrouter',
    modelId: 'openai/gpt-4o-mini',
    label: 'OpenAI GPT-4o Mini',
    badge: 'OPENAI · OPENROUTER',
    requiresKey: true,
    description: {
      Vietnamese: 'Nhanh, gọn, ổn định từ OpenAI qua OpenRouter.',
      English: 'Fast, crisp OpenAI model routed via OpenRouter.',
    },
  },

  // Groq (Ultra-fast Free Tier)
  {
    id: 'groq:llama-3.3-70b-versatile',
    provider: 'groq',
    modelId: 'llama-3.3-70b-versatile',
    label: 'Llama 3.3 70B (Groq)',
    badge: 'GROQ · ULTRA-FAST FREE',
    requiresKey: true,
    description: {
      Vietnamese: 'Tốc độ sinh chữ siêu nhanh (~300 tok/s), miễn phí với Groq API Key.',
      English: 'Blazing-fast (~300 tok/s) inference on Groq’s free developer tier.',
    },
  },
  {
    id: 'groq:qwen-qwq-32b',
    provider: 'groq',
    modelId: 'qwen-qwq-32b',
    label: 'Qwen QwQ 32B Reasoning (Groq)',
    badge: 'GROQ · FREE',
    requiresKey: true,
    description: {
      Vietnamese: 'Model suy luận logic mạnh và cực nhanh trên Groq.',
      English: 'Fast reasoning model running on Groq LPUs.',
    },
  },
  {
    id: 'groq:llama-3.1-8b-instant',
    provider: 'groq',
    modelId: 'llama-3.1-8b-instant',
    label: 'Llama 3.1 8B Instant (Groq)',
    badge: 'GROQ · INSTANT FREE',
    requiresKey: true,
    description: {
      Vietnamese: 'Phản hồi gần như tức thì cho tra cứu nhanh luật FTC.',
      English: 'Near-instant responses for quick FTC rule lookups.',
    },
  },

  // Custom / Any OpenAI-Compatible Endpoint
  {
    id: 'custom:custom',
    provider: 'custom',
    modelId: 'claude-3-7-sonnet',
    label: 'Custom / Any Model (Claude, Codex, Anti, Ollama...)',
    badge: 'ANY MODEL · OPENAI API',
    requiresKey: false,
    description: {
      Vietnamese: 'Tự nhập Base URL + Model bất kỳ (Claude proxy, OpenAI Codex, Antigravity, Ollama, LM Studio, Cerebras...).',
      English: 'Connect any OpenAI-compatible Base URL & Model ID (Claude, Codex, Antigravity, Ollama, LM Studio...).',
    },
  },

  // Built-in Offline RAG
  {
    id: 'offline:f3dn-rag',
    provider: 'offline',
    modelId: 'f3dn-ftc-rag-v1',
    label: 'F3DN FTC Offline RAG Engine',
    badge: '100% OFFLINE · FOREVER FREE',
    requiresKey: false,
    description: {
      Vietnamese: 'Chạy 100% trên trình duyệt, không cần mạng, dùng toàn bộ kiến thức FTC + dữ liệu Tự Train.',
      English: 'Runs 100% locally in your browser with zero network, powered by built-in FTC + Self-Trained knowledge.',
    },
  },
];

export const DEFAULT_AI_CONFIG: AiProviderConfig = {
  provider: 'auto-free',
  modelId: 'openai-fast',
  customBaseUrl: 'https://api.openai.com/v1',
  customModelId: '',
  apiKeys: {
    gemini: '',
    openrouter: '',
    groq: '',
    custom: '',
  },
  temperature: 0.45,
  useTrainedContext: true,
  autoFallback: true,
};

export function loadAiConfig(): AiProviderConfig {
  if (typeof window === 'undefined') return DEFAULT_AI_CONFIG;
  try {
    const raw = window.localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_AI_CONFIG;
    const parsed = JSON.parse(raw) as Partial<AiProviderConfig>;
    return {
      ...DEFAULT_AI_CONFIG,
      ...parsed,
      apiKeys: {
        ...DEFAULT_AI_CONFIG.apiKeys,
        ...(parsed.apiKeys ?? {}),
      },
    };
  } catch {
    return DEFAULT_AI_CONFIG;
  }
}

export function saveAiConfig(config: AiProviderConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

export function getPresetsForProvider(provider: AiProviderId): AiModelPreset[] {
  if (provider === 'auto-free') {
    return AI_MODEL_PRESETS.filter((p) => p.provider === 'pollinations');
  }
  return AI_MODEL_PRESETS.filter((p) => p.provider === provider);
}

function getPollinationsEndpoints(): string[] {
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return ['/api/pollinations', 'https://text.pollinations.ai/openai'];
  }
  return ['https://text.pollinations.ai/openai', '/api/pollinations'];
}

function buildSystemPrompt(lang: Language, ragContext: string): string {
  const baseVi =
    'Bạn là F3DN FTC AI — trợ lý kỹ thuật & luật thi chuyên sâu về FIRST Tech Challenge (FTC) của đội tuyển FPT 3 Da Nang (F3DN · Team #25152, Trường THPT FPT Đà Nẵng).\n' +
    'Nguyên tắc trả lời:\n' +
    '- Trả lời bằng tiếng Việt rõ ràng, mạch lạc, thân thiện, có cấu trúc bullet hoặc code mẫu Java/Kotlin khi cần.\n' +
    '- Nếu trong phần KIẾN THỨC NỀN bên dưới có mục [TỰ TRAIN], hãy ưu tiên tuyệt đối sử dụng và tôn trọng thông tin đó.\n' +
    '- Khi nói về luật mùa giải cụ thể, nhắc đội kiểm tra lại Competition Manual bản mới nhất nếu có chi tiết thay đổi theo mùa.\n' +
    '- Luôn giữ tinh thần Gracious Professionalism & Coopertition.';

  const baseEn =
    'You are F3DN FTC AI — the dedicated FIRST Tech Challenge (FTC) engineering, programming, and rules assistant for Team FPT 3 Da Nang (F3DN · Team #25152).\n' +
    'Response guidelines:\n' +
    '- Answer clearly and concisely in English using structured bullets or Java/Kotlin FTC snippets when helpful.\n' +
    '- If [USER TRAINED] entries appear in the retrieved context below, strictly prioritize and respect them.\n' +
    '- For season-specific rules, remind teams to double-check the latest official FTC Competition Manual when applicable.\n' +
    '- Embody Gracious Professionalism and Coopertition.';

  const base = lang === 'Vietnamese' ? baseVi : baseEn;
  return ragContext ? `${base}\n\n${ragContext}` : base;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  externalSignal?: AbortSignal
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      globalThis.clearTimeout(timer);
      throw new DOMException('Aborted', 'AbortError');
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}

interface ChatTurn {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

async function callOpenAiCompatible(
  url: string,
  model: string,
  messages: ChatTurn[],
  options: {
    apiKey?: string;
    temperature: number;
    extraHeaders?: Record<string, string>;
    signal?: AbortSignal;
    timeoutMs?: number;
  }
): Promise<string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.extraHeaders ?? {}),
  };
  if (options.apiKey?.trim()) {
    headers.Authorization = `Bearer ${options.apiKey.trim()}`;
  }

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages,
        temperature: options.temperature,
      }),
    },
    options.timeoutMs ?? 20000,
    options.signal
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ''}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>;
    error?: { message?: string };
  };

  if (data.error?.message) {
    throw new Error(data.error.message);
  }

  const rawContent = data.choices?.[0]?.message?.content;
  if (typeof rawContent === 'string' && rawContent.trim()) {
    return rawContent.trim();
  }
  if (Array.isArray(rawContent)) {
    const joined = rawContent.map((part) => part.text ?? '').join('').trim();
    if (joined) return joined;
  }

  throw new Error('Empty response from AI provider');
}

async function callGeminiApi(
  model: string,
  apiKey: string,
  systemPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  userPrompt: string,
  temperature: number,
  signal?: AbortSignal
): Promise<string> {
  const key = apiKey.trim();
  if (!key) {
    throw new Error('Missing Google Gemini API key');
  }

  const cleanModel = model.replace(/^models\//, '');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent?key=${encodeURIComponent(key)}`;

  // Gemini requires contents to start with 'user' and strictly alternate 'user' / 'model'
  const rawContents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [
    ...history.map((m) => ({
      role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
      parts: [{ text: m.content }],
    })),
    {
      role: 'user',
      parts: [{ text: userPrompt }],
    },
  ];

  const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
  for (const item of rawContents) {
    if (contents.length === 0 && item.role !== 'user') {
      continue;
    }
    const prev = contents[contents.length - 1];
    if (prev && prev.role === item.role) {
      prev.parts[0].text = `${prev.parts[0].text}\n\n${item.parts[0].text}`;
    } else {
      contents.push({ role: item.role, parts: [{ text: item.parts[0].text }] });
    }
  }

  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature,
          maxOutputTokens: 1600,
        },
      }),
    },
    22000,
    signal
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini HTTP ${res.status}${errText ? `: ${errText.slice(0, 120)}` : ''}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    error?: { message?: string };
  };

  if (data.error?.message) {
    throw new Error(data.error.message);
  }

  const text = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? '')
    .join('')
    .trim();

  if (!text) {
    throw new Error('Empty response from Gemini');
  }
  return text;
}

function resolveCustomEndpoint(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  if (!clean) return 'https://api.openai.com/v1/chat/completions';
  if (clean.endsWith('/chat/completions') || clean.endsWith('/openai')) {
    return clean;
  }
  return `${clean}/chat/completions`;
}

function extractThinkingAndCleanContent(raw: string): {
  cleanContent: string;
  modelThoughts: string[];
} {
  const modelThoughts: string[] = [];
  const thinkPattern = /<think>([\s\S]*?)<\/think>/gi;
  let match: RegExpExecArray | null = thinkPattern.exec(raw);

  while (match) {
    const inner = match[1] ?? '';
    const lines = inner
      .split(/\n+/)
      .map((line) => line.replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((line) => line.length >= 6);
    for (const line of lines) {
      if (modelThoughts.length >= 4) break;
      modelThoughts.push(line.length > 140 ? `${line.slice(0, 137).trim()}…` : line);
    }
    match = thinkPattern.exec(raw);
  }

  const stripped = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  return {
    cleanContent: stripped || raw.trim(),
    modelThoughts,
  };
}

function buildReasoningTrace(params: {
  lang: Language;
  corpusSize: number;
  trainedCount: number;
  matches: RagMatch[];
  providerLabel: string;
  modelLabel: string;
  fallbackNotice?: string;
  modelThoughts?: string[];
}): string[] {
  const isVi = params.lang === 'Vietnamese';
  const steps: string[] = [];

  steps.push(
    isVi
      ? `Quét ${params.corpusSize} tài liệu FTC${params.trainedCount > 0 ? ` (ưu tiên ${params.trainedCount} mục Tự Train)` : ''}`
      : `Scanned ${params.corpusSize} FTC docs${params.trainedCount > 0 ? ` (prioritizing ${params.trainedCount} Self-Trained entries)` : ''}`
  );

  if (params.matches.length > 0) {
    const topTitles = params.matches
      .slice(0, 2)
      .map((m) => (m.doc.origin === 'trained' ? `${isVi ? '[Tự Train]' : '[Trained]'} ${m.doc.title}` : m.doc.title))
      .join(' · ');
    steps.push(isVi ? `Đối chiếu ngữ cảnh: ${topTitles}` : `Matched context: ${topTitles}`);
  } else {
    steps.push(
      isVi
        ? 'Phân tích câu hỏi bằng kiến thức nền FIRST Tech Challenge'
        : 'Analyzing query with FIRST Tech Challenge domain knowledge'
    );
  }

  if (params.modelThoughts && params.modelThoughts.length > 0) {
    steps.push(...params.modelThoughts);
  }

  steps.push(
    isVi
      ? `Tổng hợp câu trả lời qua ${params.providerLabel} · ${params.modelLabel}${params.fallbackNotice ? ' (dự phòng tự động)' : ''}`
      : `Synthesized response via ${params.providerLabel} · ${params.modelLabel}${params.fallbackNotice ? ' (auto-fallback)' : ''}`
  );

  return steps;
}

export async function askFtcAi(req: AiChatRequest): Promise<AiChatResponse> {
  const startedAt = performance.now();
  const { prompt, history, lang, config, trainingEntries, signal } = req;

  const activeTrainedCount = config.useTrainedContext ? trainingEntries.length : 0;
  const corpus = buildKnowledgeCorpus(lang, config.useTrainedContext ? trainingEntries : []);
  const matches = retrieveRelevantDocs(prompt, corpus, 5);
  const ragContext = config.useTrainedContext ? formatRagContextForPrompt(matches, lang) : '';
  const systemPrompt = buildSystemPrompt(lang, ragContext);

  const sources: AiMessageSource[] = matches.slice(0, 3).map((m) => ({
    title: m.doc.title,
    origin: m.doc.origin,
  }));

  const finalizeResponse = (
    rawText: string,
    providerLabel: string,
    modelLabel: string,
    isOffline: boolean,
    fallbackNotice?: string
  ): AiChatResponse => {
    const { cleanContent, modelThoughts } = extractThinkingAndCleanContent(rawText);
    return {
      content: cleanContent,
      meta: {
        provider: providerLabel,
        model: modelLabel,
        isOffline,
        fallbackNotice,
        sources,
        latencyMs: Math.round(performance.now() - startedAt),
        thoughts: buildReasoningTrace({
          lang,
          corpusSize: corpus.length,
          trainedCount: activeTrainedCount,
          matches,
          providerLabel,
          modelLabel,
          fallbackNotice,
          modelThoughts,
        }),
      },
    };
  };

  const recentHistory = history
    .slice(-6)
    .map((m) => ({ role: m.role, content: m.content }));

  const turns: ChatTurn[] = [
    { role: 'system', content: systemPrompt },
    ...recentHistory,
    { role: 'user', content: prompt },
  ];

  // Direct Offline Mode
  if (config.provider === 'offline') {
    const text = generateOfflineFtcAnswer(prompt, matches, lang);
    return finalizeResponse(text, 'Offline RAG', 'f3dn-ftc-rag-v1', true);
  }

  const activeModel = config.customModelId.trim() || config.modelId;
  let lastError = '';

  const tryPollinationsChain = async (models: string[]): Promise<AiChatResponse | null> => {
    const endpoints = getPollinationsEndpoints();
    for (const model of models) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      for (const endpoint of endpoints) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        try {
          const text = await callOpenAiCompatible(endpoint, model, turns, {
            temperature: config.temperature,
            signal,
            timeoutMs: 18000,
          });
          return finalizeResponse(text, 'Pollinations (Free)', model, false);
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') throw err;
          lastError = err instanceof Error ? err.message : String(err);
        }
      }
    }
    return null;
  };

  try {
    if (config.provider === 'auto-free') {
      const preferred = activeModel || 'openai-fast';
      const chain = [preferred, 'openai-fast', 'openai', 'mistral'].filter(
        (v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx
      );
      const result = await tryPollinationsChain(config.autoFallback ? chain : [preferred]);
      if (result) return result;
    } else if (config.provider === 'pollinations') {
      const preferred = activeModel || 'openai-fast';
      const chain = [preferred, 'openai-fast', 'mistral'].filter(
        (v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx
      );
      const result = await tryPollinationsChain(config.autoFallback ? chain : [preferred]);
      if (result) return result;
    } else if (config.provider === 'gemini') {
      const targetModel = activeModel || 'gemini-2.5-flash';
      const text = await callGeminiApi(
        targetModel,
        config.apiKeys.gemini,
        systemPrompt,
        recentHistory,
        prompt,
        config.temperature,
        signal
      );
      return finalizeResponse(text, 'Google Gemini', targetModel, false);
    } else if (config.provider === 'openrouter') {
      if (!config.apiKeys.openrouter.trim()) {
        throw new Error('Missing OpenRouter API key');
      }
      const targetModel = activeModel || 'google/gemini-2.0-flash-exp:free';
      const text = await callOpenAiCompatible(
        'https://openrouter.ai/api/v1/chat/completions',
        targetModel,
        turns,
        {
          apiKey: config.apiKeys.openrouter,
          temperature: config.temperature,
          extraHeaders: {
            'HTTP-Referer': typeof window !== 'undefined' ? window.location.origin : 'https://f3dn25152.github.io',
            'X-Title': 'F3DN 25152 FTC AI Assistant',
          },
          signal,
        }
      );
      return finalizeResponse(text, 'OpenRouter', targetModel, false);
    } else if (config.provider === 'groq') {
      if (!config.apiKeys.groq.trim()) {
        throw new Error('Missing Groq API key');
      }
      const targetModel = activeModel || 'llama-3.3-70b-versatile';
      const text = await callOpenAiCompatible(
        'https://api.groq.com/openai/v1/chat/completions',
        targetModel,
        turns,
        {
          apiKey: config.apiKeys.groq,
          temperature: config.temperature,
          signal,
        }
      );
      return finalizeResponse(text, 'Groq', targetModel, false);
    } else if (config.provider === 'custom') {
      const endpoint = resolveCustomEndpoint(config.customBaseUrl);
      const model = activeModel || 'gpt-4o-mini';
      const text = await callOpenAiCompatible(endpoint, model, turns, {
        apiKey: config.apiKeys.custom,
        temperature: config.temperature,
        signal,
      });
      return finalizeResponse(text, 'Custom API', model, false);
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    lastError = err instanceof Error ? err.message : String(err);

    // If user chose a keyed provider and it failed, try Pollinations free before offline if autoFallback is on
    if (config.autoFallback && config.provider !== 'auto-free' && config.provider !== 'pollinations') {
      const fallbackFree = await tryPollinationsChain(['openai-fast', 'mistral']);
      if (fallbackFree) {
        const notice = `Fallback from ${config.provider} (${lastError})`;
        fallbackFree.meta.fallbackNotice = notice;
        fallbackFree.meta.thoughts = buildReasoningTrace({
          lang,
          corpusSize: corpus.length,
          trainedCount: activeTrainedCount,
          matches,
          providerLabel: fallbackFree.meta.provider,
          modelLabel: fallbackFree.meta.model,
          fallbackNotice: notice,
        });
        return fallbackFree;
      }
    }
  }

  if (!config.autoFallback) {
    throw new Error(lastError || 'AI request failed');
  }

  // Final rock-solid guarantee: Offline FTC RAG Engine
  const offlineText = generateOfflineFtcAnswer(prompt, matches, lang, lastError || 'Offline mode');
  return finalizeResponse(
    offlineText,
    'Offline RAG (Fallback)',
    'f3dn-ftc-rag-v1',
    true,
    lastError || 'Offline fallback'
  );
}

export async function testAiConnection(
  config: AiProviderConfig,
  lang: Language
): Promise<{ ok: boolean; message: string; latencyMs: number }> {
  const startedAt = performance.now();
  try {
    const res = await askFtcAi({
      prompt: 'Reply with OK and your model name in 5 words.',
      history: [],
      lang,
      config: { ...config, autoFallback: false, useTrainedContext: false },
      trainingEntries: [],
    });
    const latencyMs = Math.round(performance.now() - startedAt);
    return {
      ok: true,
      message: `${res.meta.provider} · ${res.meta.model} (${latencyMs}ms)`,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - startedAt);
    return {
      ok: false,
      message: err instanceof Error ? err.message : String(err),
      latencyMs,
    };
  }
}

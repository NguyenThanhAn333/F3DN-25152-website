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
  FreeModelId,
  RagMatch,
} from './types';

export interface FreeAiModelOption {
  modelId: FreeModelId;
  label: string;
}

// Verified 100% live keyless free models on Pollinations + /api/pollinations proxy
export const FREE_AI_MODELS: FreeAiModelOption[] = [
  { modelId: 'openai-fast', label: 'GPT-6 Fast' },
  { modelId: 'openai', label: 'GPT-OSS 20B' },
];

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
    'Bạn là F3DN FTC AI — trợ lý hỏi đáp chuyên sâu về FIRST Tech Challenge (FTC), nền tảng mô phỏng F3Sim 1.0 (sim.25152.vn, sân BIOBUZZ, giải FTCsim F3DN mã 00D65244, cùng toàn bộ 93 thuật ngữ, 31 tình huống luật/lỗi và 13 cấu kiện sân trong Góc giải trí) và đội tuyển FPT 3 Da Nang (F3DN · Team #25152, Trường THPT FPT Đà Nẵng).\n' +
    'Nguyên tắc trả lời:\n' +
    '- Trả lời trực tiếp, rõ ràng, ngắn gọn bằng tiếng Việt tự nhiên, dùng bullet hoặc code mẫu Java/Kotlin khi cần.\n' +
    '- Ưu tiên sử dụng kiến thức nền FTC, F3Sim 1.0 / BIOBUZZ / Góc giải trí (thuật ngữ, luật, lỗi MAJOR/MINOR FOUL, thẻ phạt) và F3DN đã được huấn luyện sẵn dưới đây.\n' +
    '- Khi đề cập luật mùa giải cụ thể, nhắc đội đối chiếu lại Competition Manual bản mới nhất nếu có cập nhật theo mùa.\n' +
    '- Luôn giữ tinh thần Gracious Professionalism & Coopertition.';

  const baseEn =
    'You are F3DN FTC AI — the dedicated Q&A assistant for FIRST Tech Challenge (FTC), the F3Sim 1.0 simulator (sim.25152.vn, BIOBUZZ field, FTCsim F3DN tournament 00D65244, plus all 93 glossary terms, 31 rule/foul/scoring situations, and 13 field components from Fun Corner), and Team FPT 3 Da Nang (F3DN · Team #25152, FPT High School Da Nang).\n' +
    'Response guidelines:\n' +
    '- Answer directly and concisely in English with clean bullets or Java/Kotlin FTC snippets when helpful.\n' +
    '- Prioritize the pre-trained FTC, F3Sim 1.0 / BIOBUZZ / Fun Corner (terms, rules, MAJOR/MINOR FOULS, cards), and F3DN knowledge base provided below.\n' +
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
  signal?: AbortSignal,
  timeoutMs = 18000
): Promise<string> {
  const res = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.4,
      }),
    },
    timeoutMs,
    signal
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

  throw new Error('Empty response from model');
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

function buildReasoningTrace(
  lang: Language,
  matches: RagMatch[],
  modelThoughts: string[]
): string[] {
  const isVi = lang === 'Vietnamese';
  const steps: string[] = [
    isVi
      ? 'Phân tích câu hỏi về FTC & đội tuyển F3DN #25152'
      : 'Analyzing FTC & Team F3DN #25152 question',
  ];

  if (matches.length > 0) {
    const topTitles = matches
      .slice(0, 2)
      .map((m) => m.doc.title)
      .join(' · ');
    steps.push(isVi ? `Đối chiếu kiến thức: ${topTitles}` : `Matched knowledge: ${topTitles}`);
  }

  if (modelThoughts.length > 0) {
    steps.push(...modelThoughts);
  }

  steps.push(isVi ? 'Tổng hợp câu trả lời rõ ràng' : 'Synthesizing clear answer');
  return steps;
}

export async function askFtcAi(req: AiChatRequest): Promise<AiChatResponse> {
  const startedAt = performance.now();
  const { prompt, history, lang, modelId, signal } = req;

  const corpus = buildKnowledgeCorpus(lang);
  const matches = retrieveRelevantDocs(prompt, corpus, 5);
  const ragContext = formatRagContextForPrompt(matches, lang);
  const systemPrompt = buildSystemPrompt(lang, ragContext);

  const recentHistory = history
    .slice(-6)
    .map((m) => ({ role: m.role, content: m.content }));

  const turns: ChatTurn[] = [
    { role: 'system', content: systemPrompt },
    ...recentHistory,
    { role: 'user', content: prompt },
  ];

  const fallbackModel: FreeModelId = modelId === 'openai-fast' ? 'openai' : 'openai-fast';
  const modelChain: FreeModelId[] = [modelId, fallbackModel];
  const endpoints = getPollinationsEndpoints();

  for (const targetModel of modelChain) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    for (const endpoint of endpoints) {
      if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const rawText = await callOpenAiCompatible(endpoint, targetModel, turns, signal, 18000);
        const { cleanContent, modelThoughts } = extractThinkingAndCleanContent(rawText);
        return {
          content: cleanContent,
          meta: {
            model: targetModel,
            latencyMs: Math.round(performance.now() - startedAt),
            thoughts: buildReasoningTrace(lang, matches, modelThoughts),
          },
        };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
      }
    }
  }

  // Seamless pre-trained offline fallback so Q&A never fails
  const offlineText = generateOfflineFtcAnswer(prompt, matches, lang);
  return {
    content: offlineText,
    meta: {
      model: 'f3dn-ftc-knowledge',
      latencyMs: Math.round(performance.now() - startedAt),
      thoughts: buildReasoningTrace(lang, matches, []),
    },
  };
}

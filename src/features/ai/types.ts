import type { Language } from '../../types';

export type AiProviderId =
  | 'auto-free'
  | 'pollinations'
  | 'gemini'
  | 'openrouter'
  | 'groq'
  | 'custom'
  | 'offline';

export type TrainingCategory =
  | 'rules'
  | 'hardware'
  | 'programming'
  | 'strategy'
  | 'team'
  | 'custom';

export interface BilingualLabel {
  Vietnamese: string;
  English: string;
}

export interface AiModelPreset {
  id: string;
  provider: Exclude<AiProviderId, 'auto-free'>;
  modelId: string;
  label: string;
  badge: string;
  requiresKey: boolean;
  description: BilingualLabel;
}

export interface AiApiKeys {
  gemini: string;
  openrouter: string;
  groq: string;
  custom: string;
}

export interface AiProviderConfig {
  provider: AiProviderId;
  modelId: string;
  customBaseUrl: string;
  customModelId: string;
  apiKeys: AiApiKeys;
  temperature: number;
  useTrainedContext: boolean;
  autoFallback: boolean;
}

export interface TrainingEntry {
  id: string;
  title: string;
  question: string;
  answer: string;
  category: TrainingCategory;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  source: 'user' | 'bulk' | 'import';
}

export type KnowledgeOrigin = 'trained' | 'ftc-deck' | 'playbook' | 'team';

export interface KnowledgeDoc {
  id: string;
  title: string;
  content: string;
  category: TrainingCategory;
  tags: string[];
  origin: KnowledgeOrigin;
  weight: number;
}

export interface RagMatch {
  doc: KnowledgeDoc;
  score: number;
  matchedTerms: string[];
}

export interface AiMessageSource {
  title: string;
  origin: KnowledgeOrigin;
}

export interface AiMessageMeta {
  provider: string;
  model: string;
  isOffline?: boolean;
  fallbackNotice?: string;
  sources?: AiMessageSource[];
  latencyMs?: number;
  thoughts?: string[];
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  meta?: AiMessageMeta;
}

export interface AiChatRequest {
  prompt: string;
  history: AiChatMessage[];
  lang: Language;
  config: AiProviderConfig;
  trainingEntries: TrainingEntry[];
  signal?: AbortSignal;
}

export interface AiChatResponse {
  content: string;
  meta: AiMessageMeta;
}

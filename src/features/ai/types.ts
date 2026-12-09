import type { Language } from '../../types';

export type FreeModelId = 'openai-fast' | 'openai';

export type KnowledgeCategory =
  | 'rules'
  | 'hardware'
  | 'programming'
  | 'strategy'
  | 'team';

export type KnowledgeOrigin = 'ftc-deck' | 'playbook' | 'team';

export interface KnowledgeDoc {
  id: string;
  title: string;
  content: string;
  category: KnowledgeCategory;
  tags: string[];
  origin: KnowledgeOrigin;
  weight: number;
}

export interface RagMatch {
  doc: KnowledgeDoc;
  score: number;
  matchedTerms: string[];
}

export interface AiMessageMeta {
  model: string;
  latencyMs?: number;
  thoughts?: string[];
  stopped?: boolean;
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
  modelId: FreeModelId;
  signal?: AbortSignal;
}

export interface AiChatResponse {
  content: string;
  meta: AiMessageMeta;
}

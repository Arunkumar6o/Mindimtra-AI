import { supabase, isSupabaseConfigured } from '../lib/supabase';
import type { FreeTextReflectionsData } from '../types/assessment';

export interface BackendEmotionAnalysis {
  success: boolean;
  primary_emotion: string;
  raw_top_label: string;
  confidence: number;
  reliability_score: number;
  word_count: number;
  scrubbed_text: string;
  pii_protected: boolean;
  pii_entities: string[];
  model_identifier: string;
  model_version: string;
  emotion_probabilities: Record<string, number>;
  emotions_breakdown: Record<string, number>;
  top_labels: Array<{
    label: string;
    group: string;
    probability: number;
    percent: number;
  }>;
  extracted_keywords: string[];
  empathetic_insight: string;
  inference_time_ms: number;
}

export interface ConversationMessageItem {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  source: string;
  content: string;
  detected_emotion?: string | null;
  emotion_confidence?: number | null;
  is_encrypted: boolean;
  is_sanitized: boolean;
  created_at: string;
  roberta_analysis?: {
    id?: string;
    primary_emotion: string;
    raw_top_label: string;
    confidence_score: number;
    reliability_score: number;
    grouped_emotions: Record<string, number>;
    emotion_probabilities: Record<string, number>;
    extracted_themes: string[];
    was_pii_sanitized: boolean;
    analyzed_at: string;
  } | null;
}

export interface ConversationAnalysisResult {
  id?: string | null;
  user_id: string;
  conversation_id: string;
  message_count_analyzed: number;
  effective_weight_total: number;
  dominant_emotions: string[];
  frequent_emotions: Array<{ label: string; count: number; weighted_share: number }>;
  positive_negative_balance: {
    positive_percent: number;
    distress_percent: number;
    neutral_percent: number;
    dominant_valence: string;
  };
  emotional_shifts: {
    comparable: boolean;
    early_dominant?: string;
    recent_dominant?: string;
    early_distress_share?: number;
    recent_distress_share?: number;
    delta: number;
    direction: string;
  };
  recurring_themes: string[];
  grouped_emotions: Record<string, number>;
  summary: string;
  gemini_summary_used: boolean;
  confidence_level: string;
  model_identifier: string;
  model_version: string;
  analyzed_at: string;
}

export interface FinalRankingRecord {
  id?: string | null;
  user_id: string;
  support_category:
    | 'Higher Support Needs'
    | 'Moderate Support Needs'
    | 'General Wellness Support'
    | 'Insufficient Data';
  is_sufficient_data: boolean;
  data_confidence_level: string;
  who5_raw_score: number | null;
  who5_percentage: number | null;
  who5_category: string | null;
  data_availability: {
    has_assessment: boolean;
    has_who5: boolean;
    has_assessment_freetext: boolean;
    assessment_freetext_count: number;
    has_chatbot_data: boolean;
    chatbot_message_count: number;
  };
  assessment_profile: Record<string, any>;
  chatbot_profile: Record<string, any>;
  combined_profile: {
    status_message: string;
    explanation: string;
    rule_score?: number;
    rule_max_score?: number;
    combined_emotions: Record<string, number>;
    frequently_detected_emotions: Array<{ label: string; count: number; weighted_share: number }>;
    consistent_patterns: string[];
    differences_and_conflicts: string[];
    calculation_rules_applied: Array<{ rule: string; weight: number; detail: string }>;
    recommended_next_steps: string[];
    matched_quotes?: Array<{
      quote: string;
      author: string;
      tone: string;
    }>;
    progress_since_previous?: {
      previous_category: string;
      previous_created_at: string;
      rule_score_delta: number;
      direction: string;
    } | null;
    disclaimer: string;
  };
  model_identifier: string;
  model_version: string;
  created_at: string;
}

async function getAccessToken(): Promise<string> {
  if (!isSupabaseConfigured()) {
    throw new Error('Authentication service is not configured.');
  }
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) {
    throw new Error('Your session has expired. Please sign in again.');
  }
  return token;
}

async function apiFetch<T>(
  url: string,
  options: { method?: string; body?: unknown; timeoutMs?: number; requireAuth?: boolean } = {}
): Promise<T> {
  const { method = 'GET', body, timeoutMs = 25000, requireAuth = true } = options;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };

  if (requireAuth) {
    const token = await getAccessToken();
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });

    const json = await response.json().catch(() => null);
    if (!response.ok || json?.success === false) {
      if (json && (json.error || json.message)) {
        throw new Error(json.error || json.message);
      }
      if (response.status >= 500) {
        console.warn(`[MindMitra] Service HTTP ${response.status} on ${url}`);
        throw new Error(
          'Your wellness companion service is temporarily unavailable. Please try again in a moment.'
        );
      }
      throw new Error(`Unable to complete request right now (code ${response.status}).`);
    }
    return (json || {}) as T;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Request timed out while waiting for the emotional analysis service.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function getBackendModelStatus() {
  return apiFetch<{
    success: boolean;
    status: string;
    model_identifier: string;
    model_version: string;
    device: string;
    num_labels: number | null;
    loaded: boolean;
    error?: string | null;
  }>('/api/emotion/status', { requireAuth: false, timeoutMs: 8000 });
}

export async function analyzeEmotionViaBackend(text: string): Promise<BackendEmotionAnalysis> {
  return apiFetch<BackendEmotionAnalysis>('/api/emotion/analyze', {
    method: 'POST',
    body: { text }
  });
}

export async function analyzeAssessmentViaBackend(
  assessmentId: string,
  freeTextResponses?: Partial<FreeTextReflectionsData>
) {
  return apiFetch<{
    success: boolean;
    analysis: Record<string, any>;
    pending_migrations?: string[];
  }>('/api/assessment/analyze', {
    method: 'POST',
    body: {
      assessment_id: assessmentId,
      freetext_responses: freeTextResponses || {}
    }
  });
}

export async function getLatestAssessmentAnalysis() {
  return apiFetch<{
    success: boolean;
    has_assessment: boolean;
    analysis: Record<string, any> | null;
  }>('/api/assessment/latest');
}

export async function sendChatMessageViaBackend(
  message: string,
  style: string = 'empathetic',
  conversationId?: string,
  inputMode: 'text' | 'voice' = 'text',
  regenerate: boolean = false
) {
  return apiFetch<{
    success: boolean;
    conversation_id: string;
    user_message_id?: string;
    assistant_message_id?: string;
    response: string;
    suggested_actions: string[];
    scrubbed_input: string;
    pii_protected: boolean;
    pii_entities_detected: string[];
    emotion_analysis_queued: boolean;
    model_used?: string;
    gemini_active?: boolean;
    assessment_grounded?: boolean;
    fallback_reason?: string | null;
  }>('/api/chat/respond', {
    method: 'POST',
    body: {
      message,
      style,
      conversation_id: conversationId,
      input_mode: inputMode,
      regenerate
    }
  });
}

export async function getChatHistoryViaBackend(conversationId?: string) {
  const qs = conversationId ? `?conversation_id=${encodeURIComponent(conversationId)}` : '';
  return apiFetch<{
    success: boolean;
    messages: ConversationMessageItem[];
    latest_conversation_analysis: ConversationAnalysisResult | null;
  }>(`/api/chat/history${qs}`);
}

export async function clearChatHistoryViaBackend() {
  return apiFetch<{ success: boolean; message: string }>('/api/chat/history', {
    method: 'DELETE'
  });
}

export async function analyzeSingleChatMessageViaBackend(params: {
  messageId?: string;
  text?: string;
  source?: string;
  conversationId?: string;
}) {
  return apiFetch<{
    success: boolean;
    conversation_id: string;
    message_id: string;
    analysis: Record<string, any>;
  }>('/api/chat/analyze-message', {
    method: 'POST',
    body: {
      message_id: params.messageId,
      text: params.text,
      source: params.source,
      conversation_id: params.conversationId
    }
  });
}

export async function analyzeCompleteConversationViaBackend(conversationId?: string) {
  return apiFetch<{
    success: boolean;
    has_conversation_data: boolean;
    analysis: ConversationAnalysisResult | null;
    message?: string;
  }>('/api/chat/analyze-conversation', {
    method: 'POST',
    body: { conversation_id: conversationId, use_gemini_summary: true }
  });
}

export async function generateFinalRankingViaBackend(persist: boolean = true) {
  return apiFetch<{
    success: boolean;
    ranking: FinalRankingRecord;
    previous_ranking?: FinalRankingRecord | null;
    pending_migrations?: string[];
  }>('/api/analysis/final-ranking', {
    method: 'POST',
    body: { persist }
  });
}

export async function getLatestFinalRankingViaBackend(refresh = false) {
  const qs = refresh ? '?refresh=1&persist=0' : '';
  return apiFetch<{
    success: boolean;
    latest: FinalRankingRecord | null;
    previous_ranking?: FinalRankingRecord | null;
    history: FinalRankingRecord[];
    pending_migrations?: string[];
  }>(`/api/analysis/final-ranking/latest${qs}`);
}

export async function getFinalRankingHistoryViaBackend(limit = 15) {
  return apiFetch<{
    success: boolean;
    latest: FinalRankingRecord | null;
    history: FinalRankingRecord[];
    pending_migrations?: string[];
  }>(`/api/analysis/final-ranking/history?limit=${limit}`);
}

export interface ConversationThread {
  id: string;
  title: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export async function listConversationsViaBackend() {
  return apiFetch<{ success: boolean; conversations: ConversationThread[] }>('/api/chat/conversations');
}

export async function createConversationViaBackend(title = 'New Reflection Session') {
  return apiFetch<{ success: boolean; conversation: ConversationThread }>('/api/chat/conversations', {
    method: 'POST',
    body: { title }
  });
}

export async function renameConversationViaBackend(conversationId: string, title: string) {
  return apiFetch<{ success: boolean; conversation: ConversationThread }>(
    `/api/chat/conversations/${encodeURIComponent(conversationId)}`,
    { method: 'PATCH', body: { title } }
  );
}

export async function deleteConversationViaBackend(conversationId: string) {
  return apiFetch<{ success: boolean; deleted: boolean }>(
    `/api/chat/conversations/${encodeURIComponent(conversationId)}`,
    { method: 'DELETE' }
  );
}

export interface AiMemoryItem {
  id: string;
  category: 'goal' | 'activity' | 'preference' | 'topic';
  content: string;
  updated_at?: string;
}

export async function getAiMemoryViaBackend() {
  return apiFetch<{ success: boolean; enabled: boolean; items: AiMemoryItem[] }>('/api/chat/memory');
}

export async function saveAiMemoryViaBackend(enabled: boolean, items: AiMemoryItem[]) {
  return apiFetch<{ success: boolean; enabled: boolean; items: AiMemoryItem[] }>('/api/chat/memory', {
    method: 'PUT',
    body: { enabled, items }
  });
}

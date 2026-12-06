/**
 * MindMitra Emotional & Conversation Analysis Service
 *
 * All message persistence (AES-256-GCM encrypted), PII sanitization, RoBERTa
 * emotion classification, and holistic conversation analysis execute on the
 * authenticated Python backend API. Zero browser-side mock heuristics or
 * localStorage persistence.
 */

import {
  analyzeCompleteConversationViaBackend,
  analyzeSingleChatMessageViaBackend,
  clearChatHistoryViaBackend,
  getChatHistoryViaBackend,
  type ConversationAnalysisResult
} from './emotionalAnalysisApi';

export type MessageSource = 'emotion_classifier' | 'gemini_companion' | 'reflection_checkin';
export type MessageRole = 'user' | 'assistant' | 'system';

export interface StoredMessage {
  id: string;
  user_id: string;
  conversation_id: string;
  source: MessageSource;
  role: MessageRole;
  content: string;
  detected_emotion?: string | null;
  emotion_confidence?: number | null;
  is_encrypted?: boolean;
  is_sanitized?: boolean;
  timestamp: string;
  created_at: string;
  roberta_analysis?: Record<string, any> | null;
}

export type UnifiedConversationAnalysis = ConversationAnalysisResult;

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function resolveUserId(user?: { id?: string; email?: string } | null): string {
  if (user?.id && UUID_REGEX.test(user.id)) return user.id;
  return '';
}

export async function saveAndAnalyzeMessage(params: {
  content: string;
  source: MessageSource;
  conversationId?: string;
}) {
  return analyzeSingleChatMessageViaBackend({
    text: params.content,
    source: params.source,
    conversationId: params.conversationId
  });
}

export async function getStoredUserMessages(_userId: string): Promise<{
  allMessages: StoredMessage[];
  allUserMessages: StoredMessage[];
  classifierUserMessages: StoredMessage[];
  companionUserMessages: StoredMessage[];
  latestConversationAnalysis: ConversationAnalysisResult | null;
}> {
  const bundle = await getChatHistoryViaBackend();

  const mapped: StoredMessage[] = (bundle.messages || []).map((m) => ({
    id: m.id,
    user_id: _userId,
    conversation_id: m.conversation_id,
    source: (m.source as MessageSource) || 'gemini_companion',
    role: m.role || 'user',
    content: m.content || '',
    detected_emotion: m.detected_emotion,
    emotion_confidence: m.emotion_confidence,
    is_encrypted: m.is_encrypted,
    is_sanitized: m.is_sanitized,
    timestamp: m.created_at
      ? new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '',
    created_at: m.created_at,
    roberta_analysis: m.roberta_analysis || null
  }));

  const allUserMessages = mapped.filter((m) => m.role === 'user');
  return {
    allMessages: mapped,
    allUserMessages,
    classifierUserMessages: allUserMessages.filter(
      (m) => m.source === 'emotion_classifier' || m.source === 'reflection_checkin'
    ),
    companionUserMessages: allUserMessages.filter((m) => m.source === 'gemini_companion'),
    latestConversationAnalysis: bundle.latest_conversation_analysis || null
  };
}

export async function runCompleteConversationAnalysis(
  conversationId?: string
): Promise<ConversationAnalysisResult | null> {
  const res = await analyzeCompleteConversationViaBackend(conversationId);
  return res.analysis || null;
}

export async function clearUserConversationHistory(_userId: string): Promise<void> {
  await clearChatHistoryViaBackend();
}

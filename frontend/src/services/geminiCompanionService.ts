/**
 * MindMitra Gemini AI Companion Service
 *
 * Routes chat messages through the authenticated Python backend API (`/api/chat/respond`),
 * which loads multi-turn conversation history, invokes Google Gemini, scrubs PII, stores
 * AES-256-GCM encrypted messages in Supabase, and queues non-blocking RoBERTa analysis.
 * Never fabricates static/mock fallback replies if Gemini fails.
 */

import { sendChatMessageViaBackend } from './emotionalAnalysisApi';

export interface CompanionResponse {
  replyText: string;
  suggestedActions: string[];
  scrubbedInput: string;
  isScrubbed: boolean;
  conversationId?: string;
  userMessageId?: string;
  assistantMessageId?: string;
  emotionAnalysisQueued?: boolean;
  modelUsed?: string;
  geminiActive?: boolean;
  source: 'backend_gemini';
}

export function sanitizeClientPII(text: string): {
  sanitized: string;
  wasSanitized: boolean;
  entities: string[];
} {
  if (!text || typeof text !== 'string') {
    return { sanitized: '', wasSanitized: false, entities: [] };
  }

  let sanitized = text;
  const entities: string[] = [];

  const emailRegex = /[\w.-]+@[\w.-]+\.\w+/g;
  if (emailRegex.test(sanitized)) {
    entities.push('EMAIL');
    sanitized = sanitized.replace(emailRegex, '[EMAIL_REDACTED]');
  }

  const phoneRegex = /(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\b\d{10}\b)/g;
  if (phoneRegex.test(sanitized)) {
    entities.push('PHONE_NUMBER');
    sanitized = sanitized.replace(phoneRegex, '[PHONE_REDACTED]');
  }

  const ssnRegex = /\b\d{3}-\d{2}-\d{4}\b/g;
  if (ssnRegex.test(sanitized)) {
    entities.push('GOV_ID');
    sanitized = sanitized.replace(ssnRegex, '[ID_REDACTED]');
  }

  return {
    sanitized,
    wasSanitized: entities.length > 0,
    entities
  };
}

export async function sendCompanionMessage(
  userMessage: string,
  options?: {
    style?: string;
    conversationId?: string;
    inputMode?: 'text' | 'voice';
    regenerate?: boolean;
  }
): Promise<CompanionResponse> {
  const style = options?.style || 'empathetic';
  const inputMode = options?.inputMode || 'text';
  const regenerate = Boolean(options?.regenerate);
  const { sanitized, wasSanitized } = sanitizeClientPII(userMessage);

  const data = await sendChatMessageViaBackend(
    userMessage,
    style,
    options?.conversationId,
    inputMode,
    regenerate
  );

  if (!data?.response || !data.response.trim()) {
    throw new Error('Gemini returned an empty response. Please try again.');
  }

  return {
    replyText: data.response,
    suggestedActions: data.suggested_actions || [],
    scrubbedInput: data.scrubbed_input || sanitized,
    isScrubbed: Boolean(data.pii_protected || wasSanitized),
    conversationId: data.conversation_id,
    userMessageId: data.user_message_id,
    assistantMessageId: data.assistant_message_id,
    emotionAnalysisQueued: data.emotion_analysis_queued,
    modelUsed: data.model_used,
    geminiActive: data.gemini_active,
    source: 'backend_gemini'
  };
}

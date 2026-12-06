/**
 * MindMitra Gemini AI Companion Service
 *
 * Routes chat messages through the authenticated Python backend API (`/api/chat/respond`),
 * which scrubs PII, stores AES-256-GCM encrypted messages in Supabase, queues non-blocking
 * RoBERTa emotion analysis, and invokes Google Gemini for empathetic responses.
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
  source: 'backend_gemini' | 'local_fallback';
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

function getLocalEmpatheticFallback(sanitizedText: string): {
  replyText: string;
  suggestedActions: string[];
} {
  const lower = sanitizedText.toLowerCase();
  if (
    lower.includes('anxious') ||
    lower.includes('overwhelm') ||
    lower.includes('deadline') ||
    lower.includes('stress')
  ) {
    return {
      replyText:
        'Thank you for sharing how much pressure you are carrying right now. Taking a few slow, steady breaths can give your mind a brief pause. What feels like one small step you can set aside or simplify right now?',
      suggestedActions: ['Start 4-7-8 Breathing', 'Try 5-4-3-2-1 Grounding', 'Take a 5-minute breather']
    };
  }
  if (lower.includes('sad') || lower.includes('alone') || lower.includes('down')) {
    return {
      replyText:
        'I hear how draining today feels, and your emotions deserve care without judgment. You do not have to carry everything all at once. What would bring you a small bit of comfort right now?',
      suggestedActions: ['Write in MY MIRROR', 'Rest and pause', 'Reach out in Community']
    };
  }
  return {
    replyText:
      'Thank you for sharing your thoughts. Pausing to express how you feel helps build steady self-awareness. Notice your breathing and shoulders right now—what feels most present for you?',
    suggestedActions: ['Notice 5 things around you', 'Take 3 deep breaths', 'Log today’s mood']
  };
}

export async function sendCompanionMessage(
  userMessage: string,
  options?: { style?: string; conversationId?: string }
): Promise<CompanionResponse> {
  const style = options?.style || 'empathetic';
  const { sanitized, wasSanitized } = sanitizeClientPII(userMessage);

  try {
    const data = await sendChatMessageViaBackend(userMessage, style, options?.conversationId);
    return {
      replyText: data.response,
      suggestedActions: data.suggested_actions || [],
      scrubbedInput: data.scrubbed_input || sanitized,
      isScrubbed: Boolean(data.pii_protected || wasSanitized),
      conversationId: data.conversation_id,
      userMessageId: data.user_message_id,
      assistantMessageId: data.assistant_message_id,
      emotionAnalysisQueued: data.emotion_analysis_queued,
      source: 'backend_gemini'
    };
  } catch (err) {
    console.warn('[Companion API fallback]:', err);
    const fallback = getLocalEmpatheticFallback(sanitized);
    return {
      replyText: fallback.replyText,
      suggestedActions: fallback.suggestedActions,
      scrubbedInput: sanitized,
      isScrubbed: wasSanitized,
      source: 'local_fallback'
    };
  }
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { resolveSpeechLocale } from './useSpeechRecognition';
import type { UseSpeechSynthesisResult } from './useSpeechSynthesis';

export type VoiceConversationState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'reconnecting'
  | 'error';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((ev: Event) => unknown) | null;
  onend: ((ev: Event) => unknown) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => unknown) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => unknown) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function mapFatalOrRecoverableError(code: string): { message: string; fatal: boolean } {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        message: 'Microphone permission was denied. Please allow microphone access in browser settings or switch to Text Chat.',
        fatal: true,
      };
    case 'audio-capture':
      return {
        message: 'No microphone was found on your device. Check your audio input or use Text Chat.',
        fatal: true,
      };
    case 'network':
      return {
        message: 'Speech recognition lost network connectivity. Tap Start Voice Conversation to retry or switch to Text Chat.',
        fatal: true,
      };
    case 'no-speech':
      return {
        message: 'No speech was detected while listening.',
        fatal: false,
      };
    default:
      return {
        message: 'Voice recognition could not continue. You can restart or switch to Text Chat.',
        fatal: true,
      };
  }
}

export interface UseVoiceConversationOptions {
  language?: string;
  tts: UseSpeechSynthesisResult;
  onSubmitTranscript: (transcript: string) => Promise<{
    replyText: string;
  }>;
}

export interface UseVoiceConversationResult {
  state: VoiceConversationState;
  isActive: boolean;
  isSpeechRecognitionSupported: boolean;
  isSpeechSynthesisSupported: boolean;
  isMuted: boolean;
  toggleMute: () => void;
  liveTranscript: string;
  lastUserTranscript: string;
  error: string | null;
  lastFailedTranscript: string | null;
  startConversation: () => void;
  endConversation: () => void;
  retryLastTurn: () => void;
  clearError: () => void;
}

const MAX_CONSECUTIVE_EMPTY_RESTARTS = 3;

export function useVoiceConversation(
  options: UseVoiceConversationOptions
): UseVoiceConversationResult {
  const { language, tts, onSubmitTranscript } = options;
  const isSpeechRecognitionSupported = Boolean(getSpeechRecognitionCtor());
  const locale = resolveSpeechLocale(language);

  const [state, setState] = useState<VoiceConversationState>('idle');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [lastUserTranscript, setLastUserTranscript] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [lastFailedTranscript, setLastFailedTranscript] = useState<string | null>(null);

  const stateRef = useRef<VoiceConversationState>('idle');
  const isMutedRef = useRef<boolean>(false);
  const isSessionActiveRef = useRef<boolean>(false);
  const sessionTokenRef = useRef<number>(0);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finalBufferRef = useRef<string>('');
  const interimBufferRef = useRef<string>('');
  const turnSubmittedRef = useRef<boolean>(false);
  const lastSubmissionRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const emptyRestartsRef = useRef<number>(0);
  const fatalErrorOccurredRef = useRef<boolean>(false);

  const onSubmitRef = useRef(onSubmitTranscript);
  const ttsRef = useRef(tts);

  useEffect(() => {
    onSubmitRef.current = onSubmitTranscript;
  }, [onSubmitTranscript]);

  useEffect(() => {
    ttsRef.current = tts;
  }, [tts]);

  const setSyncedState = useCallback((next: VoiceConversationState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const clearTimers = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const cleanupRecognition = useCallback((abort: boolean) => {
    const rec = recognitionRef.current;
    if (!rec) return;
    rec.onstart = null;
    rec.onend = null;
    rec.onerror = null;
    rec.onresult = null;
    try {
      if (abort) rec.abort();
      else rec.stop();
    } catch {
      // Ignore already-ended errors
    }
    recognitionRef.current = null;
  }, []);

  const endConversation = useCallback(() => {
    isSessionActiveRef.current = false;
    sessionTokenRef.current += 1;
    clearTimers();
    cleanupRecognition(true);
    ttsRef.current.stop();
    finalBufferRef.current = '';
    interimBufferRef.current = '';
    turnSubmittedRef.current = false;
    emptyRestartsRef.current = 0;
    setLiveTranscript('');
    setSyncedState('idle');
  }, [cleanupRecognition, clearTimers, setSyncedState]);

  useEffect(() => {
    return () => {
      isSessionActiveRef.current = false;
      sessionTokenRef.current += 1;
      clearTimers();
      cleanupRecognition(true);
      ttsRef.current.stop();
    };
  }, [cleanupRecognition, clearTimers]);

  const startRecognitionTurnRef = useRef<(sessionToken: number) => void>(() => {});

  const resumeListeningAfterReply = useCallback(
    (sessionToken: number, delayMs: number) => {
      if (!isSessionActiveRef.current || sessionTokenRef.current !== sessionToken) return;
      clearTimers();
      setSyncedState('reconnecting');
      restartTimerRef.current = setTimeout(() => {
        if (!isSessionActiveRef.current || sessionTokenRef.current !== sessionToken) return;
        startRecognitionTurnRef.current(sessionToken);
      }, delayMs);
    },
    [clearTimers, setSyncedState]
  );

  const processFinalTranscript = useCallback(
    async (rawTranscript: string, sessionToken: number) => {
      const cleaned = rawTranscript.trim();
      if (!cleaned) return;
      if (!isSessionActiveRef.current || sessionTokenRef.current !== sessionToken) return;

      const now = Date.now();
      if (
        lastSubmissionRef.current.text === cleaned &&
        now - lastSubmissionRef.current.at < 3000
      ) {
        return;
      }

      turnSubmittedRef.current = true;
      lastSubmissionRef.current = { text: cleaned, at: now };
      emptyRestartsRef.current = 0;

      // Ensure microphone capture is completely off before processing/speaking
      cleanupRecognition(true);
      setLiveTranscript('');
      setLastUserTranscript(cleaned);
      setLastFailedTranscript(null);
      setError(null);
      setSyncedState('processing');

      try {
        const result = await onSubmitRef.current(cleaned);
        if (!isSessionActiveRef.current || sessionTokenRef.current !== sessionToken) return;

        const replyText = result.replyText;
        if (isMutedRef.current || !ttsRef.current.isSupported) {
          resumeListeningAfterReply(sessionToken, 550);
          return;
        }

        setSyncedState('speaking');
        ttsRef.current.speak(
          replyText,
          undefined,
          () => {
            if (!isSessionActiveRef.current || sessionTokenRef.current !== sessionToken) return;
            resumeListeningAfterReply(sessionToken, 380);
          },
          () => {
            if (!isSessionActiveRef.current || sessionTokenRef.current !== sessionToken) return;
            // TTS failed mid-session: keep conversation alive or pause cleanly with clear notice
            setError('Text-to-Speech playback failed on this device. Responses remain visible here and in Text Chat.');
            resumeListeningAfterReply(sessionToken, 650);
          }
        );
      } catch (err: unknown) {
        if (!isSessionActiveRef.current || sessionTokenRef.current !== sessionToken) return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'MindMitra could not generate a response right now. Please try again.';
        isSessionActiveRef.current = false;
        cleanupRecognition(true);
        setLastFailedTranscript(cleaned);
        setError(message);
        setSyncedState('error');
      }
    },
    [cleanupRecognition, resumeListeningAfterReply, setSyncedState]
  );

  const startRecognitionTurn = useCallback(
    (sessionToken: number) => {
      if (!isSessionActiveRef.current || sessionTokenRef.current !== sessionToken) return;

      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        isSessionActiveRef.current = false;
        setError('Voice conversation requires a browser with Web Speech API support (such as Chrome or Edge). Please switch to Text Chat.');
        setSyncedState('error');
        return;
      }

      // Never start mic while TTS is speaking
      if (ttsRef.current.isSpeaking || stateRef.current === 'speaking') {
        return;
      }

      cleanupRecognition(true);
      finalBufferRef.current = '';
      interimBufferRef.current = '';
      turnSubmittedRef.current = false;
      fatalErrorOccurredRef.current = false;
      setLiveTranscript('');

      try {
        const recognition = new Ctor();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        recognition.lang = locale;

        recognition.onstart = () => {
          if (!isSessionActiveRef.current || sessionTokenRef.current !== sessionToken) {
            cleanupRecognition(true);
            return;
          }
          setError(null);
          setSyncedState('listening');
        };

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          if (!isSessionActiveRef.current || sessionTokenRef.current !== sessionToken) return;
          if (stateRef.current === 'speaking' || stateRef.current === 'processing') return;

          let interim = '';
          let committed = finalBufferRef.current;

          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const result = event.results[i];
            const piece = result?.[0]?.transcript || '';
            if (result?.isFinal) {
              committed = `${committed} ${piece}`.trim();
            } else {
              interim = `${interim} ${piece}`.trim();
            }
          }

          finalBufferRef.current = committed;
          interimBufferRef.current = interim;
          setLiveTranscript([committed, interim].filter(Boolean).join(' ').trim());

          // Automatically submit once final speech is detected cleanly
          if (committed && !interim && !turnSubmittedRef.current) {
            void processFinalTranscript(committed, sessionToken);
          }
        };

        recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
          if (!isSessionActiveRef.current || sessionTokenRef.current !== sessionToken) return;
          const mapped = mapFatalOrRecoverableError(event.error || 'unknown');
          if (event.error === 'aborted') return;

          if (mapped.fatal) {
            fatalErrorOccurredRef.current = true;
            isSessionActiveRef.current = false;
            cleanupRecognition(true);
            setError(mapped.message);
            setSyncedState('error');
          }
        };

        recognition.onend = () => {
          recognitionRef.current = null;
          if (!isSessionActiveRef.current || sessionTokenRef.current !== sessionToken) return;
          if (fatalErrorOccurredRef.current || turnSubmittedRef.current) return;
          if (stateRef.current === 'processing' || stateRef.current === 'speaking') return;

          const finalized = (finalBufferRef.current || interimBufferRef.current).trim();
          if (finalized) {
            void processFinalTranscript(finalized, sessionToken);
            return;
          }

          // No speech heard in this cycle — gently reconnect up to a safe limit
          emptyRestartsRef.current += 1;
          if (emptyRestartsRef.current > MAX_CONSECUTIVE_EMPTY_RESTARTS) {
            isSessionActiveRef.current = false;
            setError('No speech was detected after pausing. Tap Start Voice Conversation when you are ready to speak.');
            setSyncedState('error');
            return;
          }

          resumeListeningAfterReply(sessionToken, 450);
        };

        recognitionRef.current = recognition;
        recognition.start();
      } catch {
        isSessionActiveRef.current = false;
        setError('Could not start microphone capture. Check permissions or use Text Chat.');
        setSyncedState('error');
      }
    },
    [cleanupRecognition, locale, processFinalTranscript, resumeListeningAfterReply, setSyncedState]
  );

  useEffect(() => {
    startRecognitionTurnRef.current = startRecognitionTurn;
  }, [startRecognitionTurn]);

  const startConversation = useCallback(() => {
    if (!isSpeechRecognitionSupported) {
      setError('Speech recognition is not supported in this browser. Please switch to Text Chat or use Chrome/Edge.');
      setSyncedState('error');
      return;
    }

    clearTimers();
    ttsRef.current.stop();
    sessionTokenRef.current += 1;
    const token = sessionTokenRef.current;

    isSessionActiveRef.current = true;
    emptyRestartsRef.current = 0;
    fatalErrorOccurredRef.current = false;
    setError(null);
    setLastFailedTranscript(null);
    setSyncedState('reconnecting');
    startRecognitionTurn(token);
  }, [clearTimers, isSpeechRecognitionSupported, setSyncedState, startRecognitionTurn]);

  const retryLastTurn = useCallback(() => {
    const failedText = lastFailedTranscript;
    if (!failedText) {
      startConversation();
      return;
    }

    clearTimers();
    ttsRef.current.stop();
    sessionTokenRef.current += 1;
    const token = sessionTokenRef.current;
    isSessionActiveRef.current = true;
    lastSubmissionRef.current = { text: '', at: 0 };
    void processFinalTranscript(failedText, token);
  }, [clearTimers, lastFailedTranscript, processFinalTranscript, startConversation]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (next && ttsRef.current.isSpeaking && isSessionActiveRef.current) {
        ttsRef.current.stop();
        resumeListeningAfterReply(sessionTokenRef.current, 350);
      }
      return next;
    });
  }, [resumeListeningAfterReply]);

  const clearError = useCallback(() => {
    setError(null);
    setLastFailedTranscript(null);
    if (!isSessionActiveRef.current) {
      setSyncedState('idle');
    }
  }, [setSyncedState]);

  return {
    state,
    isActive: state !== 'idle' && state !== 'error',
    isSpeechRecognitionSupported,
    isSpeechSynthesisSupported: tts.isSupported,
    isMuted,
    toggleMute,
    liveTranscript,
    lastUserTranscript,
    error,
    lastFailedTranscript,
    startConversation,
    endConversation,
    retryLastTurn,
    clearError,
  };
}

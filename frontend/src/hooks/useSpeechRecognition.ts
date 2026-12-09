import { useCallback, useEffect, useRef, useState } from 'react';

export type SpeechRecognitionStatus = 'idle' | 'listening' | 'stopped' | 'error';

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
  message?: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: ((this: SpeechRecognitionInstanceLike, ev: Event) => unknown) | null;
  onend: ((this: SpeechRecognitionInstanceLike, ev: Event) => unknown) | null;
  onerror: ((this: SpeechRecognitionInstanceLike, ev: SpeechRecognitionErrorEventLike) => unknown) | null;
  onresult: ((this: SpeechRecognitionInstanceLike, ev: SpeechRecognitionEventLike) => unknown) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

const LANGUAGE_LOCALE_MAP: Record<string, string> = {
  en: 'en-US',
  hi: 'hi-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  kn: 'kn-IN',
  ml: 'ml-IN',
  mr: 'mr-IN',
  bn: 'bn-IN',
  gu: 'gu-IN',
  pa: 'pa-IN',
};

export function resolveSpeechLocale(languageCode?: string): string {
  if (!languageCode) return 'en-US';
  if (languageCode.includes('-')) return languageCode;
  return LANGUAGE_LOCALE_MAP[languageCode.toLowerCase()] || 'en-US';
}

function mapRecognitionError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. Allow microphone access in your browser settings or switch to Text Chat.';
    case 'no-speech':
      return 'No speech was detected. Tap the microphone and speak gently when ready.';
    case 'audio-capture':
      return 'No working microphone was detected. Please check your device audio settings or use Text Chat.';
    case 'network':
      return 'Voice recognition encountered a network interruption. Please try again or continue in Text Chat.';
    case 'aborted':
      return 'Voice capture was stopped.';
    default:
      return 'Speech recognition could not complete. Please try again or use Text Chat.';
  }
}

export interface UseSpeechRecognitionResult {
  isSupported: boolean;
  status: SpeechRecognitionStatus;
  isListening: boolean;
  transcript: string;
  interimTranscript: string;
  error: string | null;
  setTranscript: (value: string) => void;
  clearTranscript: () => void;
  startListening: () => void;
  stopListening: () => void;
  abortListening: () => void;
  clearError: () => void;
}

export function useSpeechRecognition(options?: {
  language?: string;
  onFinalTranscript?: (text: string) => void;
}): UseSpeechRecognitionResult {
  const isSupported = Boolean(getSpeechRecognitionConstructor());
  const locale = resolveSpeechLocale(options?.language);

  const [status, setStatus] = useState<SpeechRecognitionStatus>('idle');
  const [transcript, setTranscript] = useState<string>('');
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const manualStopRef = useRef<boolean>(false);
  const finalBufferRef = useRef<string>('');
  const onFinalRef = useRef(options?.onFinalTranscript);

  useEffect(() => {
    onFinalRef.current = options?.onFinalTranscript;
  }, [options?.onFinalTranscript]);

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
      // Ignore cleanup errors if already ended
    }
    recognitionRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      cleanupRecognition(true);
    };
  }, [cleanupRecognition]);

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      setStatus('error');
      setError('Speech recognition is not supported in this browser. Please use Text Chat or try Chrome / Edge.');
      return;
    }

    cleanupRecognition(true);
    manualStopRef.current = false;
    finalBufferRef.current = '';
    setError(null);
    setInterimTranscript('');

    try {
      const recognition = new Ctor();
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = locale;

      recognition.onstart = () => {
        setStatus('listening');
        setError(null);
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        let committed = finalBufferRef.current;

        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const textPiece = result?.[0]?.transcript || '';
          if (result?.isFinal) {
            committed = `${committed} ${textPiece}`.trim();
          } else {
            interim = `${interim} ${textPiece}`.trim();
          }
        }

        finalBufferRef.current = committed;
        const combined = [committed, interim].filter(Boolean).join(' ').trim();
        setInterimTranscript(interim);
        if (combined) {
          setTranscript(combined);
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const msg = mapRecognitionError(event.error || 'unknown');
        setInterimTranscript('');
        if (event.error === 'aborted' && manualStopRef.current) {
          setStatus('idle');
          return;
        }
        setStatus('error');
        setError(msg);
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setInterimTranscript('');
        const finalized = finalBufferRef.current.trim();
        setStatus((prev) => (prev === 'error' ? 'error' : finalized ? 'stopped' : 'idle'));
        if (finalized) {
          setTranscript(finalized);
          onFinalRef.current?.(finalized);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setStatus('error');
      setError('Could not start microphone capture. Verify browser permissions or switch to Text Chat.');
    }
  }, [cleanupRecognition, locale]);

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    const rec = recognitionRef.current;
    if (rec) {
      try {
        rec.stop();
      } catch {
        cleanupRecognition(false);
        setStatus('idle');
      }
    } else {
      setStatus('idle');
    }
  }, [cleanupRecognition]);

  const abortListening = useCallback(() => {
    manualStopRef.current = true;
    setInterimTranscript('');
    cleanupRecognition(true);
    setStatus('idle');
  }, [cleanupRecognition]);

  const clearTranscript = useCallback(() => {
    finalBufferRef.current = '';
    setInterimTranscript('');
    setTranscript('');
  }, []);

  const clearError = useCallback(() => {
    setError(null);
    setStatus((prev) => (prev === 'error' ? 'idle' : prev));
  }, []);

  return {
    isSupported,
    status,
    isListening: status === 'listening',
    transcript,
    interimTranscript,
    error,
    setTranscript,
    clearTranscript,
    startListening,
    stopListening,
    abortListening,
    clearError,
  };
}

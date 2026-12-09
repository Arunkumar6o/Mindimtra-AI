import { useCallback, useEffect, useRef, useState } from 'react';
import { resolveSpeechLocale } from './useSpeechRecognition';

function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
}

function pickPreferredCalmVoice(voices: SpeechSynthesisVoice[], targetLocale: string): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const langPrefix = targetLocale.split('-')[0].toLowerCase();

  const matchingLocale = voices.filter((v) => v.lang.toLowerCase().startsWith(langPrefix));
  const pool = matchingLocale.length > 0 ? matchingLocale : voices;

  const preferredKeywords = ['natural', 'neural', 'aria', 'jenny', 'samantha', 'google', 'serena', 'soft'];
  for (const kw of preferredKeywords) {
    const match = pool.find((v) => v.name.toLowerCase().includes(kw));
    if (match) return match;
  }

  return pool.find((v) => v.localService) || pool[0] || null;
}

function prepareSpeechChunks(rawText: string): string[] {
  const cleaned = rawText
    .replace(/\*\*/g, '')
    .replace(/[`#_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];

  // Split long responses into sentence-sized chunks (~220 chars max) so Chrome/Edge SpeechSynthesis
  // never stalls mid-utterance on long responses.
  const sentences = cleaned.match(/[^.!?]+[.!?]*/g) || [cleaned];
  const chunks: string[] = [];
  let buffer = '';

  for (const s of sentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;
    if ((buffer + ' ' + trimmed).trim().length <= 220) {
      buffer = (buffer + ' ' + trimmed).trim();
    } else {
      if (buffer) chunks.push(buffer);
      buffer = trimmed;
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks;
}

export interface UseSpeechSynthesisResult {
  isSupported: boolean;
  isSpeaking: boolean;
  speakingMessageId: string | null;
  voices: SpeechSynthesisVoice[];
  selectedVoiceURI: string;
  setSelectedVoiceURI: (uri: string) => void;
  rate: number;
  setRate: (rate: number) => void;
  error: string | null;
  clearError: () => void;
  speak: (
    text: string,
    messageId?: string,
    onComplete?: () => void,
    onPlaybackError?: () => void
  ) => void;
  stop: () => void;
}

export function useSpeechSynthesis(options?: { language?: string }): UseSpeechSynthesisResult {
  const isSupported = isSpeechSynthesisSupported();
  const locale = resolveSpeechLocale(options?.language);

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>('');
  const [rate, setRate] = useState<number>(0.95);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const playbackSessionRef = useRef<number>(0);

  // Sync browser voices cleanly
  useEffect(() => {
    if (!isSupported) return;
    const synth = window.speechSynthesis;

    const loadVoices = () => {
      const available = synth.getVoices() || [];
      setVoices(available);
      if (available.length > 0) {
        setSelectedVoiceURI((prev) => {
          if (prev && available.some((v) => v.voiceURI === prev)) return prev;
          const calm = pickPreferredCalmVoice(available, locale);
          return calm?.voiceURI || available[0].voiceURI;
        });
      }
    };

    loadVoices();
    synth.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      synth.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, [isSupported, locale]);

  // Stop speech cleanly on unmount
  useEffect(() => {
    return () => {
      playbackSessionRef.current += 1;
      if (isSpeechSynthesisSupported()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore unmount cancel issues
        }
      }
    };
  }, []);

  const stop = useCallback(() => {
    playbackSessionRef.current += 1;
    if (isSpeechSynthesisSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
    setIsSpeaking(false);
    setSpeakingMessageId(null);
  }, []);

  const speak = useCallback(
    (
      text: string,
      messageId?: string,
      onComplete?: () => void,
      onPlaybackError?: () => void
    ) => {
      if (!isSpeechSynthesisSupported()) {
        setError('Text-to-Speech is unavailable in this browser. You can continue reading replies in Text Chat.');
        setIsSpeaking(false);
        setSpeakingMessageId(null);
        onPlaybackError?.();
        return;
      }

      const chunks = prepareSpeechChunks(text);
      if (chunks.length === 0) {
        setIsSpeaking(false);
        setSpeakingMessageId(null);
        onComplete?.();
        return;
      }

      const synth = window.speechSynthesis;
      playbackSessionRef.current += 1;
      const sessionId = playbackSessionRef.current;

      try {
        synth.cancel();
      } catch {
        // Continue
      }

      setError(null);
      setIsSpeaking(true);
      setSpeakingMessageId(messageId || null);

      const available = voices.length ? voices : synth.getVoices() || [];
      const chosenVoice =
        available.find((v) => v.voiceURI === selectedVoiceURI) ||
        pickPreferredCalmVoice(available, locale);

      const speakChunkAt = (index: number) => {
        if (playbackSessionRef.current !== sessionId) return;
        if (index >= chunks.length) {
          setIsSpeaking(false);
          setSpeakingMessageId(null);
          onComplete?.();
          return;
        }

        const utterance = new window.SpeechSynthesisUtterance(chunks[index]);
        if (chosenVoice) {
          utterance.voice = chosenVoice;
          utterance.lang = chosenVoice.lang;
        } else {
          utterance.lang = locale;
        }
        utterance.rate = Math.min(1.25, Math.max(0.75, rate));
        utterance.pitch = 1.0;

        utterance.onend = () => {
          if (playbackSessionRef.current !== sessionId) return;
          speakChunkAt(index + 1);
        };

        utterance.onerror = (ev) => {
          if (playbackSessionRef.current !== sessionId) return;
          // Ignore intentional 'canceled'/'interrupted' events
          if (ev.error === 'canceled' || ev.error === 'interrupted') {
            setIsSpeaking(false);
            setSpeakingMessageId(null);
            return;
          }
          setError('Audio playback could not play on this device. Text responses remain fully available.');
          setIsSpeaking(false);
          setSpeakingMessageId(null);
          onPlaybackError?.();
        };

        try {
          synth.speak(utterance);
        } catch {
          setError('Unable to start Text-to-Speech playback.');
          setIsSpeaking(false);
          setSpeakingMessageId(null);
          onPlaybackError?.();
        }
      };

      speakChunkAt(0);
    },
    [locale, rate, selectedVoiceURI, voices]
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    isSupported,
    isSpeaking,
    speakingMessageId,
    voices,
    selectedVoiceURI,
    setSelectedVoiceURI,
    rate,
    setRate,
    error,
    clearError,
    speak,
    stop,
  };
}

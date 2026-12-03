'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/* Minimal typings for the Web Speech API (not in lib.dom for all TS versions). */
type RecognitionResult = { isFinal: boolean; 0: { transcript: string } };
type RecognitionEvent = { resultIndex: number; results: ArrayLike<RecognitionResult> };
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

function getRecognitionCtor(): (new () => Recognition) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Browser voice layer for interviews: text-to-speech for questions and
 * speech-to-text for answers. It only produces text, so the interview
 * business logic is identical for voice and typed answers.
 */
export function useVoice(onTranscript: (finalText: string, interim: string) => void) {
  const [supported, setSupported] = useState({ speak: false, listen: false });
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const recRef = useRef<Recognition | null>(null);
  const finalRef = useRef('');
  const wantListenRef = useRef(false);
  const cbRef = useRef(onTranscript);
  cbRef.current = onTranscript;

  useEffect(() => {
    setSupported({ speak: typeof window !== 'undefined' && 'speechSynthesis' in window, listen: !!getRecognitionCtor() });
    return () => {
      wantListenRef.current = false;
      recRef.current?.stop();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);

  const stopListening = useCallback(() => {
    wantListenRef.current = false;
    recRef.current?.stop();
    setListening(false);
  }, []);

  const speak = useCallback((text: string, onDone?: () => void) => {
    if (!('speechSynthesis' in window)) return onDone?.();
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    u.voice =
      voices.find((v) => /en(-|_)(US|GB|IN)/i.test(v.lang) && /natural|neural|google|online/i.test(v.name)) ??
      voices.find((v) => v.lang.startsWith('en')) ??
      null;
    u.rate = 1;
    u.pitch = 1;
    u.onstart = () => setSpeaking(true);
    u.onend = () => {
      setSpeaking(false);
      onDone?.();
    };
    u.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(u);
  }, []);

  const stopSpeaking = useCallback(() => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  const startListening = useCallback((existing = '') => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      setError('Speech recognition needs Chrome or Edge. You can type your answer instead.');
      return;
    }
    stopSpeaking();
    setError('');
    finalRef.current = existing ? `${existing.trim()} ` : '';
    const rec = new Ctor();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalRef.current += `${r[0].transcript.trim()} `;
        else interim += r[0].transcript;
      }
      cbRef.current(finalRef.current, interim);
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      setError(e.error === 'not-allowed' ? 'Microphone access was blocked. Allow it in the browser address bar.' : `Voice error: ${e.error}`);
      wantListenRef.current = false;
    };
    rec.onend = () => {
      // Chrome ends sessions after silence; keep listening until the user stops.
      if (wantListenRef.current) {
        try {
          rec.start();
          return;
        } catch {
          /* fall through */
        }
      }
      setListening(false);
    };
    recRef.current = rec;
    wantListenRef.current = true;
    rec.start();
    setListening(true);
  }, [stopSpeaking]);

  return { supported, speaking, listening, error, speak, stopSpeaking, startListening, stopListening };
}

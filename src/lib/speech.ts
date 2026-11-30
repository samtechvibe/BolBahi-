/**
 * Thin wrapper over the browser's Web Speech API (speech-to-text and text-to-speech).
 * Honest limits: works in Chrome/Edge on Android and desktop (needs HTTPS and, in Chrome,
 * an internet connection). Not available in Firefox. Hindi and Indian English are
 * requested, but accuracy depends on the browser, accent and background noise.
 */

export type SpeechLang = 'hi-IN' | 'en-IN';
export const MIN_CONFIDENCE = 0.35; // below this the result is treated as "unclear"

export const SAY = {
  listening: 'BolBahi sun raha hai, bataiye.',
  saved: 'Entry save ho gayi.',
  cancelled: 'Theek hai, entry cancel kar di.',
  unclear: 'Awaaz clear nahi aayi, please dobara boliye.',
  notUnderstood: 'Mujhe samajh nahi aaya. Dobara boliye ya type kijiye.',
} as const;

/* Minimal typings: the DOM lib does not ship SpeechRecognition in every TypeScript version */
interface Alt { transcript: string; confidence: number }
interface Rec {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<Alt> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
const getCtor = (): (new () => Rec) | undefined =>
  typeof window === 'undefined' ? undefined : (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;

export const speechSupported = () => !!getCtor();
export const isSecure = () => typeof window !== 'undefined' && window.isSecureContext;
export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function friendlyError(code: string): string {
  switch (code) {
    case 'no-speech': return 'Awaaz sunayi nahi di. Mic ke paas boliye aur dobara try kijiye.';
    case 'audio-capture': return 'Mic nahi mila. Phone ka microphone check kijiye.';
    case 'not-allowed':
    case 'service-not-allowed': return 'Mic ki permission band hai. Browser settings mein microphone allow kijiye.';
    case 'network': return 'Voice recognition ke liye internet chahiye. Connection check kijiye ya neeche type kijiye.';
    case 'language-not-supported': return 'Ye bhasha is browser mein supported nahi hai. Doosri bhasha chuniye ya type kijiye.';
    case 'aborted': return '';
    default: return SAY.unclear; // includes background noise / mumbled speech
  }
}

export interface ListenHandlers {
  onInterim: (text: string) => void; // live words while the person is still speaking
  onFinal: (text: string, confidence: number) => void;
  onError: (message: string, code: string, heard?: string) => void;
  onEnd: () => void;
}

/** Starts listening. Returns null when speech recognition is unavailable (use the manual fallback). */
export function startListening(lang: SpeechLang, h: ListenHandlers): { stop: () => void } | null {
  const Ctor = getCtor();
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = lang;
  rec.continuous = false;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  let settled = false; // a result or an error was already reported

  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      const text = r[0].transcript.trim();
      if (!r.isFinal) interim += ' ' + text;
      else if (!settled) {
        settled = true;
        const conf = r[0].confidence;
        if (!text || (conf > 0 && conf < MIN_CONFIDENCE)) h.onError(SAY.unclear, 'unclear', text);
        else h.onFinal(text, conf);
      }
    }
    if (interim.trim() && !settled) h.onInterim(interim.trim());
  };
  rec.onerror = (e) => {
    if (settled) return;
    settled = true;
    const message = friendlyError(e.error);
    if (message) h.onError(message, e.error);
  };
  rec.onend = () => {
    if (!settled) h.onError(friendlyError('no-speech'), 'no-speech');
    h.onEnd();
  };
  try {
    rec.start();
  } catch {
    h.onError(friendlyError('audio-capture'), 'start-failed');
    h.onEnd();
    return null;
  }
  return { stop: () => { try { rec.stop(); } catch { /* already stopped */ } } };
}

/** Speaks text aloud. Hindi script uses a Hindi voice; Hinglish (Latin letters) uses the Indian-English voice. */
export function speak(text: string, onEnd?: () => void): void {
  if (!ttsSupported() || !text) return void onEnd?.();
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = /[\u0900-\u097f]/.test(text) ? 'hi-IN' : 'en-IN';
  u.rate = 0.95;
  const voices = synth.getVoices();
  u.voice = voices.find((v) => v.lang.replace('_', '-') === u.lang) ?? voices.find((v) => v.lang.startsWith(u.lang.slice(0, 2))) ?? null;
  u.onend = () => onEnd?.();
  u.onerror = () => onEnd?.();
  synth.speak(u);
}

export const stopSpeaking = () => {
  if (ttsSupported()) window.speechSynthesis.cancel();
};

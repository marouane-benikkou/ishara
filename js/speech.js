/*
 * speech.js — النطق والاستماع داخل المتصفح.
 * لا نستخدم أي خدمة خارجية: كل شيء عبر Web Speech API في الجهاز.
 * وإذا لم يكن في الجهاز صوت عربي نقول ذلك بصراحة بدل النطق بصوت أعجمي.
 */

let cachedVoices = [];

function refreshVoices() {
  if (typeof speechSynthesis === 'undefined') return [];
  const v = speechSynthesis.getVoices() || [];
  if (v.length) cachedVoices = v;
  return cachedVoices;
}

if (typeof speechSynthesis !== 'undefined') {
  refreshVoices();
  speechSynthesis.addEventListener('voiceschanged', refreshVoices);
}

export function ttsSupported() {
  return typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** يعيد أفضل صوت عربي متاح: المغرب أولاً ثم أي صوت عربي. */
export function pickArabicVoice() {
  const voices = refreshVoices();
  if (!voices.length) return null;
  const norm = (s) => (s || '').replace('_', '-').toLowerCase();
  return (
    voices.find((v) => /^ar-ma$/i.test(norm(v.lang))) ||
    voices.find((v) => /^ar/i.test(norm(v.lang)) && /morocc/i.test(v.name)) ||
    voices.find((v) => /^ar/i.test(norm(v.lang))) ||
    null
  );
}

export function voiceReport() {
  if (!ttsSupported()) return { ok: false, reason: 'unsupported' };
  const voice = pickArabicVoice();
  if (!voice) return { ok: false, reason: 'no-arabic-voice', voices: refreshVoices().length };
  return { ok: true, voice: voice.name, lang: voice.lang, isMoroccan: /^ar-ma$/i.test(voice.lang.replace('_', '-')) };
}

/**
 * ينطق نصاً. يعيد {ok:boolean, reason?:string}
 */
export function speak(text, { rate = 0.95, pitch = 1 } = {}) {
  if (!ttsSupported()) return { ok: false, reason: 'unsupported' };
  const voice = pickArabicVoice();
  if (!voice) return { ok: false, reason: 'no-arabic-voice' };
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text));
    u.voice = voice;
    u.lang = voice.lang || 'ar-MA';
    u.rate = rate;
    u.pitch = pitch;
    speechSynthesis.speak(u);
    return { ok: true, voice: voice.name };
  } catch (err) {
    return { ok: false, reason: 'error', detail: String(err && err.message || err) };
  }
}

export function stopSpeaking() {
  if (ttsSupported()) speechSynthesis.cancel();
}

export function recognitionSupported() {
  return typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

/**
 * استماع لكلام عربي. المتصفحات التي لا تدعمه تُرجع null.
 */
export function createListener({ onResult, onError, onEnd, lang = 'ar-MA' }) {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.lang = lang;
  rec.interimResults = false;
  rec.maxAlternatives = 1;
  rec.continuous = false;
  rec.onresult = (event) => {
    const text = event.results && event.results[0] && event.results[0][0]
      ? event.results[0][0].transcript : '';
    onResult && onResult(text);
  };
  rec.onerror = (event) => onError && onError(event.error || 'error');
  rec.onend = () => onEnd && onEnd();
  return rec;
}

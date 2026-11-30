export const SPEECH_LANGUAGES = [
  { code: 'id-ID', label: 'Indonesia (ID)' },
  { code: 'en-US', label: 'English (US)' },
];

export function isTtsSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeech() {
  if (isTtsSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

export function speakText(text, onStateChange) {
  if (!isTtsSupported() || !text) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'id-ID';
    utter.rate = 0.96;
    const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
    const idVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('id'));
    if (idVoice) utter.voice = idVoice;
    utter.onstart = () => onStateChange && onStateChange(true);
    utter.onend = () => onStateChange && onStateChange(false);
    utter.onerror = () => onStateChange && onStateChange(false);
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    onStateChange && onStateChange(false);
    return false;
  }
}

export function getSpeechRecognitionConstructor(win = typeof window !== 'undefined' ? window : null) {
  if (!win) return null;
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isSttSupported(win = typeof window !== 'undefined' ? window : null) {
  return Boolean(getSpeechRecognitionConstructor(win));
}

export function mapSpeechErrorToIndonesian(errorCode) {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Izin mikrofon ditolak. Aktifkan izin mikrofon di pengaturan browser untuk menggunakan dikte suara.';
    case 'no-speech':
      return 'Tidak ada suara yang terdeteksi. Coba berbicara lebih dekat dan jelas ke mikrofon.';
    case 'audio-capture':
      return 'Mikrofon tidak terdeteksi atau sedang digunakan aplikasi lain.';
    case 'network':
      return 'Layanan pengenal suara browser memerlukan koneksi internet yang stabil.';
    case 'language-not-supported':
      return 'Bahasa pengenal suara yang dipilih belum didukung pada perangkat ini.';
    case 'aborted':
      return '';
    default:
      return 'Tidak dapat menangkap suara dengan jelas. Silakan coba lagi atau ketik manual.';
  }
}

export function normalizeSpokenPunctuation(rawChunk) {
  let text = String(rawChunk || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';

  const replacements = [
    [/\b(?:baris baru|paragraf baru|new line|next line)\b/gi, '\n'],
    [/\b(?:tanda tanya|question mark)\b/gi, '?'],
    [/\b(?:tanda seru|exclamation mark|exclamation point)\b/gi, '!'],
    [/\b(?:koma|comma)\b/gi, ','],
    [/\b(?:titik|full stop|period)\b/gi, '.'],
  ];

  for (const [pattern, symbol] of replacements) {
    text = text.replace(pattern, symbol);
  }

  return text
    .replace(/\s+([.,?!])/g, '$1')
    .replace(/([.,?!])([^\s\n.,?!])/g, '$1 $2')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/([.!?]\s+|\n)([a-z\u00e0-\u00ff])/g, (_, prefix, ch) => `${prefix}${ch.toUpperCase()}`)
    .trim();
}

export function formatDictatedText(existingText, newChunk) {
  const cleanChunk = normalizeSpokenPunctuation(newChunk);
  if (!cleanChunk) return String(existingText || '');

  const current = String(existingText || '');
  const trimmedCurrent = current.replace(/[ \t]+$/g, '');
  if (!trimmedCurrent) {
    return cleanChunk.charAt(0).toUpperCase() + cleanChunk.slice(1);
  }

  if (/^[.,?!]/.test(cleanChunk)) {
    return `${trimmedCurrent}${cleanChunk}`;
  }

  if (cleanChunk.startsWith('\n')) {
    return `${trimmedCurrent}${cleanChunk}`;
  }

  const endsWithNewline = /\n$/.test(trimmedCurrent);
  const endsWithSentenceBreak = /[.!?]\s*$/.test(trimmedCurrent);
  const formattedChunk =
    endsWithSentenceBreak || endsWithNewline
      ? cleanChunk.charAt(0).toUpperCase() + cleanChunk.slice(1)
      : cleanChunk;

  return endsWithNewline ? `${trimmedCurrent}${formattedChunk}` : `${trimmedCurrent} ${formattedChunk}`;
}

const FATAL_SPEECH_ERRORS = new Set([
  'not-allowed',
  'service-not-allowed',
  'audio-capture',
  'language-not-supported',
]);

export function createDictationSession({
  lang = 'id-ID',
  continuous = true,
  interimResults = true,
  autoRestart = false,
  SpeechRecognitionCtor = null,
  onStart,
  onInterim,
  onFinal,
  onResult,
  onError,
  onEnd,
} = {}) {
  const SR = SpeechRecognitionCtor || getSpeechRecognitionConstructor();
  if (!SR) {
    onError &&
      onError(
        'Browser ini belum mendukung Web Speech API untuk dikte suara otomatis. Gunakan Google Chrome/Edge/Android atau rekam Voice Note.'
      );
    return null;
  }

  const recognition = new SR();
  recognition.lang = lang;
  recognition.continuous = continuous;
  recognition.interimResults = interimResults;
  recognition.maxAlternatives = 1;

  let active = false;
  let stoppedManually = false;
  let fatalErrorOccurred = false;

  recognition.onstart = () => {
    active = true;
    onStart && onStart();
  };

  recognition.onresult = (event) => {
    const results = event?.results;
    if (!results) return;
    const startIndex = typeof event.resultIndex === 'number' ? event.resultIndex : 0;

    let finalTranscript = '';
    let interimTranscript = '';

    for (let i = startIndex; i < results.length; i += 1) {
      const resultItem = results[i];
      const text = resultItem?.[0]?.transcript || '';
      if (!text) continue;
      if (resultItem.isFinal) {
        finalTranscript += `${text} `;
      } else {
        interimTranscript += `${text} `;
      }
    }

    const cleanFinal = finalTranscript.replace(/\s+/g, ' ').trim();
    const cleanInterim = interimTranscript.replace(/\s+/g, ' ').trim();

    if (onInterim) {
      onInterim(cleanInterim);
    }
    if (cleanFinal) {
      if (onFinal) onFinal(cleanFinal);
      if (onResult) onResult(cleanFinal);
    }
  };

  recognition.onerror = (event) => {
    const code = event?.error || 'unknown';
    if (FATAL_SPEECH_ERRORS.has(code)) {
      fatalErrorOccurred = true;
    }
    if (stoppedManually && (code === 'aborted' || code === 'no-speech')) {
      return;
    }
    if (autoRestart && !stoppedManually && code === 'no-speech') {
      return;
    }
    const msg = mapSpeechErrorToIndonesian(code);
    if (msg && onError) {
      onError(msg, code);
    }
  };

  recognition.onend = () => {
    if (autoRestart && continuous && !stoppedManually && !fatalErrorOccurred) {
      try {
        recognition.start();
        return;
      } catch {
        // Fall through to clean stop if browser blocks auto-restart
      }
    }
    active = false;
    if (onInterim) onInterim('');
    onEnd && onEnd();
  };

  return {
    recognition,
    start() {
      stoppedManually = false;
      fatalErrorOccurred = false;
      try {
        recognition.start();
        return true;
      } catch (err) {
        const msg =
          err?.name === 'InvalidStateError'
            ? 'Dikte suara sudah sedang berjalan.'
            : 'Gagal memulai mikrofon untuk dikte suara. Coba lagi.';
        onError && onError(msg, err?.name || 'start-failed');
        return false;
      }
    },
    stop() {
      stoppedManually = true;
      active = false;
      try {
        recognition.stop();
      } catch {
        // ignore if already stopped
      }
    },
    abort() {
      stoppedManually = true;
      active = false;
      try {
        if (typeof recognition.abort === 'function') {
          recognition.abort();
        } else {
          recognition.stop();
        }
      } catch {
        // ignore
      }
    },
    isActive() {
      return active;
    },
  };
}

export function startDictation({
  lang = 'id-ID',
  continuous = false,
  interimResults = true,
  autoRestart = false,
  SpeechRecognitionCtor = null,
  onStart,
  onInterim,
  onFinal,
  onResult,
  onError,
  onEnd,
} = {}) {
  const session = createDictationSession({
    lang,
    continuous,
    interimResults,
    autoRestart,
    SpeechRecognitionCtor,
    onStart,
    onInterim,
    onFinal,
    onResult,
    onError,
    onEnd,
  });
  if (!session) return null;
  session.start();
  return session;
}

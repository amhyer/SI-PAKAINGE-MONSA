import { describe, it, expect, vi } from 'vitest';
import {
  createDictationSession,
  formatDictatedText,
  isSttSupported,
  mapSpeechErrorToIndonesian,
  startDictation,
} from '../utils/speech';

function createMockSpeechRecognitionClass() {
  const instances = [];

  class MockSpeechRecognition {
    constructor() {
      this.lang = '';
      this.continuous = false;
      this.interimResults = false;
      this.maxAlternatives = 1;
      this.onstart = null;
      this.onresult = null;
      this.onerror = null;
      this.onend = null;
      this.started = false;
      this.stopped = false;
      this.aborted = false;
      instances.push(this);
    }

    start() {
      this.started = true;
      this.onstart?.();
    }

    stop() {
      this.stopped = true;
      this.onend?.();
    }

    abort() {
      this.aborted = true;
      this.onend?.();
    }

    emitResult(resultIndex, results) {
      this.onresult?.({ resultIndex, results });
    }

    emitError(error) {
      this.onerror?.({ error });
    }
  }

  return { MockSpeechRecognition, instances };
}

describe('Web Speech API dictation utilities', () => {
  it('detects SpeechRecognition and webkitSpeechRecognition support accurately', () => {
    expect(isSttSupported({})).toBe(false);
    expect(isSttSupported({ SpeechRecognition: function SR() {} })).toBe(true);
    expect(isSttSupported({ webkitSpeechRecognition: function WSR() {} })).toBe(true);
  });

  it('streams interim previews and emits finalized transcripts without duplicating prior chunks', () => {
    const { MockSpeechRecognition, instances } = createMockSpeechRecognitionClass();
    const onStart = vi.fn();
    const onInterim = vi.fn();
    const onFinal = vi.fn();
    const onEnd = vi.fn();

    const session = createDictationSession({
      lang: 'id-ID',
      continuous: true,
      interimResults: true,
      SpeechRecognitionCtor: MockSpeechRecognition,
      onStart,
      onInterim,
      onFinal,
      onEnd,
    });

    expect(session).not.toBeNull();
    expect(session.start()).toBe(true);
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(session.isActive()).toBe(true);

    const rec = instances[0];
    expect(rec.lang).toBe('id-ID');
    expect(rec.continuous).toBe(true);
    expect(rec.interimResults).toBe(true);

    // Interim speech update
    const interimItem = [{ transcript: 'lampu di kelas 4B' }];
    interimItem.isFinal = false;
    rec.emitResult(0, [interimItem]);

    expect(onInterim).toHaveBeenLastCalledWith('lampu di kelas 4B');
    expect(onFinal).not.toHaveBeenCalled();

    // Finalized speech chunk + next interim chunk
    const finalItem = [{ transcript: 'lampu di kelas 4B mati sejak pagi' }];
    finalItem.isFinal = true;
    const nextInterim = [{ transcript: 'dan kipas angin' }];
    nextInterim.isFinal = false;
    rec.emitResult(0, [finalItem, nextInterim]);

    expect(onFinal).toHaveBeenCalledTimes(1);
    expect(onFinal).toHaveBeenLastCalledWith('lampu di kelas 4B mati sejak pagi');
    expect(onInterim).toHaveBeenLastCalledWith('dan kipas angin');

    // Manual stop clears interim and marks inactive
    session.stop();
    expect(rec.stopped).toBe(true);
    expect(session.isActive()).toBe(false);
    expect(onInterim).toHaveBeenLastCalledWith('');
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('maps Web Speech API errors to clear Indonesian messages and suppresses manual abort errors', () => {
    expect(mapSpeechErrorToIndonesian('not-allowed')).toContain('Izin mikrofon ditolak');
    expect(mapSpeechErrorToIndonesian('no-speech')).toContain('Tidak ada suara');
    expect(mapSpeechErrorToIndonesian('audio-capture')).toContain('Mikrofon tidak terdeteksi');
    expect(mapSpeechErrorToIndonesian('network')).toContain('koneksi internet');
    expect(mapSpeechErrorToIndonesian('aborted')).toBe('');

    const { MockSpeechRecognition, instances } = createMockSpeechRecognitionClass();
    const onError = vi.fn();
    const session = startDictation({
      SpeechRecognitionCtor: MockSpeechRecognition,
      onError,
    });

    instances[0].emitError('not-allowed');
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0]).toContain('Izin mikrofon ditolak');

    session.abort();
    instances[0].emitError('aborted');
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('formats and merges dictated text naturally into existing complaint text', () => {
    expect(formatDictatedText('', 'atap kelas bocor saat hujan')).toBe('Atap kelas bocor saat hujan');
    expect(formatDictatedText('Atap kelas bocor', 'di dekat papan tulis')).toBe(
      'Atap kelas bocor di dekat papan tulis'
    );
    expect(formatDictatedText('Atap kelas bocor.', 'mohon segera diperbaiki')).toBe(
      'Atap kelas bocor. Mohon segera diperbaiki'
    );
  });

  it('converts spoken Indonesian and English punctuation commands into clean punctuation', () => {
    expect(
      formatDictatedText('', 'lampu kelas mati koma mohon diperbaiki titik baris baru terima kasih tanda seru')
    ).toBe('Lampu kelas mati, mohon diperbaiki.\nTerima kasih!');

    expect(
      formatDictatedText('Mohon bantuan', 'kapan perbaikan selesai question mark')
    ).toBe('Mohon bantuan kapan perbaikan selesai?');
  });

  it('auto-restarts continuous dictation after silence pauses until manually stopped', () => {
    const { MockSpeechRecognition, instances } = createMockSpeechRecognitionClass();
    const onEnd = vi.fn();

    const session = createDictationSession({
      lang: 'id-ID',
      continuous: true,
      autoRestart: true,
      SpeechRecognitionCtor: MockSpeechRecognition,
      onEnd,
    });

    session.start();
    const rec = instances[0];
    const startSpy = vi.spyOn(rec, 'start');

    // Simulate browser silence auto-pause -> should restart instead of firing onEnd
    rec.onend();
    expect(startSpy).toHaveBeenCalledTimes(1);
    expect(onEnd).not.toHaveBeenCalled();

    // Manual stop should cleanly end session without restarting
    session.stop();
    expect(startSpy).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});

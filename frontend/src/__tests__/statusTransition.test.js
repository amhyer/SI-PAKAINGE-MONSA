import { describe, expect, it } from 'vitest';
import {
  STATUS_PROGRESS_STEPS,
  describeStatusTransition,
  getShortStatusName,
  resolveStatusStepIndex,
} from '../utils/statusTransition';

describe('statusTransition utilities', () => {
  it('maps workflow statuses to sequential progress step indices', () => {
    expect(STATUS_PROGRESS_STEPS).toHaveLength(4);
    expect(resolveStatusStepIndex('Diterima')).toBe(0);
    expect(resolveStatusStepIndex('Diverifikasi Piket/TPPK')).toBe(1);
    expect(resolveStatusStepIndex('Ditangani TPPK/Kepsek')).toBe(2);
    expect(resolveStatusStepIndex('Diproses')).toBe(2);
    expect(resolveStatusStepIndex('Selesai')).toBe(3);
  });

  it('produces short user-friendly status labels', () => {
    expect(getShortStatusName('Diterima')).toBe('Terkirim');
    expect(getShortStatusName('Diverifikasi Piket/TPPK')).toBe('Diverifikasi');
    expect(getShortStatusName('Ditangani TPPK/Kepsek')).toBe('Diproses');
    expect(getShortStatusName('Selesai')).toBe('Selesai');
  });

  it('describes transitions from Diproses to Selesai with completion tone', () => {
    const meta = describeStatusTransition('Ditangani TPPK/Kepsek', 'Selesai');
    expect(meta.summary).toBe('Diproses → Selesai');
    expect(meta.isCompletion).toBe(true);
    expect(meta.tone).toBe('completed');
  });

  it('describes intermediate transitions with progress tone', () => {
    const meta = describeStatusTransition('Diterima', 'Diverifikasi Piket/TPPK');
    expect(meta.summary).toBe('Terkirim → Diverifikasi');
    expect(meta.isCompletion).toBe(false);
    expect(meta.tone).toBe('progress');
  });
});

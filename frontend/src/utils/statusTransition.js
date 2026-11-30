import { useCallback, useEffect, useRef, useState } from 'react';
import { mapStatusToFilterGroup } from './dailyStats';

export const STATUS_PROGRESS_STEPS = [
  { id: 'Diterima', shortLabel: 'Diterima' },
  { id: 'Diverifikasi Piket/TPPK', shortLabel: 'Verifikasi' },
  { id: 'Ditangani TPPK/Kepsek', shortLabel: 'Ditangani' },
  { id: 'Selesai', shortLabel: 'Selesai' },
];

export function resolveStatusStepIndex(status) {
  const normalized = String(status || '').trim().toLowerCase();
  if (normalized === 'selesai' || normalized === 'completed') return 3;
  if (
    normalized === 'ditangani tppk/kepsek' ||
    normalized === 'diproses' ||
    normalized === 'sedang diproses' ||
    normalized.includes('tangani')
  ) {
    return 2;
  }
  if (
    normalized === 'diverifikasi piket/tppk' ||
    normalized.includes('verifikasi') ||
    normalized.includes('proses')
  ) {
    return 1;
  }
  return 0;
}

export function getShortStatusName(status) {
  const stepIndex = resolveStatusStepIndex(status);
  if (stepIndex === 3) return 'Selesai';
  if (stepIndex === 2) return 'Diproses';
  if (stepIndex === 1) return 'Diverifikasi';
  return 'Terkirim';
}

export function describeStatusTransition(fromStatus, toStatus) {
  const fromShort = getShortStatusName(fromStatus);
  const toShort = getShortStatusName(toStatus);
  const fromGroup = mapStatusToFilterGroup(fromStatus);
  const toGroup = mapStatusToFilterGroup(toStatus);

  const summary =
    fromShort === toShort
      ? `${String(fromStatus || fromShort).trim()} → ${String(toStatus || toShort).trim()}`
      : `${fromShort} → ${toShort}`;

  const tone =
    toGroup === 'selesai'
      ? 'completed'
      : toGroup === 'diproses' || fromGroup !== toGroup
        ? 'progress'
        : 'neutral';

  return {
    fromStatus: String(fromStatus || ''),
    toStatus: String(toStatus || ''),
    fromLabel: fromShort,
    toLabel: toShort,
    tone,
    isCompletion: toGroup === 'selesai',
    summary,
  };
}

/**
 * Tracks live status changes across a list of complaints (e.g. from 'Diproses' to 'Selesai')
 * without flashing on initial mount, and clears each highlight automatically after `durationMs`.
 */
export function useComplaintStatusTransitions(complaints, getKey, durationMs = 2800) {
  const prevStatusByKeyRef = useRef(new Map());
  const timersByKeyRef = useRef(new Map());
  const [transitionsByKey, setTransitionsByKey] = useState({});

  const clearTimer = useCallback((key) => {
    const existing = timersByKeyRef.current.get(key);
    if (existing) {
      clearTimeout(existing);
      timersByKeyRef.current.delete(key);
    }
  }, []);

  const recordTransition = useCallback(
    (key, fromStatus, toStatus) => {
      if (!key || !fromStatus || !toStatus || fromStatus === toStatus) return;
      const meta = {
        ...describeStatusTransition(fromStatus, toStatus),
        changedAt: Date.now(),
      };
      setTransitionsByKey((prev) => ({ ...prev, [key]: meta }));
      clearTimer(key);
      const timerId = setTimeout(() => {
        timersByKeyRef.current.delete(key);
        setTransitionsByKey((prev) => {
          if (!prev[key]) return prev;
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }, durationMs);
      timersByKeyRef.current.set(key, timerId);
    },
    [clearTimer, durationMs]
  );

  useEffect(() => {
    if (!Array.isArray(complaints)) return;
    const prevMap = prevStatusByKeyRef.current;

    for (const item of complaints) {
      const key = getKey(item);
      if (!key) continue;
      const nextStatus = String(item?.status || '');
      if (prevMap.has(key)) {
        const previousStatus = prevMap.get(key);
        if (previousStatus && nextStatus && previousStatus !== nextStatus) {
          recordTransition(key, previousStatus, nextStatus);
        }
      }
      prevMap.set(key, nextStatus);
    }
  }, [complaints, getKey, recordTransition]);

  useEffect(() => {
    const timersMap = timersByKeyRef.current;
    return () => {
      for (const timerId of timersMap.values()) {
        clearTimeout(timerId);
      }
      timersMap.clear();
    };
  }, []);

  return {
    transitionsByKey,
    triggerManualTransition: recordTransition,
  };
}

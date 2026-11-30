import { describe, expect, it } from 'vitest';
import {
  buildStatusUpdateNotificationPayload,
  formatFcmTokenPreview,
  getNotificationPermissionState,
  parseIncomingFcmPayload,
} from '../utils/fcmMessaging';

describe('fcmMessaging utilities', () => {
  it('builds a structured FCM notification payload when admin updates complaint status', () => {
    const payload = buildStatusUpdateNotificationPayload({
      complaintId: 'cmp_123',
      ticketCode: 'ADU-MONSA-2026-01',
      category: 'Fasilitas Kelas / Toilet / Kantin',
      previousStatus: 'Diterima',
      newStatus: 'Selesai',
      responderRole: 'Admin Sekolah',
      staffResponse: 'Kunci pintu toilet lantai 1 sudah diperbaiki hari ini.',
      targetUserId: 'uid_parent_01',
    });

    expect(payload.notification.title).toContain('ADU-MONSA-2026-01');
    expect(payload.notification.title).toContain('Selesai');
    expect(payload.notification.body).toContain('Diterima → Selesai');
    expect(payload.notification.body).toContain('Kunci pintu toilet');
    expect(payload.data.type).toBe('complaint_status_update');
    expect(payload.data.targetUserId).toBe('uid_parent_01');
    expect(payload.data.newStatus).toBe('Selesai');
  });

  it('parses incoming foreground FCM payloads into normalized UI notification objects', () => {
    const parsed = parseIncomingFcmPayload({
      notification: {
        title: 'Status ADU-MONSA-09 Diperbarui',
        body: 'Status berubah menjadi Diverifikasi Piket/TPPK.',
      },
      data: {
        ticketCode: 'ADU-MONSA-09',
        complaintId: 'cmp_09',
        previousStatus: 'Diterima',
        newStatus: 'Diverifikasi Piket/TPPK',
        targetUserId: 'uid_9',
      },
      _source: 'fcm_foreground',
    });

    expect(parsed).toBeTruthy();
    expect(parsed.ticketCode).toBe('ADU-MONSA-09');
    expect(parsed.newStatus).toBe('Diverifikasi Piket/TPPK');
    expect(parsed.source).toBe('fcm_foreground');
    expect(parsed.title).toContain('ADU-MONSA-09');
  });

  it('masks long FCM registration tokens safely for display', () => {
    const masked = formatFcmTokenPreview('dA9xK12mNpQrStUvWxYz0123456789abcdef');
    expect(masked).toBe('dA9xK12mNp…abcdef');
    expect(formatFcmTokenPreview('')).toBe('');
  });

  it('returns unsupported when Notification API is unavailable in non-browser environment', () => {
    expect(getNotificationPermissionState()).toBe('unsupported');
  });
});

import { Bell, BellRing, CheckCircle2, ShieldAlert, Sparkles, X } from 'lucide-react';
import { formatFcmTokenPreview } from '../utils/fcmMessaging';

export function FcmStatusCard({
  fcmState,
  onEnableNotifications,
  onTestNotification,
  enabling = false,
}) {
  const status = fcmState?.status || 'idle';
  const isActive = status === 'fcm_token_active' || status === 'realtime_firestore_active';
  const isDenied = status === 'permission_denied';
  const isUnsupported = status === 'unsupported';

  return (
    <div
      data-testid="fcm-notification-status-card"
      className={`rounded-2xl p-3 border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
        isActive
          ? 'bg-emerald-50/90 border-emerald-200 text-emerald-950'
          : isDenied
            ? 'bg-rose-50 border-rose-200 text-rose-950'
            : 'bg-cyan-50/80 border-cyan-200 text-[#0B2D52]'
      }`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <div
          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            isActive
              ? 'bg-emerald-600 text-white'
              : isDenied
                ? 'bg-rose-600 text-white'
                : 'bg-[#0B2D52] text-white'
          }`}
        >
          {isActive ? (
            <BellRing className="w-4 h-4" />
          ) : isDenied ? (
            <ShieldAlert className="w-4 h-4" />
          ) : (
            <Bell className="w-4 h-4" />
          )}
        </div>

        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <p className="font-extrabold text-[11px]">
              {status === 'fcm_token_active'
                ? 'Notifikasi Real-Time FCM Aktif'
                : status === 'realtime_firestore_active'
                  ? 'Notifikasi Status Real-Time Aktif'
                  : isDenied
                    ? 'Izin Notifikasi Browser Diblokir'
                    : isUnsupported
                      ? 'Notifikasi Push Tidak Didukung Browser'
                      : 'Aktifkan Notifikasi Real-Time (FCM)'}
            </p>
            {isActive && (
              <span className="inline-flex items-center gap-1 text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                <CheckCircle2 className="w-2.5 h-2.5" />
                {status === 'fcm_token_active' ? 'FCM Terdaftar' : 'Live Sync'}
              </span>
            )}
          </div>

          <p className="text-[10px] leading-snug opacity-85">
            {fcmState?.message ||
              'Terima pemberitahuan langsung di perangkat saat admin memperbarui status pengaduan Anda.'}
          </p>

          {fcmState?.token && (
            <p className="text-[9px] font-mono text-emerald-800/80">
              Token FCM: {formatFcmTokenPreview(fcmState.token)}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {!isActive && !isUnsupported && !isDenied && onEnableNotifications && (
          <button
            type="button"
            disabled={enabling}
            data-testid="fcm-enable-btn"
            onClick={onEnableNotifications}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0B2D52] hover:bg-[#0F4C75] disabled:opacity-60 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5 text-amber-300" />
            {enabling ? 'Menghubungkan…' : 'Aktifkan FCM'}
          </button>
        )}

        {isActive && onTestNotification && (
          <button
            type="button"
            data-testid="fcm-test-btn"
            onClick={onTestNotification}
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3 h-3" /> Uji Notifikasi
          </button>
        )}
      </div>
    </div>
  );
}

export function RealtimeStatusNotificationToast({ notification, onOpenTrack, onDismiss }) {
  if (!notification) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="realtime-fcm-status-banner"
      className="bg-gradient-to-r from-[#0B2D52] to-[#0E7490] text-white rounded-2xl p-3.5 shadow-lg border border-cyan-300/40 flex items-start justify-between gap-3"
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-amber-400 text-[#0B2D52] flex items-center justify-center shrink-0 mt-0.5">
          <BellRing className="w-4.5 h-4.5" />
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white/15 text-amber-200">
              Notifikasi Real-Time FCM
            </span>
            {notification.ticketCode && (
              <span className="text-[10px] font-mono font-bold text-cyan-100">
                {notification.ticketCode}
              </span>
            )}
            {notification.newStatus && (
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-100 border border-emerald-300/30">
                {notification.newStatus}
              </span>
            )}
          </div>
          <p className="text-xs font-extrabold leading-snug">{notification.title}</p>
          <p className="text-[11px] text-cyan-100 leading-snug">{notification.body}</p>
          {onOpenTrack && (
            <button
              type="button"
              onClick={onOpenTrack}
              className="mt-1 px-3 py-1 rounded-lg bg-white text-[#0B2D52] text-[10px] font-extrabold hover:bg-cyan-50 cursor-pointer"
            >
              Lihat Status Tiket →
            </button>
          )}
        </div>
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Tutup notifikasi real-time"
          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

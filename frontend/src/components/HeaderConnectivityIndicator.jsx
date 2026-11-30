import { useEffect, useRef, useState } from 'react';
import { Cloud, CloudOff, CloudUpload, RefreshCw, X } from 'lucide-react';

/**
 * Persistent connectivity indicator pill placed inside the sticky app header.
 * Clearly shows Offline Mode (amber, pulsing dot, always-visible label),
 * Syncing (cyan, spinning icon), or Online (emerald) powered by browser network
 * status + Firestore persistent cache SnapshotMetadata.
 */
export function HeaderConnectivityIndicator({
  status,
  hasFirestoreSession = false,
  onVerifySync,
}) {
  const [open, setOpen] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (ev) => {
      if (containerRef.current && !containerRef.current.contains(ev.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (ev) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const isOffline = status.mode === 'offline';
  const isSyncing = status.mode === 'syncing';

  const pillClasses = isOffline
    ? 'bg-amber-400 text-[#1E1B16] border-amber-200 shadow-sm hover:bg-amber-300'
    : isSyncing
      ? 'bg-cyan-400 text-[#062033] border-cyan-200 shadow-sm hover:bg-cyan-300'
      : 'bg-emerald-500/20 text-emerald-100 border-emerald-400/40 hover:bg-emerald-500/30';

  const dotClasses = isOffline
    ? 'bg-amber-900 animate-pulse'
    : isSyncing
      ? 'bg-[#0B2D52] animate-ping'
      : 'bg-emerald-400';

  async function handleVerify() {
    if (!onVerifySync || verifying) return;
    setVerifying(true);
    try {
      await onVerifySync();
    } finally {
      setVerifying(false);
      setOpen(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        data-testid="header-connectivity-indicator"
        data-connectivity-mode={status.mode}
        aria-label={status.ariaLabel}
        aria-expanded={open}
        title={status.ariaLabel}
        className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border inline-flex items-center gap-1.5 transition cursor-pointer ${pillClasses}`}
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${dotClasses}`} aria-hidden="true" />
        {isOffline ? (
          <CloudOff className="w-3 h-3 shrink-0" aria-hidden="true" />
        ) : isSyncing ? (
          <CloudUpload className="w-3 h-3 shrink-0 animate-bounce" aria-hidden="true" />
        ) : (
          <Cloud className="w-3 h-3 shrink-0" aria-hidden="true" />
        )}
        <span className={isOffline || isSyncing ? 'inline' : 'hidden sm:inline'}>
          {status.shortLabel}
        </span>
        {isOffline && status.pendingCount > 0 && (
          <span className="px-1.5 py-0.2 rounded-full bg-amber-900 text-amber-50 text-[9px] font-black leading-tight">
            {status.pendingCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Status Koneksi & Sinkronisasi Firestore"
          data-testid="header-connectivity-popover"
          className="absolute right-0 mt-2 w-72 rounded-2xl bg-white text-slate-900 border border-slate-200 shadow-2xl p-3.5 z-50 space-y-2.5 text-left"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 ${
                  isOffline
                    ? 'bg-amber-100 text-amber-800'
                    : isSyncing
                      ? 'bg-cyan-100 text-[#0B2D52]'
                      : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {isOffline ? (
                  <CloudOff className="w-4 h-4" />
                ) : isSyncing ? (
                  <CloudUpload className="w-4 h-4" />
                ) : (
                  <Cloud className="w-4 h-4" />
                )}
              </span>
              <div>
                <p className="text-xs font-extrabold text-[#0B2D52]">
                  {isOffline
                    ? 'Offline Mode Aktif'
                    : isSyncing
                      ? 'Sinkronisasi Berjalan'
                      : 'Online & Tersinkron'}
                </p>
                <p className="text-[10px] text-slate-500">
                  {hasFirestoreSession
                    ? 'Firestore Persistent Storage'
                    : 'Cache Lokal & Antrean Otomatis'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup panel status koneksi"
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-1 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Jaringan:</span>
              <span className={`font-bold ${status.isOnline ? 'text-emerald-700' : 'text-amber-800'}`}>
                {status.isOnline ? 'Terhubung (Online)' : 'Terputus (Offline)'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Sumber Data:</span>
              <span className="font-bold text-slate-800">
                {status.usingFirestoreCache ? 'Cache Persisten Lokal' : 'Cloud Server'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Antrean Sinkron:</span>
              <span className="font-extrabold text-[#0B2D52]">
                {status.pendingCount} laporan
              </span>
            </div>
          </div>

          <p className="text-[10px] text-slate-600 leading-relaxed">
            {isOffline
              ? 'Pengaduan baru tetap dapat dikirim dalam Offline Mode dan otomatis tersinkronisasi ke Cloud Firestore saat internet kembali.'
              : isSyncing
                ? 'Laporan dari antrean offline sedang diunggah otomatis ke server sekolah.'
                : 'Semua laporan dan pembaruan status telah tersinkronisasi dengan Cloud Firestore.'}
          </p>

          {status.isOnline && onVerifySync && (
            <button
              type="button"
              disabled={verifying}
              onClick={handleVerify}
              data-testid="header-connectivity-verify-btn"
              className="w-full py-2 px-3 rounded-xl bg-[#0B2D52] hover:bg-[#0F4C75] disabled:opacity-60 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${verifying ? 'animate-spin' : ''}`} />
              {verifying ? 'Memverifikasi Sinkronisasi…' : 'Verifikasi Sinkronisasi Sekarang'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Sticky sub-header strip rendered inside <header> whenever the app operates
 * in Offline Mode or is actively flushing queued offline writes.
 */
export function PersistentOfflineHeaderBar({ status }) {
  if (status.mode === 'online') return null;

  const isOffline = status.mode === 'offline';
  return (
    <div
      role="status"
      data-testid="persistent-offline-header-strip"
      className={`border-t px-4 py-1.5 text-center ${
        isOffline
          ? 'bg-amber-400 text-[#1E1B16] border-amber-300'
          : 'bg-cyan-400 text-[#062033] border-cyan-300'
      }`}
    >
      <div className="max-w-2xl mx-auto flex items-center justify-center gap-1.5 text-[11px] font-extrabold leading-snug">
        {isOffline ? (
          <CloudOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <CloudUpload className="w-3.5 h-3.5 shrink-0 animate-bounce" aria-hidden="true" />
        )}
        <span>{status.stripText}</span>
      </div>
    </div>
  );
}

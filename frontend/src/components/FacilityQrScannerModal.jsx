import { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import {
  QrCode,
  Camera,
  X,
  SwitchCamera,
  Flashlight,
  FlashlightOff,
  ImageUp,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  MapPin,
  Wrench,
  Keyboard,
  Download,
  Building2,
} from 'lucide-react';
import QrCodeSvg from './QrCodeSvg';
import {
  buildFacilityQrPayload,
  isCameraQrScanSupported,
  parseFacilityQrPayload,
  SCHOOL_FACILITY_QR_REGISTRY,
} from '../utils/facilityQr';

const SCAN_INTERVAL_MS = 180;

function decodeQrFromCanvas(canvas, attemptInverted = false) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx || canvas.width <= 0 || canvas.height <= 0) return '';
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const result = jsQR(imageData.data, imageData.width, imageData.height, {
    inversionAttempts: attemptInverted ? 'attemptBoth' : 'dontInvert',
  });
  return result?.data ? String(result.data).trim() : '';
}

function mapCameraError(err) {
  const name = err?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Izin akses kamera ditolak. Izinkan kamera di pengaturan browser/perangkat, atau gunakan "Pindai dari Foto QR" di bawah.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'Kamera tidak ditemukan pada perangkat ini. Anda dapat mengunggah foto QR atau memilih fasilitas secara manual.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Kamera sedang digunakan aplikasi lain. Tutup aplikasi kamera lain lalu coba lagi.';
  }
  if (name === 'OverconstrainedError') {
    return 'Kamera belakang tidak tersedia. Ketuk tombol putar kamera atau coba lagi.';
  }
  return 'Tidak dapat membuka kamera browser. Pastikan situs diakses melalui HTTPS/aplikasi resmi atau gunakan unggah foto QR.';
}

async function downloadFacilityStickerPng(facility) {
  const origin =
    typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)
      ? `${window.location.origin}${window.location.pathname}`
      : '';
  const qrValue = buildFacilityQrPayload(facility, origin);
  const qrDataUrl = await QRCode.toDataURL(qrValue, {
    width: 360,
    margin: 2,
    color: { dark: '#0B2D52', light: '#FFFFFF' },
  });

  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Header band
  ctx.fillStyle = '#0B2D52';
  ctx.fillRect(0, 0, canvas.width, 86);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SI-PAKAINGE MONSA · QR FASILITAS', 240, 38);
  ctx.fillStyle = '#BAE6FD';
  ctx.font = '13px sans-serif';
  ctx.fillText('UPTD SPF SDN Unggulan Mongisidi 1 Makassar', 240, 64);

  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = qrDataUrl;
  });

  ctx.drawImage(img, 60, 106, 360, 360);

  ctx.fillStyle = '#0B2D52';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(facility.name.slice(0, 34), 240, 498);

  ctx.fillStyle = '#334155';
  ctx.font = '14px sans-serif';
  ctx.fillText(facility.building.slice(0, 46), 240, 524);

  ctx.fillStyle = '#0E7490';
  ctx.font = 'bold 15px monospace';
  ctx.fillText(facility.code, 240, 552);

  ctx.fillStyle = '#64748B';
  ctx.font = '12px sans-serif';
  ctx.fillText('Pindai QR ini untuk langsung menautkan laporan lokasi', 240, 580);

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = `QR-${facility.code}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function FacilityQrScannerModal({ open, onClose, onFacilityDetected, onToast }) {
  const [activeMode, setActiveMode] = useState('camera'); // 'camera' | 'directory'
  const [facingMode, setFacingMode] = useState('environment');
  const [cameraStatus, setCameraStatus] = useState('idle'); // 'idle' | 'starting' | 'scanning' | 'error'
  const [cameraError, setCameraError] = useState('');
  const [scanError, setScanError] = useState('');
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [detectedFacility, setDetectedFacility] = useState(null);
  const [retryToken, setRetryToken] = useState(0);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanTimerRef = useRef(null);
  const detectorRef = useRef(null);
  const detectedLockRef = useRef(false);

  const cameraApiSupported = isCameraQrScanSupported();

  const stopCameraStream = useCallback(() => {
    if (scanTimerRef.current) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchSupported(false);
    setTorchEnabled(false);
  }, []);

  const handleDecodedPayload = useCallback(
    (rawValue) => {
      const parsed = parseFacilityQrPayload(rawValue);
      if (!parsed.ok) {
        setScanError(parsed.error);
        return false;
      }
      detectedLockRef.current = true;
      setScanError('');
      setDetectedFacility(parsed.facility);
      stopCameraStream();
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(80);
        } catch {
          // ignore
        }
      }
      return true;
    },
    [stopCameraStream]
  );

  // Start & stop camera when modal opens in camera mode
  useEffect(() => {
    if (!open) {
      stopCameraStream();
      setDetectedFacility(null);
      setScanError('');
      setCameraError('');
      setCameraStatus('idle');
      detectedLockRef.current = false;
      return undefined;
    }

    if (activeMode !== 'camera' || detectedFacility) {
      stopCameraStream();
      return undefined;
    }

    if (!cameraApiSupported) {
      setCameraStatus('error');
      setCameraError(
        'Browser ini tidak menyediakan akses kamera langsung (getUserMedia). Gunakan "Pindai dari Foto QR" atau tab "Daftar QR Fasilitas".'
      );
      return undefined;
    }

    let cancelled = false;
    detectedLockRef.current = false;
    setCameraStatus('starting');
    setCameraError('');
    setScanError('');

    // Initialize native BarcodeDetector if available
    if (typeof window !== 'undefined' && 'BarcodeDetector' in window && !detectorRef.current) {
      try {
        detectorRef.current = new window.BarcodeDetector({ formats: ['qr_code'] });
      } catch {
        detectorRef.current = null;
      }
    }

    async function startStream() {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (firstErr) {
        // Fallback to any available video device if facingMode constraint failed
        if (firstErr?.name === 'OverconstrainedError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw firstErr;
        }
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack && typeof videoTrack.getCapabilities === 'function') {
        try {
          const caps = videoTrack.getCapabilities();
          setTorchSupported(Boolean(caps?.torch));
        } catch {
          setTorchSupported(false);
        }
      }

      const videoEl = videoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        videoEl.setAttribute('playsinline', 'true');
        await videoEl.play().catch(() => {});
      }

      if (cancelled) return;
      setCameraStatus('scanning');

      const scanFrame = async () => {
        if (cancelled || detectedLockRef.current) return;
        const vid = videoRef.current;
        const canvas = canvasRef.current;
        if (vid && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
          let decoded = '';

          // Try native BarcodeDetector first when supported
          if (detectorRef.current) {
            try {
              const codes = await detectorRef.current.detect(vid);
              if (codes && codes.length > 0 && codes[0].rawValue) {
                decoded = String(codes[0].rawValue).trim();
              }
            } catch {
              // Fall back to jsQR below
            }
          }

          // Universal canvas + jsQR fallback
          if (!decoded && canvas) {
            const maxDim = 640;
            const scale = Math.min(1, maxDim / Math.max(vid.videoWidth, vid.videoHeight));
            canvas.width = Math.max(1, Math.round(vid.videoWidth * scale));
            canvas.height = Math.max(1, Math.round(vid.videoHeight * scale));
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
              decoded = decodeQrFromCanvas(canvas, false);
            }
          }

          if (decoded && !cancelled && !detectedLockRef.current) {
            const ok = handleDecodedPayload(decoded);
            if (ok) return;
          }
        }

        if (!cancelled && !detectedLockRef.current) {
          scanTimerRef.current = window.setTimeout(scanFrame, SCAN_INTERVAL_MS);
        }
      };

      scanTimerRef.current = window.setTimeout(scanFrame, 250);
    }

    startStream().catch((err) => {
      if (cancelled) return;
      setCameraStatus('error');
      setCameraError(mapCameraError(err));
    });

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [
    open,
    activeMode,
    facingMode,
    detectedFacility,
    cameraApiSupported,
    retryToken,
    stopCameraStream,
    handleDecodedPayload,
  ]);

  async function handleToggleTorch() {
    const track = streamRef.current?.getVideoTracks?.()?.[0];
    if (!track || typeof track.applyConstraints !== 'function') return;
    const next = !torchEnabled;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] });
      setTorchEnabled(next);
    } catch {
      onToast && onToast('Lampu senter tidak didukung pada kamera ini.', 'error');
    }
  }

  function handleQrPhotoUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setScanError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 1024;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          setScanError('Gagal memproses gambar QR.');
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const decoded = decodeQrFromCanvas(canvas, true);
        if (!decoded) {
          setScanError('Tidak ditemukan kode QR yang terbaca pada foto ini. Pastikan QR tajam dan cukup cahaya.');
          return;
        }
        handleDecodedPayload(decoded);
      };
      img.onerror = () => setScanError('File gambar tidak dapat dibaca.');
      img.src = String(reader.result || '');
    };
    reader.onerror = () => setScanError('Gagal membaca file gambar.');
    reader.readAsDataURL(file);
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    if (!manualCode.trim()) return;
    const ok = handleDecodedPayload(manualCode.trim());
    if (ok) {
      setManualCode('');
    }
  }

  function handleConfirmLink() {
    if (!detectedFacility) return;
    onFacilityDetected && onFacilityDetected(detectedFacility);
    onClose && onClose();
  }

  function handleRescan() {
    setDetectedFacility(null);
    setScanError('');
    detectedLockRef.current = false;
    setActiveMode('camera');
    setRetryToken((n) => n + 1);
  }

  if (!open) return null;

  const filteredDirectory = SCHOOL_FACILITY_QR_REGISTRY.filter((item) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.code.toLowerCase().includes(q) ||
      item.building.toLowerCase().includes(q) ||
      item.equipment.toLowerCase().includes(q)
    );
  });

  const qrOrigin =
    typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)
      ? `${window.location.origin}${window.location.pathname}`
      : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pemindai QR Fasilitas dan Peralatan Sekolah"
      data-testid="facility-qr-scanner-modal"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-lg max-h-[92vh] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0B2D52] to-[#0E7490] px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold truncate">Pindai QR Fasilitas &amp; Peralatan</h3>
              <p className="text-[11px] text-cyan-100 truncate">
                Arahkan kamera ke stiker QR ruang kelas, toilet, atau inventaris sekolah
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onClose && onClose();
            }}
            data-testid="qr-scanner-close-btn"
            aria-label="Tutup pemindai QR"
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-4 pt-3 pb-2 bg-slate-50 border-b border-slate-200 flex gap-2 shrink-0">
          <button
            type="button"
            data-testid="qr-scanner-tab-camera"
            onClick={() => {
              setDetectedFacility(null);
              setActiveMode('camera');
            }}
            className={`flex-1 min-h-[42px] px-3 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeMode === 'camera'
                ? 'bg-[#0B2D52] text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Camera className="w-4 h-4" /> Kamera Pemindai QR
          </button>
          <button
            type="button"
            data-testid="qr-scanner-tab-directory"
            onClick={() => {
              stopCameraStream();
              setActiveMode('directory');
            }}
            className={`flex-1 min-h-[42px] px-3 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeMode === 'directory'
                ? 'bg-[#0B2D52] text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Building2 className="w-4 h-4" /> Daftar &amp; Label QR ({SCHOOL_FACILITY_QR_REGISTRY.length})
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-3.5 flex-1">
          {detectedFacility ? (
            <div
              data-testid="qr-scanner-detected-card"
              className="rounded-3xl border-2 border-emerald-300 bg-emerald-50/70 p-4 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-200/80 text-emerald-950">
                      QR Terdeteksi
                    </span>
                    <span className="font-mono text-[11px] font-black text-[#0B2D52]">
                      {detectedFacility.code}
                    </span>
                  </div>
                  <h4 className="text-sm font-black text-[#0B2D52] mt-1">{detectedFacility.name}</h4>
                  {detectedFacility.building && (
                    <p className="text-xs text-slate-700 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
                      <span>{detectedFacility.building}</span>
                    </p>
                  )}
                  {detectedFacility.equipment && (
                    <p className="text-[11px] text-slate-600 flex items-start gap-1 mt-0.5">
                      <Wrench className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                      <span>Peralatan: {detectedFacility.equipment}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-emerald-200 p-2.5 text-[11px] text-slate-700 space-y-1">
                <p>
                  <strong>Kategori otomatis:</strong> {detectedFacility.category}
                </p>
                {detectedFacility.priorityRentan && (
                  <p className="text-cyan-900 font-bold">
                    ✓ Fasilitas Ramah Inklusi/Disabilitas — Jalur Prioritas otomatis diaktifkan.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="qr-scanner-confirm-link-btn"
                  onClick={handleConfirmLink}
                  className="flex-1 min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#0B2D52] hover:bg-[#0F4C75] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer transition"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" /> Tautkan ke Laporan Ini
                </button>
                <button
                  type="button"
                  onClick={handleRescan}
                  className="min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" /> Pindai Ulang
                </button>
              </div>
            </div>
          ) : activeMode === 'camera' ? (
            <>
              {/* Live Camera Viewfinder */}
              <div className="relative rounded-3xl overflow-hidden bg-slate-950 aspect-[4/3] border-2 border-slate-800 shadow-inner">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  autoPlay
                  className="w-full h-full object-cover"
                />
                <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

                {/* Viewfinder Frame Overlay */}
                {cameraStatus === 'scanning' && (
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
                    <div className="relative w-52 h-52 sm:w-56 sm:h-56">
                      <span className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-cyan-400 rounded-tl-xl" />
                      <span className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-cyan-400 rounded-tr-xl" />
                      <span className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-cyan-400 rounded-bl-xl" />
                      <span className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-cyan-400 rounded-br-xl" />
                      <div className="absolute inset-x-3 top-1/2 h-0.5 bg-cyan-400/90 shadow-[0_0_12px_rgba(34,211,238,0.9)] animate-pulse" />
                    </div>
                    <span
                      role="status"
                      aria-live="polite"
                      className="mt-3 px-3 py-1 rounded-full bg-slate-950/75 text-cyan-100 text-[11px] font-bold backdrop-blur-xs"
                    >
                      Posisikan kode QR di dalam bingkai…
                    </span>
                  </div>
                )}

                {cameraStatus === 'starting' && (
                  <div className="absolute inset-0 bg-slate-950/80 flex flex-col items-center justify-center gap-2 text-white p-4 text-center">
                    <RefreshCw className="w-7 h-7 text-cyan-300 animate-spin" />
                    <p className="text-xs font-bold">Mengaktifkan kamera perangkat…</p>
                    <p className="text-[11px] text-slate-300">
                      Mohon ketuk <strong>Izinkan</strong> bila browser meminta akses kamera.
                    </p>
                  </div>
                )}

                {cameraStatus === 'error' && (
                  <div
                    role="alert"
                    data-testid="qr-scanner-camera-error"
                    className="absolute inset-0 bg-slate-900/95 flex flex-col items-center justify-center gap-3 text-white p-5 text-center"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
                      <AlertTriangle className="w-6 h-6" />
                    </div>
                    <p className="text-xs font-bold leading-relaxed max-w-xs">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => setRetryToken((n) => n + 1)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4" /> Coba Buka Kamera Lagi
                    </button>
                  </div>
                )}

                {/* Camera Quick Controls */}
                {cameraStatus === 'scanning' && (
                  <div className="absolute top-3 right-3 flex items-center gap-2">
                    {torchSupported && (
                      <button
                        type="button"
                        onClick={handleToggleTorch}
                        aria-label={torchEnabled ? 'Matikan senter' : 'Nyalakan senter'}
                        className={`min-w-[42px] min-h-[42px] rounded-2xl flex items-center justify-center backdrop-blur-xs cursor-pointer transition ${
                          torchEnabled
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-slate-950/65 text-white hover:bg-slate-950/85'
                        }`}
                      >
                        {torchEnabled ? <FlashlightOff className="w-4 h-4" /> : <Flashlight className="w-4 h-4" />}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
                      aria-label="Ganti kamera depan atau belakang"
                      className="min-w-[42px] min-h-[42px] rounded-2xl bg-slate-950/65 hover:bg-slate-950/85 text-white flex items-center justify-center backdrop-blur-xs cursor-pointer transition"
                    >
                      <SwitchCamera className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {scanError && (
                <div
                  role="alert"
                  data-testid="qr-scanner-parse-error"
                  className="rounded-2xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-800 font-semibold flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{scanError}</span>
                </div>
              )}

              {/* Upload QR Photo + Manual Code Fallback */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 text-[#0B2D52] text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition">
                  <ImageUp className="w-4 h-4 text-[#0E7490]" />
                  <span>Pindai dari Foto QR</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleQrPhotoUpload}
                    data-testid="qr-scanner-photo-input"
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    stopCameraStream();
                    setActiveMode('directory');
                  }}
                  className="min-h-[48px] px-3.5 py-2.5 rounded-2xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-xs font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition"
                >
                  <Building2 className="w-4 h-4 text-slate-600" />
                  <span>Lihat Daftar Fasilitas</span>
                </button>
              </div>

              <form onSubmit={handleManualSubmit} className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
                <label className="text-[11px] font-extrabold text-slate-700 flex items-center gap-1.5">
                  <Keyboard className="w-3.5 h-3.5 text-cyan-700" /> Atau Ketik Kode QR Fasilitas / Inventaris
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value)}
                    data-testid="qr-scanner-manual-input"
                    placeholder="Contoh: MONSA-FAC-TOILET-DIS atau Proyektor 5B"
                    className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-600"
                  />
                  <button
                    type="submit"
                    data-testid="qr-scanner-manual-submit"
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0B2D52] hover:bg-[#0F4C75] text-white text-xs font-extrabold cursor-pointer shrink-0"
                  >
                    Tautkan
                  </button>
                </div>
              </form>
            </>
          ) : (
            /* Directory & Printable Facility QR Stickers */
            <div className="space-y-3" data-testid="qr-facility-directory-panel">
              <div className="space-y-1.5">
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Pilih fasilitas langsung untuk menautkannya ke laporan Anda, atau unduh stiker QR PNG untuk ditempel pada pintu ruang kelas, toilet, dan peralatan sekolah.
                </p>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari ruang kelas, toilet, lab, UKS, atau kode QR…"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-600"
                />
              </div>

              <div className="space-y-2.5">
                {filteredDirectory.map((fac) => {
                  const qrValue = buildFacilityQrPayload(fac, qrOrigin);
                  return (
                    <div
                      key={fac.code}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 flex items-start gap-3"
                    >
                      <div className="shrink-0">
                        <QrCodeSvg value={qrValue} size={78} label={`QR ${fac.name}`} caption="" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[10px] font-black px-2 py-0.5 rounded-full bg-[#0B2D52] text-white">
                            {fac.code}
                          </span>
                          {fac.priorityRentan && (
                            <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-900 border border-cyan-300">
                              Prioritas Inklusi
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-extrabold text-[#0B2D52]">{fac.name}</p>
                        <p className="text-[10px] text-slate-600">{fac.building}</p>
                        <p className="text-[10px] text-slate-500 line-clamp-2">Alat: {fac.equipment}</p>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <button
                            type="button"
                            data-testid={`qr-directory-select-${fac.code}`}
                            onClick={() => handleDecodedPayload(fac.code)}
                            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0B2D52] hover:bg-[#0F4C75] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" /> Pilih Lokasi Ini
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              downloadFacilityStickerPng(fac)
                                .then(() => onToast && onToast(`Stiker QR ${fac.name} diunduh.`))
                                .catch(() => onToast && onToast('Gagal membuat gambar stiker QR.', 'error'));
                            }}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5 text-[#0E7490]" /> Unduh Stiker
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {filteredDirectory.length === 0 && (
                  <p className="text-center text-xs text-slate-500 py-6">
                    Tidak ada fasilitas yang cocok dengan pencarian Anda.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

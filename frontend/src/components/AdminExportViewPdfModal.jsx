import { useMemo, useState } from 'react';
import {
  FileDown,
  Printer,
  X,
  FileSpreadsheet,
  Filter,
  ShieldCheck,
  CheckCircle2,
  ClipboardList,
} from 'lucide-react';
import {
  buildCurrentViewFilterSummary,
  downloadAdminComplaintsViewPdf,
  printAdminComplaintsViewPdf,
} from '../utils/adminViewComplaintsPdf';

export default function AdminExportViewPdfModal({
  open,
  onClose,
  complaints = [],
  totalComplaintsCount = 0,
  filters = {},
  school = null,
  preparedBy = 'Admin Sekolah',
  preparedRole = 'Administrator Sekolah',
  onToast,
}) {
  const [orientation, setOrientation] = useState('landscape');
  const [documentTitle, setDocumentTitle] = useState(
    'Rekap Tampilan Pengaduan Sekolah — Bahan Rapat & Arsip Lokal'
  );
  const [meetingAgenda, setMeetingAgenda] = useState('');
  const [includeDescription, setIncludeDescription] = useState(true);
  const [includeStaffNotes, setIncludeStaffNotes] = useState(true);
  const [includeMeetingNotes, setIncludeMeetingNotes] = useState(true);
  const [maskReporters, setMaskReporters] = useState(false);
  const [busyMode, setBusyMode] = useState('');

  const filterMeta = useMemo(
    () =>
      buildCurrentViewFilterSummary({
        ...filters,
        totalAll: totalComplaintsCount || complaints.length,
        totalVisible: complaints.length,
      }),
    [filters, totalComplaintsCount, complaints.length]
  );

  if (!open) return null;

  function buildPayload() {
    return {
      complaints,
      totalComplaintsCount: totalComplaintsCount || complaints.length,
      school,
      filters,
      options: {
        orientation,
        documentTitle,
        meetingAgenda,
        includeDescription,
        includeStaffNotes,
        includeMeetingNotes,
        maskReporters,
      },
      preparedBy,
      preparedRole,
    };
  }

  function handleDownload() {
    if (busyMode) return;
    setBusyMode('download');
    try {
      const res = downloadAdminComplaintsViewPdf(buildPayload());
      onToast &&
        onToast(
          res.mode === 'android_bridge'
            ? `PDF tampilan aktif (${complaints.length} laporan) siap disimpan di perangkat.`
            : `PDF tampilan aktif berhasil diunduh (${res.filename}).`
        );
      onClose && onClose();
    } catch (err) {
      onToast && onToast(err?.message || 'Gagal menyusun PDF tampilan pengaduan.', 'error');
    } finally {
      setBusyMode('');
    }
  }

  function handlePrint() {
    if (busyMode) return;
    setBusyMode('print');
    try {
      const res = printAdminComplaintsViewPdf(buildPayload());
      onToast &&
        onToast(
          res.mode === 'browser_print'
            ? 'Pratinjau cetak PDF tampilan aktif dibuka.'
            : `PDF tampilan aktif berhasil disiapkan (${res.filename}).`
        );
      onClose && onClose();
    } catch (err) {
      onToast && onToast(err?.message || 'Gagal menyiapkan cetak PDF.', 'error');
    } finally {
      setBusyMode('');
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ekspor PDF Tampilan Pengaduan Saat Ini untuk Arsip dan Rapat"
      data-testid="admin-export-view-pdf-modal"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-lg max-h-[92vh] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0B2D52] to-[#0E7490] px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold truncate">
                Ekspor PDF Tampilan Saat Ini
              </h3>
              <p className="text-[11px] text-cyan-100 truncate">
                Format siap cetak untuk arsip lokal &amp; bahan rapat sekolah
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            data-testid="admin-export-view-pdf-close-btn"
            aria-label="Tutup dialog ekspor PDF"
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {/* Active View Snapshot */}
          <div
            data-testid="admin-export-view-snapshot"
            className="rounded-2xl bg-cyan-50/80 border border-cyan-200 p-3 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-extrabold text-[#0B2D52] inline-flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-[#0E7490]" /> Ringkasan Tampilan Aktif
              </span>
              <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#0B2D52] text-white">
                {filterMeta.coverageLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-700 leading-relaxed">
              <strong>Status:</strong> {filterMeta.statusLabel} · <strong>Periode:</strong>{' '}
              {filterMeta.dateLabel}
            </p>
            <p className="text-[11px] text-slate-600">
              <strong>Pencarian:</strong> {filterMeta.searchLabel}
            </p>
          </div>

          {/* Layout Orientation */}
          <div className="space-y-1.5">
            <label className="block text-xs font-extrabold text-slate-800">
              Tata Letak Halaman A4
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="admin-export-orientation-landscape"
                onClick={() => setOrientation('landscape')}
                className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer ${
                  orientation === 'landscape'
                    ? 'border-[#0B2D52] bg-cyan-50/70'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-[#0B2D52]">A4 Lanskap</span>
                  {orientation === 'landscape' && (
                    <CheckCircle2 className="w-4 h-4 text-[#0E7490]" />
                  )}
                </div>
                <p className="text-[10px] text-slate-600 mt-0.5">
                  Rekomendasi rapat · tabel 6 kolom lebar &amp; mudah dibaca
                </p>
              </button>
              <button
                type="button"
                data-testid="admin-export-orientation-portrait"
                onClick={() => setOrientation('portrait')}
                className={`p-3 rounded-2xl border-2 text-left transition cursor-pointer ${
                  orientation === 'portrait'
                    ? 'border-[#0B2D52] bg-cyan-50/70'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-extrabold text-[#0B2D52]">A4 Potret</span>
                  {orientation === 'portrait' && (
                    <CheckCircle2 className="w-4 h-4 text-[#0E7490]" />
                  )}
                </div>
                <p className="text-[10px] text-slate-600 mt-0.5">
                  Format vertikal standar untuk map arsip dokumen sekolah
                </p>
              </button>
            </div>
          </div>

          {/* Document Title & Meeting Agenda */}
          <div className="space-y-2.5">
            <div className="space-y-1">
              <label
                htmlFor="admin-export-doc-title"
                className="block text-xs font-extrabold text-slate-800"
              >
                Judul Dokumen PDF
              </label>
              <input
                id="admin-export-doc-title"
                type="text"
                data-testid="admin-export-doc-title-input"
                value={documentTitle}
                onChange={(e) => setDocumentTitle(e.target.value)}
                placeholder="Mis. Rapat Evaluasi Pengaduan Bulan November"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0E7490]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="admin-export-meeting-agenda"
                className="block text-xs font-extrabold text-slate-800"
              >
                Agenda Rapat / Catatan Arsip (Opsional)
              </label>
              <textarea
                id="admin-export-meeting-agenda"
                rows={2}
                data-testid="admin-export-meeting-agenda-input"
                value={meetingAgenda}
                onChange={(e) => setMeetingAgenda(e.target.value)}
                placeholder="Mis. Rapat Koordinasi Mingguan Kepala Sekolah, Tim TPPK & Sarpras…"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0E7490]"
              />
            </div>
          </div>

          {/* Content & Privacy Toggles */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2.5">
            <p className="text-[11px] font-extrabold text-[#0B2D52] flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5 text-[#0E7490]" /> Opsi Konten &amp; Privasi Rapat
            </p>
            <label className="flex items-center gap-2.5 text-xs text-slate-700 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={includeDescription}
                onChange={(e) => setIncludeDescription(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#0B2D52]"
              />
              Sertakan uraian lengkap setiap pengaduan
            </label>
            <label className="flex items-center gap-2.5 text-xs text-slate-700 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={includeStaffNotes}
                onChange={(e) => setIncludeStaffNotes(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#0B2D52]"
              />
              Sertakan tanggapan &amp; catatan tindak lanjut petugas
            </label>
            <label className="flex items-center gap-2.5 text-xs text-slate-700 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={includeMeetingNotes}
                onChange={(e) => setIncludeMeetingNotes(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-[#0B2D52]"
              />
              Tambahkan kotak catatan &amp; keputusan rapat (siap tulis tangan)
            </label>
            <label className="flex items-start gap-2.5 text-xs text-slate-700 font-semibold cursor-pointer pt-1 border-t border-slate-200">
              <input
                type="checkbox"
                data-testid="admin-export-mask-reporters-checkbox"
                checked={maskReporters}
                onChange={(e) => setMaskReporters(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded border-slate-300 text-[#0B2D52]"
              />
              <span className="leading-snug">
                <span className="inline-flex items-center gap-1 font-extrabold text-[#0B2D52]">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" /> Samarkan nama pelapor &amp;
                  siswa (Mode Rapat UU PDP)
                </span>
                <span className="block text-[10px] text-slate-500 font-normal">
                  Cocok saat PDF dibagikan atau diproyeksikan dalam rapat komite/eksternal.
                </span>
              </span>
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={Boolean(busyMode)}
            data-testid="admin-export-view-pdf-print-btn"
            onClick={handlePrint}
            className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-100 border border-slate-300 text-[#0B2D52] text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Printer className="w-4 h-4 text-[#0E7490]" />
            {busyMode === 'print' ? 'Menyiapkan…' : 'Cetak Langsung'}
          </button>
          <button
            type="button"
            disabled={Boolean(busyMode)}
            data-testid="admin-export-view-pdf-download-btn"
            onClick={handleDownload}
            className="flex-1 sm:flex-none min-h-[48px] px-5 py-2.5 rounded-2xl bg-[#0B2D52] hover:bg-[#0F4C75] text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
          >
            <FileDown className="w-4 h-4 text-amber-300" />
            {busyMode === 'download'
              ? 'Menyusun PDF…'
              : `Unduh PDF (${complaints.length} Laporan)`}
          </button>
        </div>
      </div>
    </div>
  );
}

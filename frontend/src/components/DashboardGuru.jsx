import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  AlertTriangle,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  Eye,
  EyeOff,
  FileBadge2,
  FileDown,
  FilePlus2,
  FileText,
  GraduationCap,
  HelpCircle,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  MessageSquareReply,
  Printer,
  Radio,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Table2,
  TrendingDown,
  TrendingUp,
  User,
  X,
} from 'lucide-react';
import { apiFetch } from '../api';
import {
  COMPLAINT_STATUSES,
  getRoleMetadata,
  isFirebaseWebConfigured,
  submitStaffFollowUpFirestore,
  subscribeAllSchoolComplaintsFirestore,
} from '../firebase';
import {
  SEARCH_SCOPE_OPTIONS,
  STATUS_FILTER_OPTIONS,
  computeDailySchoolStats,
  filterComplaintsByStatus,
  getDisplayStatusLabel,
  mapStatusToFilterGroup,
} from '../utils/dailyStats';
import {
  buildDefaultDocumentNumber,
  computeMonthlySchoolReport,
  exportMonthlyReportPdf,
  getAvailableMonthOptions,
  toMonthKey,
} from '../utils/monthlyReportPdf';
import {
  loadOfflineComplaints,
  saveOfflineComplaints,
} from '../utils/offlineStorage';
import { formatRemainingCountdown } from '../utils/adminSessionTimeout';
import { useComplaintStatusTransitions } from '../utils/statusTransition';
import {
  AnimatedStatusBadge,
  AnimatedStatusStepper,
  StatusTransitionNotice,
} from './AnimatedStatusBadge';
import ComplaintStatsCharts from './ComplaintStatsCharts';
import AdminExportViewPdfModal from './AdminExportViewPdfModal';
import {
  downloadComplaintStatusSummaryPdf,
  printComplaintStatusSummaryPdf,
} from '../utils/complaintStatusSummaryPdf';

const QUICK_REPLY_TEMPLATES = {
  kepala_sekolah: [
    'Terima kasih atas laporannya. Kepala Sekolah telah meninjau aduan ini dan menugaskan Tim TPPK/Sarpras untuk tindak lanjut segera.',
    'Tindak lanjut telah selesai dilaksanakan dan diverifikasi langsung oleh Kepala Sekolah. Mohon informasikan jika masih ada kendala.',
    'Kami mengundang orang tua/wali untuk koordinasi ramah di ruang Kepala Sekolah pada jam layanan (07.30–14.00 WITA).',
  ],
  guru: [
    'Laporan telah diterima dan sedang diverifikasi oleh Guru Piket / Tim TPPK hari ini.',
    'Tim TPPK telah melakukan pendampingan siswa dan koordinasi dengan wali kelas terkait.',
    'Penanganan telah selesai dilaksanakan dengan baik. Terima kasih telah saling mengingatkan demi layanan sekolah yang aman.',
  ],
  admin_sekolah: [
    'Pengaduan telah tercatat resmi dan diteruskan ke unit penanganan terkait untuk ditindaklanjuti ≤ 24 jam.',
    'Fasilitas/layanan yang dilaporkan telah diperbaiki dan diverifikasi selesai.',
  ],
};

function formatDateTime(iso) {
  if (!iso) return 'Baru saja';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatTodayHeader() {
  try {
    return new Date().toLocaleDateString('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  } catch {
    return 'Hari ini';
  }
}

function getStatusBadgeClasses(status) {
  const group = mapStatusToFilterGroup(status);
  if (group === 'selesai') {
    return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  }
  if (group === 'diproses') {
    return 'bg-cyan-100 text-cyan-900 border-cyan-300';
  }
  return 'bg-amber-100 text-amber-900 border-amber-300';
}

export default function DashboardGuru({
  user,
  school = null,
  role,
  complaints: externalComplaints,
  loading: externalLoading = false,
  dataSource = 'firestore',
  adminSessionWarningMs = null,
  onExtendAdminSession,
  onOpenHelpGuide,
  onOpenComplaintForm,
  onRefresh,
  onSignOut,
  onToast,
}) {
  const roleMeta = getRoleMetadata(role || user?.role);
  const shouldSubscribeDirectly =
    externalComplaints === undefined &&
    dataSource === 'firestore' &&
    isFirebaseWebConfigured();

  const [liveComplaints, setLiveComplaints] = useState(
    () => loadOfflineComplaints('firestore_school').items
  );
  const [liveLoading, setLiveLoading] = useState(
    () => shouldSubscribeDirectly && loadOfflineComplaints('firestore_school').items.length === 0
  );
  const [liveError, setLiveError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState('');

  const [statusFilter, setStatusFilter] = useState('semua');
  const [selectedDayKey, setSelectedDayKey] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchScope, setSearchScope] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showDateRange, setShowDateRange] = useState(false);
  const complaintsListRef = useRef(null);
  const [expandedId, setExpandedId] = useState(null);
  const [draftStatusById, setDraftStatusById] = useState({});
  const [draftReplyById, setDraftReplyById] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [selectedMonthKey, setSelectedMonthKey] = useState(() => toMonthKey(new Date()));
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportViewPdfOpen, setExportViewPdfOpen] = useState(false);
  const [principalNameInput, setPrincipalNameInput] = useState(() => user?.full_name || '');
  const [principalNipInput, setPrincipalNipInput] = useState('');
  const [customDocNumber, setCustomDocNumber] = useState('');
  const [showSignatoryForm, setShowSignatoryForm] = useState(false);
  const [showPrintPreview, setShowPrintPreview] = useState(false);

  const canExportMonthlyPdf =
    roleMeta.id === 'kepala_sekolah' || roleMeta.id === 'admin_sekolah';

  const defaultDocNumber = useMemo(
    () => buildDefaultDocumentNumber(selectedMonthKey),
    [selectedMonthKey]
  );
  const effectiveDocNumber = customDocNumber.trim() || defaultDocNumber;
  const effectivePrincipalName = principalNameInput.trim() || user?.full_name || '';

  useEffect(() => {
    if (!shouldSubscribeDirectly) return undefined;
    if (loadOfflineComplaints('firestore_school').items.length === 0) {
      setLiveLoading(true);
    }
    setLiveError('');
    const unsub = subscribeAllSchoolComplaintsFirestore(
      (items) => {
        setLiveComplaints(items);
        saveOfflineComplaints(items, 'firestore_school');
        setLiveLoading(false);
        setLastSyncedAt(
          new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );
      },
      (err) => {
        setLiveLoading(false);
        setLiveError(err?.message || 'Gagal memantau pengaduan real-time dari Cloud Firestore.');
      }
    );
    return () => unsub();
  }, [shouldSubscribeDirectly]);

  const complaints = externalComplaints !== undefined ? externalComplaints : liveComplaints;
  const isLoading = externalComplaints !== undefined ? externalLoading : liveLoading;

  const getComplaintKey = useCallback((item) => `${item?.userId || 'local'}_${item?.id}`, []);
  const { transitionsByKey, triggerManualTransition } = useComplaintStatusTransitions(
    complaints,
    getComplaintKey
  );

  useEffect(() => {
    if (externalComplaints !== undefined) {
      setLastSyncedAt(
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    }
  }, [externalComplaints]);

  const dailyStats = useMemo(() => computeDailySchoolStats(complaints), [complaints]);

  const monthOptions = useMemo(() => getAvailableMonthOptions(complaints), [complaints]);

  const monthlyReport = useMemo(
    () => computeMonthlySchoolReport(complaints, selectedMonthKey),
    [complaints, selectedMonthKey]
  );

  const filteredComplaints = useMemo(
    () =>
      filterComplaintsByStatus(complaints, statusFilter, searchQuery, selectedDayKey, {
        searchField: searchScope,
        dateFrom,
        dateTo,
      }),
    [complaints, statusFilter, searchQuery, selectedDayKey, searchScope, dateFrom, dateTo]
  );

  const hasActiveGlobalSearch = Boolean(
    searchQuery.trim() || dateFrom || dateTo || selectedDayKey || searchScope !== 'all'
  );

  function resetAllFilters() {
    setStatusFilter('semua');
    setSelectedDayKey('');
    setSearchQuery('');
    setSearchScope('all');
    setDateFrom('');
    setDateTo('');
  }

  function jumpToSearchResults() {
    complaintsListRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleExportMonthlyPdf() {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const result = exportMonthlyReportPdf({
        complaints,
        monthKey: selectedMonthKey,
        principalName: effectivePrincipalName,
        principalNip: principalNipInput.trim(),
        documentNumber: effectiveDocNumber,
        roleLabel: roleMeta.label,
      });
      onToast &&
        onToast(
          result.mode === 'android_bridge'
            ? `Laporan PDF ${result.report.monthLabel} siap disimpan/dibagikan ke Dinas Pendidikan.`
            : `Laporan PDF ${result.report.monthLabel} berhasil diunduh (${result.filename}).`
        );
    } catch (err) {
      onToast &&
        onToast(
          err?.message || 'Gagal membuat berkas PDF laporan bulanan.',
          'error'
        );
    } finally {
      setExportingPdf(false);
    }
  }

  function openFollowUpPanel(item) {
    const key = `${item.userId || 'local'}_${item.id}`;
    if (expandedId === key) {
      setExpandedId(null);
      return;
    }
    setExpandedId(key);
    setDraftStatusById((prev) => ({
      ...prev,
      [key]:
        prev[key] ||
        (mapStatusToFilterGroup(item.status) === 'terkirim'
          ? 'Diverifikasi Piket/TPPK'
          : item.status),
    }));
    setDraftReplyById((prev) => ({
      ...prev,
      [key]: prev[key] !== undefined ? prev[key] : (item.staff_response || ''),
    }));
  }

  async function handleSubmitFollowUp(item, key) {
    const nextStatus = draftStatusById[key] || item.status;
    const replyText = (draftReplyById[key] || '').trim();

    if (!replyText && nextStatus === item.status) {
      onToast && onToast('Tulis balasan tindak lanjut atau pilih status penanganan baru.', 'error');
      return;
    }

    setSavingId(key);
    try {
      if (item.source === 'firestore' || dataSource === 'firestore') {
        await submitStaffFollowUpFirestore({
          ownerUserId: item.userId,
          complaintId: item.id,
          newStatus: nextStatus,
          staffResponse: replyText,
          responderName: user?.full_name || roleMeta.label,
          responderRole: roleMeta.label,
          ticketCode: item.ticket_code,
          category: item.category,
          previousStatus: item.status,
        });
      } else {
        await apiFetch(`/api/complaints/${item.id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextStatus,
            note: replyText || `Status diperbarui oleh ${roleMeta.label}`,
          }),
        });
        onRefresh && onRefresh();
      }
      if (nextStatus !== item.status) {
        triggerManualTransition(key, item.status, nextStatus);
      }
      onToast &&
        onToast(`Tindak lanjut tiket ${item.ticket_code} (${nextStatus}) berhasil dikirim ke pelapor.`);
      setExpandedId(null);
    } catch (err) {
      onToast &&
        onToast(
          err?.message || 'Gagal menyimpan tindak lanjut. Periksa hak akses Firestore Anda.',
          'error'
        );
    } finally {
      setSavingId(null);
    }
  }

  const RoleIcon =
    roleMeta.id === 'kepala_sekolah'
      ? Building2
      : roleMeta.id === 'admin_sekolah'
        ? ShieldCheck
        : GraduationCap;

  const templates = QUICK_REPLY_TEMPLATES[roleMeta.id] || QUICK_REPLY_TEMPLATES.guru;

  const filterCounts = {
    semua: dailyStats.total,
    terkirim: dailyStats.terkirim,
    diproses: dailyStats.diproses,
    selesai: dailyStats.selesai,
  };

  return (
    <div className="space-y-4" data-testid="dashboard-guru">
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-[#0B2D52] via-[#0F4C75] to-[#0E7490] rounded-3xl p-5 text-white shadow-lg space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-400 text-[#0B2D52]">
                <RoleIcon className="w-3.5 h-3.5" /> {roleMeta.label}
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-400/20 text-emerald-100 border border-emerald-300/30">
                <Radio className="w-3 h-3 animate-pulse" />
                {dataSource === 'firestore' ? 'Firestore Real-Time' : 'Portal Sekolah'}
              </span>
              {roleMeta.id === 'admin_sekolah' && (
                <span
                  data-testid="admin-session-timeout-badge"
                  className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/15 text-cyan-100 border border-white/25"
                  title="Sesi Admin otomatis keluar setelah 15 menit tidak aktif"
                >
                  <Clock className="w-3 h-3" /> Sesi Aman 15m
                </span>
              )}
            </div>
            <h2 className="text-base font-extrabold leading-snug pt-0.5">
              {roleMeta.dashboardTitle}
            </h2>
            <p className="text-xs text-cyan-100 truncate">
              {user?.full_name || roleMeta.label}
              {user?.email ? ` · ${user.email}` : ''}
              {lastSyncedAt ? ` · Sinkron ${lastSyncedAt}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenComplaintForm && (
              <button
                type="button"
                onClick={onOpenComplaintForm}
                data-testid="dashboard-open-complaint-form-btn"
                className="px-2.5 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-[#0B2D52] text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow transition cursor-pointer"
                title="Isi formulir pengaduan (mendukung mode offline IndexedDB)"
                aria-label="Buat Pengaduan Baru"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Buat Aduan</span>
              </button>
            )}
            {onOpenHelpGuide && (
              <button
                type="button"
                onClick={onOpenHelpGuide}
                data-testid="dashboard-open-help-btn"
                className="px-2.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B2D52] text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow transition cursor-pointer"
                title="Buka halaman Bantuan & Panduan (PDF Manual Guru & Orang Tua)"
                aria-label="Buka Bantuan dan Panduan"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Panduan</span>
              </button>
            )}
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
                title="Muat ulang daftar pengaduan"
                aria-label="Muat ulang daftar pengaduan"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="p-2.5 rounded-xl bg-white/15 hover:bg-rose-500/80 text-white transition cursor-pointer"
                title="Keluar akun"
                aria-label="Keluar akun"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Overall School KPI Row */}
        <div className="grid grid-cols-4 gap-2 pt-1">
          <button
            type="button"
            onClick={() => setStatusFilter('semua')}
            className="bg-white/12 hover:bg-white/20 border border-white/15 rounded-2xl p-2.5 text-center transition cursor-pointer"
          >
            <p key={`kpi-total-${dailyStats.total}`} className="text-lg font-black monsa-kpi-bump">
              {dailyStats.total}
            </p>
            <p className="text-[10px] text-cyan-100 font-semibold">Total</p>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('terkirim')}
            className="bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/30 rounded-2xl p-2.5 text-center transition cursor-pointer"
          >
            <p key={`kpi-terkirim-${dailyStats.terkirim}`} className="text-lg font-black text-amber-200 monsa-kpi-bump">
              {dailyStats.terkirim}
            </p>
            <p className="text-[10px] text-amber-100 font-semibold">Terkirim</p>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('diproses')}
            className="bg-cyan-400/20 hover:bg-cyan-400/30 border border-cyan-300/30 rounded-2xl p-2.5 text-center transition cursor-pointer"
          >
            <p key={`kpi-diproses-${dailyStats.diproses}`} className="text-lg font-black text-cyan-100 monsa-kpi-bump">
              {dailyStats.diproses}
            </p>
            <p className="text-[10px] text-cyan-100 font-semibold">Diproses</p>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('selesai')}
            className="bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-300/30 rounded-2xl p-2.5 text-center transition cursor-pointer"
          >
            <p key={`kpi-selesai-${dailyStats.selesai}`} className="text-lg font-black text-emerald-200 monsa-kpi-bump">
              {dailyStats.selesai}
            </p>
            <p className="text-[10px] text-emerald-100 font-semibold">Selesai</p>
          </button>
        </div>

        {onOpenHelpGuide && (
          <button
            type="button"
            onClick={onOpenHelpGuide}
            data-testid="dashboard-help-guide-strip"
            className="w-full rounded-2xl bg-white/10 hover:bg-white/18 border border-white/20 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 text-[11px] font-bold text-cyan-50">
              <HelpCircle className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Bantuan &amp; Panduan · Unduh Manual PDF Guru &amp; Orang Tua</span>
            </span>
            <span className="text-[11px] font-extrabold text-amber-300 shrink-0">Buka →</span>
          </button>
        )}
      </div>

      {roleMeta.id === 'admin_sekolah' && adminSessionWarningMs !== null && (
        <div
          role="alert"
          data-testid="admin-timeout-warning-banner"
          className="bg-amber-50 border-2 border-amber-400 text-amber-950 rounded-3xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="text-xs font-extrabold text-amber-950">
                Sesi Admin Akan Berakhir dalam {formatRemainingCountdown(adminSessionWarningMs)}
              </p>
              <p className="text-[11px] text-amber-900 leading-snug">
                Demi keamanan, Dashboard Admin keluar otomatis setelah 15 menit tanpa aktivitas.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onExtendAdminSession && (
              <button
                type="button"
                onClick={onExtendAdminSession}
                data-testid="admin-extend-session-btn"
                className="px-3.5 py-2 rounded-xl bg-[#0B2D52] hover:bg-[#0F4C75] text-white text-xs font-extrabold cursor-pointer transition"
              >
                Perpanjang Sesi
              </button>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="px-3 py-2 rounded-xl border border-amber-400 bg-white text-amber-950 text-xs font-bold cursor-pointer hover:bg-amber-100 transition"
              >
                Keluar
              </button>
            )}
          </div>
        </div>
      )}

      {/* Global Archive Search Bar (Date, Reporter Name, or Keywords) */}
      <section
        aria-label="Pencarian Global Arsip Pengaduan"
        data-testid="guru-global-search-bar"
        className="bg-white rounded-3xl p-4 border border-slate-200/90 shadow-sm space-y-3"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-xl bg-cyan-50 border border-cyan-200 text-[#0E7490] inline-flex items-center justify-center">
              <Search className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-xs font-extrabold text-[#0B2D52]">
                Pencarian Global Pengaduan &amp; Arsip
              </h3>
              <p className="text-[10px] text-slate-500">
                Cari cepat berdasarkan tanggal, nama pelapor, kode tiket, atau kata kunci laporan
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {hasActiveGlobalSearch && (
              <button
                type="button"
                onClick={jumpToSearchResults}
                data-testid="guru-search-jump-results"
                className="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-cyan-50 text-[#0B2D52] border border-cyan-200 hover:bg-cyan-100 transition cursor-pointer"
              >
                {filteredComplaints.length} hasil ditemukan ↓
              </button>
            )}
            {(hasActiveGlobalSearch || statusFilter !== 'semua') && (
              <button
                type="button"
                onClick={resetAllFilters}
                data-testid="guru-global-search-reset"
                className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 inline-flex items-center gap-1 transition cursor-pointer"
              >
                <X className="w-3 h-3" /> Reset
              </button>
            )}
          </div>
        </div>

        {/* Main Search Input */}
        <div className="relative flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              data-testid="guru-global-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  jumpToSearchResults();
                }
              }}
              placeholder={
                searchScope === 'reporter'
                  ? 'Ketik nama pelapor, wali murid, atau kelas siswa…'
                  : searchScope === 'date'
                    ? 'Ketik tanggal (mis. 2026-11-27, 27/11/2026, atau November 2026)…'
                    : searchScope === 'keyword'
                      ? 'Ketik kata kunci isi aduan, lokasi, kategori, atau kode tiket…'
                      : 'Cari tanggal (27/11/2026), nama pelapor, kode tiket, atau kata kunci arsip…'
              }
              className="w-full min-h-[46px] pl-10 pr-10 py-2.5 rounded-2xl border border-slate-300 bg-slate-50/60 focus:bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0E7490] transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus teks pencarian"
                data-testid="guru-global-search-clear"
                className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowDateRange((prev) => !prev)}
            data-testid="guru-toggle-date-filter"
            aria-expanded={showDateRange || Boolean(dateFrom || dateTo)}
            className={`min-h-[46px] px-3.5 rounded-2xl border text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer ${
              showDateRange || dateFrom || dateTo
                ? 'bg-[#0B2D52] text-white border-[#0B2D52]'
                : 'bg-slate-50 text-[#0B2D52] border-slate-300 hover:bg-slate-100'
            }`}
          >
            <CalendarDays className="w-4 h-4" />
            <span className="hidden sm:inline">Tanggal</span>
          </button>
        </div>

        {/* Search Scope Chips & Quick Archive Shortcut */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {SEARCH_SCOPE_OPTIONS.map((scope) => {
            const active = searchScope === scope.id;
            return (
              <button
                key={scope.id}
                type="button"
                data-testid={`search-scope-${scope.id}`}
                onClick={() => setSearchScope(scope.id)}
                className={`min-h-[34px] px-3 py-1 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                  active
                    ? 'bg-[#0E7490] text-white border-[#0E7490] shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {scope.label}
              </button>
            );
          })}

          <button
            type="button"
            data-testid="search-quick-archived"
            onClick={() => {
              setStatusFilter((prev) => (prev === 'selesai' ? 'semua' : 'selesai'));
              jumpToSearchResults();
            }}
            className={`min-h-[34px] px-3 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 transition cursor-pointer ${
              statusFilter === 'selesai'
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Arsip Selesai ({dailyStats.selesai})
          </button>
        </div>

        {/* Collapsible Date / Date Range Picker */}
        {(showDateRange || dateFrom || dateTo) && (
          <div
            data-testid="guru-date-range-panel"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-100"
          >
            <div className="space-y-1">
              <label
                htmlFor="guru-search-date-from"
                className="block text-[10px] font-extrabold text-slate-600"
              >
                Dari Tanggal
              </label>
              <input
                id="guru-search-date-from"
                type="date"
                data-testid="search-date-from"
                value={dateFrom}
                onChange={(e) => {
                  setSelectedDayKey('');
                  setDateFrom(e.target.value);
                }}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0E7490]"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="guru-search-date-to"
                className="block text-[10px] font-extrabold text-slate-600"
              >
                Sampai Tanggal
              </label>
              <input
                id="guru-search-date-to"
                type="date"
                data-testid="search-date-to"
                value={dateTo}
                onChange={(e) => {
                  setSelectedDayKey('');
                  setDateTo(e.target.value);
                }}
                className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0E7490]"
              />
            </div>
          </div>
        )}
      </section>

      {/* Ringkasan Statistik Harian Sekolah */}
      <section
        aria-label="Ringkasan Statistik Harian Sekolah"
        className="bg-white rounded-3xl p-4 border border-slate-200 shadow-xs space-y-3.5"
        data-testid="daily-school-stats-card"
      >
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div>
            <h3 className="text-xs font-extrabold text-[#0B2D52] flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-[#0E7490]" />
              Ringkasan Statistik Harian Sekolah
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">{formatTodayHeader()}</p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {dailyStats.today.deltaFromYesterday !== 0 && (
              <span
                className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border inline-flex items-center gap-1 ${
                  dailyStats.today.deltaFromYesterday > 0
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {dailyStats.today.deltaFromYesterday > 0 ? (
                  <TrendingUp className="w-3 h-3" />
                ) : (
                  <TrendingDown className="w-3 h-3" />
                )}
                {dailyStats.today.deltaFromYesterday > 0
                  ? `+${dailyStats.today.deltaFromYesterday}`
                  : dailyStats.today.deltaFromYesterday}{' '}
                vs kemarin
              </span>
            )}
            <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-cyan-50 text-[#0B2D52] border border-cyan-200">
              {dailyStats.completionRate}% Tuntas
            </span>
            <button
              type="button"
              data-testid="dashboard-print-status-summary-pdf-btn"
              onClick={() => {
                const res = printComplaintStatusSummaryPdf({
                  complaints: filteredComplaints,
                  school,
                  filterLabel:
                    statusFilter === 'semua'
                      ? 'Semua Status Sekolah'
                      : `Status: ${statusFilter}`,
                  preparedBy: `${user?.full_name || roleMeta.label} (${roleMeta.label})`,
                });
                onToast &&
                  onToast(
                    res.mode === 'browser_print'
                      ? 'Pratinjau cetak PDF ringkasan status pengaduan dibuka.'
                      : `Ringkasan status PDF berhasil disiapkan (${res.filename}).`
                  );
              }}
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-[#0B2D52] text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3 h-3 text-[#0E7490]" /> Cetak PDF
            </button>
            <button
              type="button"
              data-testid="dashboard-download-status-summary-pdf-btn"
              onClick={() => {
                const res = downloadComplaintStatusSummaryPdf({
                  complaints: filteredComplaints,
                  school,
                  filterLabel:
                    statusFilter === 'semua'
                      ? 'Semua Status Sekolah'
                      : `Status: ${statusFilter}`,
                  preparedBy: `${user?.full_name || roleMeta.label} (${roleMeta.label})`,
                });
                onToast &&
                  onToast(
                    res.mode === 'android_bridge'
                      ? 'Ringkasan status pengaduan PDF siap disimpan di perangkat.'
                      : `Ringkasan status pengaduan PDF diunduh (${res.filename}).`
                  );
              }}
              className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#0B2D52] hover:bg-[#0F4C75] text-white text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <FileDown className="w-3 h-3 text-amber-300" /> Unduh Ringkasan PDF
            </button>
          </div>
        </div>

        {/* Today's 4 Daily Stat Tiles */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-2xl p-3 bg-slate-50 border border-slate-200">
            <p className="text-[10px] font-bold text-slate-500">Masuk Hari Ini</p>
            <p className="text-xl font-black text-[#0B2D52] mt-0.5">{dailyStats.today.total}</p>
            <p className="text-[10px] text-slate-500">Kemarin: {dailyStats.today.yesterdayTotal}</p>
          </div>
          <div className="rounded-2xl p-3 bg-amber-50 border border-amber-200">
            <p className="text-[10px] font-bold text-amber-800">Terkirim Hari Ini</p>
            <p className="text-xl font-black text-amber-900 mt-0.5">{dailyStats.today.terkirim}</p>
            <p className="text-[10px] text-amber-700">Menunggu verifikasi</p>
          </div>
          <div className="rounded-2xl p-3 bg-cyan-50 border border-cyan-200">
            <p className="text-[10px] font-bold text-cyan-800">Diproses Hari Ini</p>
            <p className="text-xl font-black text-cyan-900 mt-0.5">{dailyStats.today.diproses}</p>
            <p className="text-[10px] text-cyan-700">Piket / TPPK / Kepsek</p>
          </div>
          <div className="rounded-2xl p-3 bg-emerald-50 border border-emerald-200">
            <p className="text-[10px] font-bold text-emerald-800">Selesai Hari Ini</p>
            <p className="text-xl font-black text-emerald-900 mt-0.5">{dailyStats.today.selesai}</p>
            <p className="text-[10px] text-emerald-700">
              Tuntas hari ini: {dailyStats.today.completionRate}%
            </p>
          </div>
        </div>

        {/* Recharts Dashboard: Tren Pengaduan Masuk (BarChart) & Proporsi Status (PieChart) */}
        <ComplaintStatsCharts
          complaints={complaints}
          selectedDayKey={selectedDayKey}
          onSelectDay={setSelectedDayKey}
          onSelectStatus={(statusId) => {
            setStatusFilter((prev) => (prev === statusId ? 'semua' : statusId));
            jumpToSearchResults();
          }}
        />

        {dailyStats.topCategories.length > 0 && (
          <div className="pt-2 border-t border-slate-200 flex flex-wrap gap-1.5">
            {dailyStats.topCategories.map((cat) => (
              <span
                key={cat.category}
                className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 text-slate-700"
              >
                {cat.category}: <strong className="text-[#0B2D52]">{cat.count}</strong>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Ekspor Laporan Statistik Pengaduan Bulanan (PDF) untuk Dinas Pendidikan */}
      {canExportMonthlyPdf && (
        <section
          aria-label="Ekspor Laporan Bulanan Dinas Pendidikan"
          data-testid="monthly-pdf-export-card"
          className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden"
        >
          {/* Executive Navy & Gold Ribbon Header */}
          <div className="bg-gradient-to-r from-[#0B2D52] via-[#0F4C75] to-[#0E7490] px-4 py-3.5 text-white border-b-2 border-amber-400">
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-amber-400 text-[#0B2D52]">
                    <FileText className="w-3 h-3" /> Pelaporan Dinas Pendidikan
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15 text-cyan-50 border border-white/20">
                    <Printer className="w-3 h-3 text-amber-300" /> Format A4 Siap Cetak
                  </span>
                </div>
                <h3 className="text-sm font-extrabold tracking-tight leading-snug pt-0.5">
                  Ekspor Ringkasan Statistik Pengaduan Bulanan (PDF)
                </h3>
                <p className="text-[11px] text-cyan-100/95 leading-relaxed">
                  Dokumen resmi ber-Kop Surat UPTD SPF SDN Unggulan Mongisidi 1 dengan tabel grid cetak rapi, baris total otomatis, badge status, &amp; blok pengesahan Kepala Sekolah.
                </p>
              </div>
              <div className="shrink-0 bg-white/10 border border-white/20 rounded-2xl px-3 py-1.5 text-right">
                <p className="text-[9px] uppercase tracking-wider text-amber-200 font-bold">
                  Nomor Dokumen
                </p>
                <p className="text-[11px] font-mono font-bold text-white" data-testid="pdf-doc-number-preview">
                  {effectiveDocNumber}
                </p>
              </div>
            </div>
          </div>

          <div className="p-4 space-y-3.5 bg-gradient-to-b from-slate-50/70 to-white">
            {/* Period Picker & Primary Export CTA */}
            <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
              <div className="flex-1 space-y-1">
                <label
                  htmlFor="monthly-report-period-select"
                  className="block text-[11px] font-extrabold text-[#0B2D52]"
                >
                  Pilih Periode Bulan Laporan
                </label>
                <select
                  id="monthly-report-period-select"
                  data-testid="monthly-report-period-select"
                  value={selectedMonthKey}
                  onChange={(e) => setSelectedMonthKey(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl border border-slate-300 bg-white text-xs font-bold text-[#0B2D52] focus:outline-none focus:ring-2 focus:ring-[#0E7490]"
                >
                  {monthOptions.map((opt) => (
                    <option key={opt.monthKey} value={opt.monthKey}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                disabled={exportingPdf}
                data-testid="export-monthly-pdf-btn"
                onClick={handleExportMonthlyPdf}
                className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#0B2D52] hover:bg-[#0F4C75] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer shrink-0"
              >
                {exportingPdf ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileDown className="w-4 h-4 text-amber-300" />
                )}
                <span>{exportingPdf ? 'Menyusun PDF…' : 'Ekspor Laporan PDF'}</span>
              </button>
            </div>

            {/* Secondary Toolbar: Signatory Customization & A4 Table Preview */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="toggle-pdf-preview-btn"
                onClick={() => setShowPrintPreview((prev) => !prev)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-extrabold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                  showPrintPreview
                    ? 'bg-[#0E7490] text-white border-[#0E7490] shadow-xs'
                    : 'bg-white text-[#0B2D52] border-slate-300 hover:bg-slate-50'
                }`}
              >
                {showPrintPreview ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5 text-[#0E7490]" />
                )}
                <span>{showPrintPreview ? 'Sembunyikan Pratinjau Tabel' : 'Pratinjau Tabel Cetak (A4)'}</span>
              </button>

              <button
                type="button"
                data-testid="toggle-pdf-signatory-btn"
                onClick={() => setShowSignatoryForm((prev) => !prev)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-extrabold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                  showSignatoryForm
                    ? 'bg-amber-50 text-[#0B2D52] border-amber-400'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Settings2 className="w-3.5 h-3.5 text-[#0B2D52]" />
                <span>Pengesahan &amp; No. Surat</span>
                {showSignatoryForm ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              <span className="ml-auto text-[10px] font-semibold text-slate-500 hidden sm:inline-flex items-center gap-1">
                <Table2 className="w-3.5 h-3.5 text-[#0E7490]" />
                {monthlyReport.categoryBreakdown.length} kategori · {monthlyReport.complaints.length} baris aduan
              </span>
            </div>

            {/* Collapsible Signatory & Document Number Form */}
            {showSignatoryForm && (
              <div
                data-testid="pdf-signatory-form"
                className="rounded-2xl bg-amber-50/50 border border-amber-200/90 p-3.5 space-y-2.5"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#0B2D52]">
                  <FileBadge2 className="w-3.5 h-3.5 text-amber-600" />
                  Identitas Dokumen &amp; Pengesahan Kepala Sekolah (Cetak PDF)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="pdf-principal-name"
                      className="block text-[10px] font-bold text-slate-700"
                    >
                      Nama Kepala Sekolah
                    </label>
                    <input
                      id="pdf-principal-name"
                      type="text"
                      value={principalNameInput}
                      onChange={(e) => setPrincipalNameInput(e.target.value)}
                      placeholder="Contoh: Andi Windayani, S.Pd., M.Pd."
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0E7490]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="pdf-principal-nip"
                      className="block text-[10px] font-bold text-slate-700"
                    >
                      NIP Kepala Sekolah (Opsional)
                    </label>
                    <input
                      id="pdf-principal-nip"
                      type="text"
                      value={principalNipInput}
                      onChange={(e) => setPrincipalNipInput(e.target.value)}
                      placeholder="Contoh: 19780512 200502 2 004"
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0E7490]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="pdf-doc-number"
                      className="block text-[10px] font-bold text-slate-700"
                    >
                      Nomor Surat (Opsional)
                    </label>
                    <input
                      id="pdf-doc-number"
                      type="text"
                      value={customDocNumber}
                      onChange={(e) => setCustomDocNumber(e.target.value)}
                      placeholder={defaultDocNumber}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0E7490]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Pratinjau Ringkas Statistik Bulan Terpilih (Left Accent Cards) */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div className="rounded-2xl p-2.5 bg-white border border-slate-200 border-l-4 border-l-[#0B2D52] text-left">
                <p className="text-[10px] font-bold text-slate-500">Total {monthlyReport.monthLabel.split(' ')[0]}</p>
                <p className="text-base font-black text-[#0B2D52] tabular-nums">{monthlyReport.total}</p>
              </div>
              <div className="rounded-2xl p-2.5 bg-amber-50/70 border border-amber-200 border-l-4 border-l-amber-500 text-left">
                <p className="text-[10px] font-bold text-amber-800">Terkirim</p>
                <p className="text-base font-black text-amber-900 tabular-nums">{monthlyReport.terkirim}</p>
              </div>
              <div className="rounded-2xl p-2.5 bg-cyan-50/70 border border-cyan-200 border-l-4 border-l-[#0E7490] text-left">
                <p className="text-[10px] font-bold text-cyan-800">Diproses</p>
                <p className="text-base font-black text-cyan-900 tabular-nums">{monthlyReport.diproses}</p>
              </div>
              <div className="rounded-2xl p-2.5 bg-emerald-50/70 border border-emerald-200 border-l-4 border-l-emerald-600 text-left">
                <p className="text-[10px] font-bold text-emerald-800">Selesai</p>
                <p className="text-base font-black text-emerald-900 tabular-nums">
                  {monthlyReport.selesai} <span className="text-[10px]">({monthlyReport.completionRate}%)</span>
                </p>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-2xl p-2.5 bg-rose-50/70 border border-rose-200 border-l-4 border-l-rose-600 text-left">
                <p className="text-[10px] font-bold text-rose-800">Darurat / Rentan</p>
                <p className="text-base font-black text-rose-900 tabular-nums">
                  {monthlyReport.darurat} / {monthlyReport.rentan}
                </p>
              </div>
            </div>

            {/* Interactive A4 Print-Ready Table Preview Sheet */}
            {showPrintPreview && (
              <div
                data-testid="pdf-print-table-preview"
                className="rounded-2xl bg-white border-2 border-slate-300 shadow-inner p-4 space-y-4"
              >
                {/* Mini Official Kop Surat Preview */}
                <div className="border-b-2 border-[#0B2D52] pb-2.5 text-center space-y-0.5">
                  <p className="text-[9px] font-extrabold tracking-widest text-[#0B2D52] uppercase">
                    Pemerintah Kota Makassar · Dinas Pendidikan
                  </p>
                  <p className="text-xs font-black text-[#0B2D52]">
                    UPTD SPF SD NEGERI UNGGULAN MONGISIDI 1
                  </p>
                  <p className="text-[10px] text-slate-500">
                    Pratinjau Struktur Tabel Cetak PDF · Periode {monthlyReport.monthLabel} · No: {effectiveDocNumber}
                  </p>
                </div>

                {/* Table 1: Rekapitulasi Kategori */}
                <div className="space-y-1.5">
                  <h4 className="text-[11px] font-extrabold text-[#0B2D52]">
                    Tabel 1. Rekapitulasi Pengaduan Berdasarkan Kategori
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-300">
                    <table className="w-full border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#0B2D52] text-white">
                          <th className="py-2 px-2.5 text-center font-bold border-r border-white/20 w-10">No</th>
                          <th className="py-2 px-2.5 text-left font-bold border-r border-white/20">Kategori Pengaduan</th>
                          <th className="py-2 px-2.5 text-right font-bold border-r border-white/20 w-16">Jumlah</th>
                          <th className="py-2 px-2.5 text-right font-bold border-r border-white/20 w-16">Porsi</th>
                          <th className="py-2 px-2.5 text-left font-bold w-28">Proporsi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthlyReport.categoryBreakdown.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-3 px-3 text-center text-slate-500 italic">
                              NIHIL — Belum ada pengaduan tercatat pada periode {monthlyReport.monthLabel}.
                            </td>
                          </tr>
                        ) : (
                          <>
                            {monthlyReport.categoryBreakdown.map((cat, idx) => (
                              <tr
                                key={cat.category}
                                className={`border-t border-slate-200 ${idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white'}`}
                              >
                                <td className="py-1.5 px-2.5 text-center text-slate-600 border-r border-slate-200 tabular-nums">
                                  {idx + 1}
                                </td>
                                <td className="py-1.5 px-2.5 font-semibold text-slate-800 border-r border-slate-200">
                                  {cat.category}
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-extrabold text-[#0B2D52] border-r border-slate-200 tabular-nums">
                                  {cat.count}
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-bold text-[#0E7490] border-r border-slate-200 tabular-nums">
                                  {cat.percentage}%
                                </td>
                                <td className="py-1.5 px-2.5">
                                  <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                                    <div
                                      style={{ width: `${Math.max(4, cat.percentage)}%` }}
                                      className="h-full rounded-full bg-[#0E7490]"
                                    />
                                  </div>
                                </td>
                              </tr>
                            ))}
                            <tr className="border-t-2 border-[#0B2D52] bg-slate-100 font-extrabold text-[#0B2D52]">
                              <td colSpan={2} className="py-2 px-2.5 border-r border-slate-300">
                                TOTAL KESELURUHAN
                              </td>
                              <td className="py-2 px-2.5 text-right border-r border-slate-300 tabular-nums">
                                {monthlyReport.total}
                              </td>
                              <td className="py-2 px-2.5 text-right border-r border-slate-300 tabular-nums">
                                100%
                              </td>
                              <td className="py-2 px-2.5 text-[10px] text-slate-600 font-semibold">
                                {monthlyReport.categoryBreakdown.length} kategori aktif
                              </td>
                            </tr>
                          </>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Table 2: Distribusi Mingguan */}
                <div className="space-y-1.5">
                  <h4 className="text-[11px] font-extrabold text-[#0B2D52]">
                    Tabel 2. Distribusi Pengaduan Mingguan dalam Bulan
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-300">
                    <table className="w-full border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#0B2D52] text-white">
                          <th className="py-2 px-2.5 text-left font-bold border-r border-white/20">Periode Minggu</th>
                          <th className="py-2 px-2.5 text-left font-bold border-r border-white/20">Rentang Tanggal</th>
                          <th className="py-2 px-2.5 text-right font-bold border-r border-white/20">Aduan Masuk</th>
                          <th className="py-2 px-2.5 text-right font-bold border-r border-white/20">Selesai</th>
                          <th className="py-2 px-2.5 text-right font-bold">Rasio Tuntas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthlyReport.weeklyBreakdown.map((wk, idx) => {
                          const rate = wk.total > 0 ? Math.round((wk.selesai / wk.total) * 100) : 0;
                          return (
                            <tr
                              key={wk.label}
                              className={`border-t border-slate-200 ${idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white'}`}
                            >
                              <td className="py-1.5 px-2.5 font-bold text-[#0B2D52] border-r border-slate-200">
                                {wk.weekName || wk.label}
                              </td>
                              <td className="py-1.5 px-2.5 text-slate-600 border-r border-slate-200">
                                {wk.range || wk.label}
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-extrabold text-[#0B2D52] border-r border-slate-200 tabular-nums">
                                {wk.total}
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-bold text-emerald-700 border-r border-slate-200 tabular-nums">
                                {wk.selesai}
                              </td>
                              <td className="py-1.5 px-2.5 text-right font-semibold text-slate-700 tabular-nums">
                                {wk.total > 0 ? `${rate}%` : '—'}
                              </td>
                            </tr>
                          );
                        })}
                        <tr className="border-t-2 border-[#0B2D52] bg-slate-100 font-extrabold text-[#0B2D52]">
                          <td colSpan={2} className="py-2 px-2.5 border-r border-slate-300">
                            TOTAL BULANAN ({monthlyReport.monthLabel.toUpperCase()})
                          </td>
                          <td className="py-2 px-2.5 text-right border-r border-slate-300 tabular-nums">
                            {monthlyReport.total}
                          </td>
                          <td className="py-2 px-2.5 text-right text-emerald-800 border-r border-slate-300 tabular-nums">
                            {monthlyReport.selesai}
                          </td>
                          <td className="py-2 px-2.5 text-right tabular-nums">
                            {monthlyReport.completionRate}%
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Table 3: Rincian Pengaduan & Tindak Lanjut */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-[11px] font-extrabold text-[#0B2D52]">
                      Tabel 3. Rincian Pengaduan &amp; Tindak Lanjut ({monthlyReport.complaints.length})
                    </h4>
                    <span className="text-[10px] text-slate-500">
                      Menampilkan {Math.min(5, monthlyReport.complaints.length)} dari {monthlyReport.complaints.length} baris (semua baris ikut tercetak di PDF)
                    </span>
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-slate-300">
                    <table className="w-full border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#0B2D52] text-white">
                          <th className="py-2 px-2 text-center font-bold border-r border-white/20 w-9">No</th>
                          <th className="py-2 px-2 text-center font-bold border-r border-white/20 w-20">Tanggal</th>
                          <th className="py-2 px-2 text-left font-bold border-r border-white/20 w-28">Kode Tiket</th>
                          <th className="py-2 px-2 text-left font-bold border-r border-white/20">Kategori &amp; Lokasi</th>
                          <th className="py-2 px-2 text-center font-bold border-r border-white/20 w-24">Status</th>
                          <th className="py-2 px-2 text-left font-bold">Tindak Lanjut</th>
                        </tr>
                      </thead>
                      <tbody>
                        {monthlyReport.complaints.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-3 px-3 text-center text-slate-500 italic">
                              NIHIL — Tidak ada data pengaduan pada bulan ini.
                            </td>
                          </tr>
                        ) : (
                          monthlyReport.complaints.slice(0, 5).map((item, idx) => (
                            <tr
                              key={`${item.userId || 'row'}_${item.id || idx}`}
                              className={`border-t border-slate-200 align-top ${idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white'}`}
                            >
                              <td className="py-2 px-2 text-center text-slate-600 border-r border-slate-200 tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="py-2 px-2 text-center text-slate-600 border-r border-slate-200 tabular-nums whitespace-nowrap">
                                {item.created_at
                                  ? new Date(item.created_at).toLocaleDateString('id-ID', {
                                      day: '2-digit',
                                      month: '2-digit',
                                      year: '2-digit',
                                    })
                                  : '-'}
                              </td>
                              <td className="py-2 px-2 font-mono font-bold text-[#0B2D52] border-r border-slate-200 whitespace-nowrap">
                                {item.ticket_code}
                              </td>
                              <td className="py-2 px-2 border-r border-slate-200">
                                <p className="font-bold text-slate-800 leading-snug">{item.category}</p>
                                <p className="text-[10px] text-slate-500">{item.location_detail || '-'}</p>
                              </td>
                              <td className="py-2 px-2 text-center border-r border-slate-200">
                                <span
                                  className={`inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-full border whitespace-nowrap ${getStatusBadgeClasses(
                                    item.status
                                  )}`}
                                >
                                  {getDisplayStatusLabel(item.status)}
                                </span>
                              </td>
                              <td className="py-2 px-2 text-slate-700 leading-snug">
                                {item.staff_response
                                  ? item.staff_response
                                  : `Unit: ${item.routed_to || 'Tim Sekolah'}`}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Status Filters (Semua, Terkirim, Diproses, Selesai) */}
      <div
        ref={complaintsListRef}
        className="bg-white rounded-3xl p-4 border border-slate-200 shadow-xs space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-xs font-extrabold text-[#0B2D52]">
              Daftar Pengaduan &amp; Arsip ({filteredComplaints.length}
              {filteredComplaints.length !== complaints.length ? ` dari ${complaints.length}` : ''})
            </h3>
            {(dateFrom || dateTo || selectedDayKey) && (
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-cyan-50 text-[#0B2D52] border border-cyan-200">
                Tanggal:{' '}
                {selectedDayKey ||
                  `${dateFrom || 'Awal'} s.d. ${dateTo || 'Sekarang'}`}
              </span>
            )}
          </div>
          <button
            type="button"
            data-testid="dashboard-export-current-view-pdf-btn"
            onClick={() => setExportViewPdfOpen(true)}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0B2D52] hover:bg-[#0F4C75] text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition"
          >
            <FileDown className="w-3.5 h-3.5 text-amber-300" />
            <span>Ekspor PDF Tampilan Ini (Rapat &amp; Arsip)</span>
          </button>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Filter status pengaduan">
          {STATUS_FILTER_OPTIONS.map((opt) => {
            const active = statusFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`filter-status-${opt.id}`}
                onClick={() => setStatusFilter(opt.id)}
                className={`shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                  active
                    ? 'bg-[#0B2D52] text-white border-[#0B2D52] shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {opt.label} ({filterCounts[opt.id] ?? 0})
              </button>
            );
          })}

          {dailyStats.darurat > 0 && (
            <button
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === 'darurat' ? 'semua' : 'darurat'))}
              className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-full text-xs font-extrabold border inline-flex items-center gap-1 transition cursor-pointer ${
                statusFilter === 'darurat'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" /> Darurat ({dailyStats.darurat})
            </button>
          )}

          {dailyStats.rentan > 0 && (
            <button
              type="button"
              onClick={() => setStatusFilter((prev) => (prev === 'rentan' ? 'semua' : 'rentan'))}
              className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-full text-xs font-extrabold border inline-flex items-center gap-1 transition cursor-pointer ${
                statusFilter === 'rentan'
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              }`}
            >
              <Accessibility className="w-3.5 h-3.5" /> Rentan ({dailyStats.rentan})
            </button>
          )}
        </div>
      </div>

      {/* Live Error Notice */}
      {liveError && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-3.5 text-xs font-semibold"
        >
          {liveError}
        </div>
      )}

      {/* Real-Time Complaints List */}
      {isLoading && complaints.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 border border-slate-200 text-center space-y-2">
          <Loader2 className="w-6 h-6 animate-spin text-[#0E7490] mx-auto" />
          <p className="text-xs font-semibold text-slate-600">
            Menghubungkan daftar pengaduan real-time dari Cloud Firestore…
          </p>
        </div>
      ) : filteredComplaints.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 border border-slate-200 text-center space-y-2">
          <ClipboardCheck className="w-8 h-8 text-cyan-700 mx-auto" />
          <p className="text-sm font-extrabold text-[#0B2D52]">
            Belum ada pengaduan untuk filter ini
          </p>
          <p className="text-xs text-slate-500">
            Coba pilih tab status lain atau hapus filter tanggal/pencarian untuk melihat seluruh laporan masuk.
          </p>
          {(statusFilter !== 'semua' || hasActiveGlobalSearch) && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-2 px-4 py-2 rounded-xl bg-[#0B2D52] text-white text-xs font-bold cursor-pointer"
            >
              Reset Filter
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3" data-testid="guru-complaints-list">
          {filteredComplaints.map((item) => {
            const key = `${item.userId || 'local'}_${item.id}`;
            const isExpanded = expandedId === key;
            const isCompleted = mapStatusToFilterGroup(item.status) === 'selesai';
            const isSaving = savingId === key;
            const selectedStatus = draftStatusById[key] || item.status;
            const replyValue = draftReplyById[key] ?? (item.staff_response || '');
            const statusTransition = transitionsByKey[key] || null;

            const cardTransitionClasses = statusTransition
              ? statusTransition.isCompletion
                ? 'border-emerald-400 bg-emerald-50/35 monsa-card-transition-completed'
                : 'border-cyan-400 bg-cyan-50/35 monsa-card-transition-progress'
              : isCompleted
                ? 'border-emerald-200/90 bg-white'
                : 'border-slate-200 bg-white';

            return (
              <article
                key={key}
                data-status-transitioning={statusTransition ? 'true' : 'false'}
                className={`rounded-3xl p-4 border shadow-xs space-y-3 transition-all duration-300 ${cardTransitionClasses}`}
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-black px-2.5 py-1 rounded-full bg-slate-100 text-[#0B2D52] border border-slate-200">
                      {item.ticket_code}
                    </span>
                    <AnimatedStatusBadge
                      status={item.status}
                      transition={statusTransition}
                    />
                    {item.urgency === 'Darurat Anak' && (
                      <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-rose-600 text-white inline-flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3" /> Darurat Anak
                      </span>
                    )}
                    {item.priority_rentan && (
                      <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1">
                        <Accessibility className="w-3 h-3" /> {item.vulnerable_group || 'Prioritas Rentan'}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-medium text-slate-500 inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {formatDateTime(item.created_at)}
                  </span>
                </div>

                <StatusTransitionNotice transition={statusTransition} />

                <AnimatedStatusStepper
                  status={item.status}
                  transition={statusTransition}
                  compact
                />

                <div className="space-y-1.5">
                  <h3 className="text-sm font-extrabold text-[#0B2D52]">{item.category}</h3>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#0E7490]" />
                      {item.location_detail}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      {item.anonymous_report ? (
                        <Lock className="w-3.5 h-3.5 text-emerald-700" />
                      ) : (
                        <User className="w-3.5 h-3.5 text-[#0E7490]" />
                      )}
                      {item.reporter_name}
                    </span>
                    {item.student_info && (
                      <span className="font-semibold text-slate-700">Siswa: {item.student_info}</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-800 leading-relaxed bg-slate-50 rounded-2xl p-3 border border-slate-100">
                    {item.description}
                  </p>
                  {item.special_need_note && (
                    <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                      <strong>Catatan Pendampingan Inklusi:</strong> {item.special_need_note}
                    </p>
                  )}
                </div>

                {item.staff_response && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[10px] font-extrabold text-emerald-900 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        Balasan Resmi · {item.responded_by_name || 'Staf Sekolah'}
                        {item.responded_by_role ? ` (${item.responded_by_role})` : ''}
                      </span>
                      {item.responded_at && (
                        <span className="text-[10px] text-emerald-700">
                          {formatDateTime(item.responded_at)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-emerald-950 leading-relaxed">{item.staff_response}</p>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                  <span className="text-[10px] font-semibold text-slate-500">
                    Unit: <strong className="text-slate-700">{item.routed_to}</strong>
                  </span>
                  {isCompleted ? (
                    <span className="text-[11px] font-extrabold text-emerald-700 inline-flex items-center gap-1 monsa-status-badge-pop">
                      <CheckCircle2 className="w-4 h-4 monsa-check-pop" /> Selesai Ditangani
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openFollowUpPanel(item)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0B2D52] hover:bg-[#0F4C75] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <MessageSquareReply className="w-3.5 h-3.5" />
                      {isExpanded ? 'Tutup Form Balasan' : 'Tindak Lanjut & Balas'}
                    </button>
                  )}
                </div>

                {isExpanded && !isCompleted && (
                  <div className="bg-cyan-50/70 border border-cyan-200 rounded-2xl p-3.5 space-y-3">
                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-extrabold text-[#0B2D52]">
                        1. Perbarui Status Penanganan
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {COMPLAINT_STATUSES.filter((st) => st !== 'Diterima').map((st) => {
                          const active = selectedStatus === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() =>
                                setDraftStatusById((prev) => ({ ...prev, [key]: st }))
                              }
                              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                                active
                                  ? st === 'Selesai'
                                    ? 'bg-emerald-700 text-white border-emerald-700'
                                    : 'bg-[#0B2D52] text-white border-[#0B2D52]'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              {st}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-extrabold text-[#0B2D52]">
                        2. Template Balasan Cepat ({roleMeta.shortLabel})
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {templates.map((tpl, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setDraftReplyById((prev) => ({ ...prev, [key]: tpl }))
                            }
                            className="text-left text-[10px] font-semibold px-2.5 py-1.5 rounded-xl bg-white hover:bg-cyan-100/60 border border-cyan-200 text-[#0B2D52] inline-flex items-center gap-1 transition cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3 shrink-0 text-[#0E7490]" />
                            <span className="line-clamp-1">{tpl}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-[11px] font-extrabold text-[#0B2D52]">
                        3. Balasan / Catatan Tindak Lanjut untuk Pelapor
                      </label>
                      <textarea
                        rows={3}
                        value={replyValue}
                        onChange={(e) =>
                          setDraftReplyById((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                        placeholder="Tuliskan langkah tindak lanjut, jadwal mediasi, atau hasil penyelesaian untuk dibaca pelapor…"
                        className="w-full p-3 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#0E7490]"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedId(null)}
                        className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => handleSubmitFollowUp(item, key)}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                      >
                        {isSaving ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>{isSaving ? 'Mengirim…' : 'Simpan Status & Kirim Balasan'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <AdminExportViewPdfModal
        open={exportViewPdfOpen}
        onClose={() => setExportViewPdfOpen(false)}
        complaints={filteredComplaints}
        totalComplaintsCount={complaints.length}
        filters={{
          statusFilter,
          searchQuery,
          searchScope,
          dateFrom,
          dateTo,
          selectedDayKey,
        }}
        school={school}
        preparedBy={user?.full_name || roleMeta.label}
        preparedRole={roleMeta.label}
        onToast={onToast}
      />
    </div>
  );
}

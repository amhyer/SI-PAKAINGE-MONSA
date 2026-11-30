import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  FileText,
  GraduationCap,
  HelpCircle,
  LifeBuoy,
  Mail,
  MapPin,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  MANUAL_VERSION,
  OPERATIONAL_FAQS,
  USER_MANUAL_CATALOG,
  createUserManualPdfBlobUrl,
  downloadUserManualPdf,
} from '../utils/userManualPdf';

function formatFileSizeKb(bytes) {
  if (!bytes || bytes <= 0) return 'PDF A4';
  const kb = Math.max(1, Math.round(bytes / 1024));
  return `${kb} KB`;
}

export default function HelpGuidePage({
  user,
  school,
  resolvedRole = 'orang_tua_siswa',
  onBackToDashboard,
  onOpenChatbot,
  onToast,
}) {
  const isStaff = ['admin_sekolah', 'kepala_sekolah', 'guru'].includes(resolvedRole);
  const [audienceFilter, setAudienceFilter] = useState('all'); // 'all' | 'guru' | 'orang_tua'
  const [expandedManualId, setExpandedManualId] = useState(() => (isStaff ? 'guru' : 'orang_tua'));
  const [openFaqId, setOpenFaqId] = useState(OPERATIONAL_FAQS[0]?.id || '');
  const [downloadingId, setDownloadingId] = useState('');
  const [pdfLinksById, setPdfLinksById] = useState({});

  // Pre-build real downloadable Blob URLs for both PDF manuals so <a href download> works natively
  useEffect(() => {
    let active = true;
    const generatedUrls = [];
    const nextMap = {};

    try {
      for (const manual of USER_MANUAL_CATALOG) {
        const built = createUserManualPdfBlobUrl(manual.id, {
          schoolName: school?.name,
          schoolAddress: school?.address,
        });
        nextMap[manual.id] = {
          url: built.url,
          filename: built.filename,
          sizeBytes: built.sizeBytes,
          pageCount: built.pageCount,
        };
        if (built.url) generatedUrls.push(built.url);
      }
      if (active) {
        setPdfLinksById(nextMap);
      }
    } catch {
      // Fallback: downloadUserManualPdf still generates on demand when clicked
    }

    return () => {
      active = false;
      if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        generatedUrls.forEach((u) => {
          try {
            URL.revokeObjectURL(u);
          } catch {
            // ignore
          }
        });
      }
    };
  }, [school?.name, school?.address]);

  const visibleManuals = useMemo(() => {
    if (audienceFilter === 'all') return USER_MANUAL_CATALOG;
    return USER_MANUAL_CATALOG.filter((m) => m.id === audienceFilter);
  }, [audienceFilter]);

  const visibleFaqs = useMemo(() => {
    if (audienceFilter === 'all') return OPERATIONAL_FAQS;
    return OPERATIONAL_FAQS.filter(
      (faq) => faq.audience === 'all' || faq.audience === audienceFilter
    );
  }, [audienceFilter]);

  function handleDownloadManual(e, manual) {
    const isAndroidBridge =
      typeof window !== 'undefined' &&
      window.MonsaAndroid &&
      typeof window.MonsaAndroid.saveBase64File === 'function';

    const linkInfo = pdfLinksById[manual.id];

    // Inside Android WebView or if Blob URL isn't ready, use explicit jsPDF export bridge
    if (isAndroidBridge || !linkInfo?.url) {
      e.preventDefault();
      setDownloadingId(manual.id);
      try {
        const res = downloadUserManualPdf(manual.id, {
          schoolName: school?.name,
          schoolAddress: school?.address,
        });
        onToast &&
          onToast(`Manual PDF "${res.filename}" (${res.pageCount} halaman) berhasil diunduh.`);
      } catch {
        onToast && onToast('Gagal membuat berkas PDF panduan. Silakan coba lagi.', 'error');
      } finally {
        setDownloadingId('');
      }
      return;
    }

    // Standard browser: allow native <a href={blobUrl} download={filename}> to proceed + notify user
    onToast && onToast(`Mengunduh ${manual.filename}…`);
  }

  return (
    <div className="space-y-4" data-testid="help-guide-page">
      {/* Hero Banner */}
      <div className="bg-gradient-to-br from-[#0B2D52] via-[#0F4C75] to-[#0E7490] rounded-3xl p-5 text-white shadow-lg space-y-3.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          {onBackToDashboard && (
            <button
              type="button"
              onClick={onBackToDashboard}
              data-testid="help-back-to-dashboard-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Kembali ke Dashboard</span>
            </button>
          )}
          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-400 text-[#0B2D52]">
            <BookOpen className="w-3 h-3" /> Pusat Panduan Resmi · {MANUAL_VERSION}
          </span>
        </div>

        <div className="space-y-1">
          <h2 className="text-lg font-extrabold leading-snug">
            Bantuan &amp; Panduan Penggunaan Aplikasi
          </h2>
          <p className="text-xs text-cyan-100 leading-relaxed">
            Unduh buku panduan resmi (PDF A4) bagi <strong>Guru / Tim TPPK / Kepala Sekolah</strong>{' '}
            maupun <strong>Orang Tua &amp; Siswa</strong> untuk meminimalkan kendala operasional
            sehari-hari di {school?.short_name || 'SDN Unggulan Mongisidi 1 Makassar'}.
          </p>
        </div>

        {/* Audience Filter Pills */}
        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
          {[
            { id: 'all', label: 'Semua Panduan' },
            { id: 'guru', label: 'Khusus Guru & Staf' },
            { id: 'orang_tua', label: 'Khusus Orang Tua & Siswa' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAudienceFilter(tab.id)}
              data-testid={`help-filter-${tab.id}`}
              className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold transition cursor-pointer ${
                audienceFilter === tab.id
                  ? 'bg-white text-[#0B2D52] shadow'
                  : 'bg-white/12 text-cyan-100 hover:bg-white/20 border border-white/20'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Downloadable PDF User Manuals Section */}
      <section aria-label="Tautan Unduhan PDF Manual Penggunaan" className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0B2D52] flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-cyan-700" />
            Unduhan Manual Resmi (Format PDF A4)
          </h3>
          <span className="text-[10px] font-bold text-slate-500">Siap Cetak &amp; Offline</span>
        </div>

        <div className="grid grid-cols-1 gap-3.5">
          {visibleManuals.map((manual) => {
            const isGuruManual = manual.id === 'guru';
            const Icon = isGuruManual ? GraduationCap : Users;
            const linkInfo = pdfLinksById[manual.id];
            const isExpanded = expandedManualId === manual.id;
            const isRecommended =
              (isStaff && isGuruManual) || (!isStaff && !isGuruManual && Boolean(user));

            return (
              <article
                key={manual.id}
                data-testid={`manual-card-${manual.id}`}
                className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden"
              >
                <div className="p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${
                        isGuruManual
                          ? 'bg-[#0B2D52] text-amber-300'
                          : 'bg-cyan-700 text-white'
                      }`}
                    >
                      <Icon className="w-6 h-6" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                            isGuruManual
                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                              : 'bg-cyan-50 text-cyan-900 border-cyan-200'
                          }`}
                        >
                          {manual.badge}
                        </span>
                        {isRecommended && (
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" /> Disarankan untuk Akun Anda
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-extrabold text-[#0B2D52] leading-snug">
                        {manual.title}
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{manual.subtitle}</p>
                    </div>
                  </div>

                  {/* Key Topics */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-slate-50 rounded-2xl p-3 border border-slate-100">
                    {manual.highlights.map((topic) => (
                      <div
                        key={topic}
                        className="flex items-start gap-1.5 text-[11px] text-slate-700 leading-snug"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{topic}</span>
                      </div>
                    ))}
                  </div>

                  {/* Metadata & Direct PDF Download Link */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 font-semibold flex-wrap">
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700">
                        PDF A4 · {linkInfo?.pageCount || manual.estimatedPages} Halaman
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700">
                        {formatFileSizeKb(linkInfo?.sizeBytes)}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {manual.documentCode}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                      <a
                        href={linkInfo?.url || `#unduh-manual-${manual.id}`}
                        download={manual.filename}
                        onClick={(e) => handleDownloadManual(e, manual)}
                        data-testid={`download-manual-pdf-${manual.id}`}
                        className={`flex-1 sm:flex-initial min-h-[44px] px-4 py-2.5 rounded-2xl text-xs font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer ${
                          isGuruManual
                            ? 'bg-[#0B2D52] hover:bg-[#0F4C75] text-white'
                            : 'bg-cyan-700 hover:bg-cyan-800 text-white'
                        }`}
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>
                          {downloadingId === manual.id
                            ? 'Menyiapkan PDF…'
                            : `Unduh PDF Manual ${isGuruManual ? 'Guru' : 'Orang Tua'}`}
                        </span>
                      </a>

                      <button
                        type="button"
                        onClick={() => setExpandedManualId(isExpanded ? '' : manual.id)}
                        data-testid={`preview-manual-steps-${manual.id}`}
                        className="min-h-[44px] px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <span>{isExpanded ? 'Tutup Ringkasan' : 'Lihat Langkah'}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Expandable Quick-Start Steps Preview */}
                {isExpanded && (
                  <div
                    data-testid={`manual-chapters-${manual.id}`}
                    className="border-t border-slate-100 bg-slate-50/70 px-4 sm:px-5 py-4 space-y-3"
                  >
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B2D52]">
                      Ringkasan Daftar Isi &amp; Langkah Cepat ({manual.chapters.length} Bab)
                    </p>
                    <div className="space-y-2.5">
                      {manual.chapters.map((chapter) => (
                        <div
                          key={chapter.number}
                          className="bg-white rounded-2xl p-3.5 border border-slate-200/80 space-y-2"
                        >
                          <div>
                            <p className="text-xs font-extrabold text-[#0B2D52]">
                              Bab {chapter.number}. {chapter.title}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">{chapter.summary}</p>
                          </div>
                          <ol className="space-y-1.5 list-decimal list-inside text-[11px] text-slate-700 leading-relaxed">
                            {chapter.steps.map((step, sIdx) => (
                              <li key={sIdx}>{step}</li>
                            ))}
                          </ol>
                          {chapter.tip && (
                            <p className="text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                              Tips: {chapter.tip}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Operational FAQ Accordion */}
      <section
        aria-label="Pertanyaan Umum & Solusi Kendala Operasional"
        className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3"
      >
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-2xl bg-cyan-50 text-[#0B2D52] flex items-center justify-center shrink-0">
            <HelpCircle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-[#0B2D52]">
              Solusi Cepat Kendala Operasional (FAQ)
            </h3>
            <p className="text-[11px] text-slate-500">
              Jawaban ringkas untuk kendala yang paling sering ditemui guru dan orang tua
            </p>
          </div>
        </div>

        <div className="space-y-2">
          {visibleFaqs.map((faq) => {
            const open = openFaqId === faq.id;
            return (
              <div
                key={faq.id}
                className="rounded-2xl border border-slate-200 overflow-hidden bg-slate-50/50"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqId(open ? '' : faq.id)}
                  className="w-full min-h-[48px] px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-100/70 transition cursor-pointer"
                  aria-expanded={open}
                >
                  <span className="text-xs font-bold text-slate-800 leading-snug">
                    {faq.question}
                  </span>
                  {open ? (
                    <ChevronUp className="w-4 h-4 text-[#0B2D52] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
                {open && (
                  <div className="px-3.5 pb-3.5 pt-1 text-xs text-slate-600 leading-relaxed border-t border-slate-200/70 bg-white">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Official School Helpdesk Contact Card */}
      <section
        aria-label="Kontak Helpdesk Resmi Sekolah"
        className="bg-gradient-to-br from-slate-900 to-[#0B2D52] text-white rounded-3xl p-5 shadow-md space-y-3"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <LifeBuoy className="w-5 h-5 text-cyan-200" />
          </div>
          <div className="space-y-0.5">
            <h3 className="text-sm font-extrabold">Butuh Bantuan Teknis Lebih Lanjut?</h3>
            <p className="text-xs text-cyan-100 leading-relaxed">
              Hubungi Tim Pengelola SI-PAKAINGE MONSA {school?.short_name || 'SDN Unggulan Mongisidi 1'}{' '}
              jika masih mengalami kendala akses atau operasional.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-cyan-50">
          <div className="bg-white/10 rounded-2xl p-3 flex items-start gap-2">
            <Clock className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-white">Jam Layanan Sekolah</p>
              <p className="text-[11px] text-cyan-100">Senin – Sabtu, 07.30 – 14.00 WITA</p>
            </div>
          </div>
          <div className="bg-white/10 rounded-2xl p-3 flex items-start gap-2">
            <Mail className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-white">Email Helpdesk Resmi</p>
              <p className="text-[11px] text-cyan-100 break-all">sdnungmongisidi1@gmail.com</p>
            </div>
          </div>
          <div className="bg-white/10 rounded-2xl p-3 flex items-start gap-2 sm:col-span-2">
            <MapPin className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-white">Loket Pengaduan Langsung &amp; Ramah Rentan</p>
              <p className="text-[11px] text-cyan-100">
                {school?.address ||
                  'Jl. R.W. Monginsidi No. 13, Maricaya Baru, Kec. Makassar, Kota Makassar 90142'}
              </p>
            </div>
          </div>
        </div>

        {onOpenChatbot && (
          <button
            type="button"
            onClick={onOpenChatbot}
            data-testid="help-open-chatbot-btn"
            className="w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-amber-400 hover:bg-amber-300 text-[#0B2D52] font-extrabold text-xs inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Bot className="w-4 h-4" />
            <span>Tanya Asisten Virtual SI-PAKAINGE MONSA</span>
          </button>
        )}
      </section>
    </div>
  );
}

import { jsPDF } from 'jspdf';
import { getDisplayStatusLabel, mapStatusToFilterGroup } from './dailyStats';
import { summarizeComplaintStatuses } from './complaintStatusSummaryPdf';

const MONTH_NAMES_ID = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const STATUS_FILTER_LABELS = {
  semua: 'Semua Status',
  terkirim: 'Terkirim / Menunggu Verifikasi',
  diproses: 'Sedang Diproses',
  selesai: 'Selesai / Arsip Tuntas',
  darurat: 'Darurat Anak / TPPK',
  rentan: 'Prioritas Kelompok Rentan / Inklusi',
};

const SEARCH_SCOPE_LABELS = {
  all: 'Semua Bidang',
  date: 'Tanggal',
  reporter: 'Pelapor / Siswa',
  keyword: 'Kata Kunci / Lokasi',
};

function safeText(value, fallback = '-') {
  const cleaned = String(value ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

function formatDateId(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  return `${d.getDate()} ${MONTH_NAMES_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function formatDateTimeId(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatDateId(d)}, ${hh}:${mm} WITA`;
}

function formatShortDate(dateInput) {
  if (!dateInput) return '-';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function getStatusBadgeColors(status) {
  const group = mapStatusToFilterGroup(status);
  if (group === 'selesai') {
    return { bg: [220, 252, 231], border: [16, 185, 129], text: [6, 95, 70] };
  }
  if (group === 'diproses') {
    return { bg: [207, 250, 254], border: [14, 116, 144], text: [21, 94, 117] };
  }
  return { bg: [254, 243, 199], border: [245, 158, 11], text: [146, 64, 14] };
}

/**
 * Builds a structured human-readable summary of the active dashboard filters
 * so exported PDFs accurately document which view was captured.
 */
export function buildCurrentViewFilterSummary({
  statusFilter = 'semua',
  searchQuery = '',
  searchScope = 'all',
  dateFrom = '',
  dateTo = '',
  selectedDayKey = '',
  totalAll = 0,
  totalVisible = 0,
} = {}) {
  const normalizedStatusKey = String(statusFilter || 'semua').trim().toLowerCase();
  const statusLabel =
    STATUS_FILTER_LABELS[normalizedStatusKey] || safeText(statusFilter, 'Semua Status');

  const trimmedQuery = safeText(searchQuery, '');
  const scopeLabel = SEARCH_SCOPE_LABELS[searchScope] || 'Semua Bidang';
  const searchLabel = trimmedQuery ? `"${trimmedQuery}" (${scopeLabel})` : 'Tidak ada pencarian';

  let dateLabel = 'Semua Tanggal';
  if (selectedDayKey) {
    dateLabel = `Tanggal ${selectedDayKey}`;
  } else if (dateFrom && dateTo) {
    dateLabel = `${dateFrom} s.d. ${dateTo}`;
  } else if (dateFrom) {
    dateLabel = `Mulai ${dateFrom}`;
  } else if (dateTo) {
    dateLabel = `Sampai ${dateTo}`;
  }

  const parts = [`Status: ${statusLabel}`];
  if (trimmedQuery) parts.push(`Cari: ${searchLabel}`);
  if (dateLabel !== 'Semua Tanggal') parts.push(`Periode: ${dateLabel}`);

  return {
    statusLabel,
    searchLabel,
    dateLabel,
    hasActiveFilters:
      normalizedStatusKey !== 'semua' &&
      normalizedStatusKey !== 'semua status' &&
      Boolean(normalizedStatusKey) ||
      Boolean(trimmedQuery) ||
      dateLabel !== 'Semua Tanggal',
    summaryLine: parts.join('  |  '),
    coverageLabel:
      totalAll > 0 && totalVisible !== totalAll
        ? `${totalVisible} dari ${totalAll} pengaduan`
        : `${totalVisible} pengaduan`,
  };
}

export function buildAdminViewPdfFilename(documentTitle = 'Tampilan_Pengaduan', nowInput = new Date()) {
  const d = nowInput instanceof Date ? nowInput : new Date(nowInput);
  const ymd = Number.isNaN(d.getTime())
    ? 'terbaru'
    : `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const slug =
    String(documentTitle || 'Tampilan_Pengaduan')
      .replace(/[^0-9A-Za-z]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32) || 'Tampilan_Pengaduan';
  return `Arsip_Rapat_${slug}_SDN_Mongisidi1_${ymd}.pdf`;
}

/**
 * Generates a richly formatted A4 (landscape or portrait) PDF of the
 * administrator's current filtered complaint view for local records & meetings.
 */
export function generateAdminComplaintsViewPdf({
  complaints = [],
  totalComplaintsCount = null,
  school = null,
  filters = {},
  options = {},
  preparedBy = 'Admin Sekolah',
  preparedRole = 'Administrator SI-PAKAINGE MONSA',
  nowInput = new Date(),
} = {}) {
  const list = Array.isArray(complaints) ? complaints : [];
  const totalAll =
    typeof totalComplaintsCount === 'number' && totalComplaintsCount >= list.length
      ? totalComplaintsCount
      : list.length;

  const orientation = options.orientation === 'portrait' ? 'portrait' : 'landscape';
  const documentTitle = safeText(
    options.documentTitle,
    'Rekap Tampilan Pengaduan Sekolah — Bahan Rapat & Arsip Lokal'
  );
  const meetingAgenda = safeText(options.meetingAgenda, '');
  const includeDescription = options.includeDescription !== false;
  const includeStaffNotes = options.includeStaffNotes !== false;
  const includeMeetingNotes = options.includeMeetingNotes !== false;
  const maskReporters = Boolean(options.maskReporters);

  const now = nowInput instanceof Date ? nowInput : new Date(nowInput);
  const summary = summarizeComplaintStatuses(list);
  const filterMeta = buildCurrentViewFilterSummary({
    ...filters,
    totalAll,
    totalVisible: list.length,
  });
  const filename = buildAdminViewPdfFilename(options.documentTitle || 'Tampilan_Pengaduan', now);

  const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2; // 269mm landscape | 182mm portrait
  const bottomLimit = pageHeight - 17;
  let y = 11;

  const schoolName = safeText(
    school?.name,
    'UPTD SPF SD NEGERI UNGGULAN MONGISIDI 1'
  ).toUpperCase();
  const schoolNpsn = safeText(school?.npsn, '40313912');
  const schoolAddress = safeText(
    school?.address,
    'Jl. R.W. Monginsidi No. 13, Maricaya Baru, Kec. Makassar, Kota Makassar 90142'
  );
  const principalName = safeText(school?.principal_name, 'Andi Windayani, S.Pd., M.Pd.');

  const drawVerticalDividers = (colOffsets, rowTop, rowHeight, color = [203, 213, 225]) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(0.2);
    for (let i = 1; i < colOffsets.length; i += 1) {
      const xPos = marginX + colOffsets[i];
      doc.line(xPos, rowTop, xPos, rowTop + rowHeight);
    }
  };

  const ensureSpace = (neededMm, onNewPage) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 14;
      if (typeof onNewPage === 'function') onNewPage();
    }
  };

  const drawSectionHeading = (indexNum, title) => {
    doc.setFillColor(11, 45, 82);
    doc.roundedRect(marginX, y - 3.6, 5.2, 5.2, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text(String(indexNum), marginX + 2.6, y, { align: 'center' });

    doc.setFontSize(9.5);
    doc.setTextColor(11, 45, 82);
    doc.text(title, marginX + 7.5, y);

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, y + 2, pageWidth - marginX, y + 2);
    y += 5.4;
  };

  // --- KOP SURAT RESMI SEKOLAH ---
  doc.setFillColor(11, 45, 82);
  doc.rect(marginX, y, contentWidth, 2.2, 'F');
  doc.setFillColor(14, 116, 144);
  doc.rect(marginX, y + 2.5, contentWidth, 0.8, 'F');
  y += 7;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('PEMERINTAH KOTA MAKASSAR · DINAS PENDIDIKAN', pageWidth / 2, y, { align: 'center' });
  y += 4.6;

  doc.setFontSize(12);
  doc.setTextColor(11, 45, 82);
  doc.text(schoolName, pageWidth / 2, y, { align: 'center' });
  y += 4.2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(`NPSN: ${schoolNpsn} · ${schoolAddress}`, pageWidth / 2, y, { align: 'center' });
  y += 3.5;

  doc.setDrawColor(11, 45, 82);
  doc.setLineWidth(0.6);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setLineWidth(0.2);
  doc.line(marginX, y + 1, pageWidth - marginX, y + 1);
  y += 6;

  // --- JUDUL DOKUMEN & KONTEKS TAMPILAN AKTIF ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(11, 45, 82);
  const titleLines = doc.splitTextToSize(documentTitle.toUpperCase(), contentWidth);
  doc.text(titleLines, pageWidth / 2, y, { align: 'center' });
  y += titleLines.length * 4.5 + 1.5;

  // Context Metadata Card
  const metaRows = [
    `Tampilan Aktif: ${filterMeta.coverageLabel}  |  Filter Status: ${filterMeta.statusLabel}  |  Periode: ${filterMeta.dateLabel}`,
    `Pencarian: ${filterMeta.searchLabel}  |  Privasi Pelapor: ${maskReporters ? 'Disamarkan (Mode Rapat UU PDP)' : 'Sesuai Data Sistem (UU PDP)'}`,
    `Dicetak oleh: ${safeText(preparedBy)} (${safeText(preparedRole)})  |  Waktu Ekspor: ${formatDateTimeId(now)}`,
  ];
  if (meetingAgenda) {
    metaRows.push(`Agenda / Catatan Rapat: ${meetingAgenda}`);
  }

  const wrappedMetaLines = metaRows.flatMap((line) => doc.splitTextToSize(line, contentWidth - 8));
  const metaBoxH = Math.max(15, wrappedMetaLines.length * 3.7 + 4.5);

  doc.setFillColor(240, 249, 255);
  doc.setDrawColor(186, 230, 253);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, y, contentWidth, metaBoxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(15, 23, 42);
  let metaY = y + 4.8;
  for (const line of wrappedMetaLines) {
    doc.text(line, marginX + 4, metaY);
    metaY += 3.7;
  }
  y += metaBoxH + 5;

  // --- BAGIAN 1: RINGKASAN KPI TAMPILAN AKTIF ---
  drawSectionHeading(1, 'Ringkasan Statistik Tampilan Aktif');

  const kpiCards = [
    {
      label: 'Total Tampilan',
      value: String(summary.total),
      sub: `dari ${totalAll} arsip`,
      bg: [241, 245, 249],
      border: [203, 213, 225],
      accent: [11, 45, 82],
    },
    {
      label: 'Diterima / Baru',
      value: String(summary.terkirim),
      sub: 'Menunggu verifikasi',
      bg: [254, 243, 199],
      border: [252, 211, 77],
      accent: [146, 64, 14],
    },
    {
      label: 'Sedang Diproses',
      value: String(summary.diproses),
      sub: 'Piket / TPPK / Kepsek',
      bg: [207, 250, 254],
      border: [103, 232, 249],
      accent: [14, 116, 144],
    },
    {
      label: 'Selesai Tuntas',
      value: `${summary.selesai} (${summary.completionRate}%)`,
      sub: 'Rasio penyelesaian',
      bg: [220, 252, 231],
      border: [110, 231, 183],
      accent: [6, 95, 70],
    },
    {
      label: 'Darurat / Inklusi',
      value: `${summary.darurat} / ${summary.rentan}`,
      sub: 'TPPK · Prioritas Rentan',
      bg: [255, 241, 242],
      border: [253, 164, 175],
      accent: [159, 18, 57],
    },
  ];

  const cardGap = 2.6;
  const cardW = (contentWidth - cardGap * (kpiCards.length - 1)) / kpiCards.length;
  const cardH = 16.5;

  kpiCards.forEach((card, idx) => {
    const cx = marginX + idx * (cardW + cardGap);
    doc.setFillColor(...card.bg);
    doc.setDrawColor(...card.border);
    doc.setLineWidth(0.28);
    doc.roundedRect(cx, y, cardW, cardH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text(card.label, cx + 3, y + 4.4);

    doc.setFontSize(11.5);
    doc.setTextColor(...card.accent);
    doc.text(card.value, cx + 3, y + 10.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.3);
    doc.setTextColor(100, 116, 139);
    doc.text(card.sub, cx + 3, y + 14.4);
  });

  y += cardH + 6.5;

  // --- BAGIAN 2: DAFTAR RINCIAN PENGADUAN (TAMPILAN AKTIF) ---
  ensureSpace(24);
  drawSectionHeading(2, `Daftar Pengaduan pada Tampilan Aktif (${list.length} Baris)`);

  // Responsive column layout based on orientation
  // Landscape total = 269mm: No(9) | Tiket & Tgl(35) | Pelapor & Lokasi/QR(49) | Kategori & Uraian(86) | Status(26) | Tindak Lanjut(64)
  // Portrait total = 182mm: No(8) | Tiket & Tgl(27) | Pelapor & Lokasi(34) | Kategori & Uraian(52) | Status(23) | Tindak Lanjut(38)
  const colWidths =
    orientation === 'landscape'
      ? [9, 35, 49, 86, 26, 64]
      : [8, 27, 34, 52, 23, 38];

  const colOffsets = [];
  let acc = 0;
  for (const w of colWidths) {
    colOffsets.push(acc);
    acc += w;
  }

  const tableHeaderH = 7.4;

  const drawTableHeader = () => {
    doc.setFillColor(11, 45, 82);
    doc.rect(marginX, y, contentWidth, tableHeaderH, 'F');
    drawVerticalDividers(colOffsets, y, tableHeaderH, [30, 64, 104]);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(orientation === 'landscape' ? 7.3 : 6.7);

    doc.text('No', marginX + colOffsets[0] + colWidths[0] / 2, y + 4.8, { align: 'center' });
    doc.text('Tiket & Tanggal', marginX + colOffsets[1] + 2, y + 4.8);
    doc.text('Pelapor & Lokasi / QR', marginX + colOffsets[2] + 2, y + 4.8);
    doc.text(
      includeDescription ? 'Kategori & Uraian Pengaduan' : 'Kategori Pengaduan',
      marginX + colOffsets[3] + 2,
      y + 4.8
    );
    doc.text('Status', marginX + colOffsets[4] + colWidths[4] / 2, y + 4.8, { align: 'center' });
    doc.text(
      includeStaffNotes ? 'Tindak Lanjut / Tanggapan' : 'Unit Tujuan',
      marginX + colOffsets[5] + 2,
      y + 4.8
    );
    y += tableHeaderH;
  };

  drawTableHeader();

  if (list.length === 0) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.rect(marginX, y, contentWidth, 9.5, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Tidak ada data pengaduan yang sesuai dengan filter tampilan aktif saat berkas ini diekspor.',
      marginX + contentWidth / 2,
      y + 6,
      { align: 'center' }
    );
    y += 11.5;
  } else {
    const bodyFontSize = orientation === 'landscape' ? 7 : 6.4;
    const lineHeight = orientation === 'landscape' ? 3.5 : 3.2;

    list.forEach((item, idx) => {
      const ticket = safeText(item.ticket_code || item.ticketCode, `ADU-${idx + 1}`);
      const createdDate = formatShortDate(item.created_at || item.createdAt);
      const urgency = safeText(item.urgency, 'Biasa');
      const isPriority = Boolean(
        item.priority_rentan ||
          item.needs_priority_assistance ||
          (item.vulnerable_group && item.vulnerable_group !== 'Umum (Bukan Kelompok Rentan)')
      );
      const ticketMetaParts = [createdDate, urgency];
      if (isPriority) ticketMetaParts.push('Prioritas');

      const rawReporter =
        item.is_anonymous || item.anonymous_report
          ? 'Pelapor Anonim (UU PDP)'
          : safeText(item.reporter_display_name || item.reporter_name || item.reporterName, 'Warga Sekolah');
      const reporterLabel = maskReporters ? 'Disamarkan (Mode Rapat)' : rawReporter;
      const studentInfo = maskReporters ? '' : safeText(item.student_info || item.studentInfo, '');
      const locDetail = safeText(item.location_detail || item.locationDetail, '-');
      const facCode = safeText(item.facility_code || item.facilityCode, '');
      const reporterBlock = [
        reporterLabel,
        studentInfo ? `Siswa: ${studentInfo}` : '',
        `Lokasi: ${locDetail}`,
        facCode && !locDetail.includes(facCode) ? `QR: ${facCode}` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      const category = safeText(item.category, 'Pengaduan Sekolah');
      const desc = safeText(item.description, '');
      const descLimit = orientation === 'landscape' ? 240 : 140;
      const truncatedDesc = desc.length > descLimit ? `${desc.slice(0, descLimit - 1)}…` : desc;
      const catDescBlock =
        includeDescription && truncatedDesc ? `${category}\n${truncatedDesc}` : category;

      const routedTo = safeText(item.routed_to || item.routedTo, 'Tim Pengaduan Sekolah');
      const staffReply = safeText(
        item.staff_response || item.staff_note || item.staffResponse,
        ''
      );
      const responder = safeText(item.responded_by_name || item.respondedByName, '');
      const followBlock = includeStaffNotes
        ? staffReply
          ? `${staffReply}${responder ? ` (${responder})` : ''}`
          : `Unit: ${routedTo} · Belum ada tanggapan tertulis.`
        : `Unit: ${routedTo}`;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(bodyFontSize);

      const ticketLines = [
        ...doc.splitTextToSize(ticket, colWidths[1] - 3.5).slice(0, 2),
        ...doc.splitTextToSize(ticketMetaParts.join(' · '), colWidths[1] - 3.5).slice(0, 2),
      ];
      const reporterLines = doc.splitTextToSize(reporterBlock, colWidths[2] - 3.5).slice(0, 5);
      const catLines = doc.splitTextToSize(catDescBlock, colWidths[3] - 3.5).slice(0, 6);
      const followLines = doc.splitTextToSize(followBlock, colWidths[5] - 3.5).slice(0, 5);

      const maxLines = Math.max(
        2,
        ticketLines.length,
        reporterLines.length,
        catLines.length,
        followLines.length
      );
      const rowH = Math.max(9.5, maxLines * lineHeight + 3.4);

      ensureSpace(rowH, drawTableHeader);

      doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.rect(marginX, y, contentWidth, rowH, 'FD');
      drawVerticalDividers(colOffsets, y, rowH);

      // No
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(bodyFontSize);
      doc.setTextColor(71, 85, 105);
      doc.text(String(idx + 1), marginX + colOffsets[0] + colWidths[0] / 2, y + 4.6, {
        align: 'center',
      });

      // Ticket & Date
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(11, 45, 82);
      doc.text(ticketLines[0] || ticket, marginX + colOffsets[1] + 1.8, y + 4.4);
      if (ticketLines.length > 1) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(bodyFontSize - 0.5);
        doc.setTextColor(100, 116, 139);
        doc.text(ticketLines.slice(1), marginX + colOffsets[1] + 1.8, y + 4.4 + lineHeight);
      }

      // Reporter & Location
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(bodyFontSize - 0.2);
      doc.setTextColor(30, 41, 59);
      doc.text(reporterLines, marginX + colOffsets[2] + 1.8, y + 4.4);

      // Category & Description
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(bodyFontSize);
      doc.setTextColor(11, 45, 82);
      const firstCatLine = catLines[0] || category;
      doc.text(firstCatLine, marginX + colOffsets[3] + 1.8, y + 4.4);
      if (catLines.length > 1) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(bodyFontSize - 0.2);
        doc.setTextColor(51, 65, 85);
        doc.text(catLines.slice(1), marginX + colOffsets[3] + 1.8, y + 4.4 + lineHeight);
      }

      // Status Pill
      const statusLabel = getDisplayStatusLabel(item.status);
      const badge = getStatusBadgeColors(item.status);
      const pillW = Math.min(colWidths[4] - 3, 21.5);
      const pillH = 4.8;
      const pillX = marginX + colOffsets[4] + (colWidths[4] - pillW) / 2;
      const pillY = y + (rowH - pillH) / 2;
      doc.setFillColor(...badge.bg);
      doc.setDrawColor(...badge.border);
      doc.setLineWidth(0.25);
      doc.roundedRect(pillX, pillY, pillW, pillH, 1.8, 1.8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.3);
      doc.setTextColor(...badge.text);
      doc.text(statusLabel, pillX + pillW / 2, pillY + 3.2, { align: 'center' });

      // Follow-up Notes
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(bodyFontSize - 0.2);
      doc.setTextColor(51, 65, 85);
      doc.text(followLines, marginX + colOffsets[5] + 1.8, y + 4.4);

      y += rowH;
    });
  }

  // --- BAGIAN 3: CATATAN & KEPUTUSAN RAPAT (OPSIONAL) ---
  if (includeMeetingNotes) {
    y += 6;
    ensureSpace(32);
    drawSectionHeading(3, 'Catatan Rapat & Keputusan Tindak Lanjut Sekolah');

    const notesBoxH = 24;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, y, contentWidth, notesBoxH, 2, 2, 'FD');

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    for (let r = 1; r <= 3; r += 1) {
      const lineY = y + r * 6;
      doc.line(marginX + 4, lineY, pageWidth - marginX - 4, lineY);
    }
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(6.8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      'Ruang catatan hasil rapat koordinasi / disposisi Kepala Sekolah & Tim TPPK:',
      marginX + 4,
      y + 4.5
    );
    y += notesBoxH + 4;
  }

  // --- BLOK PENGESAHAN RAPAT & ARSIP LOKAL ---
  y += 5;
  ensureSpace(30);
  const leftSigX = marginX + 4;
  const rightSigX = pageWidth - marginX - 72;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(30, 41, 59);
  doc.text('Disiapkan / Notulen Rapat,', leftSigX, y + 3);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 45, 82);
  doc.text(safeText(preparedRole), leftSigX, y + 7);
  doc.text(safeText(preparedBy), leftSigX, y + 21.5);
  doc.setDrawColor(11, 45, 82);
  doc.setLineWidth(0.25);
  doc.line(leftSigX, y + 22.4, leftSigX + 64, y + 22.4);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(30, 41, 59);
  doc.text(`Makassar, ${formatDateId(now)}`, rightSigX, y + 3);
  doc.text('Mengetahui, Kepala Sekolah', rightSigX, y + 7);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 45, 82);
  doc.text(principalName, rightSigX, y + 21.5);
  doc.line(rightSigX, y + 22.4, rightSigX + 68, y + 22.4);

  // --- FOOTER SETIAP HALAMAN ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 11.5, pageWidth - marginX, pageHeight - 11.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `SI-PAKAINGE MONSA · Arsip & Bahan Rapat (${filterMeta.coverageLabel}) · ${formatDateId(now)}`,
      marginX,
      pageHeight - 7.4
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(11, 45, 82);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 7.4, {
      align: 'right',
    });
  }

  return { doc, summary, filterMeta, filename, orientation };
}

export function downloadAdminComplaintsViewPdf(params = {}) {
  const { doc, summary, filterMeta, filename, orientation } = generateAdminComplaintsViewPdf(params);

  if (
    typeof window !== 'undefined' &&
    window.MonsaAndroid &&
    typeof window.MonsaAndroid.saveBase64File === 'function'
  ) {
    const dataUri = doc.output('datauristring');
    const commaIdx = dataUri.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
    window.MonsaAndroid.saveBase64File(filename, 'application/pdf', base64);
    return { filename, mode: 'android_bridge', summary, filterMeta, orientation };
  }

  doc.save(filename);
  return { filename, mode: 'browser_download', summary, filterMeta, orientation };
}

export function printAdminComplaintsViewPdf(params = {}) {
  const { doc, summary, filterMeta, filename, orientation } = generateAdminComplaintsViewPdf(params);

  if (
    typeof window !== 'undefined' &&
    window.MonsaAndroid &&
    typeof window.MonsaAndroid.saveBase64File === 'function'
  ) {
    const dataUri = doc.output('datauristring');
    const commaIdx = dataUri.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
    window.MonsaAndroid.saveBase64File(filename, 'application/pdf', base64);
    return { filename, mode: 'android_bridge', summary, filterMeta, orientation };
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      doc.autoPrint();
      const blob = doc.output('blob');
      const blobUrl = URL.createObjectURL(blob);

      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.setAttribute('aria-hidden', 'true');
      iframe.src = blobUrl;

      iframe.onload = () => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.open(blobUrl, '_blank', 'noopener,noreferrer');
        }
        setTimeout(() => {
          iframe.remove();
          URL.revokeObjectURL(blobUrl);
        }, 60000);
      };

      document.body.appendChild(iframe);
      return { filename, mode: 'browser_print', summary, filterMeta, orientation };
    } catch {
      // Fallback to direct download
    }
  }

  doc.save(filename);
  return { filename, mode: 'browser_download_fallback', summary, filterMeta, orientation };
}

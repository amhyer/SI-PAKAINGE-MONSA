import { jsPDF } from 'jspdf';
import { mapStatusToFilterGroup } from './dailyStats';

export const MONTH_NAMES_ID = [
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

const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export function toMonthKey(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getPreviousMonthKey(monthKey) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
  if (!match) return '';
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const prev = new Date(year, monthIndex - 1, 1);
  return toMonthKey(prev);
}

export function formatMonthLabel(monthKey) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
  if (!match) return monthKey || '-';
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const monthName = MONTH_NAMES_ID[monthIdx] || match[2];
  return `${monthName} ${year}`;
}

export function buildDefaultDocumentNumber(monthKey) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
  if (!match) return '421.2 / MONSA / LAP-BLN';
  const year = match[1];
  const roman = ROMAN_MONTHS[Number(match[2]) - 1] || match[2];
  return `421.2 / MONSA / ${roman} / ${year}`;
}

export function getAvailableMonthOptions(complaints = [], nowInput = new Date(), minMonths = 6) {
  const now = nowInput instanceof Date ? new Date(nowInput.getTime()) : new Date(nowInput);
  const monthSet = new Set();

  for (let offset = 0; offset < minMonths; offset += 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    monthSet.add(toMonthKey(d));
  }

  for (const item of complaints) {
    const key = toMonthKey(item.created_at);
    if (key) monthSet.add(key);
  }

  return Array.from(monthSet)
    .sort((a, b) => b.localeCompare(a))
    .map((key) => ({
      monthKey: key,
      label: formatMonthLabel(key),
    }));
}

export function computeMonthlySchoolReport(complaints = [], monthKeyInput, nowInput = new Date()) {
  const now = nowInput instanceof Date ? new Date(nowInput.getTime()) : new Date(nowInput);
  const monthKey = monthKeyInput || toMonthKey(now);
  const previousMonthKey = getPreviousMonthKey(monthKey);

  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  const year = match ? Number(match[1]) : now.getFullYear();
  const monthIndex = match ? Number(match[2]) - 1 : now.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const monthlyComplaints = [];
  let previousMonthTotal = 0;

  for (const item of complaints) {
    const itemMonth = toMonthKey(item.created_at);
    if (itemMonth === monthKey) {
      monthlyComplaints.push(item);
    } else if (itemMonth === previousMonthKey) {
      previousMonthTotal += 1;
    }
  }

  monthlyComplaints.sort((a, b) => {
    const da = new Date(a.created_at || 0).getTime();
    const db = new Date(b.created_at || 0).getTime();
    return db - da;
  });

  let terkirim = 0;
  let diproses = 0;
  let selesai = 0;
  let darurat = 0;
  let rentan = 0;
  let anonymous = 0;
  let respondedCount = 0;

  const categoryCounts = new Map();
  const weeklyBuckets = [
    { label: 'Minggu 1 (Tgl 1–7)', weekName: 'Minggu ke-1', range: 'Tanggal 1 – 7', startDay: 1, endDay: 7, total: 0, selesai: 0 },
    { label: 'Minggu 2 (Tgl 8–14)', weekName: 'Minggu ke-2', range: 'Tanggal 8 – 14', startDay: 8, endDay: 14, total: 0, selesai: 0 },
    { label: 'Minggu 3 (Tgl 15–21)', weekName: 'Minggu ke-3', range: 'Tanggal 15 – 21', startDay: 15, endDay: 21, total: 0, selesai: 0 },
    { label: 'Minggu 4 (Tgl 22–28)', weekName: 'Minggu ke-4', range: 'Tanggal 22 – 28', startDay: 22, endDay: 28, total: 0, selesai: 0 },
  ];
  if (daysInMonth > 28) {
    weeklyBuckets.push({
      label: `Minggu 5 (Tgl 29–${daysInMonth})`,
      weekName: 'Minggu ke-5',
      range: `Tanggal 29 – ${daysInMonth}`,
      startDay: 29,
      endDay: daysInMonth,
      total: 0,
      selesai: 0,
    });
  }

  for (const item of monthlyComplaints) {
    const group = mapStatusToFilterGroup(item.status);
    if (group === 'terkirim') terkirim += 1;
    else if (group === 'diproses') diproses += 1;
    else selesai += 1;

    if (item.urgency === 'Darurat Anak') darurat += 1;
    if (item.priority_rentan) rentan += 1;
    if (item.anonymous_report) anonymous += 1;
    if (String(item.staff_response || '').trim().length > 0) respondedCount += 1;

    const cat = String(item.category || 'Lainnya').trim() || 'Lainnya';
    categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);

    const d = new Date(item.created_at);
    if (!Number.isNaN(d.getTime())) {
      const dayOfMonth = d.getDate();
      const bucketIndex = Math.min(weeklyBuckets.length - 1, Math.floor((dayOfMonth - 1) / 7));
      weeklyBuckets[bucketIndex].total += 1;
      if (group === 'selesai') {
        weeklyBuckets[bucketIndex].selesai += 1;
      }
    }
  }

  const total = monthlyComplaints.length;
  const completionRate = total > 0 ? Math.round((selesai / total) * 100) : 0;
  const responseRate = total > 0 ? Math.round((respondedCount / total) * 100) : 0;

  const categoryBreakdown = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({
      category,
      count,
      percentage: total > 0 ? Math.round((count / total) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const weeklyWithRate = weeklyBuckets.map((wk) => ({
    ...wk,
    completionRate: wk.total > 0 ? Math.round((wk.selesai / wk.total) * 100) : 0,
  }));

  return {
    monthKey,
    monthLabel: formatMonthLabel(monthKey),
    previousMonthKey,
    previousMonthLabel: formatMonthLabel(previousMonthKey),
    documentNumber: buildDefaultDocumentNumber(monthKey),
    total,
    terkirim,
    diproses,
    selesai,
    completionRate,
    darurat,
    rentan,
    anonymous,
    respondedCount,
    responseRate,
    previousMonthTotal,
    deltaFromPreviousMonth: total - previousMonthTotal,
    categoryBreakdown,
    weeklyBreakdown: weeklyWithRate,
    complaints: monthlyComplaints,
  };
}

export function buildMonthlyPdfFileName(monthKey) {
  const safeKey = String(monthKey || 'bulanan').replace(/[^0-9A-Za-z_-]/g, '_');
  return `Laporan_Statistik_Pengaduan_Bulanan_SDN_Mongisidi1_${safeKey}.pdf`;
}

function formatShortDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function formatIndonesianLongDate(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '-';
  return `${d.getDate()} ${MONTH_NAMES_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function safePdfText(value, fallback = '-') {
  const cleaned = String(value ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

function getStatusPillColors(status) {
  const group = mapStatusToFilterGroup(status);
  if (group === 'selesai') {
    return { bg: [220, 252, 231], border: [16, 185, 129], text: [6, 95, 70] };
  }
  if (group === 'diproses') {
    return { bg: [207, 250, 254], border: [14, 116, 144], text: [21, 94, 117] };
  }
  return { bg: [254, 243, 199], border: [245, 158, 11], text: [146, 64, 14] };
}

export function generateMonthlyReportPdfDocument({
  complaints = [],
  monthKey,
  principalName = '',
  principalNip = '',
  documentNumber = '',
  principalTitle = 'Kepala UPTD SPF SDN Unggulan Mongisidi 1',
  roleLabel = 'Kepala Sekolah',
  nowInput = new Date(),
}) {
  const now = nowInput instanceof Date ? nowInput : new Date(nowInput);
  const report = computeMonthlySchoolReport(complaints, monthKey, now);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2; // 182mm
  const bottomLimit = pageHeight - 19;
  const effectiveDocNo = safePdfText(documentNumber, report.documentNumber);
  let y = 12;

  const drawVerticalDividers = (colOffsets, rowTop, rowHeight, color = [203, 213, 225]) => {
    doc.setDrawColor(...color);
    doc.setLineWidth(0.2);
    for (let i = 1; i < colOffsets.length; i += 1) {
      const xPos = marginX + colOffsets[i];
      doc.line(xPos, rowTop, xPos, rowTop + rowHeight);
    }
  };

  const drawSectionHeading = (num, title) => {
    doc.setFillColor(11, 45, 82);
    doc.roundedRect(marginX, y - 3.6, 5.2, 5.2, 1, 1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text(String(num), marginX + 2.6, y, { align: 'center' });

    doc.setFontSize(9.6);
    doc.setTextColor(11, 45, 82);
    doc.text(title, marginX + 7.5, y);

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, y + 2.1, pageWidth - marginX, y + 2.1);
    y += 5.4;
  };

  const ensureSpace = (neededMm, onNewPage) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 16;
      if (typeof onNewPage === 'function') onNewPage();
    }
  };

  // --- KOP SURAT RESMI DINAS PENDIDIKAN KOTA MAKASSAR ---
  doc.setFillColor(11, 45, 82);
  doc.rect(marginX, y, contentWidth, 1.8, 'F');
  doc.setFillColor(217, 119, 6);
  doc.rect(marginX, y + 1.8, contentWidth, 0.7, 'F');
  y += 5.5;

  // Vector official school emblem crest on left
  const crestX = marginX + 10.5;
  const crestY = y + 6.2;
  doc.setFillColor(11, 45, 82);
  doc.circle(crestX, crestY, 8.2, 'F');
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(0.6);
  doc.circle(crestX, crestY, 7.1, 'S');
  doc.setTextColor(254, 243, 199);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.text('SDN', crestX, crestY - 1.2, { align: 'center' });
  doc.setFontSize(5.4);
  doc.text('MONSA 1', crestX, crestY + 2.4, { align: 'center' });

  const headerCenterX = pageWidth / 2 + 5;
  doc.setTextColor(11, 45, 82);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('PEMERINTAH KOTA MAKASSAR', headerCenterX, y + 1, { align: 'center' });
  doc.setFontSize(10.5);
  doc.text('DINAS PENDIDIKAN', headerCenterX, y + 5.3, { align: 'center' });
  doc.setFontSize(11.8);
  doc.text('UPTD SPF SD NEGERI UNGGULAN MONGISIDI 1', headerCenterX, y + 10.1, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'Jl. R.W. Monginsidi No. 13, Maricaya Baru, Kec. Makassar, Kota Makassar 90142  |  NPSN: 40313912',
    headerCenterX,
    y + 14.3,
    { align: 'center' }
  );
  doc.setFontSize(7.1);
  doc.text(
    'Portal Layanan Pengaduan Resmi: SI-PAKAINGE MONSA  |  Email: sdnungmongisidi1@gmail.com',
    headerCenterX,
    y + 17.6,
    { align: 'center' }
  );

  y += 20.4;
  doc.setDrawColor(11, 45, 82);
  doc.setLineWidth(0.8);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setDrawColor(14, 116, 144);
  doc.setLineWidth(0.25);
  doc.line(marginX, y + 1.1, pageWidth - marginX, y + 1.1);
  y += 6.2;

  // --- JUDUL DOKUMEN ---
  doc.setTextColor(11, 45, 82);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.2);
  doc.text('LAPORAN RINGKASAN STATISTIK PENGADUAN BULANAN', pageWidth / 2, y, { align: 'center' });
  y += 4.3;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(14, 116, 144);
  doc.text(
    `Periode: ${report.monthLabel}  ·  Standar Layanan Publik PEKPPP Aspek 05 & Inklusi LAKSA+`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 5.2;

  // --- TABEL METADATA ADMINISTRATIF (2 KOLOM BERGARIS RAPI) ---
  const metaRows = [
    ['Nomor Dokumen', effectiveDocNo, 'Tanggal Cetak', formatIndonesianLongDate(now)],
    ['Tujuan Pelaporan', 'Dinas Pendidikan Kota Makassar', 'Periode Laporan', `${report.monthLabel} (${report.monthKey})`],
    [
      'Penanggung Jawab',
      safePdfText(principalName ? `${principalName} (${roleLabel})` : roleLabel),
      'Sumber Data',
      'Cloud Firestore Real-Time',
    ],
  ];
  const metaCols = [0, 32, 91, 122];
  const metaRowH = 5.8;
  metaRows.forEach((r, idx) => {
    doc.setFillColor(idx % 2 === 0 ? 248 : 255, idx % 2 === 0 ? 250 : 255, idx % 2 === 0 ? 252 : 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.22);
    doc.rect(marginX, y, contentWidth, metaRowH, 'FD');
    drawVerticalDividers(metaCols, y, metaRowH);

    doc.setFontSize(7.4);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(r[0], marginX + 2, y + 3.9);
    doc.text(r[2], marginX + metaCols[2] + 2, y + 3.9);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(safePdfText(r[1]).slice(0, 34), marginX + metaCols[1] + 2, y + 3.9);
    doc.text(safePdfText(r[3]).slice(0, 34), marginX + metaCols[3] + 2, y + 3.9);
    y += metaRowH;
  });
  y += 7;

  // --- BAGIAN 1: RINGKASAN EKSEKUTIF & KPI ---
  drawSectionHeading(1, 'Ringkasan Eksekutif & Kinerja Penanganan Bulanan');

  const gap = 2.8;
  const cardW = (contentWidth - gap * 3) / 4;
  const kpiCards = [
    {
      label: 'TOTAL PENGADUAN',
      value: String(report.total),
      sub: `Bulan lalu: ${report.previousMonthTotal}`,
      fill: [248, 250, 252],
      border: [203, 213, 225],
      accent: [11, 45, 82],
    },
    {
      label: 'TERKIRIM (BARU)',
      value: String(report.terkirim),
      sub: 'Menunggu verifikasi',
      fill: [255, 251, 235],
      border: [252, 211, 77],
      accent: [180, 83, 9],
    },
    {
      label: 'SEDANG DIPROSES',
      value: String(report.diproses),
      sub: 'Piket / TPPK / Kepsek',
      fill: [236, 254, 255],
      border: [103, 232, 249],
      accent: [14, 116, 144],
    },
    {
      label: 'SELESAI DITANGANI',
      value: `${report.selesai} (${report.completionRate}%)`,
      sub: 'Persentase tuntas',
      fill: [236, 253, 245],
      border: [110, 231, 183],
      accent: [4, 120, 87],
    },
  ];

  kpiCards.forEach((card, idx) => {
    const cx = marginX + idx * (cardW + gap);
    doc.setFillColor(...card.fill);
    doc.setDrawColor(...card.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(cx, y, cardW, 18.5, 1.8, 1.8, 'FD');

    // Left accent stripe
    doc.setFillColor(...card.accent);
    doc.rect(cx, y + 1.5, 1.4, 15.5, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(71, 85, 105);
    doc.text(card.label, cx + 3.5, y + 5);

    doc.setFontSize(12);
    doc.setTextColor(...card.accent);
    doc.text(card.value, cx + 3.5, y + 12.1);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(100, 116, 139);
    doc.text(card.sub, cx + 3.5, y + 16.4);
  });
  y += 21.5;

  // Indikator Perlindungan & Inklusi (Compact 5-column metric strip)
  const deltaText =
    report.deltaFromPreviousMonth > 0
      ? `+${report.deltaFromPreviousMonth}`
      : String(report.deltaFromPreviousMonth);
  const indicatorItems = [
    ['Darurat Anak (TPPK)', `${report.darurat} kasus`],
    ['Prioritas Rentan', `${report.rentan} kasus`],
    ['Anonim (UU PDP)', `${report.anonymous} laporan`],
    ['Rasio Balasan Staf', `${report.respondedCount} (${report.responseRate}%)`],
    [`vs ${report.previousMonthLabel.split(' ')[0]}`, `${deltaText} aduan`],
  ];
  const indW = contentWidth / indicatorItems.length;
  const indCols = indicatorItems.map((_, idx) => idx * indW);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.rect(marginX, y, contentWidth, 11.2, 'FD');
  drawVerticalDividers(indCols, y, 11.2);
  indicatorItems.forEach((pair, idx) => {
    const center = marginX + idx * indW + indW / 2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(100, 116, 139);
    doc.text(pair[0], center, y + 4.1, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(11, 45, 82);
    doc.text(pair[1], center, y + 8.9, { align: 'center' });
  });
  y += 17;

  // --- BAGIAN 2: TABEL REKAPITULASI PER KATEGORI ---
  ensureSpace(32);
  drawSectionHeading(2, 'Rekapitulasi Pengaduan Berdasarkan Kategori');

  // Columns: No (10) | Kategori (110) | Jumlah (20) | Porsi % (18) | Proporsi Visual (24) = 182mm
  const catCols = [0, 10, 120, 140, 158];
  const catHeaderH = 7;

  const drawCategoryHeader = () => {
    doc.setFillColor(11, 45, 82);
    doc.rect(marginX, y, contentWidth, catHeaderH, 'F');
    drawVerticalDividers(catCols, y, catHeaderH, [30, 64, 104]);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('No', marginX + 5, y + 4.6, { align: 'center' });
    doc.text('Kategori Pengaduan', marginX + catCols[1] + 2.5, y + 4.6);
    doc.text('Jumlah', marginX + catCols[3] - 2.5, y + 4.6, { align: 'right' });
    doc.text('Porsi', marginX + catCols[4] - 2.5, y + 4.6, { align: 'right' });
    doc.text('Grafik Porsi', marginX + catCols[4] + 12, y + 4.6, { align: 'center' });
    y += catHeaderH;
  };

  drawCategoryHeader();

  if (report.categoryBreakdown.length === 0) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.rect(marginX, y, contentWidth, 8, 'FD');
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.8);
    doc.text(
      `Tidak ada pengaduan tercatat pada periode ${report.monthLabel} (NIHIL).`,
      marginX + contentWidth / 2,
      y + 5.1,
      { align: 'center' }
    );
    y += 12;
  } else {
    report.categoryBreakdown.forEach((row, index) => {
      const catLines = doc.splitTextToSize(safePdfText(row.category), 104).slice(0, 2);
      const rowH = Math.max(7.2, catLines.length * 3.8 + 3);
      ensureSpace(rowH, drawCategoryHeader);

      doc.setFillColor(index % 2 === 0 ? 255 : 248, index % 2 === 0 ? 255 : 250, index % 2 === 0 ? 255 : 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.rect(marginX, y, contentWidth, rowH, 'FD');
      drawVerticalDividers(catCols, y, rowH);

      const midY = y + rowH / 2 + 1.1;
      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(String(index + 1), marginX + 5, midY, { align: 'center' });
      doc.text(catLines, marginX + catCols[1] + 2.5, y + 4.4);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(11, 45, 82);
      doc.text(String(row.count), marginX + catCols[3] - 2.5, midY, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(`${row.percentage}%`, marginX + catCols[4] - 2.5, midY, { align: 'right' });

      // Crisp rounded bar
      const barX = marginX + catCols[4] + 3;
      const barW = 18;
      const barY = y + rowH / 2 - 1.3;
      doc.setFillColor(226, 232, 240);
      doc.roundedRect(barX, barY, barW, 2.6, 1, 1, 'F');
      doc.setFillColor(14, 116, 144);
      doc.roundedRect(barX, barY, Math.max(1.6, (barW * row.percentage) / 100), 2.6, 1, 1, 'F');
      y += rowH;
    });

    // Category table TOTAL footer row
    ensureSpace(8);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.28);
    doc.rect(marginX, y, contentWidth, 7.2, 'FD');
    drawVerticalDividers(catCols, y, 7.2, [148, 163, 184]);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(11, 45, 82);
    doc.text('TOTAL KESELURUHAN', marginX + catCols[1] + 2.5, y + 4.8);
    doc.text(String(report.total), marginX + catCols[3] - 2.5, y + 4.8, { align: 'right' });
    doc.text('100%', marginX + catCols[4] - 2.5, y + 4.8, { align: 'right' });
    doc.setFontSize(6.8);
    doc.setTextColor(14, 116, 144);
    doc.text(`${report.categoryBreakdown.length} kategori`, marginX + catCols[4] + 12, y + 4.8, { align: 'center' });
    y += 12.5;
  }

  // --- BAGIAN 3: TABEL DISTRIBUSI MINGGUAN ---
  ensureSpace(48);
  drawSectionHeading(3, 'Distribusi Pengaduan Mingguan dalam Bulan');

  // Columns: Minggu (38) | Rentang Tanggal (46) | Aduan Masuk (32) | Selesai (32) | Rasio Tuntas (34) = 182mm
  const wkCols = [0, 38, 84, 116, 148];
  const wkHeaderH = 6.8;
  doc.setFillColor(11, 45, 82);
  doc.rect(marginX, y, contentWidth, wkHeaderH, 'F');
  drawVerticalDividers(wkCols, y, wkHeaderH, [30, 64, 104]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(255, 255, 255);
  doc.text('Periode Minggu', marginX + 2.5, y + 4.5);
  doc.text('Rentang Tanggal', marginX + wkCols[1] + 2.5, y + 4.5);
  doc.text('Aduan Masuk', marginX + wkCols[3] - 3, y + 4.5, { align: 'right' });
  doc.text('Selesai', marginX + wkCols[4] - 3, y + 4.5, { align: 'right' });
  doc.text('Rasio Tuntas', marginX + contentWidth - 3, y + 4.5, { align: 'right' });
  y += wkHeaderH;

  report.weeklyBreakdown.forEach((wk, idx) => {
    const rowH = 6.5;
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.rect(marginX, y, contentWidth, rowH, 'FD');
    drawVerticalDividers(wkCols, y, rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(11, 45, 82);
    doc.text(wk.weekName || wk.label, marginX + 2.5, y + 4.3);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(wk.range || '-', marginX + wkCols[1] + 2.5, y + 4.3);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text(String(wk.total), marginX + wkCols[3] - 3, y + 4.3, { align: 'right' });

    doc.setTextColor(4, 120, 87);
    doc.text(String(wk.selesai), marginX + wkCols[4] - 3, y + 4.3, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(`${wk.completionRate}%`, marginX + contentWidth - 3, y + 4.3, { align: 'right' });
    y += rowH;
  });

  // Weekly TOTAL row
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.28);
  doc.rect(marginX, y, contentWidth, 6.8, 'FD');
  drawVerticalDividers(wkCols, y, 6.8, [148, 163, 184]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(11, 45, 82);
  doc.text('TOTAL BULANAN', marginX + 2.5, y + 4.6);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(report.monthLabel, marginX + wkCols[1] + 2.5, y + 4.6);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 45, 82);
  doc.text(String(report.total), marginX + wkCols[3] - 3, y + 4.6, { align: 'right' });
  doc.setTextColor(4, 120, 87);
  doc.text(String(report.selesai), marginX + wkCols[4] - 3, y + 4.6, { align: 'right' });
  doc.setTextColor(11, 45, 82);
  doc.text(`${report.completionRate}%`, marginX + contentWidth - 3, y + 4.6, { align: 'right' });
  y += 13;

  // --- BAGIAN 4: TABEL RINCIAN PENGADUAN BULANAN ---
  ensureSpace(26);
  drawSectionHeading(4, `Daftar Rincian Pengaduan & Tindak Lanjut (${report.monthLabel})`);

  // Columns: No (8) | Tanggal (18) | Kode Tiket (28) | Kategori & Lokasi (52) | Status (27) | Tindak Lanjut (49) = 182mm
  const detCols = [0, 8, 26, 54, 106, 133];
  const detHeaderH = 7;

  const drawDetailHeader = () => {
    doc.setFillColor(11, 45, 82);
    doc.rect(marginX, y, contentWidth, detHeaderH, 'F');
    drawVerticalDividers(detCols, y, detHeaderH, [30, 64, 104]);
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.text('No', marginX + 4, y + 4.6, { align: 'center' });
    doc.text('Tanggal', marginX + detCols[1] + 9, y + 4.6, { align: 'center' });
    doc.text('Kode Tiket', marginX + detCols[2] + 2, y + 4.6);
    doc.text('Kategori & Lokasi', marginX + detCols[3] + 2, y + 4.6);
    doc.text('Status', marginX + detCols[4] + 13.5, y + 4.6, { align: 'center' });
    doc.text('Ringkasan Tindak Lanjut', marginX + detCols[5] + 2, y + 4.6);
    y += detHeaderH;
  };

  drawDetailHeader();

  if (report.complaints.length === 0) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.rect(marginX, y, contentWidth, 8.5, 'FD');
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.6);
    doc.text(
      `NIHIL — Belum ada pengaduan yang masuk pada periode ${report.monthLabel}.`,
      marginX + contentWidth / 2,
      y + 5.4,
      { align: 'center' }
    );
    y += 10.5;
  } else {
    report.complaints.forEach((item, index) => {
      const catMain = safePdfText(item.category);
      const locSub = `Lokasi: ${safePdfText(item.location_detail)}`;
      const statusShort =
        mapStatusToFilterGroup(item.status) === 'selesai'
          ? 'Selesai'
          : mapStatusToFilterGroup(item.status) === 'diproses'
            ? 'Diproses'
            : 'Terkirim';
      const followUp = item.staff_response
        ? safePdfText(item.staff_response)
        : `Unit: ${safePdfText(item.routed_to, 'Tim Sekolah')}`;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.9);
      const catLines = doc.splitTextToSize(`${catMain} — ${locSub}`, 48).slice(0, 3);
      const followLines = doc.splitTextToSize(followUp, 45).slice(0, 3);
      const ticketLines = doc.splitTextToSize(safePdfText(item.ticket_code), 24).slice(0, 2);

      const maxLines = Math.max(1, catLines.length, followLines.length, ticketLines.length);
      const rowHeight = Math.max(8.2, maxLines * 3.5 + 3.4);

      ensureSpace(rowHeight, drawDetailHeader);

      doc.setFillColor(index % 2 === 0 ? 255 : 248, index % 2 === 0 ? 255 : 250, index % 2 === 0 ? 255 : 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.rect(marginX, y, contentWidth, rowHeight, 'FD');
      drawVerticalDividers(detCols, y, rowHeight);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.9);
      doc.setTextColor(51, 65, 85);
      doc.text(String(index + 1), marginX + 4, y + 4.7, { align: 'center' });
      doc.text(formatShortDate(item.created_at), marginX + detCols[1] + 9, y + 4.7, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(11, 45, 82);
      doc.text(ticketLines, marginX + detCols[2] + 2, y + 4.5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      doc.text(catLines, marginX + detCols[3] + 2, y + 4.5);

      // Color-coded status pill badge
      const pill = getStatusPillColors(item.status);
      const pillW = 21;
      const pillH = 4.6;
      const pillX = marginX + detCols[4] + (27 - pillW) / 2;
      const pillY = y + (rowHeight - pillH) / 2;
      doc.setFillColor(...pill.bg);
      doc.setDrawColor(...pill.border);
      doc.setLineWidth(0.25);
      doc.roundedRect(pillX, pillY, pillW, pillH, 1.8, 1.8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...pill.text);
      doc.text(statusShort, pillX + pillW / 2, pillY + 3.2, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(51, 65, 85);
      doc.text(followLines, marginX + detCols[5] + 2, y + 4.5);

      y += rowHeight;
    });

    // Detail table summary footer bar
    ensureSpace(8);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.28);
    doc.rect(marginX, y, contentWidth, 6.8, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(11, 45, 82);
    doc.text(
      `Ringkasan Tabel: ${report.total} pengaduan tercatat  |  Terkirim: ${report.terkirim}  |  Diproses: ${report.diproses}  |  Selesai: ${report.selesai} (${report.completionRate}%)`,
      marginX + 3,
      y + 4.5
    );
    y += 8;
  }

  // --- BLOK PENGESAHAN & TANDA TANGAN DUA KOLOM ---
  y += 8;
  ensureSpace(38);
  const leftSigX = marginX + 4;
  const rightSigX = pageWidth - marginX - 72;

  // Left verification stamp box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(leftSigX, y + 4, 78, 26, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(11, 45, 82);
  doc.text('VERIFIKASI SISTEM DIGITAL', leftSigX + 4, y + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.setTextColor(71, 85, 105);
  doc.text('Dokumen statistik ini dihimpun otomatis', leftSigX + 4, y + 14.8);
  doc.text('dari basis data Cloud Firestore SI-PAKAINGE', leftSigX + 4, y + 18.6);
  doc.text(`MONSA (${report.monthLabel}) sesuai standar`, leftSigX + 4, y + 22.4);
  doc.text('PEKPPP Aspek 05 & UU PDP No. 27/2022.', leftSigX + 4, y + 26.2);

  // Right Principal signature block
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);
  doc.setTextColor(30, 41, 59);
  doc.text(`Makassar, ${formatIndonesianLongDate(now)}`, rightSigX, y + 3);
  doc.text('Mengetahui,', rightSigX, y + 7.2);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 45, 82);
  doc.text(safePdfText(principalTitle), rightSigX, y + 11.4);

  const displayPrincipal = safePdfText(
    principalName,
    '..................................................'
  );
  const displayNip = safePdfText(
    principalNip,
    '............................................'
  );
  doc.text(displayPrincipal, rightSigX, y + 28.5);
  doc.setDrawColor(11, 45, 82);
  doc.setLineWidth(0.25);
  doc.line(rightSigX, y + 29.4, rightSigX + 66, y + 29.4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(51, 65, 85);
  doc.text(`NIP. ${displayNip}`, rightSigX, y + 33.4);

  // --- FOOTER DI SETIAP HALAMAN ---
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 12.5, pageWidth - marginX, pageHeight - 12.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.9);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `SI-PAKAINGE MONSA · UPTD SPF SDN Unggulan Mongisidi 1 Makassar · No. ${effectiveDocNo}`,
      marginX,
      pageHeight - 8.2
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(11, 45, 82);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 8.2, {
      align: 'right',
    });
  }

  return { doc, report, documentNumber: effectiveDocNo };
}

export function exportMonthlyReportPdf(options) {
  const { doc, report, documentNumber } = generateMonthlyReportPdfDocument(options);
  const filename = buildMonthlyPdfFileName(report.monthKey);

  if (
    typeof window !== 'undefined' &&
    window.MonsaAndroid &&
    typeof window.MonsaAndroid.saveBase64File === 'function'
  ) {
    const dataUri = doc.output('datauristring');
    const commaIdx = dataUri.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
    window.MonsaAndroid.saveBase64File(filename, 'application/pdf', base64);
    return { filename, mode: 'android_bridge', report, documentNumber };
  }

  doc.save(filename);
  return { filename, mode: 'browser_download', report, documentNumber };
}

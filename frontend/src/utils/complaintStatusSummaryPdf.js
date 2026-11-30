import { jsPDF } from 'jspdf';
import { getDisplayStatusLabel, mapStatusToFilterGroup } from './dailyStats';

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
 * Pure summary aggregator for complaint status PDF documentation.
 */
export function summarizeComplaintStatuses(complaints = [], stats = null) {
  const list = Array.isArray(complaints) ? complaints : [];

  if (list.length > 0) {
    let terkirim = 0;
    let diverifikasi = 0;
    let ditangani = 0;
    let selesai = 0;
    let darurat = 0;
    let rentan = 0;

    for (const item of list) {
      const rawStatus = String(item.status || '').trim();
      const group = mapStatusToFilterGroup(rawStatus);
      if (group === 'selesai') {
        selesai += 1;
      } else if (group === 'diproses') {
        if (rawStatus.toLowerCase().includes('verifikasi')) {
          diverifikasi += 1;
        } else {
          ditangani += 1;
        }
      } else {
        terkirim += 1;
      }

      if (item.urgency === 'Darurat Anak' || item.child_mode) darurat += 1;
      if (
        item.priority_rentan ||
        item.needs_priority_assistance ||
        (item.vulnerable_group && item.vulnerable_group !== 'Umum (Bukan Kelompok Rentan)')
      ) {
        rentan += 1;
      }
    }

    const total = list.length;
    const diproses = diverifikasi + ditangani;
    const completionRate = total > 0 ? Math.round((selesai / total) * 100) : 0;

    return {
      total,
      terkirim,
      diverifikasi,
      ditangani,
      diproses,
      selesai,
      darurat,
      rentan,
      completionRate,
      breakdown: [
        {
          label: 'Diterima / Menunggu Verifikasi',
          count: terkirim,
          percentage: total > 0 ? Math.round((terkirim / total) * 100) : 0,
        },
        {
          label: 'Diverifikasi Piket / TPPK',
          count: diverifikasi,
          percentage: total > 0 ? Math.round((diverifikasi / total) * 100) : 0,
        },
        {
          label: 'Ditangani TPPK / Kepala Sekolah',
          count: ditangani,
          percentage: total > 0 ? Math.round((ditangani / total) * 100) : 0,
        },
        {
          label: 'Selesai Ditangani',
          count: selesai,
          percentage: total > 0 ? Math.round((selesai / total) * 100) : 0,
        },
      ],
    };
  }

  const total = Number(stats?.total ?? 0);
  const selesai = Number(stats?.done ?? 0);
  const diproses = Number(stats?.processing ?? 0);
  const terkirim = Math.max(0, total - selesai - diproses);
  const completionRate = total > 0 ? Math.round((selesai / total) * 100) : 0;

  return {
    total,
    terkirim,
    diverifikasi: 0,
    ditangani: diproses,
    diproses,
    selesai,
    darurat: 0,
    rentan: 0,
    completionRate,
    breakdown: [
      {
        label: 'Diterima / Menunggu Verifikasi',
        count: terkirim,
        percentage: total > 0 ? Math.round((terkirim / total) * 100) : 0,
      },
      {
        label: 'Sedang Diproses (Piket / TPPK / Kepsek)',
        count: diproses,
        percentage: total > 0 ? Math.round((diproses / total) * 100) : 0,
      },
      {
        label: 'Selesai Ditangani',
        count: selesai,
        percentage: total > 0 ? Math.round((selesai / total) * 100) : 0,
      },
    ],
  };
}

export function buildStatusSummaryPdfFilename(scopeLabel = 'Semua', nowInput = new Date()) {
  const d = nowInput instanceof Date ? nowInput : new Date(nowInput);
  const ymd = Number.isNaN(d.getTime())
    ? 'terbaru'
    : `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const cleanScope = String(scopeLabel || 'Semua')
    .replace(/[^0-9A-Za-z]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24) || 'Semua';
  return `Ringkasan_Status_Pengaduan_SDN_Mongisidi1_${cleanScope}_${ymd}.pdf`;
}

/**
 * Generates an official A4 jsPDF document summarizing school complaint statuses
 * for documentation and archiving.
 */
export function generateComplaintStatusSummaryPdf({
  complaints = [],
  stats = null,
  school = null,
  filterLabel = 'Semua Status',
  preparedBy = 'Pengelola Layanan Sekolah',
  nowInput = new Date(),
} = {}) {
  const now = nowInput instanceof Date ? nowInput : new Date(nowInput);
  const summary = summarizeComplaintStatuses(complaints, stats);
  const filename = buildStatusSummaryPdfFilename(filterLabel, now);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2; // 182mm
  const bottomLimit = pageHeight - 19;
  let y = 12;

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
      y = 16;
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
  doc.rect(marginX, y, contentWidth, 1.8, 'F');
  doc.setFillColor(14, 116, 144);
  doc.rect(marginX, y + 1.8, contentWidth, 0.7, 'F');
  y += 5.4;

  const crestX = marginX + 9.5;
  const crestY = y + 5.8;
  doc.setFillColor(11, 45, 82);
  doc.circle(crestX, crestY, 7.6, 'F');
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(0.55);
  doc.circle(crestX, crestY, 6.6, 'S');
  doc.setTextColor(254, 243, 199);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.text('MONSA', crestX, crestY - 0.6, { align: 'center' });
  doc.setFontSize(5.1);
  doc.text('LAPOR', crestX, crestY + 2.5, { align: 'center' });

  const centerX = pageWidth / 2 + 4;
  doc.setTextColor(11, 45, 82);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.text('PEMERINTAH KOTA MAKASSAR · DINAS PENDIDIKAN', centerX, y + 1.2, { align: 'center' });
  doc.setFontSize(11.4);
  doc.text(schoolName, centerX, y + 6.4, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(71, 85, 105);
  doc.text(`${schoolAddress}  |  NPSN: ${schoolNpsn}`, centerX, y + 11.2, { align: 'center' });
  doc.setFontSize(7);
  doc.text(
    'Dokumentasi Resmi Portal Pengaduan SI-PAKAINGE MONSA · Standar PEKPPP Aspek 05',
    centerX,
    y + 14.8,
    { align: 'center' }
  );

  y += 17.6;
  doc.setDrawColor(11, 45, 82);
  doc.setLineWidth(0.8);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setDrawColor(14, 116, 144);
  doc.setLineWidth(0.25);
  doc.line(marginX, y + 1.1, pageWidth - marginX, y + 1.1);
  y += 6;

  // --- JUDUL DOKUMEN ---
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.2);
  doc.setTextColor(11, 45, 82);
  doc.text('RINGKASAN STATUS PENGADUAN & DOKUMENTASI LAPORAN SEKOLAH', pageWidth / 2, y, {
    align: 'center',
  });
  y += 4.6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.1);
  doc.setTextColor(14, 116, 144);
  doc.text(
    `Tanggal Dokumentasi: ${formatDateId(now)}  ·  Lingkup Filter: ${safeText(filterLabel)}`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 5.5;

  // --- METADATA RINGKAS ---
  const metaRows = [
    ['Tanggal Cetak', formatDateId(now), 'Lingkup Data', safeText(filterLabel)],
    ['Disusun Oleh', safeText(preparedBy), 'Total Tercatat', `${summary.total} pengaduan (${summary.completionRate}% tuntas)`],
  ];
  const metaCols = [0, 30, 91, 121];
  const metaRowH = 5.8;
  metaRows.forEach((row, idx) => {
    doc.setFillColor(idx % 2 === 0 ? 248 : 255, idx % 2 === 0 ? 250 : 255, idx % 2 === 0 ? 252 : 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.22);
    doc.rect(marginX, y, contentWidth, metaRowH, 'FD');
    drawVerticalDividers(metaCols, y, metaRowH);

    doc.setFontSize(7.3);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(71, 85, 105);
    doc.text(row[0], marginX + 2, y + 3.9);
    doc.text(row[2], marginX + metaCols[2] + 2, y + 3.9);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(safeText(row[1]).slice(0, 34), marginX + metaCols[1] + 2, y + 3.9);
    doc.text(safeText(row[3]).slice(0, 34), marginX + metaCols[3] + 2, y + 3.9);
    y += metaRowH;
  });
  y += 7;

  // --- BAGIAN 1: KARTU RINGKASAN STATUS ---
  drawSectionHeading(1, 'Ringkasan Status Penyelesaian Pengaduan');

  const gap = 2.8;
  const cardW = (contentWidth - gap * 3) / 4;
  const kpiCards = [
    {
      label: 'TOTAL PENGADUAN',
      value: String(summary.total),
      sub: 'Laporan terdokumentasi',
      fill: [248, 250, 252],
      border: [203, 213, 225],
      accent: [11, 45, 82],
    },
    {
      label: 'TERKIRIM / BARU',
      value: String(summary.terkirim),
      sub: 'Menunggu verifikasi',
      fill: [255, 251, 235],
      border: [252, 211, 77],
      accent: [180, 83, 9],
    },
    {
      label: 'SEDANG DIPROSES',
      value: String(summary.diproses),
      sub: 'Piket / TPPK / Kepsek',
      fill: [236, 254, 255],
      border: [103, 232, 249],
      accent: [14, 116, 144],
    },
    {
      label: 'SELESAI DITANGANI',
      value: `${summary.selesai} (${summary.completionRate}%)`,
      sub: 'Tingkat ketuntasan',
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
    doc.roundedRect(cx, y, cardW, 18, 1.8, 1.8, 'FD');

    doc.setFillColor(...card.accent);
    doc.rect(cx, y + 1.5, 1.4, 15, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text(card.label, cx + 3.5, y + 4.9);

    doc.setFontSize(11.8);
    doc.setTextColor(...card.accent);
    doc.text(card.value, cx + 3.5, y + 11.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(card.sub, cx + 3.5, y + 16);
  });
  y += 22.5;

  // --- BAGIAN 2: TABEL DISTRIBUSI TAHAPAN STATUS ---
  ensureSpace(32);
  drawSectionHeading(2, 'Distribusi Berdasarkan Tahapan Status');

  const distCols = [0, 110, 136, 158];
  const distHeaderH = 6.8;
  doc.setFillColor(11, 45, 82);
  doc.rect(marginX, y, contentWidth, distHeaderH, 'F');
  drawVerticalDividers(distCols, y, distHeaderH, [30, 64, 104]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(255, 255, 255);
  doc.text('Tahapan Status Pengaduan', marginX + 2.5, y + 4.5);
  doc.text('Jumlah', marginX + distCols[2] - 2.5, y + 4.5, { align: 'right' });
  doc.text('Porsi', marginX + distCols[3] - 2.5, y + 4.5, { align: 'right' });
  doc.text('Progres', marginX + distCols[3] + 12, y + 4.5, { align: 'center' });
  y += distHeaderH;

  summary.breakdown.forEach((row, idx) => {
    const rowH = 6.6;
    doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.rect(marginX, y, contentWidth, rowH, 'FD');
    drawVerticalDividers(distCols, y, rowH);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(30, 41, 59);
    doc.text(row.label, marginX + 2.5, y + 4.4);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(11, 45, 82);
    doc.text(String(row.count), marginX + distCols[2] - 2.5, y + 4.4, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(`${row.percentage}%`, marginX + distCols[3] - 2.5, y + 4.4, { align: 'right' });

    const barX = marginX + distCols[3] + 3;
    const barW = 18;
    const barY = y + 2;
    doc.setFillColor(226, 232, 240);
    doc.roundedRect(barX, barY, barW, 2.6, 1, 1, 'F');
    doc.setFillColor(14, 116, 144);
    doc.roundedRect(barX, barY, Math.max(row.percentage > 0 ? 1.8 : 0.4, (barW * row.percentage) / 100), 2.6, 1, 1, 'F');
    y += rowH;
  });
  y += 8.5;

  // --- BAGIAN 3: DAFTAR RINCIAN STATUS PENGADUAN ---
  ensureSpace(26);
  drawSectionHeading(3, `Daftar Status & Tindak Lanjut Pengaduan (${complaints.length} Baris)`);

  // Columns: No (8) | Tanggal (18) | Kode Tiket (28) | Kategori & Lokasi (52) | Status (27) | Catatan / Tindak Lanjut (49)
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
    doc.text('Tindak Lanjut Sekolah', marginX + detCols[5] + 2, y + 4.6);
    y += detHeaderH;
  };

  drawDetailHeader();

  if (!complaints || complaints.length === 0) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.rect(marginX, y, contentWidth, 8.5, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.6);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Ringkasan agregat ditampilkan di atas. Belum ada baris detail pengaduan pada filter aktif.',
      marginX + contentWidth / 2,
      y + 5.4,
      { align: 'center' }
    );
    y += 10.5;
  } else {
    complaints.forEach((item, index) => {
      const catMain = safeText(item.category, 'Pengaduan Sekolah');
      const locSub = safeText(item.location_detail || item.locationDetail, '-');
      const followText = safeText(
        item.staff_response || item.staff_note || item.staffResponse,
        `Unit: ${safeText(item.routed_to || item.routedTo, 'Tim Sekolah')}`
      );
      const statusLabel = getDisplayStatusLabel(item.status);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      const catLines = doc.splitTextToSize(`${catMain} — ${locSub}`, 48).slice(0, 3);
      const followLines = doc.splitTextToSize(followText, 45).slice(0, 3);
      const ticketLines = doc.splitTextToSize(safeText(item.ticket_code || item.ticketCode), 24).slice(0, 2);

      const maxLines = Math.max(1, catLines.length, followLines.length, ticketLines.length);
      const rowH = Math.max(8, maxLines * 3.5 + 3.2);
      ensureSpace(rowH, drawDetailHeader);

      doc.setFillColor(index % 2 === 0 ? 255 : 248, index % 2 === 0 ? 255 : 250, index % 2 === 0 ? 255 : 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.2);
      doc.rect(marginX, y, contentWidth, rowH, 'FD');
      drawVerticalDividers(detCols, y, rowH);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(51, 65, 85);
      doc.text(String(index + 1), marginX + 4, y + 4.6, { align: 'center' });
      doc.text(formatShortDate(item.created_at || item.createdAt), marginX + detCols[1] + 9, y + 4.6, {
        align: 'center',
      });

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(11, 45, 82);
      doc.text(ticketLines, marginX + detCols[2] + 2, y + 4.4);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(30, 41, 59);
      doc.text(catLines, marginX + detCols[3] + 2, y + 4.4);

      const badge = getStatusBadgeColors(item.status);
      const pillW = 21.5;
      const pillH = 4.5;
      const pillX = marginX + detCols[4] + (27 - pillW) / 2;
      const pillY = y + (rowH - pillH) / 2;
      doc.setFillColor(...badge.bg);
      doc.setDrawColor(...badge.border);
      doc.setLineWidth(0.25);
      doc.roundedRect(pillX, pillY, pillW, pillH, 1.8, 1.8, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.4);
      doc.setTextColor(...badge.text);
      doc.text(statusLabel, pillX + pillW / 2, pillY + 3.1, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.7);
      doc.setTextColor(51, 65, 85);
      doc.text(followLines, marginX + detCols[5] + 2, y + 4.4);

      y += rowH;
    });
  }

  // --- BLOK PENGESAHAN DOKUMENTASI SEKOLAH ---
  y += 9;
  ensureSpace(34);
  const rightSigX = pageWidth - marginX - 70;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.roundedRect(marginX + 2, y + 3, 82, 24, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(11, 45, 82);
  doc.text('DOKUMENTASI RESMI LAPORAN SEKOLAH', marginX + 6, y + 8.8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  doc.text('Dicetak dari aplikasi SI-PAKAINGE MONSA', marginX + 6, y + 13.4);
  doc.text('menggunakan pustaka jsPDF untuk arsip', marginX + 6, y + 17.2);
  doc.text('administrasi & evaluasi mutu PEKPPP.', marginX + 6, y + 21);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.text(`Makassar, ${formatDateId(now)}`, rightSigX, y + 3);
  doc.text('Mengetahui,', rightSigX, y + 7.2);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(11, 45, 82);
  doc.text('Kepala UPTD SPF SDN Unggulan Mongisidi 1', rightSigX, y + 11.4);
  doc.text(principalName, rightSigX, y + 26.8);
  doc.setDrawColor(11, 45, 82);
  doc.setLineWidth(0.25);
  doc.line(rightSigX, y + 27.6, rightSigX + 64, y + 27.6);

  // --- FOOTER HALAMAN ---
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
      `SI-PAKAINGE MONSA · Ringkasan Status Pengaduan · ${formatDateId(now)}`,
      marginX,
      pageHeight - 8.2
    );
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(11, 45, 82);
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 8.2, {
      align: 'right',
    });
  }

  return { doc, summary, filename };
}

export function downloadComplaintStatusSummaryPdf(options = {}) {
  const { doc, summary, filename } = generateComplaintStatusSummaryPdf(options);

  if (
    typeof window !== 'undefined' &&
    window.MonsaAndroid &&
    typeof window.MonsaAndroid.saveBase64File === 'function'
  ) {
    const dataUri = doc.output('datauristring');
    const commaIdx = dataUri.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
    window.MonsaAndroid.saveBase64File(filename, 'application/pdf', base64);
    return { filename, mode: 'android_bridge', summary };
  }

  doc.save(filename);
  return { filename, mode: 'browser_download', summary };
}

export function printComplaintStatusSummaryPdf(options = {}) {
  const { doc, summary, filename } = generateComplaintStatusSummaryPdf(options);

  if (
    typeof window !== 'undefined' &&
    window.MonsaAndroid &&
    typeof window.MonsaAndroid.saveBase64File === 'function'
  ) {
    const dataUri = doc.output('datauristring');
    const commaIdx = dataUri.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUri.slice(commaIdx + 1) : dataUri;
    window.MonsaAndroid.saveBase64File(filename, 'application/pdf', base64);
    return { filename, mode: 'android_bridge', summary };
  }

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      doc.autoPrint();
      const blob = doc.output('blob');
      const blobUrl = URL.createObjectURL(blob);

      // Print cleanly via hidden iframe (avoids popup blockers in modern browsers)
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
      return { filename, mode: 'browser_print', summary };
    } catch {
      // Fallback to direct download if browser print preview is blocked
    }
  }

  doc.save(filename);
  return { filename, mode: 'browser_download_fallback', summary };
}

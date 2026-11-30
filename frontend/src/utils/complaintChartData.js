import { computeDailySchoolStats } from './dailyStats';

export const STATUS_CHART_COLORS = {
  terkirim: '#D97706', // Amber 600
  diproses: '#0E7490', // Cyan 700
  selesai: '#059669', // Emerald 600
};

function shortenCategoryLabel(raw = '') {
  const clean = String(raw || '').trim();
  if (!clean) return 'Lainnya';
  const beforeSlash = clean.split('/')[0].trim();
  if (beforeSlash.length <= 16) return beforeSlash;
  return `${beforeSlash.slice(0, 15)}…`;
}

export function buildComplaintStatusPieData({ terkirim = 0, diproses = 0, selesai = 0 } = {}) {
  const safeTerkirim = Math.max(0, Number(terkirim) || 0);
  const safeDiproses = Math.max(0, Number(diproses) || 0);
  const safeSelesai = Math.max(0, Number(selesai) || 0);
  const total = safeTerkirim + safeDiproses + safeSelesai;
  const completionRate = total > 0 ? Math.round((safeSelesai / total) * 100) : 0;

  const allSlices = [
    {
      id: 'selesai',
      name: 'Selesai',
      value: safeSelesai,
      percentage: total > 0 ? Math.round((safeSelesai / total) * 100) : 0,
      color: STATUS_CHART_COLORS.selesai,
    },
    {
      id: 'diproses',
      name: 'Diproses',
      value: safeDiproses,
      percentage: total > 0 ? Math.round((safeDiproses / total) * 100) : 0,
      color: STATUS_CHART_COLORS.diproses,
    },
    {
      id: 'terkirim',
      name: 'Terkirim',
      value: safeTerkirim,
      percentage: total > 0 ? Math.round((safeTerkirim / total) * 100) : 0,
      color: STATUS_CHART_COLORS.terkirim,
    },
  ];

  return {
    total,
    completionRate,
    allSlices,
    activeSlices: allSlices.filter((slice) => slice.value > 0),
  };
}

export function buildStatusSummaryFromRecap({ complaints = [], stats = null, publicRecap = null } = {}) {
  if (Array.isArray(complaints) && complaints.length > 0) {
    const daily = computeDailySchoolStats(complaints);
    return {
      total: daily.total,
      terkirim: daily.terkirim,
      diproses: daily.diproses,
      selesai: daily.selesai,
      completionRate: daily.completionRate,
    };
  }

  const total = Math.max(0, Number(stats?.total ?? publicRecap?.total ?? 0) || 0);
  const selesai = Math.max(0, Number(stats?.done ?? publicRecap?.done ?? 0) || 0);
  const diproses = Math.max(0, Number(stats?.processing ?? publicRecap?.processing ?? 0) || 0);
  const explicitWaiting = Number(publicRecap?.waiting ?? stats?.waiting);
  const terkirim = Number.isFinite(explicitWaiting)
    ? Math.max(0, explicitWaiting)
    : Math.max(0, total - selesai - diproses);

  const normalizedTotal = Math.max(total, selesai + diproses + terkirim);
  const completionRate =
    normalizedTotal > 0 ? Math.round((selesai / normalizedTotal) * 100) : 0;

  return {
    total: normalizedTotal,
    terkirim,
    diproses,
    selesai,
    completionRate,
  };
}

export function buildComplaintTrendBarData(
  complaints = [],
  nowInput = new Date(),
  fallbackRecap = null
) {
  const hasComplaints = Array.isArray(complaints) && complaints.length > 0;
  if (hasComplaints) {
    const daily = computeDailySchoolStats(complaints, nowInput);
    return {
      mode: 'daily',
      title: 'Tren Pengaduan Masuk (7 Hari Terakhir)',
      subtitle: 'Jumlah laporan harian berdasarkan status penyelesaian',
      items: daily.last7Days.map((day) => ({
        key: day.dateKey,
        dateKey: day.dateKey,
        label: day.shortLabel,
        fullLabel: `${day.shortLabel} (${day.dateLabel})`,
        dateLabel: day.dateLabel,
        total: day.total,
        terkirim: day.terkirim,
        diproses: day.diproses,
        selesai: day.selesai,
      })),
    };
  }

  const byCategory = Array.isArray(fallbackRecap?.by_category) ? fallbackRecap.by_category : [];
  if (byCategory.length > 0) {
    return {
      mode: 'category',
      title: 'Distribusi Pengaduan Masuk per Kategori',
      subtitle: 'Perbandingan laporan selesai dan sedang diproses per layanan',
      items: byCategory.slice(0, 6).map((cat, index) => {
        const total = Math.max(0, Number(cat.total) || 0);
        const selesai = Math.max(0, Number(cat.done) || 0);
        const diproses = Math.max(0, total - selesai);
        return {
          key: cat.category || `cat-${index}`,
          dateKey: '',
          label: shortenCategoryLabel(cat.category),
          fullLabel: cat.category || 'Lainnya',
          dateLabel: '',
          total,
          terkirim: 0,
          diproses,
          selesai,
        };
      }),
    };
  }

  const emptyDaily = computeDailySchoolStats([], nowInput);
  return {
    mode: 'daily',
    title: 'Tren Pengaduan Masuk (7 Hari Terakhir)',
    subtitle: 'Jumlah laporan harian berdasarkan status penyelesaian',
    items: emptyDaily.last7Days.map((day) => ({
      key: day.dateKey,
      dateKey: day.dateKey,
      label: day.shortLabel,
      fullLabel: `${day.shortLabel} (${day.dateLabel})`,
      dateLabel: day.dateLabel,
      total: 0,
      terkirim: 0,
      diproses: 0,
      selesai: 0,
    })),
  };
}

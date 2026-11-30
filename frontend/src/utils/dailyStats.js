export const STATUS_FILTER_OPTIONS = [
  { id: 'semua', label: 'Semua' },
  { id: 'terkirim', label: 'Terkirim' },
  { id: 'diproses', label: 'Diproses' },
  { id: 'selesai', label: 'Selesai' },
];

export function mapStatusToFilterGroup(status) {
  const normalized = String(status || '').trim().toLowerCase();
  if (normalized === 'selesai' || normalized === 'completed') {
    return 'selesai';
  }
  if (
    normalized === 'diproses' ||
    normalized === 'sedang diproses' ||
    normalized === 'diverifikasi piket/tppk' ||
    normalized === 'ditangani tppk/kepsek' ||
    normalized.includes('verifikasi') ||
    normalized.includes('tangani') ||
    normalized.includes('proses')
  ) {
    return 'diproses';
  }
  return 'terkirim';
}

export function getDisplayStatusLabel(status) {
  const group = mapStatusToFilterGroup(status);
  if (group === 'selesai') return 'Selesai';
  if (group === 'diproses') return status || 'Diproses';
  return status === 'Diterima' ? 'Terkirim (Diterima)' : (status || 'Terkirim');
}

export function toLocalDateKey(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const SEARCH_SCOPE_OPTIONS = [
  { id: 'all', label: 'Semua' },
  { id: 'reporter', label: 'Pelapor' },
  { id: 'keyword', label: 'Kata Kunci' },
  { id: 'date', label: 'Tanggal' },
];

const MONTHS_ID_FULL = [
  'januari', 'februari', 'maret', 'april', 'mei', 'juni',
  'juli', 'agustus', 'september', 'oktober', 'november', 'desember',
];
const MONTHS_ID_SHORT = [
  'jan', 'feb', 'mar', 'apr', 'mei', 'jun',
  'jul', 'agu', 'sep', 'okt', 'nov', 'des',
];
const MONTHS_EN_FULL = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

export function buildSearchableDateTokens(dateInput) {
  if (!dateInput) return '';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return String(dateInput).toLowerCase();
  const y = d.getFullYear();
  const mIdx = d.getMonth();
  const mPad = String(mIdx + 1).padStart(2, '0');
  const dayNum = d.getDate();
  const dPad = String(dayNum).padStart(2, '0');
  return [
    `${y}-${mPad}-${dPad}`,
    `${dPad}/${mPad}/${y}`,
    `${dPad}-${mPad}-${y}`,
    `${dayNum}/${mIdx + 1}/${y}`,
    `${dPad} ${MONTHS_ID_SHORT[mIdx]} ${y}`,
    `${dayNum} ${MONTHS_ID_FULL[mIdx]} ${y}`,
    `${dPad} ${MONTHS_ID_FULL[mIdx]} ${y}`,
    `${MONTHS_ID_FULL[mIdx]} ${y}`,
    `${MONTHS_EN_FULL[mIdx]} ${y}`,
    `${y}-${mPad}`,
  ].join(' ');
}

export function filterComplaintsByStatus(
  complaints = [],
  statusFilter = 'semua',
  searchQuery = '',
  dateKeyFilter = '',
  options = {}
) {
  const q = String(searchQuery || '').trim().toLowerCase();
  const searchField = options.searchField || 'all';
  const dateFrom = String(options.dateFrom || '').trim();
  const dateTo = String(options.dateTo || '').trim();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  return complaints.filter((item) => {
    if (statusFilter && statusFilter !== 'semua') {
      if (statusFilter === 'darurat') {
        if (item.urgency !== 'Darurat Anak') return false;
      } else if (statusFilter === 'rentan') {
        if (!item.priority_rentan) return false;
      } else if (mapStatusToFilterGroup(item.status) !== statusFilter) {
        return false;
      }
    }

    const itemKey = toLocalDateKey(item.created_at);
    if (dateKeyFilter && itemKey !== dateKeyFilter) {
      return false;
    }
    if (dateFrom && (!itemKey || itemKey < dateFrom)) {
      return false;
    }
    if (dateTo && (!itemKey || itemKey > dateTo)) {
      return false;
    }

    if (tokens.length === 0) return true;

    const reporterParts = [
      item.reporter_name,
      item.student_info,
      item.responded_by_name,
      item.anonymous_report ? 'anonim' : '',
    ];
    const keywordParts = [
      item.ticket_code,
      item.category,
      item.location_detail,
      item.description,
      item.staff_response,
      item.special_need_note,
      item.vulnerable_group,
      item.routed_to,
      item.status,
      item.urgency,
    ];
    const dateParts = [
      buildSearchableDateTokens(item.created_at),
      item.responded_at ? buildSearchableDateTokens(item.responded_at) : '',
    ];

    let scopedParts;
    if (searchField === 'reporter') {
      scopedParts = reporterParts;
    } else if (searchField === 'keyword') {
      scopedParts = keywordParts;
    } else if (searchField === 'date') {
      scopedParts = dateParts;
    } else {
      scopedParts = [...keywordParts, ...reporterParts, ...dateParts];
    }

    const haystack = scopedParts.filter(Boolean).join(' ').toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}

const SHORT_DAYS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function computeDailySchoolStats(complaints = [], nowInput = new Date()) {
  const now = nowInput instanceof Date ? new Date(nowInput.getTime()) : new Date(nowInput);
  const todayKey = toLocalDateKey(now);

  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yesterdayKey = toLocalDateKey(yesterday);

  // Build 7-day buckets from 6 days ago up to today
  const buckets = [];
  const bucketByKey = new Map();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const key = toLocalDateKey(d);
    const entry = {
      dateKey: key,
      shortLabel: offset === 0 ? 'Hari ini' : SHORT_DAYS_ID[d.getDay()],
      dateLabel: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
      total: 0,
      terkirim: 0,
      diproses: 0,
      selesai: 0,
    };
    buckets.push(entry);
    bucketByKey.set(key, entry);
  }

  let totalTerkirim = 0;
  let totalDiproses = 0;
  let totalSelesai = 0;
  let totalDarurat = 0;
  let totalRentan = 0;

  let todayTotal = 0;
  let todayTerkirim = 0;
  let todayDiproses = 0;
  let todaySelesai = 0;
  let todayDarurat = 0;
  let todayRentan = 0;
  let yesterdayTotal = 0;

  const categoryCounts = new Map();

  for (const item of complaints) {
    const group = mapStatusToFilterGroup(item.status);
    if (group === 'terkirim') totalTerkirim += 1;
    else if (group === 'diproses') totalDiproses += 1;
    else totalSelesai += 1;

    if (item.urgency === 'Darurat Anak') totalDarurat += 1;
    if (item.priority_rentan) totalRentan += 1;

    const cat = String(item.category || 'Lainnya').trim() || 'Lainnya';
    categoryCounts.set(cat, (categoryCounts.get(cat) || 0) + 1);

    const itemKey = toLocalDateKey(item.created_at);
    if (itemKey === todayKey) {
      todayTotal += 1;
      if (group === 'terkirim') todayTerkirim += 1;
      else if (group === 'diproses') todayDiproses += 1;
      else todaySelesai += 1;
      if (item.urgency === 'Darurat Anak') todayDarurat += 1;
      if (item.priority_rentan) todayRentan += 1;
    } else if (itemKey === yesterdayKey) {
      yesterdayTotal += 1;
    }

    const bucket = bucketByKey.get(itemKey);
    if (bucket) {
      bucket.total += 1;
      bucket[group] += 1;
    }
  }

  const maxDailyCount = Math.max(1, ...buckets.map((b) => b.total));
  const total = complaints.length;
  const completionRate = total > 0 ? Math.round((totalSelesai / total) * 100) : 0;
  const todayCompletionRate = todayTotal > 0 ? Math.round((todaySelesai / todayTotal) * 100) : 0;

  const topCategories = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  return {
    todayKey,
    total,
    terkirim: totalTerkirim,
    diproses: totalDiproses,
    selesai: totalSelesai,
    darurat: totalDarurat,
    rentan: totalRentan,
    completionRate,
    today: {
      total: todayTotal,
      terkirim: todayTerkirim,
      diproses: todayDiproses,
      selesai: todaySelesai,
      darurat: todayDarurat,
      rentan: todayRentan,
      completionRate: todayCompletionRate,
      yesterdayTotal,
      deltaFromYesterday: todayTotal - yesterdayTotal,
    },
    last7Days: buckets,
    maxDailyCount,
    topCategories,
  };
}

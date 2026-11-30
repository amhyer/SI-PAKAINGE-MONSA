export const SCHOOL_FACILITY_QR_REGISTRY = [
  {
    code: 'MONSA-FAC-KLS4A',
    name: 'Ruang Kelas IV-A',
    building: 'Gedung Utama · Lantai 1',
    equipment: 'Meja-Kursi Siswa, Kipas Angin & Papan Tulis',
    category: 'Fasilitas Kelas / Toilet / Kantin',
    priorityRentan: false,
  },
  {
    code: 'MONSA-FAC-KLS5B',
    name: 'Ruang Kelas V-B',
    building: 'Gedung Utama · Lantai 2',
    equipment: 'Proyektor LCD, Meja-Kursi & Lampu Kelas',
    category: 'Fasilitas Kelas / Toilet / Kantin',
    priorityRentan: false,
  },
  {
    code: 'MONSA-FAC-TOILET-DIS',
    name: 'Toilet Khusus Disabilitas',
    building: 'Gedung Utama · Lantai 1 (Akses Ram)',
    equipment: 'Pegangan Tangan, Kran Air & Pintu Akses Kursi Roda',
    category: 'Fasilitas Kelas / Toilet / Kantin',
    priorityRentan: true,
  },
  {
    code: 'MONSA-FAC-TOILET-SISWA',
    name: 'Toilet Siswa Bagian Barat',
    building: 'Sayap Barat · Lantai 1',
    equipment: 'Kunci Pintu, Sanitasi Air & Ventilasi',
    category: 'Fasilitas Kelas / Toilet / Kantin',
    priorityRentan: false,
  },
  {
    code: 'MONSA-FAC-PERPUS',
    name: 'Perpustakaan & Sudut Baca',
    building: 'Gedung B · Lantai 1',
    equipment: 'Rak Buku, AC Ruangan & Meja Baca',
    category: 'Fasilitas Kelas / Toilet / Kantin',
    priorityRentan: false,
  },
  {
    code: 'MONSA-FAC-LABKOM',
    name: 'Lab Komputer & Perangkat TIK',
    building: 'Gedung B · Lantai 2',
    equipment: 'Komputer Siswa, Proyektor & Jaringan Wi-Fi',
    category: 'Fasilitas Kelas / Toilet / Kantin',
    priorityRentan: false,
  },
  {
    code: 'MONSA-FAC-KANTIN',
    name: 'Kantin Sehat Sekolah',
    building: 'Area Tengah Sekolah',
    equipment: 'Meja Makan, Wastafel & Kebersihan Jajanan',
    category: 'Fasilitas Kelas / Toilet / Kantin',
    priorityRentan: false,
  },
  {
    code: 'MONSA-FAC-UKS',
    name: 'Ruang UKS & P3K Sekolah',
    building: 'Gedung Utama · Lantai 1',
    equipment: 'Tempat Tidur Pasien, Kotak P3K & Termometer',
    category: 'Fasilitas Kelas / Toilet / Kantin',
    priorityRentan: false,
  },
  {
    code: 'MONSA-FAC-INKLUSI',
    name: 'Ruang Sumber & Pendampingan Inklusi',
    building: 'Gedung Utama · Lantai 1',
    equipment: 'Alat Peraga Inklusi & Ruang Konsultasi Ramah Anak',
    category: 'Layanan Guru / Kelas Inklusi / TU',
    priorityRentan: true,
  },
  {
    code: 'MONSA-FAC-TU',
    name: 'Loket PTSP & Tata Usaha Prioritas',
    building: 'Gedung Utama · Lantai 1 (Jalan Landai)',
    equipment: 'Loket Pelayanan, Komputer TU & Kursi Tunggu Prioritas',
    category: 'Layanan Guru / Kelas Inklusi / TU',
    priorityRentan: false,
  },
  {
    code: 'MONSA-FAC-LAPANGAN',
    name: 'Halaman Upacara & Area Bermain Anak',
    building: 'Lapangan Tengah Sekolah',
    equipment: 'Tiang Bendera, Pengeras Suara & Permainan Anak',
    category: 'Fasilitas Kelas / Toilet / Kantin',
    priorityRentan: false,
  },
  {
    code: 'MONSA-FAC-GERBANG',
    name: 'Gerbang Utama & Pos Piket Keamanan',
    building: 'Jl. R.W. Monginsidi No. 13 (Parkir Disabilitas)',
    equipment: 'Pagar Gerbang, Parkir Khusus & Buku Tamu Piket',
    category: 'Perundungan / Bullying (TPPK)',
    priorityRentan: false,
  },
];

const FACILITY_BY_CODE = new Map(
  SCHOOL_FACILITY_QR_REGISTRY.map((item) => [item.code.toUpperCase(), item])
);

const ALLOWED_CATEGORIES = new Set([
  'Perundungan / Bullying (TPPK)',
  'Pungutan / Seragam Sekolah',
  'Fasilitas Kelas / Toilet / Kantin',
  'Layanan Guru / Kelas Inklusi / TU',
  'Bantuan Seragam / PIP / Beasiswa',
  'Saran & Aspirasi Sekolah',
]);

export function sanitizeQrField(value, maxLength = 140) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  let cleaned = '';
  for (const ch of String(value)) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127 || ch === '<' || ch === '>') {
      cleaned += ' ';
    } else {
      cleaned += ch;
    }
  }
  return cleaned.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

export function findFacilityByCode(code) {
  const normalized = sanitizeQrField(code, 64).toUpperCase();
  if (!normalized) return null;
  return FACILITY_BY_CODE.get(normalized) || null;
}

export function buildFacilityLocationLabel(facility) {
  if (!facility) return '';
  const parts = [];
  if (facility.name) parts.push(facility.name);
  if (facility.building) parts.push(`(${facility.building})`);
  if (facility.equipment) parts.push(`— ${facility.equipment}`);
  const base = parts.join(' ').trim();
  if (facility.code && facility.code !== 'QR-CUSTOM') {
    return `${base} [QR: ${facility.code}]`.trim();
  }
  return base;
}

export function buildFacilityQrPayload(facility, originUrl = '') {
  const code = sanitizeQrField(facility?.code || '', 64).toUpperCase();
  if (!code) return '';
  if (originUrl && /^https?:\/\//i.test(originUrl)) {
    const cleanBase = originUrl.replace(/[?#].*$/, '');
    return `${cleanBase}?fasilitas=${encodeURIComponent(code)}`;
  }
  return `monsa://facility/${encodeURIComponent(code)}`;
}

function buildResultFromRegistry(entry, extra = {}, rawValue = '') {
  const merged = {
    code: entry.code,
    name: sanitizeQrField(extra.name || entry.name, 120),
    building: sanitizeQrField(extra.building || entry.building, 120),
    equipment: sanitizeQrField(extra.equipment || entry.equipment, 140),
    category: ALLOWED_CATEGORIES.has(extra.category) ? extra.category : entry.category,
    priorityRentan: Boolean(entry.priorityRentan || extra.priorityRentan),
    isKnownFacility: true,
    rawValue: sanitizeQrField(rawValue, 240),
  };
  return {
    ok: true,
    facility: {
      ...merged,
      locationDetail: buildFacilityLocationLabel(merged),
    },
  };
}

function buildCustomResult({ code, name, building, equipment, category, priorityRentan }, rawValue) {
  const cleanName = sanitizeQrField(name, 120);
  if (!cleanName) {
    return {
      ok: false,
      error: 'Kode QR tidak berisi informasi lokasi atau fasilitas yang valid.',
    };
  }
  const cleanCode = sanitizeQrField(code || 'QR-CUSTOM', 48).toUpperCase() || 'QR-CUSTOM';
  const cleanBuilding = sanitizeQrField(building || '', 120);
  const cleanEquipment = sanitizeQrField(equipment || '', 140);
  const resolvedCategory = ALLOWED_CATEGORIES.has(category)
    ? category
    : 'Fasilitas Kelas / Toilet / Kantin';
  const facility = {
    code: cleanCode,
    name: cleanName,
    building: cleanBuilding,
    equipment: cleanEquipment,
    category: resolvedCategory,
    priorityRentan: Boolean(priorityRentan),
    isKnownFacility: false,
    rawValue: sanitizeQrField(rawValue, 240),
  };
  return {
    ok: true,
    facility: {
      ...facility,
      locationDetail: buildFacilityLocationLabel(facility),
    },
  };
}

/**
 * Safely parse and sanitize scanned QR payloads into a school facility/equipment link.
 * Supports:
 * - Registry codes (e.g. "MONSA-FAC-TOILET-DIS")
 * - Custom URI scheme ("monsa://facility/MONSA-FAC-KLS4A?equipment=Kipas%20Angin")
 * - HTTP(S) deep links ("https://school.app/?fasilitas=MONSA-FAC-LABKOM&alat=Proyektor")
 * - JSON asset payloads ({"code":"...","name":"...","building":"...","equipment":"..."})
 * - Pipe-delimited labels ("FAC|INV-01|Lab Komputer|Proyektor Epson #2")
 * - Plain-text equipment/room tags ("Ruang Kelas 3B - Kipas Angin #2")
 */
export function parseFacilityQrPayload(rawInput) {
  const raw = typeof rawInput === 'string' ? rawInput.trim() : '';
  if (!raw) {
    return { ok: false, error: 'Kode QR kosong atau tidak terbaca.' };
  }

  // Reject unsafe executable/data URI schemes
  if (/^(javascript|vbscript|data|file):/i.test(raw)) {
    return {
      ok: false,
      error: 'Format QR tidak didukung demi keamanan aplikasi.',
    };
  }

  // 1. Direct registry code match
  const directMatch = findFacilityByCode(raw);
  if (directMatch) {
    return buildResultFromRegistry(directMatch, {}, raw);
  }

  // 2. JSON payload
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const code = parsed.code || parsed.facility_code || parsed.id || parsed.kode || '';
        const known = findFacilityByCode(code);
        const extra = {
          name: parsed.name || parsed.facility_name || parsed.lokasi || parsed.location || '',
          building: parsed.building || parsed.gedung || parsed.floor || '',
          equipment: parsed.equipment || parsed.alat || parsed.asset || parsed.peralatan || '',
          category: parsed.category || parsed.kategori || '',
          priorityRentan: Boolean(parsed.priorityRentan || parsed.priority_rentan),
        };
        if (known) {
          return buildResultFromRegistry(known, extra, raw);
        }
        return buildCustomResult(
          {
            code: code || 'QR-ASET',
            name: extra.name || code,
            building: extra.building,
            equipment: extra.equipment,
            category: extra.category,
            priorityRentan: extra.priorityRentan,
          },
          raw
        );
      }
    } catch {
      return { ok: false, error: 'Format JSON pada kode QR fasilitas tidak valid.' };
    }
  }

  // 3. monsa://facility/... or monsa:facility:...
  const monsaUriMatch = raw.match(/^monsa:(?:\/\/)?facility[/:]([^?#]+)(?:\?(.+))?$/i);
  if (monsaUriMatch) {
    let codePart;
    try {
      codePart = decodeURIComponent(monsaUriMatch[1]);
    } catch {
      codePart = monsaUriMatch[1];
    }
    const params = new URLSearchParams(monsaUriMatch[2] || '');
    const extra = {
      name: params.get('name') || params.get('lokasi') || '',
      building: params.get('building') || params.get('gedung') || '',
      equipment: params.get('equipment') || params.get('alat') || '',
      category: params.get('category') || params.get('kategori') || '',
    };
    const known = findFacilityByCode(codePart);
    if (known) return buildResultFromRegistry(known, extra, raw);
    return buildCustomResult(
      {
        code: codePart,
        name: extra.name || codePart,
        building: extra.building,
        equipment: extra.equipment,
        category: extra.category,
      },
      raw
    );
  }

  // 4. HTTP(S) URL with facility query parameters
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      const code =
        url.searchParams.get('fasilitas') ||
        url.searchParams.get('facility') ||
        url.searchParams.get('fac') ||
        url.searchParams.get('asset') ||
        url.searchParams.get('kode') ||
        '';
      const extra = {
        name: url.searchParams.get('lokasi') || url.searchParams.get('location') || url.searchParams.get('name') || '',
        building: url.searchParams.get('gedung') || url.searchParams.get('building') || '',
        equipment: url.searchParams.get('alat') || url.searchParams.get('equipment') || '',
        category: url.searchParams.get('kategori') || url.searchParams.get('category') || '',
      };
      const known = findFacilityByCode(code);
      if (known) return buildResultFromRegistry(known, extra, raw);
      if (code || extra.name) {
        return buildCustomResult(
          {
            code: code || 'QR-URL',
            name: extra.name || code,
            building: extra.building,
            equipment: extra.equipment,
            category: extra.category,
          },
          raw
        );
      }
      return {
        ok: false,
        error: 'Tautan QR ini tidak memuat kode fasilitas atau lokasi sekolah.',
      };
    } catch {
      return { ok: false, error: 'URL pada kode QR tidak valid.' };
    }
  }

  // 5. Pipe-delimited school asset label: FAC|CODE|NAME|EQUIPMENT|BUILDING
  if (raw.includes('|')) {
    const parts = raw.split('|').map((p) => p.trim());
    const startIndex = /^(FAC|MONSA|ASET|INV)$/i.test(parts[0]) ? 1 : 0;
    const code = parts[startIndex] || '';
    const name = parts[startIndex + 1] || '';
    const equipment = parts[startIndex + 2] || '';
    const building = parts[startIndex + 3] || '';
    const known = findFacilityByCode(code);
    if (known) {
      return buildResultFromRegistry(known, { name, equipment, building }, raw);
    }
    return buildCustomResult(
      {
        code: code || 'QR-ASET',
        name: name || code,
        building,
        equipment,
      },
      raw
    );
  }

  // 6. Plain-text facility/equipment label (e.g. "Proyektor Kelas 6A - SN 4421")
  const sanitizedPlain = sanitizeQrField(raw, 140);
  if (!sanitizedPlain) {
    return { ok: false, error: 'Kode QR tidak berisi teks lokasi yang terbaca.' };
  }
  return buildCustomResult(
    {
      code: 'QR-CUSTOM',
      name: sanitizedPlain,
      building: '',
      equipment: '',
    },
    raw
  );
}

export function isCameraQrScanSupported() {
  return Boolean(
    typeof navigator !== 'undefined' &&
      navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function'
  );
}

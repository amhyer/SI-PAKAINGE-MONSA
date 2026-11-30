import { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Camera,
  ChevronLeft,
  ChevronRight,
  Eye,
  MapPin,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import imgInklusi from '../assets/gallery/img_kegiatan_inklusi.jpg';
import imgUpacara from '../assets/gallery/img_kegiatan_upacara.jpg';
import imgPerpustakaan from '../assets/gallery/img_kegiatan_perpustakaan.jpg';
import imgForumOrtu from '../assets/gallery/img_kegiatan_forum_ortu.jpg';

export const GALLERY_CATEGORIES = [
  { id: 'all', label: 'Semua Kegiatan' },
  { id: 'pembelajaran', label: 'Pembelajaran' },
  { id: 'karakter', label: 'Karakter' },
  { id: 'literasi', label: 'Literasi' },
  { id: 'kemitraan', label: 'Kemitraan Ortu' },
];

export const SCHOOL_ACTIVITY_GALLERY_ITEMS = [
  {
    id: 'kelas-inklusi',
    category: 'pembelajaran',
    categoryLabel: 'Pembelajaran Inklusif',
    title: 'Pembelajaran Kelas Aktif & Ramah Anak',
    schedule: 'Senin – Sabtu · Kegiatan Inti',
    location: 'Ruang Kelas Unggulan & Inklusi',
    summary:
      'Pendampingan belajar interaktif yang adaptif bagi seluruh peserta didik termasuk siswa berkebutuhan khusus tanpa diskriminasi.',
    transparencyNote: 'Standar Layanan Inklusif · Perwali Makassar No. 68/2021',
    image: imgInklusi,
    alt: 'Guru mendampingi siswa SD Negeri Unggulan Mongisidi 1 belajar aktif di ruang kelas inklusif yang terang',
    badgeClass: 'bg-cyan-600/90 text-white',
  },
  {
    id: 'upacara-karakter',
    category: 'karakter',
    categoryLabel: 'Karakter & Kedisiplinan',
    title: 'Upacara Bendera & Apel Pagi Sekolah',
    schedule: 'Setiap Senin · 07.15 WITA',
    location: 'Lapangan Utama SDN Unggulan Mongisidi 1',
    summary:
      'Pembinaan kedisiplinan, semangat kebangsaan, serta penyampaian informasi kegiatan sekolah secara terbuka kepada seluruh warga sekolah.',
    transparencyNote: 'Penguatan Profil Pelajar Pancasila & Sekolah Ramah Anak',
    image: imgUpacara,
    alt: 'Siswa dan guru melaksanakan upacara bendera pagi dengan tertib di halaman sekolah yang asri',
    badgeClass: 'bg-[#0B2D52]/90 text-white',
  },
  {
    id: 'pojok-literasi',
    category: 'literasi',
    categoryLabel: 'Literasi & Perpustakaan',
    title: 'Gerakan Literasi & Pojok Baca Ramah Anak',
    schedule: 'Harian · 15 Menit Sebelum Belajar',
    location: 'Perpustakaan & Sudut Baca MONSA',
    summary:
      'Ruang baca terbuka yang nyaman untuk menumbuhkan minat baca, kreativitas, dan akses buku cerita berkualitas bagi seluruh jenjang kelas.',
    transparencyNote: 'Fasilitas Pendidikan Publik Bebas Pungutan (Gratis Rp 0)',
    image: imgPerpustakaan,
    alt: 'Siswa membaca buku cerita bersama guru di ruang perpustakaan sekolah yang cerah dan tertata rapi',
    badgeClass: 'bg-emerald-700/90 text-white',
  },
  {
    id: 'forum-ortu',
    category: 'kemitraan',
    categoryLabel: 'Kemitraan Orang Tua',
    title: 'Forum Komunikasi Orang Tua & Transparansi',
    schedule: 'Rutin Bulanan · Komite & Wali Murid',
    location: 'Ruang Pertemuan UPTD SPF SDN Unggulan Mongisidi 1',
    summary:
      'Dialog terbuka antara Kepala Sekolah, guru, dan orang tua untuk membahas program mutu layanan, tindak lanjut aspirasi, serta akuntabilitas sekolah.',
    transparencyNote: 'Forum Konsultasi Publik (FKP) & Evaluasi PEKPPP',
    image: imgForumOrtu,
    alt: 'Kepala sekolah, guru, dan perwakilan orang tua berdiskusi dalam forum transparansi di ruang rapat sekolah',
    badgeClass: 'bg-amber-700/90 text-white',
  },
];

export function filterSchoolGalleryItems(items, categoryId = 'all') {
  if (!Array.isArray(items)) return [];
  if (!categoryId || categoryId === 'all') return items;
  return items.filter((item) => item.category === categoryId);
}

export default function SchoolActivityGallery({ schoolName }) {
  const [activeCategory, setActiveCategory] = useState('all');
  const [selectedIndex, setSelectedIndex] = useState(null);

  const visibleItems = useMemo(
    () => filterSchoolGalleryItems(SCHOOL_ACTIVITY_GALLERY_ITEMS, activeCategory),
    [activeCategory]
  );

  const selectedItem =
    selectedIndex !== null && visibleItems[selectedIndex] ? visibleItems[selectedIndex] : null;

  useEffect(() => {
    if (selectedIndex === null) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setSelectedIndex(null);
      } else if (event.key === 'ArrowRight') {
        setSelectedIndex((prev) => (prev === null ? null : (prev + 1) % visibleItems.length));
      } else if (event.key === 'ArrowLeft') {
        setSelectedIndex((prev) =>
          prev === null ? null : (prev - 1 + visibleItems.length) % visibleItems.length
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedIndex, visibleItems.length]);

  const handleSelectCategory = (catId) => {
    setActiveCategory(catId);
    setSelectedIndex(null);
  };

  return (
    <section
      data-testid="school-activity-gallery"
      aria-label="Galeri Transparansi Aktivitas Sekolah"
      className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-200 inline-flex items-center gap-1">
              <Camera className="w-3 h-3" /> Galeri Aktivitas Sekolah
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
              <ShieldCheck className="w-3 h-3" /> Transparansi Publik
            </span>
          </div>
          <h3 className="text-sm font-extrabold text-[#0B2D52] leading-snug">
            Dokumentasi Kegiatan {schoolName || 'SDN Unggulan Mongisidi 1'}
          </h3>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Potret keterbukaan aktivitas pembelajaran, budaya literasi, pembinaan karakter, serta kolaborasi bersama orang tua murid.
          </p>
        </div>
        <span className="text-[10px] font-bold text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1 inline-flex items-center gap-1 shrink-0">
          <Sparkles className="w-3 h-3 text-cyan-700" /> {visibleItems.length} Dokumentasi
        </span>
      </div>

      {/* Category Filter Pills */}
      <div
        data-testid="gallery-filter-chips"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar"
        role="tablist"
        aria-label="Filter kategori kegiatan sekolah"
      >
        {GALLERY_CATEGORIES.map((cat) => {
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`gallery-filter-${cat.id}`}
              onClick={() => handleSelectCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition cursor-pointer border ${
                active
                  ? 'bg-[#0B2D52] text-white border-[#0B2D52] shadow-2xs'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-cyan-50/70 hover:text-[#0B2D52]'
              }`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Editorial Photo Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {visibleItems.map((item, idx) => (
          <article
            key={item.id}
            data-testid={`school-gallery-card-${item.id}`}
            className="group rounded-2xl border border-slate-200 bg-slate-50/50 overflow-hidden shadow-2xs hover:shadow-md hover:border-cyan-300 transition flex flex-col"
          >
            <button
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className="relative aspect-[4/3] w-full overflow-hidden bg-slate-200 text-left cursor-pointer focus:outline-none focus:ring-2 focus:ring-inset focus:ring-cyan-600"
              aria-label={`Perbesar dokumentasi ${item.title}`}
            >
              <img
                src={item.image}
                alt={item.alt}
                loading="lazy"
                className="w-full h-full object-cover group-hover:scale-[1.04] transition duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/10 to-transparent" />

              <span
                className={`absolute top-2.5 left-2.5 text-[10px] font-extrabold px-2.5 py-1 rounded-full backdrop-blur-xs shadow-xs ${item.badgeClass}`}
              >
                {item.categoryLabel}
              </span>

              <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-white/90 text-[#0B2D52] flex items-center justify-center shadow-xs opacity-90 group-hover:opacity-100 group-hover:scale-105 transition">
                <Eye className="w-3.5 h-3.5" />
              </span>

              <div className="absolute bottom-2.5 inset-x-3 flex items-center justify-between gap-2 text-white">
                <span className="text-[10px] font-bold inline-flex items-center gap-1 bg-black/35 backdrop-blur-xs px-2 py-0.5 rounded-lg">
                  <CalendarDays className="w-3 h-3 text-cyan-200" /> {item.schedule}
                </span>
              </div>
            </button>

            <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2.5">
              <div className="space-y-1">
                <h4 className="text-xs font-extrabold text-[#0B2D52] leading-snug group-hover:text-[#0E7490] transition">
                  {item.title}
                </h4>
                <p className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">
                  {item.summary}
                </p>
              </div>

              <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                <span className="inline-flex items-center gap-1 font-semibold truncate">
                  <MapPin className="w-3 h-3 text-cyan-700 shrink-0" />
                  <span className="truncate">{item.location}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  className="text-[10px] font-extrabold text-[#0B2D52] hover:text-cyan-700 shrink-0 cursor-pointer"
                >
                  Detail →
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Lightbox Modal */}
      {selectedItem && (
        <div
          data-testid="school-gallery-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={`Detail dokumentasi ${selectedItem.title}`}
          onClick={() => setSelectedIndex(null)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 animate-[fadeIn_180ms_ease-out]"
          >
            <div className="relative aspect-[4/3] bg-slate-900">
              <img
                src={selectedItem.image}
                alt={selectedItem.alt}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setSelectedIndex(null)}
                aria-label="Tutup pratinjau foto"
                data-testid="gallery-lightbox-close-btn"
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-slate-950/70 hover:bg-slate-950 text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              {visibleItems.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIndex(
                        (prev) => (prev - 1 + visibleItems.length) % visibleItems.length
                      )
                    }
                    aria-label="Foto kegiatan sebelumnya"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-950/65 hover:bg-slate-950 text-white flex items-center justify-center transition cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIndex((prev) => (prev + 1) % visibleItems.length)}
                    aria-label="Foto kegiatan berikutnya"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-slate-950/65 hover:bg-slate-950 text-white flex items-center justify-center transition cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              <span
                className={`absolute bottom-3 left-3 text-[10px] font-extrabold px-2.5 py-1 rounded-full ${selectedItem.badgeClass}`}
              >
                {selectedItem.categoryLabel}
              </span>
              <span className="absolute bottom-3 right-3 text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-950/70 text-white">
                {selectedIndex + 1} / {visibleItems.length}
              </span>
            </div>

            <div className="p-4 sm:p-5 space-y-2.5">
              <div>
                <h4 className="text-sm font-extrabold text-[#0B2D52]">{selectedItem.title}</h4>
                <div className="flex flex-wrap items-center gap-3 mt-1 text-[11px] text-slate-500 font-semibold">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="w-3.5 h-3.5 text-cyan-700" /> {selectedItem.schedule}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-cyan-700" /> {selectedItem.location}
                  </span>
                </div>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">{selectedItem.summary}</p>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-bold text-emerald-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{selectedItem.transparencyNote}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

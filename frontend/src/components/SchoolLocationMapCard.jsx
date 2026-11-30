import { useState } from 'react';
import { ExternalLink, Layers, MapPin, Navigation, School } from 'lucide-react';

const SCHOOL_LOCATION_POIS = [
  {
    id: 'main_campus',
    label: 'Kampus Utama',
    title: 'UPTD SPF SD Negeri Unggulan Mongisidi 1 Makassar',
    snippet: 'Jl. R.W. Monginsidi No. 13, Maricaya Baru, Kec. Makassar, Kota Makassar 90142',
    lat: -5.1494,
    lng: 119.4209,
  },
  {
    id: 'accessible_gate',
    label: 'Gerbang Inklusif',
    title: 'Akses Gerbang & Drop-Off Inklusif (LAKSA+)',
    snippet: 'Area antar-jemput & pendampingan prioritas penyandang disabilitas & kelompok rentan',
    lat: -5.14925,
    lng: 119.42072,
  },
  {
    id: 'monginsidi_corridor',
    label: 'Koridor Jl. R.W. Monginsidi',
    title: 'Koridor Zona Selamat Sekolah (ZoSS)',
    snippet: 'Jalur utama angkutan kota & pengawasan keselamatan siswa depan sekolah',
    lat: -5.14965,
    lng: 119.42125,
  },
];

const MAP_LAYERS = [
  { id: 'm', label: 'Standar' },
  { id: 'k', label: 'Satelit' },
  { id: 'h', label: 'Hibrida' },
];

export default function SchoolLocationMapCard({ school }) {
  const [selectedPoiId, setSelectedPoiId] = useState(SCHOOL_LOCATION_POIS[0].id);
  const [layer, setLayer] = useState('m');

  const activePoi =
    SCHOOL_LOCATION_POIS.find((p) => p.id === selectedPoiId) || SCHOOL_LOCATION_POIS[0];

  const embedUrl = `https://maps.google.com/maps?q=${activePoi.lat},${activePoi.lng}&ll=${activePoi.lat},${activePoi.lng}&z=17&t=${layer}&hl=id&output=embed`;
  const openMapsUrl = `https://www.google.com/maps/search/?api=1&query=${activePoi.lat},${activePoi.lng}`;
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${SCHOOL_LOCATION_POIS[0].lat},${SCHOOL_LOCATION_POIS[0].lng}`;

  return (
    <section
      data-testid="beranda-web-school-map-card"
      aria-label="Peta Lokasi Sekolah Interaktif"
      className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-200 inline-flex items-center gap-1">
            <MapPin className="w-3 h-3" /> Lokasi Sekolah Interaktif
          </span>
          <h3 className="text-sm font-extrabold text-[#0B2D52]">
            {school?.name || 'UPTD SPF SD Negeri Unggulan Mongisidi 1 Makassar'}
          </h3>
          <p className="text-[11px] text-slate-600">
            {school?.address ||
              'Jl. R.W. Monginsidi No. 13, Maricaya Baru, Kec. Makassar, Kota Makassar 90142'}
          </p>
        </div>

        <div className="inline-flex items-center gap-1 bg-slate-100 rounded-xl p-1">
          <Layers className="w-3.5 h-3.5 text-slate-500 ml-1" />
          {MAP_LAYERS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setLayer(opt.id)}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                layer === opt.id
                  ? 'bg-[#0B2D52] text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        {SCHOOL_LOCATION_POIS.map((poi) => {
          const active = poi.id === activePoi.id;
          return (
            <button
              key={poi.id}
              type="button"
              onClick={() => setSelectedPoiId(poi.id)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap border transition cursor-pointer inline-flex items-center gap-1.5 ${
                active
                  ? 'bg-cyan-50 border-[#0B2D52] text-[#0B2D52]'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              <School className="w-3.5 h-3.5" /> {poi.label}
            </button>
          );
        })}
      </div>

      <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 aspect-[16/10] sm:aspect-[16/9]">
        <iframe
          title={`Google Maps ${activePoi.title}`}
          src={embedUrl}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          className="w-full h-full border-0"
          allowFullScreen
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <p className="text-[11px] text-slate-600 leading-snug flex-1 min-w-[200px]">
          <strong className="text-[#0B2D52]">{activePoi.title}:</strong> {activePoi.snippet}
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl bg-[#0B2D52] hover:bg-[#0F4C75] text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 transition"
          >
            <Navigation className="w-3.5 h-3.5" /> Petunjuk Rute
          </a>
          <a
            href={openMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0B2D52] text-[11px] font-bold inline-flex items-center gap-1.5 transition"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Google Maps
          </a>
        </div>
      </div>
    </section>
  );
}

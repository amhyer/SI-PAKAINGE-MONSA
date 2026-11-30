import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, PieChart as PieChartIcon, LayoutGrid, X } from 'lucide-react';
import {
  STATUS_CHART_COLORS,
  buildComplaintStatusPieData,
  buildComplaintTrendBarData,
  buildStatusSummaryFromRecap,
} from '../utils/complaintChartData';

function BarTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-2xl bg-[#0B2D52] text-white px-3 py-2 text-[11px] shadow-lg border border-cyan-400/30 space-y-1">
      <p className="font-extrabold text-cyan-100">{row.fullLabel || row.label}</p>
      <p className="font-bold">Total Masuk: {row.total} pengaduan</p>
      <div className="space-y-0.5 text-[10px] pt-0.5 border-t border-white/15">
        <p className="text-emerald-300">Selesai: {row.selesai}</p>
        <p className="text-cyan-200">Diproses: {row.diproses}</p>
        {row.terkirim > 0 && <p className="text-amber-300">Terkirim: {row.terkirim}</p>}
      </div>
    </div>
  );
}

function PieTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-2xl bg-[#0B2D52] text-white px-3 py-2 text-[11px] shadow-lg border border-cyan-400/30">
      <p className="font-extrabold text-cyan-100">{item.name}</p>
      <p className="font-bold mt-0.5">
        {item.value} pengaduan ({item.percentage}%)
      </p>
    </div>
  );
}

export default function ComplaintStatsCharts({
  complaints = [],
  stats = null,
  publicRecap = null,
  selectedDayKey = '',
  onSelectDay,
  onSelectStatus,
  compact = false,
}) {
  const [viewMode, setViewMode] = useState('both'); // 'both' | 'bar' | 'pie'

  const statusSummary = useMemo(
    () => buildStatusSummaryFromRecap({ complaints, stats, publicRecap }),
    [complaints, stats, publicRecap]
  );

  const pieData = useMemo(
    () => buildComplaintStatusPieData(statusSummary),
    [statusSummary]
  );

  const barDataset = useMemo(
    () => buildComplaintTrendBarData(complaints, new Date(), publicRecap),
    [complaints, publicRecap]
  );

  const selectedDayBucket = useMemo(
    () =>
      selectedDayKey
        ? barDataset.items.find((item) => item.dateKey === selectedDayKey) || null
        : null,
    [barDataset.items, selectedDayKey]
  );

  const showBar = viewMode === 'both' || viewMode === 'bar';
  const showPie = viewMode === 'both' || viewMode === 'pie';
  const chartHeight = compact ? 185 : 215;

  return (
    <div
      data-testid="recharts-stats-dashboard"
      className="space-y-3"
    >
      {/* Header & Chart Type Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-extrabold text-[#0B2D52] inline-flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-[#0E7490]" />
            Visualisasi Tren &amp; Status Pengaduan
          </span>
          {selectedDayBucket && onSelectDay && (
            <button
              type="button"
              onClick={() => onSelectDay('')}
              data-testid="recharts-clear-day-filter"
              className="text-[10px] font-bold text-[#0B2D52] bg-cyan-50 border border-cyan-200 px-2 py-0.5 rounded-full inline-flex items-center gap-1 cursor-pointer"
            >
              {selectedDayBucket.fullLabel}
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        <div
          className="inline-flex items-center gap-1 bg-slate-100 rounded-xl p-1"
          role="tablist"
          aria-label="Pilih jenis grafik statistik"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'both'}
            data-testid="recharts-mode-all"
            onClick={() => setViewMode('both')}
            className={`px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
              viewMode === 'both'
                ? 'bg-[#0B2D52] text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3 h-3" /> Semua
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'bar'}
            data-testid="recharts-mode-bar"
            onClick={() => setViewMode('bar')}
            className={`px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
              viewMode === 'bar'
                ? 'bg-[#0B2D52] text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 className="w-3 h-3" /> Batang
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'pie'}
            data-testid="recharts-mode-pie"
            onClick={() => setViewMode('pie')}
            className={`px-2 py-1 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
              viewMode === 'pie'
                ? 'bg-[#0B2D52] text-white shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <PieChartIcon className="w-3 h-3" /> Pie Chart
          </button>
        </div>
      </div>

      {/* Charts Grid */}
      <div
        className={`grid gap-3 ${
          showBar && showPie ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {/* Grafik Batang: Tren Pengaduan Masuk */}
        {showBar && (
          <div
            data-testid="recharts-trend-bar-card"
            className="rounded-2xl bg-slate-50/80 border border-slate-200 p-3 space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-[11px] font-extrabold text-[#0B2D52]">
                  {barDataset.title}
                </h4>
                <p className="text-[10px] text-slate-500">{barDataset.subtitle}</p>
              </div>
              {onSelectDay && barDataset.mode === 'daily' && (
                <span className="text-[9px] font-semibold text-slate-500 shrink-0">
                  Ketuk batang untuk filter
                </span>
              )}
            </div>

            <div className="w-full" style={{ height: chartHeight }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={barDataset.items}
                  margin={{ top: 8, right: 6, left: -24, bottom: 2 }}
                  onClick={(state) => {
                    if (!onSelectDay || barDataset.mode !== 'daily') return;
                    const clickedKey = state?.activePayload?.[0]?.payload?.dateKey;
                    if (clickedKey) {
                      onSelectDay((prev) => (prev === clickedKey ? '' : clickedKey));
                    }
                  }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: '#475569', fontWeight: 600 }}
                    axisLine={{ stroke: '#CBD5E1' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<BarTooltip />} cursor={{ fill: 'rgba(14, 116, 144, 0.08)' }} />
                  <Bar
                    dataKey="selesai"
                    name="Selesai"
                    stackId="status"
                    fill={STATUS_CHART_COLORS.selesai}
                    radius={[0, 0, 4, 4]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="diproses"
                    name="Diproses"
                    stackId="status"
                    fill={STATUS_CHART_COLORS.diproses}
                    radius={[0, 0, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="terkirim"
                    name="Terkirim"
                    stackId="status"
                    fill={STATUS_CHART_COLORS.terkirim}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-[10px] font-bold text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-2.5 h-2.5 rounded-xs"
                  style={{ backgroundColor: STATUS_CHART_COLORS.selesai }}
                />
                Selesai
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-2.5 h-2.5 rounded-xs"
                  style={{ backgroundColor: STATUS_CHART_COLORS.diproses }}
                />
                Diproses
              </span>
              <span className="inline-flex items-center gap-1">
                <span
                  className="w-2.5 h-2.5 rounded-xs"
                  style={{ backgroundColor: STATUS_CHART_COLORS.terkirim }}
                />
                Terkirim
              </span>
            </div>
          </div>
        )}

        {/* Grafik Lingkaran (Pie / Donut): Status Penyelesaian */}
        {showPie && (
          <div
            data-testid="recharts-status-pie-card"
            className="rounded-2xl bg-slate-50/80 border border-slate-200 p-3 flex flex-col justify-between space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-[11px] font-extrabold text-[#0B2D52]">
                  Proporsi Status Penyelesaian
                </h4>
                <p className="text-[10px] text-slate-500">
                  Persentase penyelesaian dari {pieData.total} total pengaduan
                </p>
              </div>
              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                {pieData.completionRate}% Tuntas
              </span>
            </div>

            {pieData.activeSlices.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center text-center text-slate-500 text-[11px] bg-white/70 rounded-xl border border-dashed border-slate-300"
                style={{ height: chartHeight }}
              >
                <PieChartIcon className="w-6 h-6 text-slate-300 mb-1.5" />
                <p className="font-bold text-slate-600">Belum ada data pengaduan</p>
                <p className="text-[10px] text-slate-400">
                  Grafik status akan muncul otomatis saat laporan masuk.
                </p>
              </div>
            ) : (
              <div className="relative w-full" style={{ height: chartHeight }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData.activeSlices}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={compact ? 44 : 50}
                      outerRadius={compact ? 68 : 76}
                      paddingAngle={3}
                      cornerRadius={6}
                      onClick={(entry) => {
                        if (onSelectStatus && entry?.id) {
                          onSelectStatus(entry.id);
                        }
                      }}
                    >
                      {pieData.activeSlices.map((entry) => (
                        <Cell
                          key={entry.id}
                          fill={entry.color}
                          stroke="#FFFFFF"
                          strokeWidth={2}
                          className={onSelectStatus ? 'cursor-pointer' : undefined}
                        />
                      ))}
                    </Pie>
                    <Tooltip content={<PieTooltip />} />
                  </PieChart>
                </ResponsiveContainer>

                {/* Center Donut Metric */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-lg font-black text-[#0B2D52] leading-none">
                    {pieData.completionRate}%
                  </span>
                  <span className="text-[9px] font-bold text-slate-500 mt-0.5 uppercase tracking-wide">
                    Tuntas
                  </span>
                </div>
              </div>
            )}

            {/* Status Legend Pills */}
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              {pieData.allSlices.map((slice) => (
                <button
                  key={slice.id}
                  type="button"
                  disabled={!onSelectStatus}
                  onClick={() => onSelectStatus && onSelectStatus(slice.id)}
                  className={`rounded-xl bg-white border border-slate-200 px-2 py-1.5 text-center transition ${
                    onSelectStatus ? 'hover:border-cyan-400 cursor-pointer' : ''
                  }`}
                >
                  <div className="flex items-center justify-center gap-1 text-[10px] font-bold text-slate-600">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="truncate">{slice.name}</span>
                  </div>
                  <p className="text-xs font-black text-[#0B2D52] mt-0.5">
                    {slice.value}{' '}
                    <span className="text-[9px] font-bold text-slate-400">
                      ({slice.percentage}%)
                    </span>
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

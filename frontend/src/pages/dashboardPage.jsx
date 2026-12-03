import { useState, useMemo } from 'react';
import Sidebar from '../components/Sidebar';

const INITIAL_UPLOADS = [
  {
    id: 1,
    fileName: 'kasirq_caravan01_shift2_20241024.db',
    fileMeta: 'SQLite Database • 2.4 MB',
    fileType: 'db-warn',
    uploadTime: 'Hari ini, 15:42 WIB',
    shiftLabel: 'Shift Siang (Sedang Berjalan)',
    shiftActive: true,
    operator: 'Siti Rahmawati',
    role: 'Kasir Utama',
    online: true,
    rows: 146,
    status: 'anomaly',
    statusLabel: '4 Anomali Diskon',
  },
  {
    id: 2,
    fileName: 'rekap_shift1_pagi_20241024.xlsx',
    fileMeta: 'Excel Spreadsheet • 640 KB',
    fileType: 'xlsx',
    uploadTime: 'Hari ini, 12:05 WIB',
    shiftLabel: 'Shift Pagi (Tutup Sesi)',
    shiftActive: false,
    operator: 'Agus Wicaksono',
    role: 'Kasir Bantu',
    online: false,
    rows: 92,
    status: 'verified',
    statusLabel: 'Selesai (100%)',
  },
  {
    id: 3,
    fileName: 'kasirq_caravan01_closing_20241023.db',
    fileMeta: 'SQLite Database • 3.1 MB',
    fileType: 'db-ok',
    uploadTime: 'Kemarin, 21:10 WIB',
    shiftLabel: 'Closing Harian Lengkap',
    shiftActive: false,
    operator: 'Siti Rahmawati',
    role: 'Kasir Utama',
    online: false,
    rows: 189,
    status: 'verified',
    statusLabel: 'Selesai (100%)',
  },
];

const HOURLY_TRAFFIC = [
  { hour: '09.00', count: 12, height: '24%', isPeak: false, isForecast: false },
  { hour: '11.00', count: 28, height: '50%', isPeak: false, isForecast: false },
  { hour: '13.00', count: 58, height: '94%', isPeak: true, isForecast: false },
  { hour: '15.00', count: 34, height: '60%', isPeak: false, isForecast: false },
  { hour: '17.00', count: 24, height: '42%', isPeak: false, isForecast: false },
  { hour: '19.00', count: '~18', height: '32%', isPeak: false, isForecast: true },
];

export default function DashboardPage() {
  const [period, setPeriod] = useState('today');
  const [chartMode, setChartMode] = useState('hourly');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  // Simulasi perubahan KPI berdasarkan periode (siap dihubungkan ke GET /dashboard/summary)
  const revenueByPeriod = {
    today: 'Rp 3.845.000',
    week: 'Rp 24.120.000',
    month: 'Rp 98.450.000',
  };

  const filteredUploads = useMemo(() => {
    return INITIAL_UPLOADS.filter((item) => {
      const matchesSearch =
        item.fileName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.operator.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [searchQuery, statusFilter]);

  const handleReAnalyze = () => {
    setIsAnalyzing(true);
    setTimeout(() => {
      setIsAnalyzing(false);
      setShowToast(true);
      setTimeout(() => setShowToast(false), 3000);
    }, 800);
  };

  return (
    <div className="bg-[#f8f9ff] text-[#0b1c30] min-h-screen flex">
      {/* Sidebar dengan Label Teks */}
      <Sidebar onOpenGuide={() => setIsGuideOpen(true)} />

      {/* Main Viewport (pl-60 menyesuaikan lebar sidebar 240px) */}
      <div className="pl-60 flex-1 flex flex-col min-w-0">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-40 h-14 bg-[#f8f9ff]/90 backdrop-blur-md border-b border-slate-200/80 px-6 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-sm text-[#f97316] font-extrabold tracking-tight">
              Sun Orange Caravan
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Date Pill */}
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#eff4ff] text-xs text-[#584237] font-mono-num border border-slate-200/70">
              <span className="material-symbols-outlined text-[15px]">
                calendar_today
              </span>
              <span>Kamis, 24 Okt 2024</span>
              <span className="text-slate-300">•</span>
              <span className="text-[#0b1c30] font-bold">15:42 WIB</span>
            </div>
            
            {/* Notification Bell */}
            <button
              type="button"
              title="Notifikasi Baru"
              className="relative p-2 rounded-xl text-[#584237] hover:bg-[#e5eeff] hover:text-[#0b1c30] transition-colors"
            >
              <span className="material-symbols-outlined text-[20px]">
                notifications
              </span>
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-orange-500 ring-2 ring-[#f8f9ff]"></span>
            </button>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="p-6 max-w-[1600px] w-full mx-auto space-y-5">
          {/* ROW 1: 3 Columns Layout (2 Cols Executive Summary + 1 Col Anomaly Alert) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* TILE 1 (SPAN 2 COLS): Executive Summary */}
            <div className="lg:col-span-2 bg-gradient-to-br from-amber-50/90 via-orange-50/50 to-white p-6 rounded-2xl border border-orange-200/80 shadow-sm relative overflow-hidden flex flex-col justify-between">
              <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-orange-200/30 blur-2xl pointer-events-none"></div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-[#f97316] text-white shadow-sm">
                      <span className="material-symbols-outlined text-[16px]">
                        auto_awesome
                      </span>
                    </span>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#9d4300]">
                      EXECUTIVE SUMMARY • SHIFT 2
                    </span>
                  </div>

                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/80 border border-orange-200 text-orange-800 text-[11px] font-semibold">
                    <span className="material-symbols-outlined text-[13px] text-orange-600">
                      psychology
                    </span>
                    Powered by Gemini AI
                  </span>
                </div>

                {/* Total Pendapatan Callout */}
                <div className="flex flex-wrap items-baseline gap-3 mb-2.5">
                  <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">
                    TOTAL PENDAPATAN:
                  </span>
                  <span className="font-mono-num text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight">
                    {revenueByPeriod[period]}
                  </span>
                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-100/90 text-emerald-800 text-xs font-bold font-mono-num">
                    <span className="material-symbols-outlined text-[13px]">
                      arrow_upward
                    </span>
                    +14.2%
                  </span>
                </div>

                {/* Narrative */}
                <p className="text-sm text-slate-700 leading-relaxed">
                  Ringkasan Penjualan Sun Orange Caravan: Penjualan Caravan #01
                  melonjak pesat. Menu{' '}
                  <span className="font-bold text-orange-700">Triple Magic</span>{' '}
                  memimpin dengan{' '}
                  <span className="font-semibold text-slate-900">114 cup</span>.
                  Pembayaran QRIS sangat dominan (
                  <span className="font-semibold text-sky-700">68%</span>).
                  Mohon tinjau{' '}
                  <a
                    href="#tabel-unggahan"
                    className="font-bold text-amber-700 underline decoration-amber-400"
                  >
                    4 transaksi anomali
                  </a>{' '}
                  diskon manual sebelum closing shift malam.
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-orange-200/60 flex items-center justify-between text-xs">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[15px] text-emerald-600">
                    check_circle
                  </span>
                  142 dari 146 transaksi sinkron sempurna
                </span>

                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={handleReAnalyze}
                  className="inline-flex items-center gap-1 text-[#9d4300] hover:text-orange-700 font-semibold transition-colors disabled:opacity-60"
                >
                  <span
                    className={`material-symbols-outlined text-[15px] ${
                      isAnalyzing ? 'animate-spin' : ''
                    }`}
                  >
                    sync
                  </span>
                  <span>{isAnalyzing ? 'Menganalisis...' : 'Analisis Ulang'}</span>
                </button>
              </div>
            </div>

            {/* TILE 2 (1 COL): Anomaly Alert Tile */}
            <div className="bg-white p-5 rounded-2xl border border-amber-300 shadow-sm relative overflow-hidden flex flex-col justify-between bg-gradient-to-b from-amber-50/40 to-white">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center">
                    <span className="material-symbols-outlined text-[24px]">
                      warning
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                    Perlu Tinjauan
                  </span>
                </div>

                <div className="flex items-baseline gap-2 mb-1.5">
                  <span className="font-mono-num text-3xl font-extrabold text-amber-700">
                    4
                  </span>
                  <span className="text-xs font-bold text-slate-700">
                    Data Perlu Diperiksa
                  </span>
                </div>

                <p className="text-xs text-slate-500 leading-relaxed">
                  3 ketidaksesuaian nominal diskon kasir &amp; 1 baris input item
                  kosong terdeteksi pada batch 15:42 WIB.
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-amber-100 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-amber-700">
                  Shift Siang Aktif
                </span>
                <a
                  href="#tabel-unggahan"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#f59e0b] hover:bg-amber-600 text-white text-xs font-bold shadow-sm transition-colors"
                >
                  <span>Tinjau Sekarang</span>
                  <span className="material-symbols-outlined text-[14px]">
                    arrow_forward
                  </span>
                </a>
              </div>
            </div>
          </div>

          {/* ROW 2: 4 Columns Grid (Volume Penjualan, Distribusi Waktu 2 Cols, Metode Pembayaran) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* TILE 3 (1 COL): Volume Penjualan */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    VOLUME PENJUALAN
                  </span>
                  <span className="p-1.5 rounded-lg bg-sky-50 text-sky-600">
                    <span className="material-symbols-outlined text-[18px]">
                      local_bar
                    </span>
                  </span>
                </div>

                <div className="flex items-baseline gap-2 mb-4">
                  <span className="font-mono-num text-3xl font-extrabold text-slate-900">
                    218
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    Cup Terjual
                  </span>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div>
                    <div className="flex justify-between text-slate-600 mb-1">
                      <span>Triple Magic</span>
                      <span className="font-bold text-slate-900">
                        114 Cup (52%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="bg-orange-500 h-full rounded-full"
                        style={{ width: '52%' }}
                      ></div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-600 mb-1">
                      <span>Ocean Smooth Bowl</span>
                      <span className="font-bold text-slate-900">
                        76 Cup (35%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="bg-amber-400 h-full rounded-full"
                        style={{ width: '35%' }}
                      ></div>
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-600 mb-1">
                      <span>Creamy Pink</span>
                      <span className="font-bold text-slate-900">
                        28 Cup (13%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="bg-emerald-500 h-full rounded-full"
                        style={{ width: '13%' }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                <span>Rata-rata order:</span>
                <span className="font-bold text-slate-800">
                  2 cup / transaksi
                </span>
              </div>
            </div>

            {/* TILE 4 (SPAN 2 COLS): Distribusi Waktu & Kecepatan */}
            <div className="md:col-span-2 lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2 mb-2">
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                      DISTRIBUSI WAKTU &amp; KECEPATAN
                    </span>
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-orange-100 text-orange-700 text-[10px] font-bold">
                      Peak: 13:00 WIB
                    </span>
                  </div>
                  <h3 className="text-base text-slate-900 font-bold">
                    Puncak Lonjakan Transaksi Kasir
                  </h3>
                </div>

                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[11px]">
                  <button
                    type="button"
                    onClick={() => setChartMode('hourly')}
                    className={`px-2.5 py-0.5 rounded transition-all ${
                      chartMode === 'hourly'
                        ? 'bg-white text-slate-800 font-bold shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Per Jam
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMode('shift')}
                    className={`px-2.5 py-0.5 rounded transition-all ${
                      chartMode === 'shift'
                        ? 'bg-white text-slate-800 font-bold shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    Shift
                  </button>
                </div>
              </div>

              {/* Bar Chart */}
              <div className="pt-4 pb-2">
                <div className="flex items-end justify-between h-32 gap-3 px-2">
                  {HOURLY_TRAFFIC.map((bar) => (
                    <div
                      key={bar.hour}
                      className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group"
                    >
                      <span
                        className={`font-mono-num text-[11px] transition-all ${
                          bar.isPeak
                            ? 'text-orange-600 font-extrabold'
                            : bar.isForecast
                            ? 'text-slate-400 italic'
                            : 'text-slate-500 group-hover:font-bold'
                        }`}
                      >
                        {bar.count}
                      </span>

                      {bar.isPeak ? (
                        <div
                          className="w-full bg-gradient-to-t from-orange-500 to-amber-400 rounded-t-md shadow-sm relative group-hover:brightness-105 transition-all"
                          style={{ height: bar.height }}
                        >
                          <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-white ring-2 ring-orange-500"></div>
                        </div>
                      ) : bar.isForecast ? (
                        <div
                          className="w-full border-2 border-dashed border-slate-200 rounded-t-md group-hover:border-orange-300 transition-colors"
                          style={{ height: bar.height }}
                        ></div>
                      ) : (
                        <div
                          className="w-full bg-slate-100 rounded-t-md group-hover:bg-orange-300 transition-colors"
                          style={{ height: bar.height }}
                        ></div>
                      )}

                      <span
                        className={`font-mono-num text-[10px] ${
                          bar.isPeak
                            ? 'text-orange-600 font-bold'
                            : 'text-slate-400 group-hover:text-slate-700'
                        }`}
                      >
                        {bar.hour}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-100 flex items-center text-xs text-slate-500">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-orange-500"></span>
                  Jam makan siang menyumbang 41% dari seluruh transaksi
                </span>
              </div>
            </div>

            {/* TILE 5 (1 COL): Metode Pembayaran Donut */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                    METODE PEMBAYARAN
                  </span>
                  <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600">
                    <span className="material-symbols-outlined text-[18px]">
                      payments
                    </span>
                  </span>
                </div>

                {/* SVG Donut Chart */}
                <div className="flex items-center justify-center my-3">
                  <div className="relative w-24 h-24 flex items-center justify-center">
                    <svg
                      className="w-full h-full transform -rotate-90"
                      viewBox="0 0 36 36"
                    >
                      <circle
                        className="stroke-slate-100"
                        cx="18"
                        cy="18"
                        fill="none"
                        r="15.5"
                        strokeWidth="3.5"
                      ></circle>
                      <circle
                        className="stroke-sky-500"
                        cx="18"
                        cy="18"
                        fill="none"
                        r="15.5"
                        strokeDasharray="66 100"
                        strokeLinecap="round"
                        strokeWidth="3.5"
                      ></circle>
                      <circle
                        className="stroke-orange-500"
                        cx="18"
                        cy="18"
                        fill="none"
                        r="15.5"
                        strokeDasharray="31 100"
                        strokeDashoffset="-66"
                        strokeLinecap="round"
                        strokeWidth="3.5"
                      ></circle>
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="font-bold text-xs text-slate-800">
                        QRIS
                      </span>
                      <span className="font-mono-num text-[11px] text-sky-600 font-extrabold">
                        68%
                      </span>
                    </div>
                  </div>
                </div>

                {/* Legend */}
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-sky-500"></span>
                      QRIS Statis &amp; EDC
                    </span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      Rp 2.614.600
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-orange-500"></span>
                      Setoran Tunai Kasir
                    </span>
                    <span className="font-mono-num font-semibold text-slate-900">
                      Rp 1.230.400
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ROW 3: Full-Width Table of Recent Uploads */}
          <div
            id="tabel-unggahan"
            className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col"
          >
            {/* Toolbar */}
            <div className="p-5 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-50 text-[#9d4300] border border-orange-200 flex items-center justify-center">
                  <span className="material-symbols-outlined text-[22px]">
                    history_edu
                  </span>
                </div>
                <div>
                  <h2 className="text-base text-slate-900 font-bold flex items-center gap-2">
                    Riwayat Unggahan Berkas &amp; Parsing Audit
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      48 File Bulan Ini
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500">
                    Log sinkronisasi transaksi database POS terenkripsi dan
                    deteksi anomali real-time
                  </p>
                </div>
              </div>

              {/* Search, Filter & Export */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-2.5 top-1/2 -translate-y-1/2 text-[18px] text-slate-400">
                    search
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama berkas / kasir..."
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50/50 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 w-52"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                >
                  <option value="all">Semua Status</option>
                  <option value="anomaly">Perlu Tinjauan</option>
                  <option value="verified">Selesai (100%)</option>
                </select>

                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#9d4300] text-xs font-bold transition-colors border border-orange-200"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    file_download
                  </span>
                  <span>Rekap Excel Bulanan</span>
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/80 text-slate-500 text-[11px] font-bold uppercase tracking-wider border-b border-slate-200/80">
                    <th className="py-3 px-5">Nama Berkas POS</th>
                    <th className="py-3 px-4">Waktu Unggah</th>
                    <th className="py-3 px-4">Operator Shift</th>
                    <th className="py-3 px-4 text-right">Data Baris</th>
                    <th className="py-3 px-4 text-center">Status Audit</th>
                    <th className="py-3 px-5 text-right">Tindakan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                  {filteredUploads.map((row) => (
                    <tr
                      key={row.id}
                      className={`transition-colors group ${
                        row.status === 'anomaly'
                          ? 'hover:bg-amber-50/40 bg-amber-50/10'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-5">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                              row.fileType === 'db-warn'
                                ? 'bg-amber-100 text-amber-700'
                                : row.fileType === 'xlsx'
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-orange-100 text-orange-700'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[18px]">
                              {row.fileType === 'xlsx'
                                ? 'table_chart'
                                : 'storage'}
                            </span>
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="font-bold text-slate-900 group-hover:text-[#9d4300] transition-colors truncate">
                              {row.fileName}
                            </span>
                            <span className="font-mono-num text-[10px] text-slate-400">
                              {row.fileMeta}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900">
                          {row.uploadTime}
                        </div>
                        <div
                          className={`text-[11px] ${
                            row.shiftActive
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-400'
                          }`}
                        >
                          {row.shiftLabel}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              row.online ? 'bg-emerald-500' : 'bg-slate-300'
                            }`}
                          ></span>
                          <span className="font-medium text-slate-800">
                            {row.operator}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {row.role}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <span className="font-mono-num font-bold text-slate-900">
                          {row.rows}
                        </span>
                        <span className="text-slate-400 text-[11px]">
                          {' '}
                          baris
                        </span>
                      </td>

                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {row.status === 'anomaly' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold text-[11px] border border-amber-200">
                            <span className="material-symbols-outlined text-[13px] text-amber-600">
                              warning
                            </span>
                            {row.statusLabel}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold text-[11px] border border-emerald-200">
                            <span className="material-symbols-outlined text-[13px] text-emerald-600">
                              check_circle
                            </span>
                            {row.statusLabel}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 font-medium transition-colors"
                          >
                            Data
                          </button>
                          {row.status === 'anomaly' ? (
                            <button
                              type="button"
                              className="px-3 py-1 rounded-lg bg-[#f59e0b] hover:bg-amber-600 text-white font-bold transition-colors shadow-xs"
                            >
                              Periksa
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors"
                            >
                              <span className="material-symbols-outlined text-[14px]">
                                download
                              </span>
                              <span>Unduh</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="p-4 bg-slate-50/60 border-t border-slate-200/80 flex items-center justify-end gap-2 text-xs text-slate-500">
              <span className="font-mono-num text-[11px]">
                Halaman 1 dari 12
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled
                  className="w-7 h-7 rounded-lg border border-slate-200 bg-white opacity-40 cursor-not-allowed flex items-center justify-center text-slate-500"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    chevron_left
                  </span>
                </button>
                <button
                  type="button"
                  className="w-7 h-7 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700 shadow-xs"
                >
                  <span className="material-symbols-outlined text-[16px]">
                    chevron_right
                  </span>
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* Floating Toast Feedback */}
      <div
        className={`fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 transition-all duration-300 ${
          showToast
            ? 'translate-y-0 opacity-100'
            : 'translate-y-24 opacity-0 pointer-events-none'
        }`}
      >
        <span className="material-symbols-outlined text-emerald-400 text-[22px]">
          spark
        </span>
        <div className="flex flex-col">
          <span className="font-bold text-xs text-white">
            AI Gemini Telah Divalidasi
          </span>
          <span className="text-[11px] text-slate-300">
            Perhitungan tren omzet dan 4 anomali kasir telah dimutakhirkan.
          </span>
        </div>
      </div>

      {/* Modal Panduan Cepat */}
      {isGuideOpen && (
        <div
          onClick={() => setIsGuideOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-lg w-full mx-4 shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="p-5 flex items-center justify-between border-b border-slate-200/80 bg-orange-50/50">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-orange-600 text-[24px]">
                  menu_book
                </span>
                <h3 className="text-base text-slate-900 font-bold">
                  Panduan Rekonsiliasi Kasir POS
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsGuideOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">
                  close
                </span>
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-600">
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-orange-500 text-white font-bold flex items-center justify-center shrink-0">
                  1
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    Export dari KasirQ
                  </h4>
                  <p>
                    Tutup sesi kasir pada tablet POS lalu export data harian
                    (.db atau .xlsx) dari menu Pengaturan POS.
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-orange-500 text-white font-bold flex items-center justify-center shrink-0">
                  2
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    Unggah File Transaksi
                  </h4>
                  <p>
                    Masuk ke menu Unggah Transaksi untuk mengunggah file SQLite
                    atau Excel dari perangkat kasir.
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-orange-500 text-white font-bold flex items-center justify-center shrink-0">
                  3
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    Periksa Anomali &amp; Rekonsiliasi
                  </h4>
                  <p>
                    Klik &apos;Tinjau Sekarang&apos; jika terdeteksi selisih
                    diskon manual atau baris kosong untuk mencocokkan struk
                    fisik.
                  </p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-orange-500 text-white font-bold flex items-center justify-center shrink-0">
                  4
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 text-sm">
                    Cetak / Kirim Rekapitulasi
                  </h4>
                  <p>
                    Buka menu Laporan untuk mengunduh laporan final Excel/PDF
                    setelah seluruh data 100% valid.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200/80 flex justify-end">
              <button
                type="button"
                onClick={() => setIsGuideOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#9d4300] text-white font-bold text-xs hover:bg-orange-700 transition-colors shadow-sm"
              >
                Mengerti, Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
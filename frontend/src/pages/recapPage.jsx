import { useState, useRef, useEffect } from 'react';
import Sidebar from '../components/Sidebar';

const SETTLEMENT_METHODS = [
  {
    id: 1,
    channel: 'QRIS Dynamic (KasirQ)',
    gateway: 'BCA Settlement Gateway',
    icon: 'qr_code_scanner',
    iconBg: 'bg-orange-50 text-[#f97316]',
    type: 'E-Wallet / Instant QR',
    trx: 48,
    gross: 'Rp 1.870.000',
    status: 'Tervalidasi Auto',
  },
  {
    id: 2,
    channel: 'Uang Tunai (Cash Physical)',
    gateway: 'Drawer Laci Kasir #01',
    icon: 'attach_money',
    iconBg: 'bg-emerald-50 text-[#006c49]',
    type: 'Fisik Rupiah',
    trx: 31,
    gross: 'Rp 1.230.400',
    status: 'Seimbang Fisik',
  },
  {
    id: 3,
    channel: 'EDC Kartu Mandiri',
    gateway: 'Terminal MID: #88921-01',
    icon: 'credit_card',
    iconBg: 'bg-sky-50 text-[#006591]',
    type: 'Debit & Contactless',
    trx: 11,
    gross: 'Rp 480.000',
    status: 'Batch Terkirim',
  },
  {
    id: 4,
    channel: 'Transfer Bank (BCA Rek Caravan)',
    gateway: 'Pesanan Katering / Bulk Juice',
    icon: 'account_balance',
    iconBg: 'bg-slate-100 text-[#584237]',
    type: 'Direct Transfer',
    trx: 4,
    gross: 'Rp 264.600',
    status: 'Bukti Cocok',
  },
];

const PRODUCT_RECAPS = [
  {
    id: 1,
    name: 'Citrus Sunrise Smoothie',
    desc: 'Smoothie segar peras + bulir jeruk asli 16oz',
    icon: 'emoji_food_beverage',
    iconBg: 'bg-orange-100/70 text-[#9d4300]',
    qty: '58 cup',
    total: 'Rp 1.740.000',
    highlightTotal: true,
    contribution: '45.2%',
    badgeType: 'top1',
    badgeLabel: '#1 Terlaris 🔥',
    badgeIcon: 'local_fire_department',
  },
  {
    id: 2,
    name: 'Pure Valencia Cup 500ml',
    desc: '100% murni Valencia peras tanpa pemanis tambahan',
    icon: 'water_drop',
    iconBg: 'bg-sky-50 text-[#09a4e8]',
    qty: '36 cup',
    total: 'Rp 1.080.000',
    highlightTotal: false,
    contribution: '28.1%',
    badgeType: 'top2',
    badgeLabel: '#2 Populer',
    badgeIcon: 'hotel_class',
  },
  {
    id: 3,
    name: 'Sun Berry Orange Blast',
    desc: 'Campuran jeruk manis Valencia dan strawberry murni',
    icon: 'nutrition',
    iconBg: 'bg-emerald-50 text-[#006c49]',
    qty: '24 cup',
    total: 'Rp 720.000',
    highlightTotal: false,
    contribution: '18.7%',
    badgeType: 'top3',
    badgeLabel: '#3 Favorit',
    badgeIcon: 'star',
  },
  {
    id: 4,
    name: 'Sparkling Tangerine Cooler',
    desc: 'Soda dingin segar dengan sari jeruk keprok & daun mint',
    icon: 'bubble_chart',
    iconBg: 'bg-slate-100 text-[#584237]',
    qty: '18 cup',
    total: 'Rp 450.000',
    highlightTotal: false,
    contribution: '11.7%',
    badgeType: 'regular',
    badgeLabel: 'Reguler Menu',
    badgeIcon: null,
  },
  {
    id: 5,
    name: 'Citrus Sparkling Yakult',
    desc: 'Perpaduan probiotik Yakult dingin dan sari jeruk manis',
    icon: 'local_drink',
    iconBg: 'bg-slate-100 text-[#584237]',
    qty: '12 cup',
    total: 'Rp 360.000',
    highlightTotal: false,
    contribution: '9.4%',
    badgeType: 'regular',
    badgeLabel: 'Reguler Menu',
    badgeIcon: null,
  },
];

export default function RecapPage() {
  const [headerPeriod, setHeaderPeriod] = useState('today');
  const [reportPeriod, setReportPeriod] = useState('daily');
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const exportRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (exportRef.current && !exportRef.current.contains(event.target)) {
        setIsExportOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getBadgeStyle = (type) => {
    switch (type) {
      case 'top1':
        return 'bg-[#f97316] text-white shadow-sm';
      case 'top2':
        return 'bg-[#c9e6ff] text-[#001e2f]';
      case 'top3':
        return 'bg-[#6ffbbe] text-[#002113]';
      default:
        return 'bg-[#e5eeff] text-[#584237]';
    }
  };

  return (
    <div className="bg-[#f8f9ff] text-[#0b1c30] min-h-screen flex">
      {/* Sidebar Tetap */}
      <Sidebar onOpenGuide={() => setIsGuideOpen(true)} />

      {/* Main Viewport */}
      <div className="pl-60 flex-1 flex flex-col min-w-0">
        {/* Top Header */}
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

        {/* Main Content */}
        <main className="p-6 max-w-[1600px] w-full mx-auto space-y-6">
          {/* Top Command & Action Bar */}
          <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-4 rounded-xl shadow-sm border border-slate-200/60">
            <div className="flex flex-wrap items-center gap-3">
              {/* Period Selector Toggle */}
              <div className="inline-flex p-1 bg-[#eff4ff] rounded-lg">
                {[
                  { key: 'daily', label: 'Harian' },
                  { key: 'weekly', label: 'Mingguan' },
                  { key: 'monthly', label: 'Bulanan' },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setReportPeriod(item.key)}
                    className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-all ${
                      reportPeriod === item.key
                        ? 'bg-[#f97316] text-white shadow-sm'
                        : 'text-[#584237] hover:text-[#0b1c30]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Datepicker Indicator */}
              <div className="flex items-center gap-2 bg-[#eff4ff] px-4 py-1.5 rounded-lg text-[#0b1c30]">
                <span className="material-symbols-outlined text-[18px] text-[#f97316]">
                  calendar_today
                </span>
                <span className="font-semibold text-xs">14 Okt 2024</span>
                <span className="text-xs text-[#584237]">
                  (Shift Siang • Aktif)
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#eff4ff] text-[#0b1c30] font-semibold text-xs hover:bg-[#e5eeff] transition-colors shadow-xs"
              >
                <span className="material-symbols-outlined text-[18px]">
                  print
                </span>
                <span>Cetak Berita Acara</span>
              </button>

              <div className="relative inline-block" ref={exportRef}>
                <button
                  type="button"
                  onClick={() => setIsExportOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#f97316] text-white font-semibold text-xs hover:opacity-95 transition-opacity shadow-sm"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    file_download
                  </span>
                  <span>Ekspor Laporan</span>
                  <span className="material-symbols-outlined text-[16px]">
                    arrow_drop_down
                  </span>
                </button>

                {isExportOpen && (
                  <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-lg border border-slate-100 p-1.5 z-30">
                    <button
                      type="button"
                      onClick={() => setIsExportOpen(false)}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#0b1c30] hover:bg-[#eff4ff] text-xs text-left"
                    >
                      <span className="material-symbols-outlined text-[#ba1a1a] text-[18px]">
                        picture_as_pdf
                      </span>
                      <span>Unduh Berkas PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsExportOpen(false)}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#0b1c30] hover:bg-[#eff4ff] text-xs text-left"
                    >
                      <span className="material-symbols-outlined text-[#006c49] text-[18px]">
                        table_view
                      </span>
                      <span>Unduh Excel (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsExportOpen(false)}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-[#0b1c30] hover:bg-[#eff4ff] text-xs text-left"
                    >
                      <span className="material-symbols-outlined text-[#9d4300] text-[18px]">
                        receipt
                      </span>
                      <span>Slip Raw POS (CSV)</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* KPI Cards (3 Columns) */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Kartu 1: Total Pendapatan (Net) */}
            <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200/60 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute -right-6 -bottom-6 w-24 h-24 bg-[#ffdbca]/40 rounded-full blur-xl pointer-events-none"></div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#9d4300]">
                  TOTAL PENDAPATAN (NET)
                </span>
                <div className="w-10 h-10 rounded-xl bg-[#ffdbca]/40 flex items-center justify-center text-[#9d4300]">
                  <span className="material-symbols-outlined text-[20px]">
                    account_balance_wallet
                  </span>
                </div>
              </div>
              <div className="mt-4">
                <span className="font-mono-num text-2xl font-bold text-[#0b1c30] tracking-tight block">
                  Rp 3.845.000
                </span>
                <div className="flex items-center justify-between mt-1.5 flex-wrap gap-1">
                  <div className="flex items-center gap-1 text-[#006c49] font-mono-num text-xs font-semibold">
                    <span className="material-symbols-outlined text-[16px]">
                      trending_up
                    </span>
                    <span>+14.2% dr kemarin</span>
                  </div>
                  <span className="text-xs text-[#584237]">
                    Gross: Rp 3.845.000
                  </span>
                </div>
              </div>
            </div>

            {/* Kartu 2: Jumlah Transaksi */}
            <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200/60 flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#584237]">
                  JUMLAH TRANSAKSI
                </span>
                <div className="w-10 h-10 rounded-xl bg-[#eff4ff] flex items-center justify-center text-[#006591]">
                  <span className="material-symbols-outlined text-[20px]">
                    receipt_long
                  </span>
                </div>
              </div>
              <div className="mt-4">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono-num text-2xl font-bold text-[#0b1c30] tracking-tight">
                    94
                  </span>
                  <span className="text-sm text-[#584237] font-medium">
                    Transaksi Sukses
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1.5 flex-wrap gap-1">
                  <div className="flex items-center gap-1 text-[#006c49] font-mono-num text-xs font-semibold">
                    <span className="material-symbols-outlined text-[16px]">
                      check_circle
                    </span>
                    <span>100% Valid &amp; Terekonsiliasi</span>
                  </div>
                  <span className="text-xs text-[#584237]">
                    Rata-rata: Rp 40.850/transaksi
                  </span>
                </div>
              </div>
            </div>

            {/* Kartu 3: Total Kuantitas Terjual */}
            <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200/60 flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#584237]">
                  TOTAL KUANTITAS TERJUAL
                </span>
                <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center text-[#f97316]">
                  <span className="material-symbols-outlined text-[20px]">
                    local_drink
                  </span>
                </div>
              </div>
              <div className="mt-4">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-mono-num text-2xl font-bold text-[#0b1c30] tracking-tight">
                    148
                  </span>
                  <span className="text-sm text-[#584237] font-medium">
                    Cup Porsi
                  </span>
                </div>
                <div className="flex items-center justify-between mt-1.5 flex-wrap gap-1">
                  <div className="flex items-center gap-1 text-[#006c49] font-mono-num text-xs font-semibold">
                    <span className="material-symbols-outlined text-[16px]">
                      trending_up
                    </span>
                    <span>+18 cup vs rata-rata</span>
                  </div>
                  <span className="text-xs text-[#584237]">5 Menu Aktif</span>
                </div>
              </div>
            </div>
          </section>

          {/* Visual Analytics & Category Mix Bento */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Tren Penjualan Per Jam (SVG Line Chart) */}
            <div className="lg:col-span-8 bg-white p-6 rounded-xl shadow-sm border border-slate-200/60 flex flex-col justify-between">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-lg font-bold text-[#0b1c30] tracking-tight">
                    Tren Penjualan Per Jam
                  </h2>
                  <p className="text-xs text-[#584237]">
                    Volume transaksi shift siang (14:00 - 22:00 WIB)
                  </p>
                </div>
                <div className="flex items-center gap-3 text-xs text-[#584237]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#f97316]"></span>
                    Volume (Rp)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#09a4e8]"></span>
                    Cup Terjual
                  </span>
                </div>
              </div>

              <div className="w-full h-56 pt-2">
                <svg
                  className="w-full h-full overflow-visible"
                  preserveAspectRatio="none"
                  viewBox="0 0 700 200"
                >
                  <defs>
                    <linearGradient
                      id="primaryAreaGrad"
                      x1="0"
                      x2="0"
                      y1="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#f97316"
                        stopOpacity="0.3"
                      />
                      <stop
                        offset="100%"
                        stopColor="#f97316"
                        stopOpacity="0.0"
                      />
                    </linearGradient>
                  </defs>

                  <line
                    stroke="#e5eeff"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                    x1="0"
                    x2="700"
                    y1="20"
                    y2="20"
                  />
                  <line
                    stroke="#e5eeff"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                    x1="0"
                    x2="700"
                    y1="70"
                    y2="70"
                  />
                  <line
                    stroke="#e5eeff"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                    x1="0"
                    x2="700"
                    y1="120"
                    y2="120"
                  />
                  <line
                    stroke="#e5eeff"
                    strokeWidth="1"
                    x1="0"
                    x2="700"
                    y1="170"
                    y2="170"
                  />

                  <polygon
                    fill="url(#primaryAreaGrad)"
                    points="20,170 20,150 105,140 190,110 275,50 360,75 445,40 530,95 615,60 680,120 680,170"
                  />

                  <polyline
                    fill="none"
                    points="20,150 105,140 190,110 275,50 360,75 445,40 530,95 615,60 680,120"
                    stroke="#f97316"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="3"
                  />

                  <circle
                    cx="275"
                    cy="50"
                    fill="#f97316"
                    r="5"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <circle
                    cx="445"
                    cy="40"
                    fill="#9d4300"
                    r="6"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <circle
                    cx="615"
                    cy="60"
                    fill="#f97316"
                    r="5"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />

                  <g transform="translate(420, 10)">
                    <rect fill="#0b1c30" height="24" rx="4" width="94" />
                    <text
                      fill="#ffffff"
                      fontFamily="JetBrains Mono"
                      fontSize="10"
                      fontWeight="600"
                      textAnchor="middle"
                      x="47"
                      y="16"
                    >
                      19:00 • 34 Cup
                    </text>
                  </g>

                  <text
                    fill="#584237"
                    fontFamily="Plus Jakarta Sans"
                    fontSize="11"
                    x="20"
                    y="192"
                  >
                    14:00
                  </text>
                  <text
                    fill="#584237"
                    fontFamily="Plus Jakarta Sans"
                    fontSize="11"
                    x="105"
                    y="192"
                  >
                    15:00
                  </text>
                  <text
                    fill="#584237"
                    fontFamily="Plus Jakarta Sans"
                    fontSize="11"
                    x="190"
                    y="192"
                  >
                    16:00
                  </text>
                  <text
                    fill="#584237"
                    fontFamily="Plus Jakarta Sans"
                    fontSize="11"
                    x="275"
                    y="192"
                  >
                    17:00
                  </text>
                  <text
                    fill="#584237"
                    fontFamily="Plus Jakarta Sans"
                    fontSize="11"
                    x="360"
                    y="192"
                  >
                    18:00
                  </text>
                  <text
                    fill="#584237"
                    fontFamily="Plus Jakarta Sans"
                    fontSize="11"
                    fontWeight="700"
                    x="445"
                    y="192"
                  >
                    19:00 (Rush)
                  </text>
                  <text
                    fill="#584237"
                    fontFamily="Plus Jakarta Sans"
                    fontSize="11"
                    x="530"
                    y="192"
                  >
                    20:00
                  </text>
                  <text
                    fill="#584237"
                    fontFamily="Plus Jakarta Sans"
                    fontSize="11"
                    x="615"
                    y="192"
                  >
                    21:00
                  </text>
                  <text
                    fill="#584237"
                    fontFamily="Plus Jakarta Sans"
                    fontSize="11"
                    x="680"
                    y="192"
                  >
                    22:00
                  </text>
                </svg>
              </div>

              <div className="mt-4 p-2.5 flex flex-wrap items-center justify-between gap-2 bg-[#eff4ff] rounded-lg">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[#f97316] text-[20px]">
                    bolt
                  </span>
                  <span className="text-xs text-[#0b1c30]">
                    Peak Hour Tercatat: <strong>19:00 - 20:00 WIB</strong>{' '}
                    (Realisasi Rp 890.000)
                  </span>
                </div>
                <span className="font-mono-num text-xs text-[#584237]">
                  Laju: 1 transaksi / 1.7 mnt
                </span>
              </div>
            </div>

            {/* Kategori Menu Donut */}
            <div className="lg:col-span-4 bg-white p-6 rounded-xl shadow-sm border border-slate-200/60 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <h2 className="text-lg font-bold text-[#0b1c30] tracking-tight">
                    Kategori Menu
                  </h2>
                  <span className="text-[11px] font-bold uppercase text-[#584237]">
                    KONTRIBUSI
                  </span>
                </div>
                <p className="text-xs text-[#584237] mb-4">
                  Distribusi preferensi pembelian konsumen Menteng.
                </p>

                <div className="flex items-center justify-center my-2 relative">
                  <svg
                    className="w-40 h-40 transform -rotate-90"
                    viewBox="0 0 100 100"
                  >
                    <circle
                      cx="50"
                      cy="50"
                      fill="transparent"
                      r="40"
                      stroke="#eff4ff"
                      strokeWidth="12"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      fill="transparent"
                      r="40"
                      stroke="#f97316"
                      strokeDasharray="130.7 251.3"
                      strokeDashoffset="0"
                      strokeWidth="12"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      fill="transparent"
                      r="40"
                      stroke="#09a4e8"
                      strokeDasharray="87.9 251.3"
                      strokeDashoffset="-130.7"
                      strokeWidth="12"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      fill="transparent"
                      r="40"
                      stroke="#6cf8bb"
                      strokeDasharray="32.7 251.3"
                      strokeDashoffset="-218.6"
                      strokeWidth="12"
                    />
                  </svg>
                  <div className="absolute flex flex-col items-center justify-center text-center">
                    <span className="font-mono-num text-2xl text-[#0b1c30] font-bold leading-none">
                      148
                    </span>
                    <span className="text-[10px] font-bold uppercase text-[#584237] mt-1">
                      TOTAL PORSI
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-3 mt-4">
                <div>
                  <div className="flex justify-between items-center text-xs mb-1">
                    <span className="font-semibold text-[#0b1c30] flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#f97316]"></span>
                      Smoothies &amp; Shakes
                    </span>
                    <span className="font-mono-num text-[#0b1c30] font-semibold">
                      52% (Rp 1.996.800)
                    </span>
                  </div>
                  <div className="w-full bg-[#eff4ff] rounded-full h-2">
                    <div
                      className="bg-[#f97316] h-2 rounded-full"
                      style={{ width: '52%' }}
                    ></div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center text-xs mb-1">
                    <span className="font-semibold text-[#0b1c30] flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#09a4e8]"></span>
                      Pure Squeezed Orange
                    </span>
                    <span className="font-mono-num text-[#0b1c30] font-semibold">
                      35% (Rp 1.345.750)
                    </span>
                  </div>
                  <div className="w-full bg-[#eff4ff] rounded-full h-2">
                    <div
                      className="bg-[#09a4e8] h-2 rounded-full"
                      style={{ width: '35%' }}
                    ></div>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center text-xs mb-1">
                    <span className="font-semibold text-[#0b1c30] flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#6cf8bb]"></span>
                      Signature Mocktails
                    </span>
                    <span className="font-mono-num text-[#0b1c30] font-semibold">
                      13% (Rp 499.850)
                    </span>
                  </div>
                  <div className="w-full bg-[#eff4ff] rounded-full h-2">
                    <div
                      className="bg-[#006c49] h-2 rounded-full"
                      style={{ width: '13%' }}
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Rekapitulasi Metode Pembayaran (Settlement) - 5 Kolom Sesuai Gambar */}
          <section className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
            <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#0b1c30]">
                  Rekapitulasi Metode Pembayaran (Settlement)
                </h2>
                <p className="text-xs text-[#584237]">
                  Rincian penerimaan multichannel, MDR gateway, dan netto siap
                  bank
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#584237]">
                  MDR RATE TERKUNCI:
                </span>
                <span className="px-2.5 py-0.5 rounded bg-[#e5eeff] font-mono-num text-xs font-semibold">
                  BI-QRIS 0.3% • EDC 1.5%
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#eff4ff] text-[#584237] text-[11px] font-bold uppercase tracking-wider">
                    <th className="py-3 px-6">Kanal Pembayaran</th>
                    <th className="py-3 px-4">Tipe Saluran</th>
                    <th className="py-3 px-4 text-center">Jumlah Transaksi</th>
                    <th className="py-3 px-4 text-right">Subtotal Gross</th>
                    <th className="py-3 px-6 text-center">Status Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eff4ff] text-sm">
                  {SETTLEMENT_METHODS.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-[#ffdbca]/20 transition-colors"
                    >
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.iconBg}`}
                          >
                            <span className="material-symbols-outlined text-[18px]">
                              {item.icon}
                            </span>
                          </div>
                          <div>
                            <span className="font-semibold text-[#0b1c30] block">
                              {item.channel}
                            </span>
                            <span className="text-xs text-[#584237]">
                              {item.gateway}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-xs text-[#0b1c30]">
                        {item.type}
                      </td>
                      <td className="py-4 px-4 font-mono-num text-center text-[#0b1c30]">
                        {item.trx}
                      </td>
                      <td className="py-4 px-4 font-mono-num text-right font-semibold text-[#0b1c30]">
                        {item.gross}
                      </td>
                      <td className="py-4 px-6 text-center">
                        <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#6ffbbe] text-[#002113] text-[11px] font-bold">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#006c49] mr-1.5"></span>
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#e5eeff] font-bold text-sm">
                    <td className="py-4 px-6 text-[#0b1c30]" colSpan={2}>
                      Total Penerimaan Shift
                    </td>
                    <td className="py-4 px-4 text-center font-mono-num text-[#0b1c30]">
                      94
                    </td>
                    <td className="py-4 px-4 text-right font-mono-num text-[#0b1c30]">
                      Rp 3.845.000
                    </td>
                    <td className="py-4 px-6 text-center">
                      <span className="text-[11px] text-[#006c49] uppercase font-extrabold">
                        LENGKAP 100%
                      </span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Tabel Rekapitulasi per Produk (Detail) */}
          <section className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
            <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#eff4ff]">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-[#0b1c30]">
                    Tabel Rekapitulasi per Produk (Detail)
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#ffdbca] text-[#341100] text-[11px] font-bold uppercase">
                    SHIFT SIANG
                  </span>
                </div>
                <p className="text-xs text-[#584237] mt-0.5">
                  Rincian kuantitas porsi cup terjual, total omset produk, dan
                  kontribusi menu terlaris
                </p>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-[#eff4ff] text-[#0b1c30] text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[16px] text-[#f97316]">
                  local_fire_department
                </span>
                <span>PERINGKAT BERDASARKAN OMSET</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#eff4ff] text-[#584237] text-[11px] font-bold uppercase tracking-wider">
                    <th className="py-3 px-6">Nama Produk</th>
                    <th className="py-3 px-4 text-center">Kuantitas Terjual</th>
                    <th className="py-3 px-4 text-right">
                      Total Penjualan (Rp)
                    </th>
                    <th className="py-3 px-4 text-center">Kontribusi</th>
                    <th className="py-3 px-6 text-center">
                      Status &amp; Peringkat
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eff4ff] text-sm">
                  {PRODUCT_RECAPS.map((prod) => (
                    <tr
                      key={prod.id}
                      className="hover:bg-[#ffdbca]/20 transition-colors"
                    >
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${prod.iconBg}`}
                          >
                            <span className="material-symbols-outlined text-[18px]">
                              {prod.icon}
                            </span>
                          </div>
                          <div>
                            <span className="font-semibold text-[#0b1c30] block">
                              {prod.name}
                            </span>
                            <span className="text-xs text-[#584237]">
                              {prod.desc}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4 font-mono-num text-center font-bold text-[#0b1c30]">
                        {prod.qty}
                      </td>
                      <td
                        className={`py-4 px-4 font-mono-num text-right ${
                          prod.highlightTotal
                            ? 'font-bold text-[#9d4300]'
                            : 'font-semibold text-[#0b1c30]'
                        }`}
                      >
                        {prod.total}
                      </td>
                      <td className="py-4 px-4 font-mono-num text-xs text-center text-[#584237]">
                        {prod.contribution}
                      </td>
                      <td className="py-4 px-6 text-center">
                        <span
                          className={`inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold gap-1 ${getBadgeStyle(
                            prod.badgeType
                          )}`}
                        >
                          {prod.badgeIcon && (
                            <span className="material-symbols-outlined text-[14px]">
                              {prod.badgeIcon}
                            </span>
                          )}
                          {prod.badgeLabel}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#e5eeff] font-bold text-sm">
                    <td className="py-4 px-6 text-[#0b1c30]">
                      Total Penjualan Produk Shift Siang
                    </td>
                    <td className="py-4 px-4 text-center font-mono-num text-[#0b1c30]">
                      148 cup
                    </td>
                    <td className="py-4 px-4 text-right font-mono-num text-[#9d4300]">
                      Rp 3.845.000
                    </td>
                    <td className="py-4 px-4 text-center font-mono-num text-[#0b1c30]">
                      100%
                    </td>
                    <td className="py-4 px-6 text-center">
                      <span className="text-[11px] text-[#006c49] uppercase font-extrabold">
                        TERVERIFIKASI SISTEM
                      </span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        </main>
      </div>

      {/* Modal Panduan Singkat */}
      {isGuideOpen && (
        <div
          onClick={() => setIsGuideOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#213145]/60 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg rounded-2xl shadow-xl overflow-hidden flex flex-col"
          >
            <div className="p-6 border-b border-[#eff4ff] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#ffdbca] flex items-center justify-center text-[#9d4300]">
                  <span className="material-symbols-outlined text-[22px]">
                    menu_book
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#0b1c30]">
                    Panduan Singkat Penggunaan
                  </h3>
                  <p className="text-xs text-[#584237]">
                    3 langkah mudah rekapitulasi shift kasir Sun Orange
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGuideOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#eff4ff] flex items-center justify-center text-[#584237] hover:text-[#0b1c30]"
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            <div className="p-6 flex flex-col gap-4">
              <div className="flex items-start gap-3 p-3 rounded-xl bg-[#eff4ff]">
                <div className="w-7 h-7 rounded-full bg-[#f97316] text-white flex items-center justify-center font-bold text-xs shrink-0">
                  1
                </div>
                <div>
                  <span className="font-bold text-sm text-[#0b1c30] block">
                    Langkah 1: Unggah Berkas .db / Excel KasirQ
                  </span>
                  <p className="text-xs text-[#584237] mt-0.5">
                    Buka menu Unggah Transaksi di sidebar kiri untuk memuat data
                    sinkronisasi kasir harian caravan.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-[#eff4ff]">
                <div className="w-7 h-7 rounded-full bg-[#09a4e8] text-white flex items-center justify-center font-bold text-xs shrink-0">
                  2
                </div>
                <div>
                  <span className="font-bold text-sm text-[#0b1c30] block">
                    Langkah 2: Periksa &amp; Validasi Anomali
                  </span>
                  <p className="text-xs text-[#584237] mt-0.5">
                    Cek omset gross, kontribusi menu, serta rincian metode
                    pembayaran hingga seluruh status tervalidasi 100%.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-[#eff4ff]">
                <div className="w-7 h-7 rounded-full bg-[#006c49] text-white flex items-center justify-center font-bold text-xs shrink-0">
                  3
                </div>
                <div>
                  <span className="font-bold text-sm text-[#0b1c30] block">
                    Langkah 3: Cetak &amp; Ekspor Laporan
                  </span>
                  <p className="text-xs text-[#584237] mt-0.5">
                    Gunakan tombol Cetak Berita Acara atau Ekspor Laporan (PDF,
                    Excel, CSV) di bagian atas halaman.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 bg-[#eff4ff] flex justify-end">
              <button
                type="button"
                onClick={() => setIsGuideOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#f97316] text-white font-semibold text-xs hover:opacity-95 shadow-sm"
              >
                Mengerti, Tutup Panduan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
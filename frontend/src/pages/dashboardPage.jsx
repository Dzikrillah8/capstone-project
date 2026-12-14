import { useState, useEffect, useCallback } from 'react';
import Sidebar from '../components/Sidebar';
import TopNavbar from '../components/TopNavbar';
import api from "../services/api";
import { useNavigate } from "react-router-dom";

const FILE_TYPE_META = {
  db: { icon: "database", box: "bg-orange-50 text-[#f97316]" },
  xlsx: { icon: "table_view", box: "bg-emerald-50 text-[#006c49]" },
  csv: { icon: "receipt_long", box: "bg-sky-50 text-[#006591]" },
};

// helper 
function todayWIB() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

function formatDateID(isoDate) {
  if (!isoDate) return "-";
  const cleanDate = String(isoDate).slice(0, 10);
  const [y, m, d] = cleanDate.split("-").map(Number);
  if (!y || !m || !d) return cleanDate;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function formatTimestampWIB(isoTimestamp) {
  if (!isoTimestamp) return { date: "-", time: "-" };
  const dt = new Date(isoTimestamp);
  const date = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(dt);
  const time = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  })
    .format(dt)
    .replace(/\./g, ":");
  return { date, time: `${time} WIB` };
}

function formatRupiah(num) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(num) || 0);
}

function formatNumber(num) {
  return new Intl.NumberFormat("id-ID").format(Number(num) || 0);
}


export default function DashboardPage() {
  const navigate = useNavigate();

  // ambil nama pengguna dari login 
  const storedUser = (() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  })();
  const userName = storedUser?.name || storedUser?.nama;

  // state dashboard
  const [isLoading, setIsLoading] = useState(true);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [aiWarning, setAiWarning] = useState("");
  const [toast, setToast] = useState("");
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  const [kpi, setKpi] = useState({
    totalRevenue: 0,
    totalTransactions: 0,
    totalQtySold: 0,
    anomalyCount: 0,
  });

  const [latestAnomalyBreakdown, setLatestAnomalyBreakdown] = useState({
    uploadId: null,
    fileName: null,
    totalAnomalies: 0,
    totalRows: 0,
    duplicateCount: 0,
    emptyDataCount: 0,
    mismatchTotalCount: 0,
    aiPatternCount: 0,
  });

  const [aiSummary, setAiSummary] = useState({
    text: "",
    periodLabel: null,
    generatedAt: null,
  });

  const [recentUploads, setRecentUploads] = useState([]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  // fetch data ringkasan dashboard
  const fetchDashboardData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [summaryRes, uploadsRes] = await Promise.all([
        api.get("/dashboard/summary"),
        api.get("/transactions/uploads", { params: { page: 1, limit: 5 } }),
      ]);

      const summaryData = summaryRes.data?.data || {};
      if (summaryData.kpi) setKpi(summaryData.kpi);
      if (summaryData.latestAnomalyBreakdown) {
        setLatestAnomalyBreakdown(summaryData.latestAnomalyBreakdown);
      }
      if (summaryData.aiSummary) {
        setAiSummary(summaryData.aiSummary);
      }
      if (summaryRes.data?.warning) {
        setAiWarning(summaryRes.data.warning);
      }

      setRecentUploads(uploadsRes.data?.data?.uploads || []);
    } catch (err) {
      console.error("Gagal memuat data dashboard:", err);
      showToast(
        err.response?.data?.message || "Gagal memuat data ringkasan dashboard."
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  // generate ringkasan penjualan AI Service
  const handleRegenerateSummary = async () => {
    setIsGeneratingAI(true);
    setAiWarning("");
    try {
      const res = await api.post("/dashboard/summary/generate");
      if (res.data?.warning) {
        setAiWarning(res.data.warning);
      }
      if (res.data?.data?.aiSummary) {
        setAiSummary(res.data.data.aiSummary);
      }
      showToast("Ringkasan penjualan berhasil diperbarui oleh AI.");
    } catch (err) {
      setAiWarning(
        err.response?.data?.message ||
          "Layanan AI sedang sibuk. Menampilkan ringkasan terakhir yang tersimpan."
      );
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const latestAnomalyFileId = latestAnomalyBreakdown.uploadId;

  return (
    <div className="bg-[#f8f9ff] text-[#0b1c30] min-h-screen flex">
      {/* Sidebar dengan Label Teks */}
      <TopNavbar title="Dashboard" />
      <Sidebar onOpenGuide={() => setIsGuideOpen(true)} />

        <div className="flex-1 pl-60 pt-14 flex flex-col min-h-screen min-w-0">
        <main className="p-6 max-w-[1600px] w-full mx-auto space-y-5">
          {/* Banner Peringatan AI (Graceful Fallback) */}
          {aiWarning && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-medium">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px] text-amber-600">
                  warning
                </span>
                <span>{aiWarning}</span>
              </div>
              <button
                type="button"
                onClick={() => setAiWarning("")}
                className="text-amber-700 hover:text-amber-950 font-bold"
              >
                Tutup
              </button>
            </div>
          )}

          {/* ROW 1: Hero Greeting (2 Cols) + Ringkasan Penjualan Gemini AI (1 Col) */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Kartu Sapaan & Navigasi Cepat */}
            <div className="lg:col-span-2 bg-gradient-to-br from-amber-50/90 via-orange-50/50 to-white p-6 rounded-2xl border border-orange-200/80 shadow-sm relative overflow-hidden flex items-center justify-between gap-6">
              <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-orange-200/30 blur-2xl pointer-events-none"></div>

              <div className="space-y-4 relative z-10">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/90 border border-orange-200 text-[#9d4300] text-[11px] font-bold uppercase tracking-wider mb-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#f97316]"></span>
                    Sun Orange Caravan • POS Rekap
                  </span>
                  <h1 className="text-2xl lg:text-3xl font-extrabold text-[#0b1c30] tracking-tight">
                    Halo, {userName}!
                  </h1>
                  <p className="text-sm text-[#584237] mt-1">
                    Mau ngapain hari ini? Pantau penjualan, unggah data kasir,
                    atau periksa anomali transaksi.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate("/unggah")}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#f97316] hover:opacity-95 text-white text-xs font-bold shadow-md shadow-orange-500/20 transition-all"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      upload_file
                    </span>
                    Unggah Transaksi
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate("/rekapitulasi")}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#eff4ff] border border-slate-200 text-[#0b1c30] text-xs font-semibold transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px] text-[#9d4300]">
                      analytics
                    </span>
                    Lihat Rekapitulasi
                  </button>

                  <button
                    type="button"
                    onClick={() => navigate("/transaksi?onlyAnomaly=true")}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-amber-50 border border-amber-300 text-amber-800 text-xs font-semibold transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px] text-amber-600">
                      fact_check
                    </span>
                    Cek Data Perlu Diperiksa ({formatNumber(kpi.anomalyCount)})
                  </button>
                </div>
              </div>

              {/* Ilustrasi / Visual Card */}
              <div className="hidden sm:flex w-32 h-32 rounded-2xl bg-gradient-to-br from-[#ffdbca] to-orange-100 border border-orange-200/80 flex-col items-center justify-center text-[#9d4300] shrink-0 shadow-inner">
                <span className="material-symbols-outlined text-[46px] text-[#f97316]">
                  storefront
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider mt-1">
                  Caravan POS
                </span>
              </div>
            </div>

            {/* Kartu Ringkasan Penjualan (AI Service) */}
            <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-[#ffdbca] text-[#9d4300] flex items-center justify-center">
                      <span className="material-symbols-outlined text-[16px]">
                        auto_awesome
                      </span>
                    </span>
                    <h2 className="text-sm font-bold text-[#0b1c30]">
                      Ringkasan Penjualan
                    </h2>
                  </div>

                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#eff4ff] text-[#006591] text-[10px] font-bold">
                    <span className="material-symbols-outlined text-[12px]">
                      psychology
                    </span>
                    Gemini AI
                  </span>
                </div>

                <div className="rounded-xl bg-[#eff4ff] p-4 min-h-[104px] flex items-center">
                  {isLoading ? (
                    <p className="text-xs text-[#584237] animate-pulse">
                      Memuat ringkasan penjualan dari database...
                    </p>
                  ) : aiSummary.text ? (
                    <p className="text-xs text-[#0b1c30] leading-relaxed">
                      {aiSummary.text}
                    </p>
                  ) : (
                    <p className="text-xs text-[#584237] leading-relaxed">
                      Belum ada ringkasan AI tersimpan. Unggah berkas transaksi
                      atau klik <strong>Perbarui Ringkasan</strong> untuk
                      menyusun narasi otomatis.
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-[#584237]">
                  {aiSummary.generatedAt
                    ? `Diperbarui ${formatTimestampWIB(aiSummary.generatedAt).date}, ${
                        formatTimestampWIB(aiSummary.generatedAt).time
                      }`
                  : "Angka dihitung sistem, kalimat disusun AI"}
                </span>
                <button
                  type="button"
                  disabled={isGeneratingAI || isLoading}
                  onClick={handleRegenerateSummary}
                  className="inline-flex items-center gap-1 font-bold text-[#9d4300] hover:text-[#f97316] disabled:opacity-50 shrink-0"
                >
                  <span
                    className={`material-symbols-outlined text-[14px] ${
                      isGeneratingAI ? "animate-spin" : ""
                    }`}
                  >
                    sync
                  </span>
                  {isGeneratingAI ? "Menyusun..." : "Perbarui"}
                </button>
              </div>
            </div>
          </div>

          {/* ROW 2: Banner Alert Transaksi Perlu Diperiksa dari File Terakhir */}
          <div className="rounded-2xl bg-[#ffdbca]/60 border border-[#f97316]/30 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#ba1a1a]/10 text-[#ba1a1a] flex items-center justify-center shrink-0 mt-0.5">
                <span className="material-symbols-outlined text-[22px]">
                  warning
                </span>
              </div>
              <div>
                <div className="flex flex-wrap items-baseline gap-2">
                  <h3 className="text-base font-extrabold text-[#0b1c30]">
                    {formatNumber(latestAnomalyBreakdown.totalAnomalies)}{" "}
                    transaksi perlu diperiksa
                  </h3>
                  <span className="font-mono-num text-xs font-semibold text-[#584237]">
                    ({formatNumber(latestAnomalyBreakdown.totalRows)} baris)
                  </span>
                </div>
                <p className="text-xs text-[#584237] mt-1">
                  Dari file terakhir
                  {latestAnomalyBreakdown.fileName ? (
                    <>
                    {" "}
                      (<span className="font-mono-num font-semibold text-[#0b1c30]">
                        {latestAnomalyBreakdown.fileName}
                      </span>
                      )
                    </>
                  ) : (
                    ""
                  )}
                  :{" "}
                  <span className="font-semibold text-[#0b1c30]">
                    duplikat {formatNumber(latestAnomalyBreakdown.duplicateCount)}
                  </span>{" "}
                  •{" "}
                  <span className="font-semibold text-[#0b1c30]">
                    data kosong {formatNumber(latestAnomalyBreakdown.emptyDataCount)}
                  </span>{" "}
                  •{" "}
                  <span className="font-semibold text-[#0b1c30]">
                    total tidak cocok{" "}
                    {formatNumber(latestAnomalyBreakdown.mismatchTotalCount)}
                  </span>{" "}
                  •{" "}
                  <span className="font-semibold text-[#93000a]">
                    pola janggal (AI){" "}
                    {formatNumber(latestAnomalyBreakdown.aiPatternCount)}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                navigate(
                  latestAnomalyFileId
                    ? `/transaksi?uploadId=${latestAnomalyFileId}&onlyAnomaly=true`
                    : "/transaksi?onlyAnomaly=true"
                )
              }
              className="self-start md:self-center inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0b1c30] hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition-colors shrink-0"
            >
              <span>Periksa sekarang</span>
              <span className="material-symbols-outlined text-[16px]">
                arrow_forward
              </span>
            </button>
          </div>

          {/* ROW 3: 4 Kartu KPI Utama (Sesuai Wireframe) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* KPI 1: Total Pendapatan */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[#584237] uppercase tracking-wider">
                  Total Pendapatan
                </span>
                <span className="w-8 h-8 rounded-lg bg-emerald-50 text-[#006c49] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">
                    payments
                  </span>
                </span>
              </div>
              <p className="font-mono-num text-2xl font-extrabold text-[#0b1c30] tracking-tight">
                {isLoading ? "..." : formatRupiah(kpi.totalRevenue)}
              </p>
              <p className="text-[11px] text-[#584237] mt-2">
                Akumulasi seluruh transaksi tervalidasi
              </p>
            </div>

            {/* KPI 2: Jumlah Transaksi */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[#584237] uppercase tracking-wider">
                  Jumlah Transaksi
                </span>
                <span className="w-8 h-8 rounded-lg bg-sky-50 text-[#006591] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">
                    receipt_long
                  </span>
                </span>
              </div>
              <p className="font-mono-num text-2xl font-extrabold text-[#0b1c30] tracking-tight">
                {isLoading ? "..." : formatNumber(kpi.totalTransactions)}
              </p>
              <p className="text-[11px] text-[#584237] mt-2">
                Total struk tersimpan di database
              </p>
            </div>

            {/* KPI 3: Total Qty Terjual */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[#584237] uppercase tracking-wider">
                  Total Qty Terjual
                </span>
                <span className="w-8 h-8 rounded-lg bg-orange-50 text-[#f97316] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">
                    local_bar
                  </span>
                </span>
              </div>
              <p className="font-mono-num text-2xl font-extrabold text-[#0b1c30] tracking-tight">
                {isLoading ? "..." : formatNumber(kpi.totalQtySold)}
              </p>
              <p className="text-[11px] text-[#584237] mt-2">
                Total item produk terjual dari POS
              </p>
            </div>

            {/* KPI 4: Data Perlu Diperiksa */}
            <div className="bg-white p-5 rounded-2xl border border-amber-200 shadow-sm flex flex-col justify-between bg-gradient-to-b from-amber-50/30 to-white">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[#584237] uppercase tracking-wider">
                  Data Perlu Diperiksa
                </span>
                <span className="w-8 h-8 rounded-lg bg-[#ffdad6] text-[#93000a] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">
                    report_problem
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono-num text-2xl font-extrabold text-[#ba1a1a] tracking-tight">
                  {isLoading ? "..." : formatNumber(kpi.anomalyCount)}
                </p>
                <button
                  type="button"
                  onClick={() => navigate("/transaksi?onlyAnomaly=true")}
                  className="px-3 py-1 rounded-full bg-[#eff4ff] hover:bg-[#dbe8ff] text-[#0b1c30] text-[11px] font-bold transition-colors"
                >
                  Lihat daftar
                </button>
                </div>
              <p className="text-[11px] text-[#584237] mt-2">
                Total transaksi berstatus anomali
              </p>
            </div>
          </div>

          {/* ROW 4: Riwayat Pemrosesan File Terakhir */}
          <section className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-extrabold text-[#0b1c30] tracking-tight">
                  Riwayat Pemrosesan File Terakhir
                </h2>
                <p className="text-xs text-[#584237]">
                  5 berkas transaksi POS terakhir yang diserap ke dalam sistem
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate("/unggah")}
                className="self-start sm:self-auto inline-flex items-center gap-1 text-xs font-bold text-[#9d4300] hover:underline"
              >
                Lihat semua riwayat unggahan
                <span className="material-symbols-outlined text-[16px]">
                  arrow_forward
                </span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#eff4ff] text-[#584237] text-[11px] font-bold uppercase tracking-wider">
                    <th className="py-3 px-4 rounded-l-xl">Nama File</th>
                    <th className="py-3 px-4">Waktu Diproses</th>
                    <th className="py-3 px-4 text-center">Jumlah Baris</th>
                    <th className="py-3 px-4 text-center">Perlu Diperiksa</th>
                    <th className="py-3 px-4 text-center rounded-r-xl">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eff4ff] text-xs">
                  {isLoading && (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 text-center text-[#584237]"
                      >
                        Memuat riwayat pemrosesan file...
                      </td>
                    </tr>
                  )}

                  {!isLoading && recentUploads.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-10 text-center text-[#584237]"
                      >
                        Belum ada file transaksi yang diproses.
                      </td>
                    </tr>
                  )}

                  {!isLoading &&
                    recentUploads.map((item) => {
                      const meta =
                        FILE_TYPE_META[item.fileType] || FILE_TYPE_META.csv;
                      const isFailed = item.status === "failed";
                      const hasAnomaly =
                        item.status === "anomaly" || (item.anomalies || 0) > 0;

                        return (
                        <tr
                          key={item.id}
                          onClick={() => navigate("/unggah")}
                          className="hover:bg-[#ffdbca]/20 transition-colors cursor-pointer"
                        >
                          <td className="py-4 px-4">
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${meta.box}`}
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  {meta.icon}
                                </span>
                              </div>
                              <span className="font-mono-num font-semibold text-[#0b1c30]">
                                {item.fileName}
                              </span>
                            </div>
                          </td>

                          <td className="py-4 px-4 font-mono-num text-[#584237] whitespace-nowrap">
                            {(() => {
                                const uploaded = formatTimestampWIB(item.uploadedAt || item.created_at);
                                return (
                                  <>
                                    <span className="block font-bold text-[#0b1c30]">{uploaded.date}</span>
                                    <span className="block text-[11px]">{uploaded.time}</span>
                                  </>
                                );
                              })()}
                          </td>

                          <td className="py-4 px-4 text-center font-mono-num font-bold text-[#0b1c30]">
                            {formatNumber(item.rows)}
                          </td>

                          <td className="py-4 px-4 text-center font-mono-num font-bold">
                            {hasAnomaly ? (
                              <span className="text-[#ba1a1a]">
                                {formatNumber(item.anomalies)}
                              </span>
                            ) : (
                              <span className="text-[#584237]">0</span>
                            )}
                          </td>

                          <td className="py-4 px-4 text-center whitespace-nowrap">
                            {isFailed ? (
                              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#ffdad6] text-[#93000a] text-[10px] font-bold uppercase">
                                Gagal
                              </span>
                            ) : hasAnomaly ? (
                              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold uppercase">
                                Berhasil ({item.anomalies} Anomali)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#6ffbbe] text-[#002113] text-[10px] font-bold uppercase">
                                Berhasil
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </section>
        </main>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-xl bg-[#0b1c30] text-white text-xs font-semibold shadow-lg">
          <span className="material-symbols-outlined text-[18px] text-[#6ffbbe]">
            check_circle
          </span>
          {toast}
        </div>
      )}

      {/* Modal Panduan */}
      {isGuideOpen && (
        <div
          onClick={() => setIsGuideOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#213145]/60 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg rounded-2xl shadow-xl overflow-hidden"
          >
            <div className="p-5 border-b border-[#eff4ff] flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0b1c30]">
                Panduan Rekonsiliasi Kasir POS
              </h3>
              <button
                type="button"
                onClick={() => setIsGuideOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#eff4ff] flex items-center justify-center text-[#584237]"
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>
            <div className="p-6 space-y-3 text-xs text-[#584237]">
              <p>
                1. Buka menu <strong>Unggah Transaksi</strong> untuk mengunggah
                berkas POS (.db, .xlsx, atau .csv).
              </p>
              <p>
                2. Periksa ringkasan AI dan selesaikan transaksi yang ditandai
                sebagai <strong>Perlu Diperiksa</strong>.
              </p>
              <p>
                3. Buka <strong>Rekapitulasi</strong> untuk melihat laporan
                penjualan tervalidasi.
              </p>
            </div>
            <div className="p-4 bg-[#eff4ff] flex justify-end">
              <button
                type="button"
                onClick={() => setIsGuideOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#f97316] text-white font-semibold text-xs"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState, useEffect, useCallback, useRef } from "react";
import Sidebar from "../components/sidebar";
import TopNavbar from "../components/topNavbar";
import api from "../services/api";

// Helper format tanggal & angka
function todayWIB() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

function getDefaultDateRange(period) {
  const end = todayWIB();
  const [y, m, d] = end.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));

  if (period === "weekly") {
    dt.setUTCDate(dt.getUTCDate() - 27); // 4 minggu terakhir (4 bar mingguan)
  } else if (period === "monthly") {
    dt.setUTCMonth(0, 1); // Dari awal tahun (Jan - Des = 12 bar bulanan)
  } else if (period === "yearly") {
    dt.setUTCFullYear(dt.getUTCFullYear() - 9, 0, 1); //10 tahun terakhir
  }

  return {
    startDate: dt.toISOString().slice(0, 10),
    endDate: end,
  };
}

function formatDateSlash(isoDate) {
  if (!isoDate) return "-";
  const clean = String(isoDate).slice(0, 10);
  const [y, m, d] = clean.split("-");
  if (!y || !m || !d) return clean;
  return `${d}/${m}/${y}`;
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

function getCurrentUserRole() {
  try {
    const raw = localStorage.getItem("user");
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed?.role || "staf";
  } catch {
    return "staf";
  }
}

export default function RecapPage() {
  const userRole = getCurrentUserRole();
  const isOwner = userRole === "owner";

  const [reportPeriod, setReportPeriod] = useState("daily");
  const [dateRange, setDateRange] = useState(() =>
    getDefaultDateRange("daily")
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const exportRef = useRef(null);

  const [kpi, setKpi] = useState({
    totalRevenue: 0,
    totalTransactions: 0,
    totalQtySold: 0,
  });
  const [chartSeries, setChartSeries] = useState([]);
  const [productRecaps, setProductRecaps] = useState([]);
  const [paymentRecaps, setPaymentRecaps] = useState([]);

  // Staf hanya boleh ekspor laporan harian (mode daily & tanggal start === end)
  const isDailySingleDay =
    reportPeriod === "daily" && dateRange.startDate === dateRange.endDate;
  const canExport = isOwner || isDailySingleDay;

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3000);
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (exportRef.current && !exportRef.current.contains(e.target)) {
        setIsExportOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleChangePeriod = (newPeriod) => {
    setReportPeriod(newPeriod);
    setDateRange(getDefaultDateRange(newPeriod));
    setIsExportOpen(false);
  };

  const fetchRecapData = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await api.get("/recap", {
        params: {
          period: reportPeriod,
          startDate: dateRange.startDate,
          endDate: dateRange.endDate,
        },
      });

      const data = res.data?.data || {};
      setKpi(
        data.kpi || {
          totalRevenue: 0,
          totalTransactions: 0,
          totalQtySold: 0,
        }
      );
      setChartSeries(data.chartSeries || []);
      setProductRecaps(data.productRecaps || []);
      setPaymentRecaps(data.paymentRecaps || []);
    } catch (err) {
      console.error("Gagal memuat data rekapitulasi:", err);
      showToast(
        err.response?.data?.message || "Gagal memuat data rekapitulasi."
      );
    } finally {
      setIsLoading(false);
    }
  }, [reportPeriod, dateRange.startDate, dateRange.endDate]);

  useEffect(() => {
    fetchRecapData();
  }, [fetchRecapData]);

  const handleExportReport = async (format) => {
    if (!canExport) {
      showToast("Akun staf hanya dapat mengekspor laporan Harian (1 hari).");
      return;
    }
    setIsExportOpen(false);
    setIsExporting(true);

    const fileMeta = {
      pdf: {
        ext: "pdf",
        prefix: "Laporan_Penjualan",
        label: "Berkas PDF",
      },
      excel: {
        ext: "xlsx",
        prefix: "Rekap_Penjualan",
        label: "Excel (.xlsx)",
      },
      csv: {
        ext: "csv",
        prefix: "Slip_Raw_POS",
        label: "Slip Raw POS (CSV)",
      },
    }[format];

    try {
      const res = await api.get(`/recap/export/${format}`, {
        params: {
          period: reportPeriod,
          startDate: dateRange.startDate,
          endDate: dateRange.endDate,
        },
        responseType: "blob",
      });

      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute(
        "download",
        `${fileMeta.prefix}_${dateRange.startDate}_sd_${dateRange.endDate}.${fileMeta.ext}`
      );
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      showToast(`${fileMeta.label} berhasil diunduh.`);
    } catch (err) {
      console.error(`Gagal ekspor ${format}:`, err);
      showToast(
        err.response?.data?.message || `Gagal mengunduh ${fileMeta.label}.`
      );
    } finally {
      setIsExporting(false);
    }
  };

  const maxChartRevenue = Math.max(
    ...chartSeries.map((item) => Number(item.revenue) || 0),
    1
  );

  const getRankBadgeStyle = (rank) => {
    if (rank === 1) return "bg-[#f97316] text-white";
    if (rank === 2) return "bg-[#c9e6ff] text-[#001e2f]";
    if (rank === 3) return "bg-[#6ffbbe] text-[#002113]";
    return "bg-[#eff4ff] text-[#584237]";
  };

  const getPaymentBarColor = (method) => {
    const key = String(method || "").toLowerCase();
    if (key.includes("qris")) return "bg-[#09a4e8]";
    if (key.includes("tunai") || key.includes("cash")) return "bg-[#006c49]";
    if (key.includes("transfer")) return "bg-[#f97316]";
    return "bg-[#9d4300]";
  };

  return (
    <div className="bg-[#f8f9ff] text-[#0b1c30] min-h-screen flex">
      <TopNavbar title="Rekapitulasi" />
      <Sidebar onOpenGuide={() => setIsGuideOpen(true)} />

      <div className="flex-1 pl-0 lg:pl-60 pt-14 flex flex-col min-h-screen min-w-0">
        <main className="p-6 max-w-[1600px] w-full mx-auto space-y-5">
          {/* Header Halaman & Dropdown Ekspor Laporan */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold text-[#0b1c30] tracking-tight">
                Rekapitulasi Penjualan
              </h1>
              <p className="text-xs text-[#584237] mt-0.5">
                Ringkasan omset, performa menu terlaris, dan metode pembayaran
                tervalidasi
              </p>
            </div>

            <div
              className="relative inline-block self-start sm:self-auto"
              ref={exportRef}
            >
              <button
                type="button"
                disabled={isExporting || isLoading || !canExport}
                title={
                  !canExport
                    ? "Akun staf hanya dapat mengekspor laporan harian"
                    : "Ekspor laporan penjualan"
                }
                onClick={() => setIsExportOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#f97316] hover:opacity-95 disabled:opacity-50 text-white font-bold text-xs shadow-sm transition-opacity"
              >
                <span className="material-symbols-outlined text-[18px]">
                  file_download
                </span>
                <span>{isExporting ? "Menyiapkan..." : "Ekspor Laporan"}</span>
                <span className="material-symbols-outlined text-[16px]">
                  arrow_drop_down
                </span>
              </button>

              {isExportOpen && canExport && (
                <div className="absolute right-0 mt-2 w-52 bg-white rounded-xl shadow-lg border border-slate-100 p-1.5 z-30">
                  <button
                    type="button"
                    onClick={() => handleExportReport("pdf")}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[#0b1c30] hover:bg-[#eff4ff] text-xs font-medium text-left"
                  >
                    <span className="material-symbols-outlined text-[#ba1a1a] text-[18px]">
                      picture_as_pdf
                    </span>
                    <span>Unduh Berkas PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportReport("excel")}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[#0b1c30] hover:bg-[#eff4ff] text-xs font-medium text-left"
                  >
                    <span className="material-symbols-outlined text-[#006c49] text-[18px]">
                      table_view
                    </span>
                    <span>Unduh Excel (.xlsx)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportReport("csv")}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[#0b1c30] hover:bg-[#eff4ff] text-xs font-medium text-left"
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

          {/* Banner Peringatan Hak Akses Staf */}
          {!isOwner && (
            <div className="flex items-start sm:items-center gap-3 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
              <span className="material-symbols-outlined text-[20px] text-amber-600 shrink-0 mt-0.5 sm:mt-0">
                info
              </span>
              <p className="leading-relaxed">
                <strong>Mode Akses Staf:</strong> Halaman ini hanya menampilkan
                rekap dari berkas transaksi yang Anda unggah sendiri, dan fitur{" "}
                <strong>Ekspor Laporan</strong> hanya tersedia untuk periode{" "}
                <strong>Harian</strong> (1 tanggal). Hubungi{" "}
                <strong>Owner</strong> untuk ekspor laporan mingguan, bulanan,
                atau tahunan.
              </p>
            </div>
          )}

          {/* Filter Bar: Pill Harian / Mingguan / Bulanan + Rentang Tanggal */}
          <section className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-2xl shadow-sm border border-slate-200/80">
            <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
              <div className="grid grid-cols-4 sm:inline-flex gap-1 p-1 bg-[#eff4ff] rounded-xl w-full sm:w-auto">
                {[
                  { key: "daily", label: "Harian" },
                  { key: "weekly", label: "Mingguan" },
                  { key: "monthly", label: "Bulanan" },
                  { key: "yearly", label: "Tahunan" },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleChangePeriod(item.key)}
                    className={`w-full sm:w-auto text-center px-1.5 sm:px-4 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all ${
                      reportPeriod === item.key
                        ? "bg-[#f97316] text-white shadow-sm"
                        : "text-[#584237] hover:text-[#0b1c30]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 bg-[#eff4ff] px-3.5 py-1.5 rounded-xl border border-slate-200/70">
                {/* <span className="material-symbols-outlined text-[18px] text-[#f97316]">
                  date_range
                </span> */}
                <input
                  type="date"
                  value={dateRange.startDate}
                  max={dateRange.endDate}
                  onChange={(e) =>
                    setDateRange((prev) => ({
                      ...prev,
                      startDate: e.target.value,
                    }))
                  }
                  className="bg-transparent font-mono-num text-xs font-bold text-[#0b1c30] focus:outline-none"
                />
                <span className="text-xs font-bold text-[#584237]">–</span>
                <input
                  type="date"
                  value={dateRange.endDate}
                  min={dateRange.startDate}
                  onChange={(e) =>
                    setDateRange((prev) => ({
                      ...prev,
                      endDate: e.target.value,
                    }))
                  }
                  className="bg-transparent font-mono-num text-xs font-bold text-[#0b1c30] focus:outline-none"
                />
              </div>
            </div>

            <span className="font-mono-num text-xs text-[#584237]">
              Periode aktif:{" "}
              <strong className="text-[#0b1c30]">
                {formatDateSlash(dateRange.startDate)} –{" "}
                {formatDateSlash(dateRange.endDate)}
              </strong>
            </span>
          </section>

          {/* ROW 1: 3 Kartu KPI Utama */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[#584237] uppercase tracking-wider">
                  Total Pendapatan
                </span>
                <span className="w-9 h-9 rounded-xl bg-emerald-50 text-[#006c49] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">
                    payments
                  </span>
                </span>
              </div>
              <p className="font-mono-num text-2xl lg:text-3xl font-extrabold text-[#0b1c30] tracking-tight">
                {isLoading ? "..." : formatRupiah(kpi.totalRevenue)}
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[#584237] uppercase tracking-wider">
                  Jumlah Transaksi
                </span>
                <span className="w-9 h-9 rounded-xl bg-sky-50 text-[#006591] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">
                    receipt_long
                  </span>
                </span>
              </div>
              <p className="font-mono-num text-2xl lg:text-3xl font-extrabold text-[#0b1c30] tracking-tight">
                {isLoading ? "..." : formatNumber(kpi.totalTransactions)}
              </p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[#584237] uppercase tracking-wider">
                  Total Qty Terjual
                </span>
                <span className="w-9 h-9 rounded-xl bg-orange-50 text-[#f97316] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[20px]">
                    local_bar
                  </span>
                </span>
              </div>
              <p className="font-mono-num text-2xl lg:text-3xl font-extrabold text-[#0b1c30] tracking-tight">
                {isLoading ? "..." : formatNumber(kpi.totalQtySold)}
              </p>
            </div>
          </section>

          {/* ROW 2: Grafik Penjualan per Periode */}
          <section className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200/80">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
              <div>
                <h2 className="text-base font-extrabold text-[#0b1c30] tracking-tight">
                  Grafik Penjualan per Periode
                </h2>
                <p className="text-xs text-[#584237]">
                  Sumbu X:{" "}
                  {reportPeriod === "daily"
                    ? "tanggal"
                    : reportPeriod === "weekly"
                    ? "minggu"
                    : reportPeriod === "monthly"
                    ? "bulan"
                    : "tahun"}{" "}
                  - Sumbu Y: total pendapatan
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#584237]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#f97316]"></span>
                Total Pendapatan (Rp)
              </span>
            </div>

            {isLoading ? (
              <div className="h-52 flex items-center justify-center text-xs text-[#584237] animate-pulse">
                Memuat grafik penjualan...
              </div>
            ) : chartSeries.length === 0 ? (
              <div className="h-52 rounded-xl bg-[#eff4ff]/60 flex items-center justify-center text-xs text-[#584237]">
                Belum ada data transaksi valid pada rentang tanggal ini.
              </div>
            ) : (
              <div className="overflow-x-auto pb-2">
                <div className="min-w-[560px] h-56 flex items-end gap-3 pt-6 px-2 border-b border-slate-200">
                  {chartSeries.map((bar, idx) => {
                    const rev = Number(bar.revenue) || 0;
                    const heightPct = Math.max(
                      Math.round((rev / maxChartRevenue) * 100),
                      rev > 0 ? 8 : 2
                    );
                    return (
                      <div
                        key={bar.label || idx}
                        className="flex-1 flex flex-col items-center justify-end h-full group"
                      >
                        <span className="font-mono-num text-[10px] font-bold text-[#584237] group-hover:text-[#9d4300] mb-1.5 whitespace-nowrap">
                          {rev > 0
                            ? `Rp ${Math.round(rev / 1000).toLocaleString(
                                "id-ID"
                              )}rb`
                            : "Rp 0"}
                        </span>
                        <div
                          title={`${bar.label}: ${formatRupiah(rev)}`}
                          style={{ height: `${heightPct}%` }}
                          className="w-full max-w-[56px] rounded-t-lg bg-gradient-to-t from-[#f97316] to-amber-400 group-hover:brightness-105 transition-all shadow-xs"
                        />
                        <span className="font-mono-num text-[11px] font-semibold text-[#584237] mt-2 whitespace-nowrap">
                          {bar.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>

          {/* ROW 3: Rekap per Produk + Per Metode Bayar */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8 bg-white rounded-2xl shadow-sm border border-slate-200/80 overflow-hidden">
              <div className="p-5 border-b border-[#eff4ff] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-[#0b1c30] tracking-tight">
                    Rekap per Produk{" "}
                    <span className="text-xs font-semibold text-[#584237]">
                      (menu terjual terbanyak di atas)
                    </span>
                  </h2>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-[#ffdbca] text-[#9d4300] text-[10px] font-bold uppercase tracking-wider">
                  Jumlah terbanyak
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#eff4ff] text-[#584237] text-[11px] font-bold uppercase tracking-wider">
                      <th className="py-3 px-5 w-14 text-center">#</th>
                      <th className="py-3 px-4">Produk</th>
                      <th className="py-3 px-4 text-center">Qty</th>
                      <th className="py-3 px-5 text-right">Pendapatan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eff4ff] text-xs">
                    {isLoading && (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-10 text-center text-[#584237]"
                        >
                          Memuat rekap produk...
                        </td>
                      </tr>
                    )}

                    {!isLoading && productRecaps.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-10 text-center text-[#584237]"
                        >
                          Tidak ada penjualan produk pada periode ini.
                        </td>
                      </tr>
                    )}

                    {!isLoading &&
                      productRecaps.map((prod, index) => {
                        const rank = index + 1;
                        return (
                          <tr
                            key={prod.productName || rank}
                            className="hover:bg-[#ffdbca]/20 transition-colors"
                          >
                            <td className="py-3.5 px-5 text-center">
                              <span
                                className={`inline-flex items-center justify-center w-6 h-6 rounded-full font-mono-num text-[11px] font-extrabold ${getRankBadgeStyle(
                                  rank
                                )}`}
                              >
                                {rank}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 font-bold text-[#0b1c30]">
                              {prod.productName}
                            </td>
                            <td className="py-3.5 px-4 text-center font-mono-num font-bold text-[#0b1c30]">
                              {formatNumber(prod.qty)}
                            </td>
                            <td className="py-3.5 px-5 text-right font-mono-num font-bold text-[#9d4300]">
                              {formatRupiah(prod.revenue)}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-4 bg-white p-5 rounded-2xl shadow-sm border border-slate-200/80">
              <div className="mb-4">
                <h2 className="text-base font-extrabold text-[#0b1c30] tracking-tight">
                  Per Metode Bayar
                </h2>
                <p className="text-xs text-[#584237]">
                  Persentase dan total nominal per metode pembayaran
                </p>
              </div>

              {isLoading ? (
                <p className="text-xs text-[#584237] py-6 animate-pulse">
                  Memuat metode pembayaran...
                </p>
              ) : paymentRecaps.length === 0 ? (
                <p className="text-xs text-[#584237] py-6">
                  Belum ada data metode pembayaran.
                </p>
              ) : (
                <div className="space-y-4">
                  {paymentRecaps.map((pm) => {
                    const pct = Number(pm.percentage) || 0;
                    return (
                      <div key={pm.method} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#0b1c30]">
                            {pm.method}
                          </span>
                          <span className="font-mono-num text-[#584237]">
                            <strong className="text-[#0b1c30]">{pct}%</strong> •{" "}
                            <strong className="text-[#0b1c30]">
                              {formatRupiah(pm.revenue)}
                            </strong>
                          </span>
                        </div>
                        <div className="w-full h-2.5 rounded-full bg-[#eff4ff] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${getPaymentBarColor(
                              pm.method
                            )}`}
                            style={{ width: `${Math.min(pct, 100)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Footer Disclaimer */}
          <p className="text-xs text-[#584237] italic flex items-center gap-1.5 pt-1">
            <span className="material-symbols-outlined text-[16px] text-[#006c49]">
              verified
            </span>
            <span>
              Hanya transaksi yang tidak ditandai &ldquo;perlu diperiksa&rdquo;
              yang dihitung.
            </span>
          </p>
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

      {/* Modal Panduan Penggunaan */}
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
                Panduan Rekapitulasi Penjualan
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
                1. Pilih mode periode <strong>Harian</strong>,{" "}
                <strong>Mingguan</strong>, atau <strong>Bulanan</strong>, lalu
                sesuaikan rentang tanggal.
              </p>
              <p>
                2. Semua angka pada halaman ini otomatis mengecualikan transaksi
                yang masih berstatus <strong>Perlu Diperiksa</strong>.
              </p>
              <p>
                3. Klik <strong>Ekspor Laporan</strong> untuk mengunduh berkas
                PDF, Excel (.xlsx), atau Slip Raw POS (CSV).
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
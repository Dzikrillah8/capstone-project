import { useState, useRef, useEffect, useCallback } from "react";
import Sidebar from "../components/sidebar";
import TopNavbar from "../components/topNavbar";
import api from "../services/api"; //axios instance

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXT = ["db", "xlsx", "csv"];
const FILE_TYPE_META = {
  db: { icon: "database", box: "bg-orange-50 text-[#f97316]" },
  xlsx: { icon: "table_view", box: "bg-emerald-50 text-[#006c49]" },
  csv: { icon: "receipt_long", box: "bg-sky-50 text-[#006591]" },
};

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "Semua Status" },
  { value: "success", label: "Sukses Diimpor" },
  { value: "anomaly", label: "Anomali Ditemukan" },
  { value: "balanced", label: "Seimbang & Selesai" },
];

const GUIDE_STEPS = [
  {
    color: "bg-[#f97316]",
    title: "Langkah 1: Pilih Tanggal Transaksi",
    desc: 'Pilih "Hanya Tanggal Tertentu" agar data shift kemarin tidak terhitung ganda.',
  },
  {
    color: "bg-[#09a4e8]",
    title: "Langkah 2: Unggah Berkas Kasir",
    desc: "Tarik berkas kasirq_pos.db, Excel, atau CSV dari tablet kasir (maks. 10 MB).",
  },
  {
    color: "bg-[#006c49]",
    title: "Langkah 3: Verifikasi & Proses Rekap",
    desc: "Periksa ringkasan di panel Verifikasi Skema POS, lalu klik Simpan & Proses Rekap.",
  },
];

const STATUS_STYLE = {
  success: { cls: "bg-[#6ffbbe] text-[#002113]", dot: "bg-[#006c49]" },
  balanced: { cls: "bg-[#6ffbbe] text-[#002113]", dot: "bg-[#006c49]" },
  anomaly: { cls: "bg-[#ffdad6] text-[#93000a]", dot: null },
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

function formatSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} MB`;
}

function getExt(name = "") {
  return name.split(".").pop().toLowerCase();
}

function statusLabel(item) {
  if (item.status === "success") return "SUKSES DIIMPOR";
  if (item.status === "balanced") return "SEIMBANG & SELESAI";
  return `${item.anomalies || 0} ANOMALI DITEMUKAN`;
}

// const FILE_TYPE_META = {
//   db: { icon: "database", box: "bg-orange-50 text-[#f97316]" },
//   xlsx: { icon: "table_view", box: "bg-emerald-50 text-[#006c49]" },
//   csv: { icon: "receipt_long", box: "bg-sky-50 text-[#006591]" },
// };

// const DATE_FILTER_OPTIONS = [
//   { value: "all", label: "Semua Tanggal (Okt 2024)" },
//   { value: "2024-10-14", label: "14 Okt 2024" },
//   { value: "2024-10-13", label: "13 Okt 2024" },
// ];

// const STATUS_FILTER_OPTIONS = [
//   { value: "all", label: "Semua Status" },
//   { value: "success", label: "Sukses Diimpor" },
//   { value: "anomaly", label: "Anomali Ditemukan" },
//   { value: "balanced", label: "Seimbang & Selesai" },
// ];

// const GUIDE_STEPS = [
//   {
//     color: "bg-[#f97316]",
//     title: "Langkah 1: Pilih Tanggal Transaksi",
//     desc: 'Pilih "Hanya Tanggal Tertentu" agar data shift kemarin tidak terhitung ganda.',
//   },
//   {
//     color: "bg-[#09a4e8]",
//     title: "Langkah 2: Unggah Berkas Kasir",
//     desc: "Tarik berkas kasirq_pos.db, Excel, atau CSV dari tablet kasir (maks. 10 MB).",
//   },
//   {
//     color: "bg-[#006c49]",
//     title: "Langkah 3: Verifikasi & Proses Rekap",
//     desc: "Periksa ringkasan di panel Verifikasi Skema POS, lalu klik Simpan & Proses Rekap.",
//   },
// ];

// const STATUS_STYLE = {
//   success: { cls: "bg-[#6ffbbe] text-[#002113]", dot: "bg-[#006c49]" },
//   balanced: { cls: "bg-[#6ffbbe] text-[#002113]", dot: "bg-[#006c49]" },
//   anomaly: { cls: "bg-[#ffdad6] text-[#93000a]", dot: null },
// };

// /* ============================================================
//  * HELPER
//  * ============================================================ */
// function todayWIB() {
//   // format YYYY-MM-DD untuk <input type="date">
//   return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
// }

// function formatDateID(isoDate) {
//   if (!isoDate) return "-";
//   const [y, m, d] = isoDate.split("-").map(Number);
//   return new Intl.DateTimeFormat("id-ID", {
//     day: "numeric",
//     month: "short",
//     year: "numeric",
//     timeZone: "UTC",
//   }).format(new Date(Date.UTC(y, m - 1, d)));
// }

// function formatSize(bytes) {
//   if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
//   return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} MB`;
// }

// function getExt(name = "") {
//   return name.split(".").pop().toLowerCase();
// }

// function statusLabel(item) {
//   if (item.status === "success") return "SUKSES DIIMPOR";
//   if (item.status === "balanced") return "SEIMBANG & SELESAI";
//   return `${item.anomalies} ANOMALI DITEMUKAN`;
// }

/* ============================================================
 * HALAMAN UNGGAH TRANSAKSI
 * ============================================================ */
export default function UnggahPage() {
  // --- Pemilih tanggal ---
  const [dateMode, setDateMode] = useState("single"); // 'single' | 'all'
  const [selectedDate, setSelectedDate] = useState(todayWIB);

  // --- Unggah berkas ---
  // upload: null | { file, name, size, ext, status: 'uploading'|'verified', progress, parseTime }
  const [upload, setUpload] = useState(null);
  const [uploadError, setUploadError] = useState("");
  const [aiWarning, setAiWarning] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const fileInputRef = useRef(null);
  const progressTimer = useRef(null);
  const [scanResult, setScanResult] = useState(null);

  // state untuk modal detail transaksi
  const [detailModal, setDetailModal] = useState({
    open: false,
    mode: "view", // "view" | "fix"
    upload: null,
    transactions: [],
    rowAnomalies: [],
    loading: false,
  });

  // state konfirmasi aksi anomali pada modal "Perbaiki"
  const [resolveModal, setResolveModal] = useState({
    open: false,
    action: null, // "delete" | "dismiss"
    trx: null,
    loading: false,
  });

  const handleOpenUploadDetail = async (item, mode) => {
    const onlyAnomaly = mode === "fix";
    setDetailModal({
      open: true,
      mode,
      upload: item,
      transactions: [],
      rowAnomalies: [],
      loading: true,
    });

    try {
      const res = await api.get(
        `/transactions/uploads/${item.id}/transactions`,
        { params: { onlyAnomaly } },
      );
      setDetailModal((prev) => ({
        ...prev,
        loading: false,
        transactions: res.data?.data?.transactions || [],
        rowAnomalies: res.data?.data?.rowAnomalies || [],
      }));
    } catch (err) {
      setDetailModal((prev) => ({ ...prev, loading: false }));
      showToast(
        err?.response?.data?.message || "Gagal memuat detail transaksi.",
      );
    }
  };

  // --- Riwayat ---
  const [history, setHistory] = useState([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 10,
    totalItems: 0,
    totalPages: 1,
  });

  // --- UI ---
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  useEffect(() => {
    return () => {
      clearInterval(progressTimer.current);
      clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = (message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 3000);
  };

  // riwayat unggahan dari backend
  const fetchHistory = useCallback(
    async (targetPage = page, silent = false) => {
      if (!silent) setIsLoadingHistory(true);
      try {
        const res = await api.get("/transactions/uploads", {
          params: {
            page: targetPage,
            limit: 10,
            search: searchQuery.trim() || undefined,
            date: dateFilter || "all",
            status: statusFilter,
          },
        });
        const { uploads, pagination: pag } = res.data.data;
        setHistory(uploads || []);
        if (pag) setPagination(pag);
      } catch (err) {
        console.error("Gagal memuat riwayat unggahan:", err);
      } finally {
        setIsLoadingHistory(false);
        setIsRefreshing(false);
      }
    },
    [page, searchQuery, dateFilter, statusFilter],
  );

  useEffect(() => {
    fetchHistory(page);
  }, [fetchHistory, page]);

  // Reset ke halaman 1 setiap kali filter berubah
  useEffect(() => {
    setPage(1);
  }, [searchQuery, dateFilter, statusFilter]);

  // Aksi dari modal "Daftar Anomali":
  // - delete  : tandai baris sebagai anomali lalu hapus dari data
  // - dismiss : konfirmasi bahwa baris tersebut bukan anomali
  const handleResolveAnomaly = async () => {
    const { action, trx } = resolveModal;
    if (!action || !trx) return;

    setResolveModal((prev) => ({ ...prev, loading: true }));
    try {
      if (action === "delete") {
        await api.delete(`/transactions/${trx.id}`);
      } else {
        await api.patch(`/transactions/${trx.id}/anomaly`, {
          isAnomaly: false,
        });
      }

      setDetailModal((prev) => ({
        ...prev,
        transactions: prev.transactions.filter((t) => t.id !== trx.id),
      }));
      setResolveModal({ open: false, action: null, trx: null, loading: false });
      showToast(
        action === "delete"
          ? `Transaksi ${trx.invoice} ditandai anomali dan dihapus.`
          : `Transaksi ${trx.invoice} ditandai bukan anomali.`,
      );
      fetchHistory(page, true);
    } catch (err) {
      setResolveModal((prev) => ({ ...prev, loading: false }));
      showToast(
        err?.response?.data?.message || "Gagal menyimpan perubahan anomali.",
      );
    }
  };

  // validasi & upload berkas ke backend
  const validateFileWithServer = async (file, modeVal, dateVal) => {
    const ext = getExt(file.name);
    setUploadError("");
    setAiWarning("");
    setScanResult(null);

    const startedAt = performance.now();
    setUpload({
      file,
      name: file.name,
      size: file.size,
      ext,
      status: "uploading",
      progress: 25,
      parseTime: null,
    });

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("mode", modeVal);
      if (modeVal === "single" && dateVal) {
        formData.append("date", dateVal);
      }

      const res = await api.post("/transactions/validate", formData, {
        headers: { "Content-Type": "multipart/form-data" },
        onUploadProgress: (evt) => {
          if (evt.total) {
            const pct = Math.min(90, Math.round((evt.loaded / evt.total) * 90));
            setUpload((prev) => (prev ? { ...prev, progress: pct } : prev));
          }
        },
      });

      const elapsed = ((performance.now() - startedAt) / 1000).toFixed(1);
      setScanResult(res.data.data);
      setUpload((prev) =>
        prev
          ? {
              ...prev,
              progress: 100,
              status: "verified",
              parseTime: elapsed,
            }
          : prev,
      );
    } catch (err) {
      setUpload(null);
      setScanResult(null);
      setUploadError(
        err.response?.data?.message ||
          "Berkas gagal diverifikasi. Periksa format kolom KasirQ.",
      );
    }
  };

  /* ---------- Unggah berkas ---------- */
  const handleFile = (file) => {
    if (!file) return;
    const ext = getExt(file.name);

    if (!ALLOWED_EXT.includes(ext)) {
      setUploadError(
        "Format tidak didukung. Gunakan berkas .db, .xlsx, atau .csv.",
      );
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setUploadError("Ukuran berkas melebihi batas maksimal 10 MB.");
      return;
    }

    validateFileWithServer(file, dateMode, selectedDate);
  };

  // Re-validasi otomatis jika user mengganti mode tanggal / tanggal saat file sudah dipilih
  const handleChangeDateMode = (newMode) => {
    setDateMode(newMode);
    if (upload?.file) {
      validateFileWithServer(upload.file, newMode, selectedDate);
    }
  };

  const handleChangeSelectedDate = (newDate) => {
    setSelectedDate(newDate);
    if (upload?.file && dateMode === "single" && newDate) {
      validateFileWithServer(upload.file, "single", newDate);
    }
  };

  const handleInputChange = (e) => {
    handleFile(e.target.files?.[0]);
    e.target.value = "";
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    handleFile(e.dataTransfer.files?.[0]);
  };

  const openFilePicker = () => fileInputRef.current?.click();

  const handleReplaceFile = () => {
    setUpload(null);
    setScanResult(null);
    setUploadError("");
    setAiWarning("");
    openFilePicker();
  };

  const handleDownloadTemplate = () => {
    const header =
      "no_struk,tanggal,jam,kasir,shift,menu,qty,harga,metode_bayar,status\n";
    const sample = `TRX-00001,${todayWIB()},14:05:00,Rina,Siang,Mango Sky,1,25000,qris,sukses\n`;
    const blob = new Blob(["\uFEFF" + header + sample], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "template_transaksi_kasirq.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const canSave =
    upload?.status === "verified" &&
    Boolean(scanResult) &&
    !isSaving &&
    (dateMode === "all" || Boolean(selectedDate));

  const handleSave = async () => {
    if (!canSave) return;
    setIsSaving(true);
    setUploadError("");
    setAiWarning("");

    try {
      const formData = new FormData();
      formData.append("file", upload.file);
      formData.append("mode", dateMode);
      if (dateMode === "single") {
        formData.append("date", selectedDate);
      }

      const res = await api.post("/transactions/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const { message, warning, data } = res.data;
      if (warning) {
        setAiWarning(warning);
      }

      setUpload(null);
      setScanResult(null);
      setPage(1);
      await fetchHistory(1, true);

      const anomalyInfo =
        data?.upload?.anomalies > 0
          ? ` (${data.upload.anomalies} anomali ditandai)`
          : "";
      showToast(`${message || "Berkas berhasil disimpan"}${anomalyInfo}`);
    } catch (err) {
      setUploadError(
        err.response?.data?.message ||
          "Gagal menyimpan berkas transaksi ke server.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRefresh = () => {
    setIsRefreshing(true);
    fetchHistory(page, true).then(() =>
      showToast("Riwayat berkas diperbarui."),
    );
  };

  // setUploadError("");
  // clearInterval(progressTimer.current);
  // const startedAt = performance.now();
  // setUpload({
  //   file,
  //   name: file.name,
  //   size: file.size,
  //   ext,
  //   status: "uploading",
  //   progress: 0,
  //   parseTime: null,
  // });

  // TODO: ganti simulasi ini dengan request ke backend (multipart/form-data),
  // mis. api.post('/transactions/validate', formData, { onUploadProgress })
  //   progressTimer.current = setInterval(() => {
  //     setUpload((prev) => {
  //       if (!prev) return prev;
  //       const next = Math.min(100, prev.progress + 10 + Math.random() * 15);
  //       if (next >= 100) {
  //         clearInterval(progressTimer.current);
  //         return {
  //           ...prev,
  //           progress: 100,
  //           status: "verified",
  //           parseTime: ((performance.now() - startedAt) / 1000).toFixed(1),
  //         };
  //       }
  //       return { ...prev, progress: next };
  //     });
  //   }, 120);
  // };

  // const handleInputChange = (e) => {
  //   handleFile(e.target.files?.[0]);
  //   e.target.value = ""; // izinkan memilih berkas yang sama lagi
  // };

  // const handleDrop = (e) => {
  //   e.preventDefault();
  //   setIsDragging(false);
  //   handleFile(e.dataTransfer.files?.[0]);
  // };

  // const openFilePicker = () => fileInputRef.current?.click();

  // const handleReplaceFile = () => {
  //   clearInterval(progressTimer.current);
  //   setUpload(null);
  //   setUploadError("");
  //   openFilePicker();
  // };

  // const handleDownloadTemplate = () => {
  //   const header =
  //     "no_struk,tanggal,jam,kasir,shift,menu,qty,harga,metode_bayar,status\n";
  //   const sample =
  //     "TRX-00001,2024-10-14,14:02,Siti Rahma,Siang,Citrus Sunrise Smoothie,1,30000,QRIS,sukses\n";
  //   const blob = new Blob(["\uFEFF" + header + sample], {
  //     type: "text/csv;charset=utf-8;",
  //   });
  //   const url = URL.createObjectURL(blob);
  //   const a = document.createElement("a");
  //   a.href = url;
  //   a.download = "template_transaksi_kasirq.csv";
  //   a.click();
  //   URL.revokeObjectURL(url);
  // };

  // const canSave =
  //   upload?.status === "verified" &&
  //   !isSaving &&
  //   (dateMode === "all" || Boolean(selectedDate));

  // const handleSave = () => {
  //   if (!canSave) return;
  //   setIsSaving(true);

  // /* ---------- Riwayat ---------- */
  // const filteredHistory = useMemo(() => {
  //   const q = searchQuery.trim().toLowerCase();
  //   return history.filter((item) => {
  //     const matchesSearch =
  //       !q ||
  //       item.fileName.toLowerCase().includes(q) ||
  //       item.cashier.toLowerCase().includes(q);
  //     const matchesDate = dateFilter === "all" || item.dateKey === dateFilter;
  //     const matchesStatus =
  //       statusFilter === "all" || item.status === statusFilter;
  //     return matchesSearch && matchesDate && matchesStatus;
  //   });
  // }, [history, searchQuery, dateFilter, statusFilter]);

  // const isFiltering =
  //   searchQuery.trim() !== "" || dateFilter !== "all" || statusFilter !== "all";
  // const totalShown = isFiltering
  //   ? filteredHistory.length
  //   : TOTAL_FILES + (history.length - INITIAL_HISTORY.length);

  // const handleRefresh = () => {
  //   setIsRefreshing(true);
  //   setTimeout(() => {
  //     setIsRefreshing(false);
  //     showToast("Riwayat berkas diperbarui.");
  //   }, 700);
  // };

  // hitung riwayat metode bayar & void dari scanResult backend
  const summary = scanResult?.summary || scanResult || null;
  const methodCards = Array.isArray(summary?.methods)
    ? summary.methods
    : [
        { key: "tunai", label: "TUNAI", count: 0, value: 0 },
        { key: "qris", label: "QRIS", count: 0, value: 0 },
        { key: "debit", label: "DEBIT", count: 0, value: 0 },
      ];
  const voidReceipts = summary?.voids || [];

  /* ============================ RENDER ============================ */
  return (
    <div className="bg-[#f8f9ff] text-[#0b1c30] min-h-screen flex">
      <TopNavbar title="Unggah Transaksi" />
      <Sidebar onOpenGuide={() => setIsGuideOpen(true)} />

      <div className="flex-1 pl-60 pt-14 flex flex-col min-h-screen min-w-0">
        <main className="p-6 max-w-[1600px] w-full mx-auto space-y-6">
          {/* Banner peringatan jika layanan AI tidak aktif (Graceful Fallback) */}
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

          {/* ===== 1. Pemilih Tanggal Transaksi yang Diproses ===== */}
          <section className="bg-white p-6 rounded-xl shadow-sm border border-slate-200/60 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#fbe9dd] flex items-center justify-center text-[#783200] shrink-0">
                  <span className="material-symbols-outlined text-[20px]">
                    filter_alt
                  </span>
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#0b1c30] tracking-tight">
                    Pemilih Tanggal Transaksi yang Diproses
                  </h2>
                  <p className="text-xs text-[#584237]">
                    Cegah data historis tablet KasirQ terhitung ganda saat staff
                    kasir mengunggah database akumulasi.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Opsi 1: Hanya Tanggal Tertentu */}
              <label
                className={`rounded-xl bg-[#eff4ff] p-5 cursor-pointer border transition-colors ${
                  dateMode === "single"
                    ? "border-[#f97316]/40"
                    : "border-transparent hover:border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="dateMode"
                      value="single"
                      checked={dateMode === "single"}
                      onChange={() => handleChangeDateMode("single")}
                      className="w-4 h-4 accent-[#9d4300]"
                    />
                    <span className="text-sm font-semibold text-[#0b1c30]">
                      Hanya Tanggal Tertentu
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[#584237] mt-3 max-w-sm leading-relaxed">
                  Hanya memproses transaksi pada shift hari ini dan mengabaikan
                  tiket shift yang sudah terkunci.
                </p>
                <div className="mt-3 flex items-center gap-3 flex-wrap">
                  <div
                    className={`flex items-center gap-2 bg-white px-3 py-2 rounded-lg ${
                      dateMode !== "single" ? "opacity-50" : ""
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px] text-[#9d4300]">
                      calendar_today
                    </span>
                    <input
                      type="date"
                      value={selectedDate}
                      disabled={dateMode !== "single"}
                      onChange={(e) => handleChangeSelectedDate(e.target.value)}
                      className="font-mono-num text-xs font-semibold text-[#0b1c30] bg-transparent outline-none disabled:cursor-not-allowed"
                    />
                  </div>
                  <span className="text-xs text-[#584237]">
                    {formatDateID(selectedDate)}
                  </span>
                </div>
              </label>

              {/* Opsi 2: Semua Data dalam Berkas */}
              <label
                className={`rounded-xl bg-[#eff4ff] p-5 cursor-pointer border transition-colors ${
                  dateMode === "all"
                    ? "border-[#f97316]/40"
                    : "border-transparent hover:border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name="dateMode"
                      value="all"
                      checked={dateMode === "all"}
                      onChange={() => handleChangeDateMode("all")}
                      className="w-4 h-4 accent-[#9d4300]"
                    />
                    <span className="text-sm font-semibold text-[#0b1c30]">
                      Semua Data dalam Berkas
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded bg-[#c9e6ff] text-[#001e2f] text-[10px] font-bold uppercase tracking-wide">
                    Sinkronisasi Penuh
                  </span>
                </div>
                <p className="text-xs text-[#584237] mt-3 leading-relaxed">
                  Proses seluruh ledger dari awal pembuatan database file
                  tablet.
                  <br />
                  Berguna saat migrasi caravan baru.
                </p>
                <div className="mt-3 flex items-center gap-2 text-xs text-[#584237]">
                  <span className="material-symbols-outlined text-[16px]">
                    history
                  </span>
                  <span>
                    Mencakup seluruh rekaman arsip tanpa filter cutoff.
                  </span>
                </div>
              </label>
            </div>

            <div className="flex items-start gap-2.5 p-4 rounded-xl bg-[#ffdbca]/50 text-[#783200]">
              <span className="material-symbols-outlined text-[18px] mt-0.5">
                info
              </span>
              <p className="text-xs leading-relaxed">
                <strong>Peringatan Audit:</strong> Membatasi tanggal transaksi
                yang diproses mencegah data shift kemarin terduplikasi di
                pembukuan dan memvalidasi selisih kas drawer secara presisi.
              </p>
            </div>
          </section>

          {/* ===== 2. Unggah Berkas + Verifikasi Skema POS ===== */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* --- Kolom kiri: Unggah Berkas --- */}
            <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-slate-200/60 flex flex-col gap-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-[#0b1c30] tracking-tight">
                    Unggah Berkas
                  </h2>
                  <p className="text-xs text-[#584237]">
                    Dukungan format SQLite (.db), Excel (.xlsx), atau CSV KasirQ
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="flex items-center gap-3 px-3 py-2 rounded-xl bg-[#eff4ff] hover:bg-[#e5eeff] transition-colors text-left"
                >
                  <span className="w-8 h-8 rounded-lg bg-[#f97316] text-white flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[18px]">
                      download
                    </span>
                  </span>
                  <span className="leading-tight">
                    <span className="block text-xs font-semibold text-[#0b1c30]">
                      Unduh Template Spreadsheet
                    </span>
                    <span className="block text-[10px] font-bold uppercase tracking-wide text-[#584237]">
                      Format resmi KasirQ (.xlsx / .csv)
                    </span>
                  </span>
                </button>
              </div>

              {/* Dropzone */}
              <input
                ref={fileInputRef}
                type="file"
                accept=".db,.xlsx,.csv"
                onChange={handleInputChange}
                className="hidden"
              />
              <div
                role="button"
                tabIndex={0}
                onClick={openFilePicker}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openFilePicker();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`rounded-2xl px-6 py-9 flex flex-col items-center text-center cursor-pointer transition-colors border-2 border-dashed ${
                  isDragging
                    ? "bg-[#ffdbca]/40 border-[#f97316]"
                    : "bg-[#eff4ff] border-transparent hover:border-[#f97316]/40"
                }`}
              >
                <div className="w-16 h-16 rounded-full bg-[#ffdbca]/70 flex items-center justify-center text-[#f97316]">
                  <span className="material-symbols-outlined text-[30px]">
                    upload
                  </span>
                </div>
                <span className="font-mono-num text-[11px] text-[#584237] mt-4">
                  Maks. 10 MB
                </span>
                <h3 className="text-base font-bold text-[#0b1c30] mt-1">
                  Tarik &amp; Jatuhkan berkas transaksi di sini
                </h3>
                <p className="text-sm text-[#584237] mt-1 leading-relaxed">
                  Atau klik area ini untuk memilih file database langsung dari
                  tablet kasir.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-[11px] font-semibold text-[#0b1c30]">
                    <span className="material-symbols-outlined text-[14px] text-[#f97316]">
                      database
                    </span>
                    .DB (SQLite3)
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-[11px] font-semibold text-[#0b1c30]">
                    <span className="material-symbols-outlined text-[14px] text-[#006c49]">
                      table_view
                    </span>
                    .XLSX (Excel)
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-[11px] font-semibold text-[#0b1c30]">
                    <span className="material-symbols-outlined text-[14px] text-[#006591]">
                      receipt_long
                    </span>
                    .CSV (Kasir Export)
                  </span>
                </div>
              </div>

              {uploadError && (
                <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-[#ffdad6] text-[#93000a] text-xs font-semibold">
                  <span className="material-symbols-outlined text-[18px]">
                    error
                  </span>
                  {uploadError}
                </div>
              )}

              {/* Progress / status berkas */}
              {upload && (
                <div className="rounded-xl bg-[#eff4ff] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`material-symbols-outlined text-[22px] mt-0.5 ${
                          upload.status === "verified"
                            ? "text-[#f97316]"
                            : "text-[#584237]"
                        }`}
                      >
                        {upload.status === "verified"
                          ? "check_circle"
                          : "progress_activity"}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0b1c30] truncate">
                          {upload.name}
                        </p>
                        <p className="font-mono-num text-xs text-[#584237] mt-0.5">
                          {formatSize(upload.size)} •{" "}
                          {upload.status === "verified"
                            ? "Selesai diverifikasi"
                            : "Memverifikasi struktur..."}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-bold text-[#9d4300]">
                      {Math.round(upload.progress)}%
                    </span>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-white mt-3 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#f97316] transition-all duration-150"
                      style={{ width: `${upload.progress}%` }}
                    ></div>
                  </div>

                  <div className="flex items-center justify-between mt-2 text-[11px]">
                    <span className="font-bold text-[#0b1c30]">
                      {upload.status === "verified"
                        ? "Format & Struktur File Valid"
                        : "Membaca berkas..."}
                    </span>
                    {upload.parseTime && (
                      <span className="font-bold text-[#584237]">
                        Waktu Parsing: {upload.parseTime} detik
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Tombol aksi */}
              <div className="flex items-center gap-3 flex-wrap pt-1">
                <button
                  type="button"
                  onClick={handleReplaceFile}
                  disabled={isSaving}
                  className="px-4 py-2.5 rounded-lg bg-[#e5eeff] text-[#0b1c30] text-xs font-semibold hover:bg-[#d8e6ff] transition-colors disabled:opacity-50"
                >
                  {upload ? "Ganti Berkas" : "Pilih Berkas"}
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!canSave}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#f97316] text-white text-xs font-semibold shadow-md shadow-orange-500/20 hover:opacity-95 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
                >
                  <span
                    className={`material-symbols-outlined text-[18px] ${
                      isSaving ? "animate-spin" : ""
                    }`}
                  >
                    {isSaving ? "progress_activity" : "save"}
                  </span>
                  {isSaving ? "Memproses..." : "Simpan & Proses Rekap"}
                </button>
              </div>
            </div>

            {/* --- Kolom kanan: Verifikasi Skema POS --- */}
            <aside className="bg-white p-6 rounded-xl shadow-sm border border-slate-200/60 flex flex-col gap-4">
              <div className="flex items-center gap-2.5">
                <span className="material-symbols-outlined text-[22px] text-[#f97316]">
                  fact_check
                </span>
                <h2 className="text-base font-bold text-[#0b1c30] tracking-tight">
                  Verifikasi Skema POS
                </h2>
              </div>

              {upload?.status === "verified" && summary ? (
                <>
                  <div className="rounded-xl bg-[#eff4ff] p-4 flex items-center justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#584237]">
                        Transaksi Terdeteksi
                      </span>
                      <p className="font-mono-num text-5xl font-extrabold text-[#9d4300] leading-tight mt-1">
                        {summary.total ?? 0}
                      </p>
                      <p className="text-xs text-[#584237]">
                        Total Nilai:{" "}
                        <span className="font-mono-num font-bold text-[#0b1c30]">
                          {formatRupiah(summary.totalValue)}
                        </span>
                      </p>
                    </div>
                    <div className="w-14 h-14 rounded-xl bg-white flex items-center justify-center text-[#f97316] shadow-sm shrink-0">
                      <span className="material-symbols-outlined text-[28px]">
                        receipt_long
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-3 text-xs">
                    <span className="flex items-center gap-2 text-[#584237] shrink-0">
                      <span className="material-symbols-outlined text-[16px] text-[#9d4300]">
                        calendar_today
                      </span>
                      Periode Penjualan
                    </span>
                    <span className="font-mono-num font-semibold text-[#0b1c30] text-right">
                      {dateMode === "single"
                        ? `${formatDateID(selectedDate)}${
                            summary.timeRange ? ` (${summary.timeRange})` : ""
                          }`
                        : summary.dateRange || "Seluruh arsip berkas"}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#584237] mb-2">
                      <span className="material-symbols-outlined text-[16px] text-[#9d4300]">
                        payments
                      </span>
                      Metode Pembayaran Terbaca
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {methodCards.map((m) => (
                        <div
                          key={m.key}
                          className="rounded-lg bg-[#eff4ff] px-2 py-2.5 text-center"
                        >
                          <p className="text-[10px] font-bold uppercase tracking-wider text-[#584237]">
                            {m.label}
                          </p>
                          <p className="font-mono-num text-sm font-bold text-[#0b1c30] mt-0.5">
                            {m.count}
                          </p>
                          <p className="font-mono-num text-[10px] text-[#584237] mt-0.5">
                            {formatRupiah(m.value)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {scanResult.skippedOtherDates > 0 && (
                    <p className="text-[11px] text-[#584237] bg-[#eff4ff] px-3 py-2 rounded-lg">
                      {scanResult.skippedOtherDates} transaksi di luar tanggal{" "}
                      <strong>{formatDateID(selectedDate)}</strong> dilewati.
                    </p>
                  )}

                  {scanResult.anomalyCount > 0 && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#ffdad6]/70 text-[#93000a]">
                      <span className="material-symbols-outlined text-[18px] mt-0.5">
                        warning
                      </span>
                      <div className="text-xs leading-relaxed">
                        <p className="font-bold">
                          {scanResult.anomalyCount} Ketidaksesuaian Awal
                          Terdeteksi
                        </p>
                        <p className="mt-0.5">
                          Pemeriksaan lanjutan AI akan dijalankan saat tombol{" "}
                          <strong>Simpan &amp; Proses Rekap</strong> ditekan.
                        </p>
                      </div>
                    </div>
                  )}

                  {voidReceipts.length > 0 && (
                    <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#dbe8ff] text-[#0b1c30]">
                      <span className="material-symbols-outlined text-[18px] text-[#f97316] mt-0.5">
                        info
                      </span>
                      <div className="text-xs leading-relaxed">
                        <p className="font-bold">
                          {voidReceipts.length} Pembatalan (Void) Terdeteksi
                        </p>
                        <p className="text-[#584237] mt-0.5">
                          Nomor Struk {voidReceipts.join(", ")} ditandai untuk
                          tinjauan audit kasir.
                        </p>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex-1 rounded-xl bg-[#eff4ff] p-6 flex flex-col items-center justify-center text-center gap-2 min-h-[260px]">
                  <span className="material-symbols-outlined text-[34px] text-[#9d4300]/60">
                    {upload ? "hourglass_top" : "inventory_2"}
                  </span>
                  <p className="text-sm font-semibold text-[#0b1c30]">
                    {upload ? "Membaca skema berkas..." : "Belum ada berkas"}
                  </p>
                  <p className="text-xs text-[#584237] max-w-[220px]">
                    {upload
                      ? "Mohon tunggu, struktur tabel POS sedang diverifikasi."
                      : "Ringkasan transaksi akan tampil setelah berkas diunggah."}
                  </p>
                </div>
              )}
            </aside>
          </section>

          {/* ===== 3. Riwayat Berkas Terunggah ===== */}
          <section className="bg-white p-6 rounded-xl shadow-sm border border-slate-200/60">
            <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-extrabold text-[#0b1c30] tracking-tight">
                  Riwayat Berkas Terunggah
                </h2>
                <p className="text-xs text-[#584237] mt-0.5">
                  Log audit penyerapan data transaksi Caravan.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <span className="material-symbols-outlined text-[18px] text-[#584237] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                    search
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama berkas"
                    className="w-56 pl-9 pr-3 py-2.5 rounded-xl bg-[#eff4ff] text-xs text-[#0b1c30] placeholder:text-[#584237]/70 outline-none focus:ring-2 focus:ring-[#f97316]/30"
                  />
                </div>

                {/* filter tanggal */}
                <div className="flex items-center bg-[#eff4ff] rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#f97316]/30">
                  <span className="material-symbols-outlined text-[18px] text-[#584237] mr-2 pointer-events-none shrink-0">
                    calendar_today
                  </span>
                  <input
                    type="date"
                    value={dateFilter === "all" ? "" : dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    title="Filter berdasarkan tanggal"
                    className="font-mono-num text-xs text-[#0b1c30] bg-transparent outline-none cursor-pointer"
                  />
                  {dateFilter && (
                    <button
                      type="button"
                      onClick={() => setDateFilter("")}
                      title="Hapus filter tanggal"
                      className="ml-1.5 text-[#584237] hover:text-[#0b1c30]"
                    >
                      <span className="material-symbols-outlined text-[15px]">
                        close
                      </span>
                    </button>
                  )}
                </div>

                {/* <select
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="appearance-none pl-9 pr-8 py-2.5 rounded-xl bg-[#eff4ff] text-xs text-[#0b1c30] outline-none focus:ring-2 focus:ring-[#f97316]/30 cursor-pointer"
                  >
                    {DATE_FILTER_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <span className="material-symbols-outlined text-[16px] text-[#584237] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                    expand_more
                  </span>
                </div> */}

                <div className="relative">
                  <span className="material-symbols-outlined text-[18px] text-[#584237] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
                    filter_list
                  </span>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="appearance-none pl-9 pr-8 py-2.5 rounded-xl bg-[#eff4ff] text-xs text-[#0b1c30] outline-none focus:ring-2 focus:ring-[#f97316]/30 cursor-pointer"
                  >
                    {STATUS_FILTER_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <span className="material-symbols-outlined text-[16px] text-[#584237] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                    expand_more
                  </span>
                </div>

                <button
                  type="button"
                  title="Muat ulang"
                  onClick={handleRefresh}
                  className="w-10 h-10 rounded-xl bg-[#eff4ff] hover:bg-[#e5eeff] flex items-center justify-center text-[#0b1c30] transition-colors"
                >
                  <span
                    className={`material-symbols-outlined text-[20px] ${
                      isRefreshing ? "animate-spin" : ""
                    }`}
                  >
                    refresh
                  </span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto mt-5">
              <table className="w-full table-auto text-left border-collapse">
                <thead>
                  <tr className="bg-[#eff4ff] text-[#584237] text-[11px] font-bold uppercase tracking-wider">
                    <th className="py-3 px-4 text-center rounded-l-xl">
                      Nama Berkas
                    </th>
                    <th className="py-3 px-4">Waktu Unggah</th>
                    <th className="py-3 px-4 text-center">Jumlah Transaksi</th>
                    <th className="py-3 px-4 text-center">Status Validasi</th>
                    <th className="py-3 px-4 text-center rounded-r-xl">
                      Aksi Rekonsiliasi
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eff4ff] text-sm">
                  {isLoadingHistory && (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-12 text-center text-xs text-[#584237]"
                      >
                        Memuat riwayat berkas terunggah...
                      </td>
                    </tr>
                  )}

                  {!isLoadingHistory && history.length === 0 && (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-12 text-center text-xs text-[#584237]"
                      >
                        Belum ada berkas transaksi yang diunggah atau cocok
                        dengan filter.
                      </td>
                    </tr>
                  )}

                  {!isLoadingHistory &&
                    history.map((item) => {
                      const meta =
                        FILE_TYPE_META[item.fileType] || FILE_TYPE_META.csv;
                      const style =
                        STATUS_STYLE[item.status] || STATUS_STYLE.success;
                      const uploaded = formatTimestampWIB(
                        item.uploadedAt || item.uploaded_at || item.created_at,
                      );
                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-[#ffdbca]/20 transition-colors"
                        >
                          <td className="py-5 px-5">
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${meta.box}`}
                              >
                                <span className="material-symbols-outlined text-[20px]">
                                  {meta.icon}
                                </span>
                              </div>
                              <span className="font-mono-num text-xs font-medium text-[#0b1c30]">
                                {item.fileName}
                              </span>
                            </div>
                          </td>

                          <td className="py-5 px-4 font-mono-num text-xs leading-relaxed">
                            <span className="block font-bold text-[#0b1c30]">
                              {uploaded.date}
                            </span>
                            <span className="block text-[#584237]">
                              {uploaded.time}
                            </span>
                          </td>

                          <td className="py-5 px-4 text-center font-mono-num text-sm font-bold text-[#0b1c30] whitespace-nowrap">
                            {item.rows} transaksi
                          </td>

                          <td className="py-5 px-4 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${style.cls}`}
                            >
                              {style.dot ? (
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${style.dot}`}
                                ></span>
                              ) : (
                                <span className="material-symbols-outlined text-[14px]">
                                  warning
                                </span>
                              )}
                              {statusLabel(item)}
                            </span>
                          </td>

                          <td className="py-5 px-5 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-2">
                              {item.status === "anomaly" ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenUploadDetail(item, "fix")
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#ba1a1a] text-white text-[11px] font-semibold hover:opacity-90 transition-opacity"
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    build
                                  </span>
                                  Perbaiki ({item.anomalies})
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenUploadDetail(item, "view")
                                  }
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#dbe8ff] text-[#0b1c30] text-[11px] font-semibold hover:bg-[#c9dcff] transition-colors"
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    visibility
                                  </span>
                                  Lihat Data
                                </button>
                              )}
                              <button
                                type="button"
                                title="Rekonsiliasi ulang"
                                onClick={() =>
                                  showToast(
                                    `Rekonsiliasi ulang ${item.fileName}...`,
                                  )
                                }
                                className="w-8 h-8 rounded-lg flex items-center justify-center text-[#584237] hover:bg-[#eff4ff] hover:text-[#0b1c30] transition-colors"
                              >
                                <span className="material-symbols-outlined text-[18px]">
                                  replay
                                </span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>

            {/* Footer: ringkasan + paginasi */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mt-5 pt-4">
              <p className="text-xs text-[#584237]">
                Menampilkan {history.length} dari {pagination.totalItems} berkas
                tersinkronisasi
              </p>
              <div className="flex items-center gap-3">
                <span className="font-mono-num text-[11px] text-[#584237]">
                  Halaman {pagination.page} dari {pagination.totalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-[#0b1c30] hover:bg-[#eff4ff] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      chevron_left
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={page >= pagination.totalPages}
                    onClick={() =>
                      setPage((p) => Math.min(pagination.totalPages, p + 1))
                    }
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-[#0b1c30] hover:bg-[#eff4ff] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      chevron_right
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-[60] flex items-center gap-2 px-4 py-3 rounded-xl bg-[#0b1c30] text-white text-xs font-semibold shadow-lg">
          <span className="material-symbols-outlined text-[18px] text-[#6ffbbe]">
            check_circle
          </span>
          {toast}
        </div>
      )}

      {/* modal detail transaksi */}
      {detailModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-5xl max-h-[85vh] overflow-hidden rounded-2xl bg-white shadow-xl flex flex-col">
            <div className="flex items-center justify-between border-b border-[#eff4ff] px-6 py-4">
              <div>
                <h3 className="text-base font-bold text-[#0b1c30]">
                  {detailModal.mode === "fix"
                    ? `Daftar Anomali — ${detailModal.upload?.fileName}`
                    : `Detail Transaksi — ${detailModal.upload?.fileName}`}
                </h3>
                <p className="text-xs text-[#584237]">
                  {detailModal.mode === "fix"
                    ? `Menampilkan ${
                        detailModal.transactions.length +
                        detailModal.rowAnomalies.length
                      } data anomali`
                    : `Menampilkan ${detailModal.transactions.length} transaksi`}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setDetailModal((prev) => ({ ...prev, open: false }))
                }
                className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#584237] hover:bg-[#eff4ff]"
              >
                Tutup
              </button>
            </div>

            <div className="overflow-y-auto p-6">
              {detailModal.loading ? (
                <p className="py-8 text-center text-xs text-[#584237]">
                  Memuat data transaksi...
                </p>
              ) : (
                <>
                  {(detailModal.transactions.length > 0 ||
                    detailModal.rowAnomalies.length > 0) && (
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#eff4ff] text-[#584237] uppercase">
                          <th className="py-2.5 px-3">Invoice</th>
                          <th className="py-2.5 px-3">Tanggal</th>
                          <th className="py-2.5 px-3">Produk (Qty)</th>
                          <th className="py-2.5 px-3">Metode Bayar</th>
                          <th className="py-2.5 px-3 text-right">Total</th>
                          {detailModal.mode === "fix" && (
                            <>
                              <th className="py-2.5 px-3">
                                Keterangan Anomali
                              </th>
                              <th className="py-2.5 px-3 text-center">
                                Action
                              </th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#eff4ff]">
                        {detailModal.transactions.map((trx) => (
                          <tr key={trx.id}>
                            <td className="py-2.5 px-3 font-mono-num font-semibold">
                              {trx.invoice}
                            </td>
                            <td className="py-2.5 px-3 font-mono-num">
                              {trx.tanggal} {trx.waktu}
                            </td>
                            <td className="py-2.5 px-3">
                              {trx.items?.length
                                ? trx.items
                                    .map(
                                      (it) =>
                                        `${it.produk} (${it.qty}x @${it.harga})`,
                                    )
                                    .join(", ")
                                : "-"}
                            </td>
                            <td className="py-2.5 px-3">{trx.metode_bayar}</td>
                            <td className="py-2.5 px-3 text-right font-mono-num font-bold">
                              Rp {Number(trx.total).toLocaleString("id-ID")}
                            </td>
                            {detailModal.mode === "fix" && (
                              <>
                                <td className="py-2.5 px-3 text-[#ba1a1a] font-medium">
                                  {trx.anomalyNote ||
                                    trx.anomalyType ||
                                    "Terdeteksi anomali"}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center justify-center gap-1.5 whitespace-nowrap">
                                    <button
                                      type="button"
                                      title="Tandai anomali & hapus baris"
                                      onClick={() =>
                                        setResolveModal({
                                          open: true,
                                          action: "delete",
                                          trx,
                                          loading: false,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg bg-[#ffdad6] px-2 py-1 text-[10px] font-bold text-[#93000a] hover:bg-[#ffb4ab]"
                                    >
                                      <span className="material-symbols-outlined text-[14px]">
                                        delete
                                      </span>
                                      Tandai
                                    </button>
                                    <button
                                      type="button"
                                      title="Konfirmasi baris bukan anomali"
                                      onClick={() =>
                                        setResolveModal({
                                          open: true,
                                          action: "dismiss",
                                          trx,
                                          loading: false,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg bg-[#6ffbbe] px-2 py-1 text-[10px] font-bold text-[#002113] hover:bg-[#4ff0a6]"
                                    >
                                      <span className="material-symbols-outlined text-[14px]">
                                        check_circle
                                      </span>
                                      Bukan Anomali
                                    </button>
                                  </div>
                                </td>
                              </>
                            )}
                          </tr>
                        ))}

                        {detailModal.mode === "fix" &&
                          detailModal.rowAnomalies.map((anomali, idx) => (
                            <tr
                              key={`rejected-${anomali.row ?? "x"}-${idx}`}
                              className="bg-[#fffaf8]"
                            >
                              <td className="py-2.5 px-3 font-mono-num font-semibold">
                                {anomali.invoice || "-"}
                              </td>
                              <td className="py-2.5 px-3 font-mono-num">
                                {anomali.tanggal || "-"}
                              </td>
                              <td className="py-2.5 px-3">
                                {anomali.produk
                                  ? `${anomali.produk} (${anomali.qty ?? "-"}x @${anomali.harga ?? "-"})`
                                  : "-"}
                              </td>
                              <td className="py-2.5 px-3">
                                {anomali.metode_bayar || "-"}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-num font-bold">
                                {anomali.total !== null &&
                                anomali.total !== undefined
                                  ? `Rp ${Number(anomali.total).toLocaleString("id-ID")}`
                                  : "-"}
                              </td>
                              <td className="py-2.5 px-3 text-[#ba1a1a] font-medium">
                                {anomali.reason || "Terdeteksi anomali"}
                                <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-wide text-[#8a6a5a]">
                                  Baris {anomali.row ?? "-"} • tidak diimpor
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span className="inline-flex items-center gap-1 rounded-lg bg-[#eff4ff] px-2 py-1 text-[10px] font-bold text-[#584237]">
                                  <span className="material-symbols-outlined text-[14px]">
                                    block
                                  </span>
                                  Tidak diimpor
                                </span>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  )}

                  {detailModal.transactions.length === 0 &&
                    detailModal.rowAnomalies.length === 0 && (
                      <p className="py-8 text-center text-xs text-[#584237]">
                        {detailModal.mode === "fix"
                          ? (detailModal.upload?.anomalies || 0) > 0
                            ? "Rincian anomali untuk unggahan ini tidak tersedia (diunggah sebelum pembaruan). Silakan unggah ulang berkas agar rincian anomali dapat ditampilkan."
                            : "Tidak ada anomali tersisa untuk unggahan ini."
                          : "Tidak ada data transaksi untuk ditampilkan."}
                      </p>
                    )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* konfirmasi aksi anomali (tandai & hapus / bukan anomali) */}
      {resolveModal.open && resolveModal.trx && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
          onClick={() => {
            if (!resolveModal.loading) {
              setResolveModal({
                open: false,
                action: null,
                trx: null,
                loading: false,
              });
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-xl"
          >
            <div className="p-6">
              <div
                className={`mb-4 flex h-11 w-11 items-center justify-center rounded-xl ${
                  resolveModal.action === "delete"
                    ? "bg-[#ffdad6] text-[#93000a]"
                    : "bg-[#6ffbbe] text-[#002113]"
                }`}
              >
                <span className="material-symbols-outlined">
                  {resolveModal.action === "delete"
                    ? "delete_forever"
                    : "verified"}
                </span>
              </div>
              <h4 className="text-base font-bold text-[#0b1c30]">
                {resolveModal.action === "delete"
                  ? "Tandai Anomali & Hapus Baris?"
                  : "Konfirmasi Bukan Anomali"}
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-[#584237]">
                {resolveModal.action === "delete" ? (
                  <>
                    Transaksi{" "}
                    <span className="font-semibold text-[#0b1c30]">
                      {resolveModal.trx.invoice}
                    </span>{" "}
                    akan ditandai sebagai anomali dan barisnya dihapus dari
                    data. Tindakan ini tidak dapat dibatalkan.
                  </>
                ) : (
                  <>
                    Transaksi{" "}
                    <span className="font-semibold text-[#0b1c30]">
                      {resolveModal.trx.invoice}
                    </span>{" "}
                    akan ditandai sebagai{" "}
                    <span className="font-semibold text-[#0b1c30]">
                      bukan anomali
                    </span>{" "}
                    dan tidak lagi muncul di daftar perbaikan.
                  </>
                )}
              </p>
            </div>
            <div className="flex justify-end gap-2 rounded-b-2xl bg-[#eff4ff] px-6 py-4">
              <button
                type="button"
                disabled={resolveModal.loading}
                onClick={() =>
                  setResolveModal({
                    open: false,
                    action: null,
                    trx: null,
                    loading: false,
                  })
                }
                className="rounded-lg bg-white px-4 py-2 text-xs font-semibold text-[#584237] border border-[#d5e3f7] hover:bg-[#f8fbff] disabled:opacity-60"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={resolveModal.loading}
                onClick={handleResolveAnomaly}
                className={`rounded-lg px-4 py-2 text-xs font-semibold text-white shadow-sm disabled:opacity-60 ${
                  resolveModal.action === "delete"
                    ? "bg-[#ba1a1a] hover:bg-[#93000a]"
                    : "bg-[#006c49] hover:bg-[#005236]"
                }`}
              >
                {resolveModal.loading
                  ? "Memproses..."
                  : resolveModal.action === "delete"
                    ? "Ya, Tandai & Hapus"
                    : "Ya, Bukan Anomali"}
              </button>
            </div>
          </div>
        </div>
      )}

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
                    Panduan Singkat Unggah Transaksi
                  </h3>
                  <p className="text-xs text-[#584237]">
                    3 langkah mengunggah data transaksi Sun Orange Caravan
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
              {GUIDE_STEPS.map((step, i) => (
                <div
                  key={step.title}
                  className="flex items-start gap-3 p-3 rounded-xl bg-[#eff4ff]"
                >
                  <div
                    className={`w-7 h-7 rounded-full text-white flex items-center justify-center font-bold text-xs shrink-0 ${step.color}`}
                  >
                    {i + 1}
                  </div>
                  <div>
                    <span className="font-bold text-sm text-[#0b1c30] block">
                      {step.title}
                    </span>
                    <p className="text-xs text-[#584237] mt-0.5">{step.desc}</p>
                  </div>
                </div>
              ))}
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

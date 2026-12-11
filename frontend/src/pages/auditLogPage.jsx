import { useState, useEffect, useCallback } from "react";
import Sidebar from "../components/Sidebar";
import TopNavbar from "../components/TopNavbar";
import api from "../services/api";

const ACTION_BADGES = {
  LOGIN_SUCCESS: {
    label: "Login Berhasil",
    style: "bg-[#6ffbbe] text-[#002113]",
  },
  LOGIN_FAILED: {
    label: "Login Gagal",
    style: "bg-[#ffdad6] text-[#93000a]",
  },
  UPLOAD_POS: {
    label: "Unggah POS",
    style: "bg-[#c9e6ff] text-[#001e2f]",
  },
  UPDATE_TRANSACTION: {
    label: "Ubah Transaksi",
    style: "bg-amber-100 text-amber-900",
  },
  DELETE_UPLOAD: {
    label: "Hapus Berkas",
    style: "bg-[#ffdad6] text-[#93000a]",
  },
  UPDATE_USER: {
    label: "Ubah Akun",
    style: "bg-purple-100 text-purple-900",
  },
  EXPORT_REPORT: {
    label: "Ekspor Laporan",
    style: "bg-slate-100 text-[#0b1c30]",
  },
};

function formatTimestampWIB(iso) {
  if (!iso) return { date: "-", time: "-" };
  const dt = new Date(iso);
  const date = new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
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

export default function AuditLogPage() {
  const [logs, setLogs] = useState([]);
  const [todayStats, setTodayStats] = useState({
    totalEvents: 0,
    loginSuccessCount: 0,
    loginFailedCount: 0,
    dataMutationCount: 0,
  });
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 15,
    total: 0,
    totalPages: 1,
  });

  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [entityFilter, setEntityFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [selectedLog, setSelectedLog] = useState(null);
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  const fetchLogs = useCallback(
    async (targetPage = 1) => {
      setIsLoading(true);
      try {
        const res = await api.get("/audit-logs", {
          params: {
            page: targetPage,
            limit: pagination.limit,
            search,
            action: actionFilter,
            entityType: entityFilter,
            startDate,
            endDate,
          },
        });
        const data = res.data?.data || {};
        setLogs(data.logs || []);
        if (data.todayStats) setTodayStats(data.todayStats);
        if (data.pagination) setPagination(data.pagination);
      } catch (err) {
        console.error("Gagal memuat audit log:", err);
      } finally {
        setIsLoading(false);
      }
    },
    [pagination.limit, search, actionFilter, entityFilter, startDate, endDate]
  );

  useEffect(() => {
    fetchLogs(1);
  }, [fetchLogs]);

  return (
    <div className="bg-[#f8f9ff] text-[#0b1c30] min-h-screen flex">
      <TopNavbar title="Log Aktivitas & Audit" />
      <Sidebar onOpenGuide={() => setIsGuideOpen(true)} />

      <div className="flex-1 pl-60 pt-14 flex flex-col min-h-screen min-w-0">
        <main className="p-6 max-w-[1600px] w-full mx-auto space-y-5">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold text-[#0b1c30] tracking-tight">
                Log Aktivitas &amp; Audit Sistem
              </h1>
              <p className="text-xs text-[#584237] mt-0.5">
                Rekam jejak autentikasi pengguna, perubahan data transaksi, dan
                integritas sistem (Non-Repudiation)
              </p>
            </div>

            <button
              type="button"
              onClick={() => fetchLogs(pagination.page)}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-[#eff4ff] border border-slate-200 text-xs font-bold text-[#0b1c30] shadow-xs"
            >
              <span className="material-symbols-outlined text-[17px] text-[#f97316]">
                refresh
              </span>
              Muat Ulang Log
            </button>
          </div>

          {/* 4 Kartu Ringkasan Keamanan Hari Ini */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
              <span className="text-[11px] font-bold uppercase text-[#584237]">
                Aktivitas Hari Ini
              </span>
              <p className="font-mono-num text-2xl font-extrabold text-[#0b1c30] mt-2">
                {todayStats.totalEvents}
              </p>
              <p className="text-[11px] text-[#584237] mt-1">
                Total event terekam sistem
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
              <span className="text-[11px] font-bold uppercase text-[#584237]">
                Login Berhasil
              </span>
              <p className="font-mono-num text-2xl font-extrabold text-[#006c49] mt-2">
                {todayStats.loginSuccessCount}
              </p>
              <p className="text-[11px] text-[#584237] mt-1">
                Sesi terautentikasi hari ini
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
              <span className="text-[11px] font-bold uppercase text-[#584237]">
                Percobaan Login Gagal
              </span>
              <p className="font-mono-num text-2xl font-extrabold text-[#ba1a1a] mt-2">
                {todayStats.loginFailedCount}
              </p>
              <p className="text-[11px] text-[#584237] mt-1">
                Indikator anomali akses akun
              </p>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm">
              <span className="text-[11px] font-bold uppercase text-[#584237]">
                Perubahan / Hapus Data
              </span>
              <p className="font-mono-num text-2xl font-extrabold text-[#9d4300] mt-2">
                {todayStats.dataMutationCount}
              </p>
              <p className="text-[11px] text-[#584237] mt-1">
                Mutasi record diaudit hari ini
              </p>
            </div>
          </section>

          {/* Filter Bar */}
          <section className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-slate-400">
                search
              </span>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama pelaku, no struk, deskripsi, IP..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-[#f8f9ff] text-xs focus:outline-none focus:border-[#f97316]"
              />
            </div>

            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#0b1c30]"
            >
              <option value="">Semua Jenis Aksi</option>
              <option value="LOGIN_SUCCESS">Login Berhasil</option>
              <option value="LOGIN_FAILED">Login Gagal</option>
              <option value="UPLOAD_POS">Unggah Data POS</option>
              <option value="UPDATE_TRANSACTION">Perubahan Transaksi</option>
              <option value="DELETE_UPLOAD">Hapus Berkas</option>
              <option value="UPDATE_USER">Perubahan Akun</option>
              <option value="EXPORT_REPORT">Ekspor Laporan</option>
            </select>

            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#0b1c30]"
            >
              <option value="">Semua Modul</option>
              <option value="AUTH">Autentikasi</option>
              <option value="TRANSACTION">Transaksi</option>
              <option value="UPLOAD">Unggahan File</option>
              <option value="USER">Manajemen User</option>
              <option value="REPORT">Laporan</option>
            </select>

            <div className="flex items-center gap-1.5 bg-[#eff4ff] px-3 py-1.5 rounded-xl text-xs">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-transparent font-mono-num font-semibold text-[#0b1c30] focus:outline-none"
              />
              <span>–</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-transparent font-mono-num font-semibold text-[#0b1c30] focus:outline-none"
              />
            </div>
          </section>

          {/* Tabel Log Audit */}
          <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#eff4ff] text-[#584237] text-[11px] font-bold uppercase tracking-wider">
                    <th className="py-3 px-4">Waktu</th>
                    <th className="py-3 px-4">Pelaku</th>
                    <th className="py-3 px-4">Aksi</th>
                    <th className="py-3 px-4">Objek Audit</th>
                    <th className="py-3 px-4">Keterangan Aktivitas</th>
                    <th className="py-3 px-4">IP Address</th>
                    <th className="py-3 px-4 text-center">Perubahan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#eff4ff] text-xs">
                  {isLoading ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-12 text-center text-[#584237]"
                      >
                        Memuat rekaman audit log...
                      </td>
                    </tr>
                  ) : logs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-12 text-center text-[#584237]"
                      >
                        Belum ada catatan log aktivitas yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => {
                      const ts = formatTimestampWIB(log.createdAt);
                      const badge = ACTION_BADGES[log.action] || {
                        label: log.action,
                        style: "bg-slate-100 text-slate-700",
                        icon: "history",
                      };
                      const hasDiff = Boolean(log.oldData || log.newData);

                      return (
                        <tr
                          key={log.id}
                          className="hover:bg-[#ffdbca]/15 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-mono-num whitespace-nowrap">
                            <span className="block font-bold text-[#0b1c30]">
                              {ts.date}
                            </span>
                            <span className="block text-[11px] text-[#584237]">
                              {ts.time}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="font-bold text-[#0b1c30] block">
                              {log.actorName}
                            </span>
                            {/* <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-[#eff4ff] text-[#584237]">
                              {log.actorRole}
                            </span> */}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${badge.style}`}
                            >
                              <span className="material-symbols-outlined text-[14px]">
                                {badge.icon}
                              </span>
                              {badge.label}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 font-mono-num whitespace-nowrap">
                            <span className="text-[10px] font-bold uppercase text-[#584237] block">
                              {log.entityType}
                            </span>
                            <span className="font-semibold text-[#0b1c30]">
                              {log.entityId || "-"}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-[#0b1c30] max-w-md">
                            {log.description}
                          </td>

                          <td className="py-3.5 px-4 font-mono-num text-[#584237] whitespace-nowrap">
                            {log.ipAddress || "-"}
                          </td>

                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {hasDiff ? (
                              <button
                                type="button"
                                onClick={() => setSelectedLog(log)}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#eff4ff] hover:bg-[#dbe8ff] text-[#0b1c30] font-bold text-[11px]"
                              >
                                <span className="material-symbols-outlined text-[14px] text-[#f97316]">
                                  difference
                                </span>
                                Lihat Diff
                              </button>
                            ) : (
                              <span className="text-[#584237]">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-4 py-4 bg-[#f8f9ff] border-t border-[#eff4ff]">
              <p className="text-xs text-[#584237]">
                Menampilkan {logs.length} dari {pagination.total} catatan log
              </p>
              <div className="flex items-center gap-3">
                <span className="font-mono-num text-[11px] text-[#584237]">
                  Halaman {pagination.page} dari {pagination.totalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pagination.page <= 1}
                    onClick={() => fetchLogs(Math.max(1, pagination.page - 1))}
                    className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-[#0b1c30] hover:bg-[#eff4ff] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      chevron_left
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={pagination.page >= pagination.totalPages}
                    onClick={() =>
                      fetchLogs(Math.min(pagination.totalPages, pagination.page + 1))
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

      {/* Modal Detail Audit Diff (Before vs After) */}
      {selectedLog && (
        <div
          onClick={() => setSelectedLog(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#213145]/60 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-2xl rounded-2xl shadow-xl overflow-hidden"
          >
            <div className="p-5 border-b border-[#eff4ff] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0b1c30]">
                  Detail Jejak Perubahan Data (Audit Trail)
                </h3>
                <p className="text-xs text-[#584237]">
                  Diubah oleh <strong>{selectedLog.actorName}</strong> pada{" "}
                  {formatTimestampWIB(selectedLog.createdAt).date}{" "}
                  {formatTimestampWIB(selectedLog.createdAt).time}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="w-8 h-8 rounded-lg bg-[#eff4ff] flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="block font-bold text-[#93000a] mb-1.5 uppercase tracking-wider text-[11px]">
                  Data Sebelum (Old Value)
                </span>
                <pre className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 text-[#0b1c30] font-mono-num overflow-x-auto">
                  {selectedLog.oldData
                    ? JSON.stringify(selectedLog.oldData, null, 2)
                    : "// Tidak ada data sebelumnya"}
                </pre>
              </div>

              <div>
                <span className="block font-bold text-[#006c49] mb-1.5 uppercase tracking-wider text-[11px]">
                  Data Sesudah (New Value)
                </span>
                <pre className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-[#0b1c30] font-mono-num overflow-x-auto">
                  {selectedLog.newData
                    ? JSON.stringify(selectedLog.newData, null, 2)
                    : "// Tidak ada data baru"}
                </pre>
              </div>
            </div>

            <div className="px-5 pb-4 text-[11px] text-[#584237]">
              <strong>User-Agent / Perangkat:</strong> {selectedLog.userAgent}
            </div>

            <div className="p-4 bg-[#eff4ff] flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 rounded-lg bg-[#0b1c30] text-white font-semibold text-xs"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
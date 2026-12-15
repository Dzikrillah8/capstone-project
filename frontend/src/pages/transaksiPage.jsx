import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Sidebar from "../components/sidebar";
import TopNavbar from "../components/topNavbar";
import {
  getTransactionItems,
  getTransactionProducts,
  getTransactionItemDetail,
} from "../services/transaksiService";

const LIMIT = 10;
const INITIAL = {
  search: "",
  date: "",
  produk: "",
  metode: "",
  status: "",
  page: 1,
};
const rp = (n) => "Rp " + Number(n || 0).toLocaleString("id-ID");
const METODE = { tunai: "Tunai", qris: "QRIS", transfer: "Transfer" };
const metodeLabel = (m) => METODE[String(m).toLowerCase()] || m;
const Icon = ({ name, className = "" }) => (
  <span className={`material-symbols-outlined ${className}`}>{name}</span>
);

function pageList(page, last) {
  if (last <= 5) return Array.from({ length: last }, (_, i) => i + 1);
  return [...new Set([1, 2, page - 1, page, page + 1, last])]
    .filter((p) => p >= 1 && p <= last)
    .sort((a, b) => a - b)
    .flatMap((p, i, a) => (i && p - a[i - 1] > 1 ? ["…", p] : [p]));
}

function StatusBadge({ flagged }) {
  return flagged ? (
    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full border bg-red-50 text-red-700 border-red-200 font-bold text-[11px] whitespace-nowrap">
      <Icon name="warning" className="text-[14px]" />
      Perlu diperiksa
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200 font-bold text-[11px]">
      <Icon name="check_circle" className="text-[14px]" />
      OK
    </span>
  );
}

export default function TransaksiPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const onlyAnomaly = searchParams.get("onlyAnomaly") === "true";
  const [f, setF] = useState(
    onlyAnomaly ? { ...INITIAL, status: "perlu_diperiksa" } : INITIAL,
  );
  const [data, setData] = useState({
    items: [],
    meta: { totalRows: 0, totalAnomali: 0, totalPages: 1 },
  });
  const [produkList, setProdukList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState("");

  const set = (k, v) =>
    setF((p) => ({ ...p, [k]: v, page: k === "page" ? v : 1 }));

  useEffect(() => {
    getTransactionProducts()
      .then(setProdukList)
      .catch(() => {});
  }, []);

  useEffect(() => {
    let off = false;
    setLoading(true);
    const t = setTimeout(
      () => {
        getTransactionItems({ ...f, limit: LIMIT })
          .then((d) => {
            if (!off) {
              setData(d);
              setError("");
            }
          })
          .catch(
            (e) =>
              !off &&
              setError(
                e.response?.data?.message ||
                  "Data transaksi gagal dimuat. Periksa koneksi lalu coba lagi.",
              ),
          )
          .finally(() => !off && setLoading(false));
      },
      f.search ? 300 : 0,
    );
    return () => {
      off = true;
      clearTimeout(t);
    };
  }, [f, reload]);

  useEffect(() => {
    if (!selectedId) return;
    let off = false;
    getTransactionItemDetail(selectedId)
      .then((d) => {
        if (!off) {
          setDetail(d);
          setDetailError("");
        }
      })
      .catch(() => !off && setDetailError("Detail transaksi gagal dimuat."));
    return () => {
      off = true;
    };
  }, [selectedId]);

  const open = (id) => {
    setDetail(null);
    setDetailError("");
    setSelectedId(id);
  };
  const close = () => {
    setSelectedId(null);
    setDetail(null);
  };

  const { items, meta } = data;
  const from = meta.totalRows ? (f.page - 1) * LIMIT + 1 : 0;
  const to = Math.min(f.page * LIMIT, meta.totalRows);
  const field =
    "bg-[#eff4ff] rounded-lg px-3 py-2.5 text-xs font-medium text-[#0b1c30] outline-none focus:ring-2 focus:ring-[#f97316]/40";
  const mismatch = detail && detail.hargaXQty !== detail.total;

  return (
    <div className="bg-[#f8f9ff] text-[#0b1c30] min-h-screen flex">
      <TopNavbar title="Data Transaksi" />
      <Sidebar onOpenGuide={() => {}} />
      <div className="flex-1 pl-0 lg:pl-60 pt-14 min-w-0">
        <main className="p-6 max-w-[1600px] mx-auto space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight">
                Data Transaksi
              </h1>
              <p className="text-xs text-[#584237] mt-0.5">
                Semua baris transaksi yang sudah diunggah, lengkap dengan hasil
                pemeriksaan.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/unggah")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#f97316] text-white text-xs font-bold hover:opacity-95"
            >
              <Icon name="cloud_upload" className="text-[18px]" />
              Unggah transaksi
            </button>
          </div>

          <section className="rounded-2xl bg-white border border-slate-100 p-4 shadow-sm flex flex-wrap items-center gap-3">
            <label className="flex-1 min-w-[220px] flex items-center gap-2 bg-[#eff4ff] rounded-lg px-3 py-2.5">
              <Icon name="search" className="text-[18px] text-[#584237]" />
              <input
                value={f.search}
                onChange={(e) => set("search", e.target.value)}
                placeholder="Cari invoice / produk…"
                className="bg-transparent outline-none text-xs w-full"
              />
            </label>
            <input
              type="date"
              value={f.date}
              onChange={(e) => set("date", e.target.value)}
              aria-label="Tanggal"
              className={field}
            />
            <select
              value={f.produk}
              onChange={(e) => set("produk", e.target.value)}
              aria-label="Produk"
              className={field}
            >
              <option value="">Semua produk</option>
              {produkList.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
            <select
              value={f.metode}
              onChange={(e) => set("metode", e.target.value)}
              aria-label="Metode bayar"
              className={field}
            >
              <option value="">Semua metode bayar</option>
              <option value="tunai">Tunai</option>
              <option value="qris">QRIS</option>
              <option value="transfer">Transfer</option>
            </select>
            <select
              value={f.status}
              onChange={(e) => set("status", e.target.value)}
              aria-label="Status"
              className={field}
            >
              <option value="">Semua status</option>
              <option value="ok">OK</option>
              <option value="perlu_diperiksa">
                Perlu diperiksa ({meta.totalAnomali})
              </option>
            </select>
            <button
              type="button"
              onClick={() => setF(INITIAL)}
              className="flex items-center gap-1 text-xs font-semibold text-[#584237] hover:text-[#9d4300]"
            >
              <Icon name="restart_alt" className="text-[16px]" />
              Reset filter
            </button>
          </section>

          <div className="flex gap-4 items-start">
            <section className="flex-1 min-w-0 rounded-2xl bg-white border border-slate-100 shadow-sm overflow-hidden">
              {error && (
                <div
                  role="alert"
                  className="m-4 p-3 rounded-lg bg-red-50 text-red-700 text-xs flex justify-between gap-3"
                >
                  {error}
                  <button
                    className="font-bold underline shrink-0"
                    onClick={() => setReload((n) => n + 1)}
                  >
                    Coba lagi
                  </button>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-xs min-w-[780px]">
                  <thead>
                    <tr className="text-left text-[#584237] bg-slate-50/70">
                      {[
                        "Tanggal",
                        "Invoice",
                        "Produk",
                        "Harga",
                        "Qty",
                        "Total",
                        "Metode",
                        "Status",
                      ].map((h) => (
                        <th
                          key={h}
                          className="px-3 py-2.5 font-bold whitespace-nowrap"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className={loading ? "opacity-50" : ""}>
                    {items.map((r) => (
                      <tr
                        key={r.id}
                        onClick={() => open(r.id)}
                        className={`cursor-pointer border-t border-slate-100 hover:bg-orange-50/40 ${r.perluDiperiksa ? "bg-red-50/50" : ""} ${selectedId === r.id ? "outline outline-2 -outline-offset-2 outline-[#f97316]/60" : ""}`}
                      >
                        <td className="px-3 py-3 font-mono-num whitespace-nowrap">
                          {r.tanggal}
                          <br />
                          <span className="text-[#584237]">{r.waktu}</span>
                        </td>
                        <td className="px-3 py-3 font-bold font-mono-num whitespace-nowrap">
                          {r.invoice}
                        </td>
                        <td className="px-3 py-3 font-semibold">{r.produk}</td>
                        <td className="px-3 py-3 font-mono-num">
                          {rp(r.harga)}
                        </td>
                        <td className="px-3 py-3 font-mono-num">{r.qty}</td>
                        <td className="px-3 py-3 font-mono-num font-bold">
                          {rp(r.total)}
                        </td>
                        <td className="px-3 py-3">{metodeLabel(r.metode)}</td>
                        <td className="px-3 py-3">
                          <StatusBadge flagged={r.perluDiperiksa} />
                        </td>
                      </tr>
                    ))}
                    {!loading && !items.length && !error && (
                      <tr>
                        <td
                          colSpan={8}
                          className="px-4 py-12 text-center text-[#584237]"
                        >
                          {meta.totalRows === 0 &&
                          !f.search &&
                          !f.date &&
                          !f.produk &&
                          !f.metode &&
                          !f.status
                            ? "Belum ada data transaksi. Unggah berkas transaksi untuk mulai."
                            : "Tidak ada baris yang cocok. Ubah atau reset filter."}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-100 text-[11px] text-[#584237]">
                <p>
                  Menampilkan{" "}
                  <b>
                    {from}–{to}
                  </b>{" "}
                  dari <b>{meta.totalRows.toLocaleString("id-ID")}</b> baris
                </p>
                <nav className="flex items-center gap-1" aria-label="Halaman">
                  <button
                    disabled={f.page <= 1}
                    onClick={() => set("page", f.page - 1)}
                    className="px-2 h-8 rounded-lg font-semibold disabled:opacity-30 hover:bg-orange-50"
                  >
                    ‹ Sebelumnya
                  </button>
                  {pageList(f.page, meta.totalPages).map((p, i) =>
                    p === "…" ? (
                      <span key={i} className="px-1">
                        …
                      </span>
                    ) : (
                      <button
                        key={p}
                        onClick={() => set("page", p)}
                        aria-current={p === f.page}
                        className={`w-8 h-8 rounded-lg font-bold font-mono-num ${p === f.page ? "bg-[#9d4300] text-white" : "hover:bg-orange-50"}`}
                      >
                        {p}
                      </button>
                    ),
                  )}
                  <button
                    disabled={f.page >= meta.totalPages}
                    onClick={() => set("page", f.page + 1)}
                    className="px-2 h-8 rounded-lg font-semibold disabled:opacity-30 hover:bg-orange-50"
                  >
                    Berikutnya ›
                  </button>
                </nav>
              </div>
            </section>

            {selectedId && (
              <aside className="fixed right-0 top-14 bottom-0 z-40 w-[320px] overflow-y-auto bg-white border-l border-slate-200 shadow-xl p-4 space-y-4 xl:sticky xl:top-20 xl:bottom-auto xl:z-0 xl:rounded-2xl xl:border xl:shadow-sm xl:max-h-[calc(100vh-6rem)]">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold">Detail transaksi</h2>
                  <button
                    onClick={close}
                    className="px-3 py-1 rounded-full border border-slate-300 text-xs font-semibold hover:bg-slate-50"
                  >
                    Tutup
                  </button>
                </div>
                {detailError && (
                  <p role="alert" className="text-xs text-red-700">
                    {detailError}
                  </p>
                )}
                {!detail && !detailError && (
                  <p className="text-xs text-[#584237]">Memuat detail…</p>
                )}
                {detail && (
                  <>
                    <dl className="text-xs divide-y divide-slate-100">
                      {[
                        ["Invoice", detail.invoice],
                        ["Tanggal & jam", `${detail.tanggal} ${detail.waktu}`],
                        ["Produk", detail.produk],
                        ["Harga", rp(detail.harga)],
                        ["Qty", detail.qty],
                        ["Total tercatat", rp(detail.total)],
                        ["Harga x qty", rp(detail.hargaXQty)],
                        ["Metode bayar", metodeLabel(detail.metode)],
                      ].map(([k, v]) => (
                        <div
                          key={k}
                          className="flex justify-between gap-3 py-2"
                        >
                          <dt className="text-[#584237]">{k}</dt>
                          <dd
                            className={`font-semibold font-mono-num text-right ${mismatch && (k === "Total tercatat" || k === "Harga x qty") ? "text-red-700" : ""}`}
                          >
                            {v}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <StatusBadge flagged={detail.perluDiperiksa} />
                    <div>
                      <p className="text-xs font-bold mb-1.5">
                        Alasan ditandai
                      </p>
                      <p
                        className={`rounded-lg p-3 text-xs leading-relaxed ${detail.perluDiperiksa ? "bg-red-50 text-red-800" : "bg-slate-50 text-[#584237]"}`}
                      >
                        {detail.perluDiperiksa
                          ? detail.alasan ||
                            "Baris ini ditandai untuk diperiksa."
                          : "Tidak ada masalah yang ditemukan pada baris ini."}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-bold mb-1.5">
                        Item lain di invoice ini
                      </p>
                      {detail.itemLain.length === 0 ? (
                        <p className="text-xs text-[#584237]">
                          Invoice ini hanya berisi satu item.
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {detail.itemLain.map((o) => (
                            <li
                              key={o.id}
                              className="flex justify-between gap-2 rounded-lg bg-slate-50 p-2.5 text-xs"
                            >
                              <span>
                                <b>{o.produk}</b>
                                <br />
                                <span className="text-[#584237] font-mono-num">
                                  {o.qty} × {rp(o.harga)}
                                </span>
                              </span>
                              <span className="font-bold font-mono-num">
                                {rp(o.total)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </>
                )}
              </aside>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

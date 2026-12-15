const REQUIRED_COLUMNS = [
  "invoice",
  "tanggal",
  "produk",
  "harga",
  "qty",
  "metode_bayar",
];

const HEADER_ALIASES = {
  no_struk: "invoice",
  nomor_struk: "invoice",
  no_nota: "invoice",
  nomor_nota: "invoice",
  struk: "invoice",
  menu: "produk",
  nama_produk: "produk",
  nama_menu: "produk",
  item: "produk",
  waktu: "jam",
  jam_transaksi: "jam",
  jumlah: "qty",
  kasir: "cashier",
  nama_kasir: "cashier",
  harga_satuan: "harga",
  total_bayar: "total",
  subtotal: "total",
  metode: "metode_bayar",
  metode_pembayaran: "metode_bayar",
};

const normalizeKey = (key) =>
  String(key ?? "")
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

const canonicalKey = (key) => {
  const normalized = normalizeKey(key);
  return HEADER_ALIASES[normalized] || normalized;
};

// Kembalikan daftar kolom wajib yang belum ada (mendukung nama kolom lama).
const missingColumns = (columns) => {
  const available = new Set(columns.map(canonicalKey));
  return REQUIRED_COLUMNS.filter((col) => !available.has(col));
};

const canonicalizeRow = (raw) => {
  const row = {};
  for (const [key, value] of Object.entries(raw)) {
    const canonical = canonicalKey(key);
    if (
      row[canonical] === undefined ||
      row[canonical] === "" ||
      row[canonical] == null
    ) {
      row[canonical] = value;
    }
  }
  // Gabungkan tanggal dan jam terpisah (format ekspor POS lama) bila perlu.
  if (
    row.tanggal != null &&
    row.jam != null &&
    !/\d{1,2}[:.]\d{2}/.test(String(row.tanggal))
  ) {
    row.tanggal = `${String(row.tanggal).trim()} ${String(row.jam).trim()}`;
  }
  return row;
};

const PAYMENT_ALIASES = {
  tunai: "Tunai",
  cash: "Tunai",
  qris: "QRIS",
  transfer: "Transfer",
  debit: "Transfer",
  "kartu debit": "Transfer",
};
// const PAYMENT_LABELS = { tunai: "TUNAI", qris: "QRIS", debit: "DEBIT" };

const pad = (n) => String(n).padStart(2, "0");

// const parseDate = (value) => {
//   if (value instanceof Date && !Number.isNaN(value.getTime())) {
//     return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
//   }
//   const text = String(value ?? "").trim();
//   let y;
//   let m;
//   let d;
//   let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
//   if (match) {
//     [, y, m, d] = match.map(Number);
//   } else if ((match = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/))) {
//     [, d, m, y] = match.map(Number);
//   } else {
//     return null;
//   }
//   const check = new Date(Date.UTC(y, m - 1, d));
//   if (
//     check.getUTCFullYear() !== y ||
//     check.getUTCMonth() !== m - 1 ||
//     check.getUTCDate() !== d
//   ) {
//     return null;
//   }
//   return `${y}-${pad(m)}-${pad(d)}`;
// };

// const parseTime = (value) => {
//   if (value instanceof Date && !Number.isNaN(value.getTime())) {
//     return `${pad(value.getUTCHours())}:${pad(value.getUTCMinutes())}:${pad(value.getUTCSeconds())}`;
//   }
//   if (typeof value === "number" && value >= 0 && value < 1) {
//     const total = Math.round(value * 86400); // pecahan hari ala Excel
//     return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
//   }
//   const match = String(value ?? "")
//     .trim()
//     .match(/^(\d{1,2})[:.](\d{2})(?::(\d{2}))?$/);
//   if (!match) return null;
//   const h = Number(match[1]);
//   const mi = Number(match[2]);
//   const s = Number(match[3] ?? 0);
//   if (h > 23 || mi > 59 || s > 59) return null;
//   return `${pad(h)}:${pad(mi)}:${pad(s)}`;
// };

const parseDateTime = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const date = `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
    const time = `${pad(value.getUTCHours())}:${pad(value.getUTCMinutes())}:${pad(value.getUTCSeconds())}`;
    return { date, time, datetime: `${date} ${time}` };
  }

  const text = String(value ?? "").trim();
  const match = text.match(
    /^(\d{2,4})[-/](\d{1,2})[-/](\d{2,4})(?:\s+(\d{1,2})[:.](\d{2})(?::(\d{2}))?)?$/,
  );
  if (!match) return null;

  let y;
  let m;
  let d;
  if (match[1].length === 4) {
    y = Number(match[1]);
    m = Number(match[2]);
    d = Number(match[3]);
  } else {
    d = Number(match[1]);
    m = Number(match[2]);
    y = Number(match[3]);
  }

  const h = Number(match[4] ?? 0);
  const mi = Number(match[5] ?? 0);
  const s = Number(match[6] ?? 0);

  if (h > 23 || mi > 59 || s > 59) return null;

  const check = new Date(Date.UTC(y, m - 1, d, h, mi, s));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }

  const date = `${y}-${pad(m)}-${pad(d)}`;
  const time = `${pad(h)}:${pad(mi)}:${pad(s)}`;
  return { date, time, datetime: `${date} ${time}` };
};

const parseDate = (value) => {
  const parsed = parseDateTime(value);
  return parsed ? parsed.date : null;
};

// Menerima 30000, "30000", "30.000", "Rp 30.000", "30000.00"
const parseRupiah = (value) => {
  if (typeof value === "number")
    return Number.isFinite(value) ? Math.round(value) : null;
  const text = String(value ?? "")
    .replace(/rp/i, "")
    .replace(/\s/g, "");
  if (/^-?\d{1,3}(\.\d{3})+$/.test(text))
    return Number(text.replace(/\./g, ""));
  if (/^-?\d+([.,]\d+)?$/.test(text))
    return Math.round(Number(text.replace(",", ".")));
  return null;
};

// const transactionKey = (t) => `${t.receiptNo}|${t.date}|${t.cashier}`;

const normalizeRows = (rawRows) => {
  const anomalies = [];
  const grouped = new Map();
  const seenLineItems = new Set();
  let duplicateCount = 0;

  rawRows.forEach((raw, index) => {
    const row = index + 1;
    const rec = canonicalizeRow(raw);
    const invoice = String(rec.invoice ?? "")
      .trim()
      .replace(/^#/, "")
      .slice(0, 50);
    const produk = String(rec.produk ?? "")
      .trim()
      .slice(0, 150);
    const dt = parseDateTime(rec.tanggal);
    const qtyNum = Number(rec.qty);
    const qty = Number.isFinite(qtyNum) ? Math.round(qtyNum) : NaN;
    const harga = parseRupiah(rec.harga);
    const rawTotal = parseRupiah(rec.total);
    const paymentMethod =
      PAYMENT_ALIASES[
        String(rec.metode_bayar ?? "")
          .trim()
          .toLowerCase()
      ];

    let reason = null;
    if (!invoice) reason = "Invoice kosong.";
    else if (!dt) reason = "Format tanggal tidak valid.";
    else if (!produk) reason = "Nama produk kosong.";
    else if (!Number.isInteger(qty) || qty <= 0)
      reason = "Qty harus bilangan bulat lebih dari 0.";
    else if (harga === null || harga < 0) reason = "Harga tidak valid.";
    else if (!paymentMethod)
      reason = `Metode bayar "${rec.metode_bayar ?? ""}" tidak dikenali.`;

    if (reason) {
      // Simpan juga data mentah baris agar modal "Perbaiki" dapat menampilkan
      // kolom yang sama dengan tabel transaksi anomali (tanggal, produk, dst).
      anomalies.push({
        row,
        invoice: invoice || null,
        reason,
        tanggal: String(rec.tanggal ?? "").trim() || null,
        produk: produk || String(rec.produk ?? "").trim() || null,
        qty: Number.isFinite(qtyNum) ? qtyNum : null,
        harga: harga === null ? null : harga,
        total:
          rawTotal !== null
            ? rawTotal
            : harga !== null && Number.isFinite(qtyNum)
              ? harga * qtyNum
              : null,
        metode_bayar: String(rec.metode_bayar ?? "").trim() || null,
      });
      return;
    }

    const expectedTotal = qty * harga;
    const lineTotal =
      rawTotal !== null && rawTotal >= 0 ? rawTotal : qty * harga;
    const isTotalMismatch =
      rawTotal !== null && Math.abs(rawTotal - qty * harga) > 0;
    
    // cek baris dobel (invoice, produk, harga, qty) dalam satu struk
    const itemSignature = `${invoice.toLowerCase()}|${dt.date}|${produk.toLowerCase()}|${harga}|${qty}`;
    const isExactDuplicate = seenLineItems.has(itemSignature);
    if (!isExactDuplicate) {
      seenLineItems.add(itemSignature);
    } else {
      duplicateCount += 1;
    }

      const key = `${invoice}|${dt.date}`;
    const cashier =
      String(rec.cashier ?? "")
        .trim()
        .slice(0, 100) || "Kasir";
    const shift =
      String(rec.shift ?? "")
        .trim()
        .slice(0, 100) || null;
    const status =
      String(rec.status ?? "sukses")
        .trim()
        .toLowerCase() === "void"
        ? "void"
        : "sukses";

    let trx = grouped.get(key);
    if (!trx) {
      trx = {
        invoice,
        tanggal: dt.datetime,
        date: dt.date,
        time: dt.time,
        cashier,
        shift,
        status,
        paymentMethod,
        totalAmount: 0,
        isAnomaly: false,
        anomalyReasons: [],
        anomalyType: null,
        items: [],
      };
      grouped.set(key, trx);
    } else if (trx.paymentMethod !== paymentMethod) {
      anomalies.push({
        row,
        invoice,
        reason: "Metode bayar berbeda dalam satu invoice.",
      });
      return;
    }

    if (dt.datetime < trx.tanggal) {
      trx.tanggal = dt.datetime;
      trx.date = dt.date;
      trx.time = dt.time;
    }

    if (isTotalMismatch) {
      const msg = `Total tidak cocok (${produk}: ${qty} × Rp${harga.toLocaleString("id-ID")} seharusnya Rp${expectedTotal.toLocaleString("id-ID")}, tercatat Rp${rawTotal.toLocaleString("id-ID")}).`;
      trx.isAnomaly = true;
      trx.anomalyReasons.push(msg);
    }

    if (isExactDuplicate) {
      const msg = `Duplikat persis dalam satu struk (${produk}, qty ${qty}, Rp${harga.toLocaleString("id-ID")}).`;
      trx.isAnomaly = true;
      trx.anomalyReasons.push(msg);
    }

    trx.anomalyType =
      trx.anomalyReasons.length > 0 ? trx.anomalyReasons.join(" | ") : null;

    trx.items.push({
      invoice,
      tanggal: dt.datetime,
      produk,
      harga,
      qty,
      total: lineTotal,
      metode_bayar: paymentMethod,
      is_duplicate: isExactDuplicate,
      is_total_mismatch: isTotalMismatch,
    });
    trx.totalAmount += lineTotal;
    if (status === "void") trx.status = "void";
  });

  return { transactions: [...grouped.values()], anomalies, duplicateCount };
};

const filterByDate = (transactions, date) => {
  const kept = transactions.filter((t) => t.date === date);
  return { kept, skipped: transactions.length - kept.length };
};

const summarize = (transactions) => {
  const totalValue = transactions.reduce((s, t) => s + t.totalAmount, 0);
  const times = transactions.map((t) => t.time).sort();

  const keys = ["Tunai", "QRIS", "Transfer"];
  const methods = keys.map((label) => {
    const key = label.toLowerCase();
    const list = transactions.filter((t) => t.paymentMethod === label);
    return {
      key,
      label: label.toUpperCase(),
      count: list.length,
      value: list.reduce((s, t) => s + t.totalAmount, 0),
    };
  });

  return {
    total: transactions.length,
    totalValue,
    timeRange: times.length
      ? `${times[0].slice(0, 5)} - ${times[times.length - 1].slice(0, 5)}`
      : "-",
    methods,
    voids: transactions
      .filter((t) => t.status === "void")
      .map((t) => t.invoice),
  };
};

module.exports = {
  REQUIRED_COLUMNS,
  missingColumns,
  parseDate,
  parseDateTime,
  normalizeRows,
  filterByDate,
  summarize,
};

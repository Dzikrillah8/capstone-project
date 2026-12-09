const REQUIRED_COLUMNS = [
  "no_struk",
  "tanggal",
  "jam",
  "kasir",
  "shift",
  "menu",
  "qty",
  "harga",
  "metode_bayar",
];

const PAYMENT_ALIASES = {
  tunai: "tunai",
  cash: "tunai",
  qris: "qris",
  debit: "debit",
  "kartu debit": "debit",
};
const PAYMENT_LABELS = { tunai: "TUNAI", qris: "QRIS", debit: "DEBIT" };

const SHIFT_LABELS = {
  pagi: "Shift Pagi (07–14)",
  siang: "Shift Siang (14–22)",
};

const pad = (n) => String(n).padStart(2, "0");

const parseDate = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
  }
  const text = String(value ?? "").trim();
  let y;
  let m;
  let d;
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) {
    [, y, m, d] = match.map(Number);
  } else if ((match = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/))) {
    [, d, m, y] = match.map(Number);
  } else {
    return null;
  }
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return `${y}-${pad(m)}-${pad(d)}`;
};

const parseTime = (value) => {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${pad(value.getUTCHours())}:${pad(value.getUTCMinutes())}:${pad(value.getUTCSeconds())}`;
  }
  if (typeof value === "number" && value >= 0 && value < 1) {
    const total = Math.round(value * 86400); // pecahan hari ala Excel
    return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
  }
  const match = String(value ?? "")
    .trim()
    .match(/^(\d{1,2})[:.](\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const h = Number(match[1]);
  const mi = Number(match[2]);
  const s = Number(match[3] ?? 0);
  if (h > 23 || mi > 59 || s > 59) return null;
  return `${pad(h)}:${pad(mi)}:${pad(s)}`;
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

const formatShift = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase().replace(/^shift\s+/, "");
  return SHIFT_LABELS[key] || raw.slice(0, 100);
};

const transactionKey = (t) => `${t.receiptNo}|${t.date}|${t.cashier}`;

const normalizeRows = (rawRows) => {
  const anomalies = [];
  const grouped = new Map();

  rawRows.forEach((raw, index) => {
    const row = index + 1; // nomor baris data (tidak termasuk header)
    const receiptNo = String(raw.no_struk ?? "")
      .trim()
      .replace(/^#/, "")
      .slice(0, 50);
    const menu = String(raw.menu ?? "")
      .trim()
      .slice(0, 150);
    const cashier =
      String(raw.kasir ?? "")
        .trim()
        .slice(0, 100) || "Tidak diketahui";
    const date = parseDate(raw.tanggal);
    const time = parseTime(raw.jam);
    const qty = Number(raw.qty);
    const price = parseRupiah(raw.harga);
    const method =
      PAYMENT_ALIASES[
        String(raw.metode_bayar ?? "")
          .trim()
          .toLowerCase()
      ];
    const status = /void|batal/i.test(String(raw.status ?? ""))
      ? "void"
      : "sukses";

    let reason = null;
    if (!receiptNo) reason = "Nomor struk kosong.";
    else if (!date) reason = "Format tanggal tidak valid.";
    else if (!time) reason = "Format jam tidak valid.";
    else if (!menu) reason = "Nama menu kosong.";
    else if (!Number.isInteger(qty) || qty <= 0)
      reason = "Qty harus bilangan bulat lebih dari 0.";
    else if (price === null || price < 0) reason = "Harga tidak valid.";
    else if (!method)
      reason = `Metode bayar "${raw.metode_bayar ?? ""}" tidak dikenali.`;

    if (reason) {
      anomalies.push({ row, receiptNo: receiptNo || null, reason });
      return;
    }

    const key = `${receiptNo}|${date}|${cashier}`;
    let trx = grouped.get(key);
    if (!trx) {
      trx = {
        receiptNo,
        date,
        time,
        cashier,
        shift: formatShift(raw.shift),
        paymentMethod: method,
        status,
        totalAmount: 0,
        items: [],
      };
      grouped.set(key, trx);
    } else if (trx.paymentMethod !== method) {
      anomalies.push({
        row,
        receiptNo,
        reason: "Metode bayar berbeda dalam satu struk.",
      });
      return;
    }

    if (time < trx.time) trx.time = time;
    if (status === "void") trx.status = "void";
    trx.items.push({ menu, qty, price });
    trx.totalAmount += qty * price;
  });

  return { transactions: [...grouped.values()], anomalies };
};

const filterByDate = (transactions, date) => {
  const kept = transactions.filter((t) => t.date === date);
  return { kept, skipped: transactions.length - kept.length };
};

const summarize = (transactions) => {
  const isSale = (t) => t.status !== "void";
  const sumValue = (list) =>
    list.filter(isSale).reduce((s, t) => s + t.totalAmount, 0);
  const unique = (list) => [...new Set(list)];

  const times = transactions.map((t) => t.time).sort();
  const cashiers = unique(transactions.map((t) => t.cashier));
  const shifts = unique(transactions.map((t) => t.shift).filter(Boolean));

  return {
    total: transactions.length,
    totalValue: sumValue(transactions),
    timeRange: times.length
      ? `${times[0].slice(0, 5)} - ${times[times.length - 1].slice(0, 5)}`
      : "-",
    cashier: cashiers.join(", ") || "-",
    shift: shifts.join(", ") || "-",
    methods: Object.keys(PAYMENT_LABELS).map((key) => {
      const list = transactions.filter((t) => t.paymentMethod === key);
      return {
        key,
        label: PAYMENT_LABELS[key],
        count: list.length,
        value: sumValue(list),
      };
    }),
    voids: transactions
      .filter((t) => t.status === "void")
      .map((t) => `#${t.receiptNo}`),
  };
};

module.exports = {
  REQUIRED_COLUMNS,
  parseDate,
  transactionKey,
  normalizeRows,
  filterByDate,
  summarize,
};

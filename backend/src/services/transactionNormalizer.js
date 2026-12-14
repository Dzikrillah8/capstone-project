const REQUIRED_COLUMNS = [
  "invoice",
  "tanggal",
  "produk",
  "harga",
  "qty",
  "total",
  "metode_bayar",
];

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
    /^(\d{2,4})[-/](\d{1,2})[-/](\d{2,4})(?:\s+(\d{1,2})[:.](\d{2})(?::(\d{2}))?)?$/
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

  rawRows.forEach((raw, index) => {
    const row = index + 1;
    const invoice = String(raw.invoice ?? "")
      .trim()
      .replace(/^#/, "")
      .slice(0, 50);
    const produk = String(raw.produk ?? "")
      .trim()
      .slice(0, 150);
    const dt = parseDateTime(raw.tanggal);
    const qtyNum = Number(raw.qty);
    const qty = Number.isFinite(qtyNum) ? Math.round(qtyNum) : NaN;
    const harga = parseRupiah(raw.harga);
    const rawTotal = parseRupiah(raw.total);
    const paymentMethod =
      PAYMENT_ALIASES[
        String(raw.metode_bayar ?? "")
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
      reason = `Metode bayar "${raw.metode_bayar ?? ""}" tidak dikenali.`;

    if (reason) {
      anomalies.push({ row, invoice: invoice || null, reason });
      return;
    }

    const lineTotal = rawTotal !== null && rawTotal >= 0 ? rawTotal : qty * harga;
    const key = `${invoice}|${dt.date}`;

    let trx = grouped.get(key);
    if (!trx) {
      trx = {
        invoice,
        tanggal: dt.datetime,
        date: dt.date,
        time: dt.time,
        paymentMethod,
        totalAmount: 0,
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

    trx.items.push({
      invoice,
      tanggal: dt.datetime,
      produk,
      harga,
      qty,
      total: lineTotal,
      metode_bayar: paymentMethod,
    });
    trx.totalAmount += lineTotal;
  });

  return { transactions: [...grouped.values()], anomalies };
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
    voids: [],
  };
};

module.exports = {
  REQUIRED_COLUMNS,
  parseDate,
  parseDateTime,
  normalizeRows,
  filterByDate,
  summarize,
};

const { parse } = require("csv-parse/sync");
const ExcelJS = require("exceljs");
const Database = require("better-sqlite3");
const { missingColumns } = require("./transactionNormalizer");

const normalizeHeader = (value) =>
  String(value ?? "")
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

const unwrapCell = (value) => {
  if (value && typeof value === "object" && !(value instanceof Date)) {
    if ("result" in value) return value.result; // sel berisi rumus
    if ("richText" in value) return value.richText.map((r) => r.text).join("");
    if ("text" in value) return value.text;
  }
  return value;
};

const parseCsv = (buffer) =>
  parse(buffer, {
    bom: true,
    columns: (header) => header.map(normalizeHeader),
    delimiter: [",", ";"], // Excel Indonesia sering menyimpan CSV dengan ';'
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  });

const parseXlsx = async (buffer) => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  let headers = [];
  const rows = [];
  sheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    const values = row.values.slice(1).map(unwrapCell); // row.values berindeks 1
    if (rowNumber === 1) {
      headers = values.map(normalizeHeader);
      return;
    }
    const record = {};
    headers.forEach((header, i) => {
      if (header) record[header] = values[i] ?? "";
    });
    rows.push(record);
  });
  return rows;
};

const parseSqlite = (buffer) => {
  const db = new Database(buffer); // buka dari memori, tidak ditulis ke disk
  try {
    const tables = db
      .prepare(
        `SELECT name FROM sqlite_master
         WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`,
      )
      .all()
      .map((row) => row.name);

    // Cari tabel yang kolomnya paling cocok dengan skema transaksi KasirQ.
    // Ekspor POS bisa memakai nama tabel/kolom berbeda (transaksi, penjualan, ...).
    const quote = (name) => `"${String(name).replace(/"/g, '""')}"`;
    let best = null;
    for (const table of tables) {
      const columns = db
        .prepare(`PRAGMA table_info(${quote(table)})`)
        .all()
        .map((col) => col.name);
      const missing = missingColumns(columns).length;
      if (!best || missing < best.missing) {
        best = { table, missing };
      }
    }

    if (!best || best.missing > 0) {
      throw new Error(
        "Tabel transaksi dengan kolom wajib tidak ditemukan di dalam berkas .db.",
      );
    }

    return db
      .prepare(`SELECT * FROM ${quote(best.table)}`)
      .all()
      .map((row) => {
        // Samakan nama kolom (lowercase, spasi -> underscore) agar alias
        // header di transactionNormalizer ikut bekerja untuk berkas .db.
        const normalized = {};
        for (const [key, value] of Object.entries(row)) {
          normalized[normalizeHeader(key)] = value;
        }
        return normalized;
      });
  } finally {
    db.close();
  }
};

const parseFile = async (buffer, ext) => {
  if (ext === "csv") return parseCsv(buffer);
  if (ext === "xlsx") return parseXlsx(buffer);
  if (ext === "db") return parseSqlite(buffer);
  throw new Error(`Ekstensi tidak didukung: ${ext}`);
};

module.exports = { parseFile };

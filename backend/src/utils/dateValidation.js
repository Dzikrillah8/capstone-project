// Validasi tanggal "YYYY-MM-DD" yang benar-benar ada di kalender.
// Regex saja tidak cukup: "2024-13-99" lolos pola tetapi bukan tanggal valid.
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isValidDateString(value) {
  if (value === undefined || value === null || value === "") return true;
  const text = String(value);
  if (!DATE_PATTERN.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text
  );
}

module.exports = { DATE_PATTERN, isValidDateString };

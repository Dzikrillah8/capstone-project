const path = require("path");
const multer = require("multer");

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB, sama dengan frontend
const ALLOWED_EXT = ["db", "xlsx", "csv"];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).slice(1).toLowerCase();
    if (!ALLOWED_EXT.includes(ext)) {
      const err = new Error("Format tidak didukung.");
      err.code = "UNSUPPORTED_FILE_TYPE";
      return cb(err);
    }
    return cb(null, true);
  },
}).single("file");

const handleUpload = (req, res, next) => {
  upload(req, res, (err) => {
    if (!err) return next();

    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({
        status: "fail",
        errorCode: "FILE_TOO_LARGE",
        message: "Ukuran berkas melebihi batas maksimal 10 MB.",
      });
    }
    if (
      err.code === "UNSUPPORTED_FILE_TYPE" ||
      err.code === "LIMIT_UNEXPECTED_FILE"
    ) {
      return res.status(400).json({
        status: "fail",
        errorCode: "UNSUPPORTED_FILE_TYPE",
        message: "Format tidak didukung. Gunakan berkas .db, .xlsx, atau .csv.",
      });
    }
    return next(err);
  });
};

module.exports = { handleUpload };

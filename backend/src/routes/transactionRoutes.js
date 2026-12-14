const express = require("express");
const { verifyToken, authorizeRole } = require("../middlewares/authMiddleware");
const { handleUpload } = require("../middlewares/uploadMiddleware");
const {
  validateTransactionFile,
  uploadTransactions,
  getUploadHistory,
  getUploadTransactions,
  listTransactionItems,
  getTransactionItemDetail,
  listTransactionProducts,
  updateTransactionAnomaly,
  deleteTransactionRow,
} = require("../controllers/transactionController");

const router = express.Router();

router.use(verifyToken, authorizeRole("owner", "staf"));

router.get("/", listTransactionItems);
router.get("/products", listTransactionProducts);
router.get("/items/:itemId", getTransactionItemDetail);

router.post("/validate", handleUpload, validateTransactionFile);
router.post("/upload", handleUpload, uploadTransactions);
router.get("/uploads", getUploadHistory);
router.get("/uploads/:uploadId/transactions", getUploadTransactions);

// Aksi rekonsiliasi anomali dari modal "Perbaiki" di halaman Unggah.
router.patch("/:transactionId/anomaly", updateTransactionAnomaly);
router.delete("/:transactionId", deleteTransactionRow);

module.exports = router;

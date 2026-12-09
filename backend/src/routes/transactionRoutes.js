const express = require("express");
const { verifyToken, authorizeRole } = require("../middlewares/authMiddleware");
const { handleUpload } = require("../middlewares/uploadMiddleware");
const {
  validateTransactionFile,
  uploadTransactions,
  getUploadHistory,
} = require("../controllers/transactionController");

const router = express.Router();

router.use(verifyToken, authorizeRole("owner", "staf"));

router.post("/validate", handleUpload, validateTransactionFile);
router.post("/upload", handleUpload, uploadTransactions);
router.get("/uploads", getUploadHistory);

module.exports = router;

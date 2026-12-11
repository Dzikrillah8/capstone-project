const express = require("express");
const router = express.Router();
const { verifyToken } = require("../middlewares/authMiddleware");
const {
  getRecap,
  exportRecapPdf,
  exportRecapExcel,
  exportRecapCsv,
} = require("../controllers/recapController");

router.get("/", verifyToken, getRecap);
router.get("/export/pdf", verifyToken, exportRecapPdf);
router.get("/export/excel", verifyToken, exportRecapExcel);
router.get("/export/csv", verifyToken, exportRecapCsv);

module.exports = router;
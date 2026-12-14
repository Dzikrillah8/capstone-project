const express = require("express");
const { verifyToken, authorizeRole } = require("../middlewares/authMiddleware");
const {
    getDashboardSummary,
    generateDashboardSummary,
} = require("../controllers/dashboardController");

const router = express.Router();

router.use(verifyToken, authorizeRole("owner", "staf"));

router.get("/summary", getDashboardSummary);
router.post("/summary/generate", generateDashboardSummary);

module.exports = router;
const express = require("express");
const router = express.Router();
const { verifyToken, requireOwner, authorizeRole } = require("../middlewares/authMiddleware");
const { getAuditLogs } = require("../controllers/auditLogController");

router.get("/", verifyToken, authorizeRole("owner"), getAuditLogs);

module.exports = router;
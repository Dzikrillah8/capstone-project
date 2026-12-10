const express = require('express');
const router = express.Router();
const { createAiSummary, getLatestAiSummary } = require('../controllers/aiController');
const { verifyToken } = require('../middlewares/authMiddleware'); // sesuaikan nama middleware JWT kamu

router.get('/summary/latest', verifyToken, getLatestAiSummary);
router.post('/summary', verifyToken, createAiSummary);

module.exports = router;
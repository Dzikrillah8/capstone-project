const express = require("express");
const Joi = require("joi");
const { verifyToken, authorizeRole } = require("../middlewares/authMiddleware");
const { handleUpload } = require("../middlewares/uploadMiddleware");
const {
  validateTransactionFile,
  uploadTransactions,
  getUploadHistory,
  getUploadTransactions,
} = require("../controllers/transactionController");

const router = express.Router();

// helper validasi joi
const validateSchema = (schema, source = "body") => (req, res, next) => {
  const { error, value } = schema.validate(req[source], { abortEarly: false });
  if (error) {
    return res.status(400).json({
      status: "fail",
      message: error.details.map((d) => d.message).join(", "),
    });
  }
  req[source] = value;
  next();
};

const uploadBodySchema = Joi.object({
  mode: Joi.string().valid("single", "all").required(),
  date: Joi.when("mode", {
    is: "single",
    then: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required(),
    otherwise: Joi.string().optional().allow("", null),
  }),
});

const historyQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  search: Joi.string().allow("").optional(),
  date: Joi.string().optional(),
  status: Joi.string().valid("all", "success", "anomaly", "balanced").default("all"),
});

router.use(verifyToken, authorizeRole("owner", "staf"));

router.post("/validate", handleUpload, validateTransactionFile);
router.post("/upload", handleUpload, uploadTransactions);
router.get("/uploads", getUploadHistory);
router.get("/uploads/:uploadId/transactions", getUploadTransactions);

module.exports = router;

const express = require("express");
const cors = require("cors");
require("dotenv").config();

const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const transactionRoutes = require("./routes/transactionRoutes");
const aiRoutes = require('./routes/aiRoutes');
const dashboardRoutes = require("./routes/dashboardRoutes");
const recapRoutes = require("./routes/recapRoutes");
const auditLogRoutes = require("./routes/auditLogRoutes");

const app = express();
const PORT = process.env.PORT || 5000;
const HOST = process.env.HOST || "localhost";

app.use(cors());
app.use(express.json());
app.set("trust proxy", true);

app.get("/api/v1/health", (req, res) => {
  res.json({ status: "ok", message: "Backend Sun Orange Caravan aktif!" });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/transactions", transactionRoutes);
app.use('/api/v1/ai', aiRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);
app.use("/api/v1/recap", recapRoutes);
app.use("/api/v1/audit-logs", auditLogRoutes);

app.listen(PORT, HOST, () => {
  console.log(`Server berjalan di http://${HOST}:${PORT}`);
});

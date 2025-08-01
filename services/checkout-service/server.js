const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const pool = require("./database/db-config");
const errorHandler = require("../../shared/middlewares/errorHandler");
const {
  formatResponse,
} = require("../../shared/middlewares/responseFormatter");
const checkoutRoutes = require("./routes/checkoutRoutes");

dotenv.config({ path: require("path").resolve(__dirname, "./.env") });

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

// ✅ Improved Database Connection Check with Clearer Response
pool.getConnection((err, connection) => {
  if (err) {
    console.error("❌ Database connection failed:", err.message);
    process.exit(1);
  } else {
    console.log("✅ Database connected successfully");
    connection.release();
  }
});

// ✅ Routes
app.use("/api/checkout", checkoutRoutes);

// ✅ Health Check with Detailed Information
app.get("/api/health", (req, res) => {
  res.status(200).json(
    formatResponse("success", "Checkout Service is running!", {
      service: "CheckOut Service",
      status: "online",
      uptime: `${process.uptime().toFixed(2)} seconds`,
    })
  );
});

// ✅ Handle Unknown Routes with Improved Response
app.use((req, res, next) => {
  res.status(404).json(
    formatResponse("error", "Route not found", null, {
      path: req.originalUrl,
    })
  );
});

// ✅ Global Error Handler with Improved Error Structure
app.use((err, req, res, next) => {
  console.error("❌ Global Error:", err);

  // 🔹 Specific Error Types
  if (err.name === "ValidationError") {
    return res
      .status(400)
      .json(formatResponse("error", "Validation failed", err.details));
  }

  if (err.code === "ER_DUP_ENTRY") {
    return res.status(409).json(
      formatResponse("error", "Duplicate entry detected", {
        field: err.sqlMessage,
      })
    );
  }

  // 🔹 Token Expiry Error (JWT)
  if (err.name === "TokenExpiredError") {
    return res
      .status(401)
      .json(formatResponse("error", "Token has expired. Please log in again."));
  }

  // 🔹 Unauthorized Error
  if (err.name === "JsonWebTokenError") {
    return res
      .status(403)
      .json(formatResponse("error", "Invalid token or unauthorized request"));
  }

  // 🔹 Generic Error (Fallback)
  return res.status(500).json(formatResponse("error", "Internal server error"));
});

// ✅ Start Server
const PORT = process.env.PORT || 5005;
app.listen(PORT, () => console.log(`🚀 Cart Service running on port ${PORT}`));

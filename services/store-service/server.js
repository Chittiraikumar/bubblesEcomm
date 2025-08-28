const express = require("express");
const cors = require("cors");

// ✅ CRITICAL: Load environment variables FIRST before any imports
require("dotenv").config({
  path: require("path").resolve(__dirname, "../../.env"),
});

// ✅ Environment debugging
console.log("🔍 Environment Variables Check:");
console.log("STORE_DB_NAME:", process.env.STORE_DB_NAME);
console.log("AUTH_DB_NAME:", process.env.AUTH_DB_NAME);
console.log("DB_HOST:", process.env.DB_HOST);

// ✅ NOW import database configs (they will use correct env vars)
const storePool = require("../../shared/database/store-db-config");
const authPool = require("../../shared/database/auth-db-config");

const storeRoutes = require("./routes/storeRoutes");
const {
  formatResponse,
} = require("../../shared/middlewares/responseFormatter");
const errorHandler = require("../../shared/middlewares/errorHandler");

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

// ✅ Test both database connections at startup
const testBothConnections = async () => {
  try {
    // Test Auth Database
    const authConnection = await authPool.getConnection();
    authConnection.release();

    // Test Store Database
    const storeConnection = await storePool.getConnection();
    storeConnection.release();

    console.log("✅ All databases connected successfully!");
  } catch (error) {
    console.error("❌ Database connection failed:", error.message);
    process.exit(1);
  }
};

testBothConnections();

// Routes
app.use("/api/store", storeRoutes);

// Enhanced Health Check
app.get("/api/health", async (req, res) => {
  let authDbStatus = "disconnected";
  let storeDbStatus = "disconnected";

  try {
    const authConnection = await authPool.getConnection();
    authDbStatus = "connected";
    authConnection.release();
  } catch (error) {
    console.error("❌ Auth DB health check failed:", error.message);
  }

  try {
    const storeConnection = await storePool.getConnection();
    storeDbStatus = "connected";
    storeConnection.release();
  } catch (error) {
    console.error("❌ Store DB health check failed:", error.message);
  }

  const overallStatus =
    authDbStatus === "connected" && storeDbStatus === "connected"
      ? "healthy"
      : "unhealthy";

  res.status(overallStatus === "healthy" ? 200 : 503).json(
    formatResponse("success", "Store Service health check", {
      service: "Store Service", // ✅ Fixed service name
      status: overallStatus,
      uptime: `${process.uptime().toFixed(2)} seconds`,
      databases: {
        auth: authDbStatus,
        store: storeDbStatus,
      },
      timestamp: new Date().toISOString(),
    })
  );
});

// Handle Unknown Routes
app.use((req, res, next) => {
  res.status(404).json(
    formatResponse("error", "Route not found", null, {
      path: req.originalUrl,
    })
  );
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error("❌ Global Error:", err);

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

  if (err.name === "TokenExpiredError") {
    return res
      .status(401)
      .json(formatResponse("error", "Token has expired. Please log in again."));
  }

  if (err.name === "JsonWebTokenError") {
    return res
      .status(403)
      .json(formatResponse("error", "Invalid token or unauthorized request"));
  }

  if (err.code && err.code.startsWith("ER_")) {
    return res
      .status(503)
      .json(formatResponse("error", "Database service unavailable"));
  }

  return res.status(500).json(formatResponse("error", "Internal server error"));
});

// Start Server
const PORT = process.env.PORT || 5002;
app.listen(PORT, () => console.log(`🚀 Store Service running on port ${PORT}`));

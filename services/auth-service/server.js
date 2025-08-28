const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const authRoutes = require("./routes/authRoutes");
const userRoutes = require("./routes/userRoutes");
const roleRoutes = require("./routes/rolesRoutes");
const permissionRoutes = require("./routes/permissionRoutes");
const { authPool, storePool } = require("../auth-service/database/db-config");
const errorHandler = require("../../shared/middlewares/errorHandler");
const {
  formatResponse,
} = require("../../shared/middlewares/responseFormatter");

dotenv.config({ path: require("path").resolve(__dirname, "../../.env") });

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

// ✅ SECURE: Test both database connections at startup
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

// ✅ Routes
app.use("/api/auth", authRoutes);
app.use("/api/auth/user", userRoutes);
app.use("/api/auth/roles", roleRoutes);
app.use("/api/auth/permissions", permissionRoutes);

// ✅ Enhanced Health Check with Database Status
app.get("/api/health", async (req, res) => {
  let authDbStatus = "disconnected";
  let storeDbStatus = "disconnected";

  try {
    // Check Auth DB
    const authConnection = await authPool.getConnection();
    authDbStatus = "connected";
    authConnection.release();
  } catch (error) {
    console.error("❌ Auth DB health check failed:", error.message);
  }

  try {
    // Check Store DB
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
    formatResponse("success", "Auth Service health check", {
      service: "Auth Service",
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

  // 🔹 Database Connection Errors
  if (err.code && err.code.startsWith("ER_")) {
    return res
      .status(503)
      .json(formatResponse("error", "Database service unavailable"));
  }

  // 🔹 Generic Error (Fallback)
  return res.status(500).json(formatResponse("error", "Internal server error"));
});

// ✅ Start Server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Auth Service running on port ${PORT}`));

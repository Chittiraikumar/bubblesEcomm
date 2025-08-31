const express = require("express");
const cors = require("cors");

require("dotenv").config({
  path: require("path").resolve(__dirname, "../../.env"),
});

const { cartPool, prodPool } = require("./database/db-config");
const errorHandler = require("../../shared/middlewares/errorHandler");
const {
  formatResponse,
} = require("../../shared/middlewares/responseFormatter");
const cartRoutes = require("./routes/cartRoutes");

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

// ✅ SECURE: Test both database connections at startup (same as auth service)
const testBothConnections = async () => {
  try {
    // Test Cart Database
    const cartConnection = await cartPool.getConnection();
    console.log("✅ Cart database connected successfully");
    cartConnection.release();

    // Test Product Database
    const prodConnection = await prodPool.getConnection();
    console.log("✅ Product database connected successfully");
    prodConnection.release();

    console.log("✅ All databases connected successfully!");
  } catch (error) {
    console.error("❌ Database connection failed:", error.message);
    process.exit(1);
  }
};

testBothConnections();

// ✅ Routes
app.use("/api/cart", cartRoutes);

// ✅ Enhanced Health Check with Database Status (same as auth service)
app.get("/api/health", async (req, res) => {
  let cartDbStatus = "disconnected";
  let prodDbStatus = "disconnected";

  try {
    // Check Cart DB
    const cartConnection = await cartPool.getConnection();
    cartDbStatus = "connected";
    cartConnection.release();
  } catch (error) {
    console.error("❌ Cart DB health check failed:", error.message);
  }

  try {
    // Check Product DB
    const prodConnection = await prodPool.getConnection();
    prodDbStatus = "connected";
    prodConnection.release();
  } catch (error) {
    console.error("❌ Product DB health check failed:", error.message);
  }

  const overallStatus =
    cartDbStatus === "connected" && prodDbStatus === "connected"
      ? "healthy"
      : "unhealthy";

  res.status(overallStatus === "healthy" ? 200 : 503).json(
    formatResponse("success", "Cart Service health check", {
      service: "Cart Service",
      status: overallStatus,
      uptime: `${process.uptime().toFixed(2)} seconds`,
      databases: {
        cart: cartDbStatus,
        product: prodDbStatus,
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

  // 🔹 Database Connection Errors (same as auth service)
  if (err.code && err.code.startsWith("ER_")) {
    return res
      .status(503)
      .json(formatResponse("error", "Database service unavailable"));
  }

  // 🔹 Generic Error (Fallback)
  return res.status(500).json(formatResponse("error", "Internal server error"));
});

// ✅ Start Server
const PORT = process.env.PORT || 5004;
app.listen(PORT, () => console.log(`🚀 Cart Service running on port ${PORT}`));

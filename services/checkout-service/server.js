const express = require("express");
const cors = require("cors");

require("dotenv").config({
  path: require("path").resolve(__dirname, "../../.env"),
});

const {
  checkoutPool,
  cartPool,
  prodPool,
  storePool,
} = require("./database/db-config");
const errorHandler = require("../../shared/middlewares/errorHandler");
const {
  formatResponse,
} = require("../../shared/middlewares/responseFormatter");
const checkoutRoutes = require("./routes/checkoutRoutes");

const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

// ✅ Test all database connections at startup
const testAllConnections = async () => {
  try {
    // Test Checkout Database
    const checkoutConnection = await checkoutPool.getConnection();
    console.log("✅ Checkout database connected successfully");
    checkoutConnection.release();

    // Test Cart Database
    const cartConnection = await cartPool.getConnection();
    console.log("✅ Cart database connected successfully");
    cartConnection.release();

    // Test Product Database
    const prodConnection = await prodPool.getConnection();
    console.log("✅ Product database connected successfully");
    prodConnection.release();

    // Test Store Database
    const storeConnection = await storePool.getConnection();
    console.log("✅ Store database connected successfully");
    storeConnection.release();

    console.log("✅ All databases connected successfully!");
  } catch (error) {
    console.error("❌ Database connection failed:", error.message);
    process.exit(1);
  }
};

testAllConnections();

// ✅ Routes
app.use("/api/checkout", checkoutRoutes);

// ✅ Enhanced Health Check with Database Status
app.get("/api/health", async (req, res) => {
  let checkoutDbStatus = "disconnected";
  let cartDbStatus = "disconnected";
  let prodDbStatus = "disconnected";
  let storeDbStatus = "disconnected";

  try {
    const checkoutConnection = await checkoutPool.getConnection();
    checkoutDbStatus = "connected";
    checkoutConnection.release();
  } catch (error) {
    console.error("❌ Checkout DB health check failed:", error.message);
  }

  try {
    const cartConnection = await cartPool.getConnection();
    cartDbStatus = "connected";
    cartConnection.release();
  } catch (error) {
    console.error("❌ Cart DB health check failed:", error.message);
  }

  try {
    const prodConnection = await prodPool.getConnection();
    prodDbStatus = "connected";
    prodConnection.release();
  } catch (error) {
    console.error("❌ Product DB health check failed:", error.message);
  }

  try {
    const storeConnection = await storePool.getConnection();
    storeDbStatus = "connected";
    storeConnection.release();
  } catch (error) {
    console.error("❌ Store DB health check failed:", error.message);
  }

  const overallStatus =
    checkoutDbStatus === "connected" &&
    cartDbStatus === "connected" &&
    prodDbStatus === "connected" &&
    storeDbStatus === "connected"
      ? "healthy"
      : "unhealthy";

  res.status(overallStatus === "healthy" ? 200 : 503).json(
    formatResponse("success", "Checkout Service health check", {
      service: "Checkout Service",
      status: overallStatus,
      uptime: `${process.uptime().toFixed(2)} seconds`,
      databases: {
        checkout: checkoutDbStatus,
        cart: cartDbStatus,
        product: prodDbStatus,
        store: storeDbStatus,
      },
      timestamp: new Date().toISOString(),
    })
  );
});

// ✅ Handle Unknown Routes
app.use((req, res, next) => {
  res.status(404).json(
    formatResponse("error", "Route not found", null, {
      path: req.originalUrl,
    })
  );
});

// ✅ Global Error Handler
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

const PORT = process.env.PORT || 5005;
app.listen(PORT, () =>
  console.log(`🚀 Checkout Service running on port ${PORT}`)
);

const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");

// ✅ CRITICAL: Load environment variables FIRST before any imports
require("dotenv").config({
  path: require("path").resolve(__dirname, "../../.env"),
});

// ✅ NOW import database config (it will use correct env vars)
const prodPool = require("../../shared/database/prod-db-config");

const errorHandler = require("../../shared/middlewares/errorHandler");
const {
  formatResponse,
} = require("../../shared/middlewares/responseFormatter");

// Import routes
const productRoutes = require("./routes/productRoutes");
const vendorRoutes = require("./routes/vendorRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const variantRoutes = require("./routes/variantRoutes");
const attributeRoutes = require("./routes/attributeRoutes");
const mediaRoutes = require("./routes/mediaRoutes");
const inventoryRoutes = require("./routes/inventoryRoutes");
const historyRoutes = require("./routes/historyRoutes");
const reviewRoutes = require("./routes/reviewRoutes");

const app = express();

// ✅ Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());
app.use(morgan(process.env.NODE_ENV === "development" ? "dev" : "combined"));

// ✅ Rate limiting
const apiLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 900000, // 15 minutes
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  message: {
    status: "error",
    message: "Too many requests, please try again later.",
  },
});
app.use(apiLimiter);

// ✅ Test database connection at startup
const testDatabaseConnection = async () => {
  try {
    const connection = await prodPool.getConnection();
    connection.release();
    console.log("✅ Product Database connection test successful!");
  } catch (error) {
    console.error("❌ Product Database connection failed:", error.message);
    process.exit(1);
  }
};

testDatabaseConnection();

// ✅ Routes
app.use("/api/products", productRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/vendors", vendorRoutes);
app.use("/api/variants", variantRoutes);
app.use("/api/attributes", attributeRoutes);
app.use("/api/media", mediaRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/reviews", reviewRoutes);

// ✅ Static file serving
app.use("/uploads", express.static("uploads"));

// ✅ Enhanced Health Check Route
app.get("/api/health", async (req, res) => {
  let dbStatus = "disconnected";

  try {
    const connection = await prodPool.getConnection();
    dbStatus = "connected";
    connection.release();
  } catch (error) {
    console.error("❌ Product DB health check failed:", error.message);
  }

  const overallStatus = dbStatus === "connected" ? "healthy" : "unhealthy";

  res.status(overallStatus === "healthy" ? 200 : 503).json(
    formatResponse("success", "Product Service health check", {
      service: "Product Service",
      status: overallStatus,
      uptime: `${process.uptime().toFixed(2)} seconds`,
      database: {
        product: dbStatus,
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

  // Specific Error Types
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

// ✅ Start Server
const PORT = process.env.PRODUCT_SERVICE_PORT || 5003;
app.listen(PORT, () =>
  console.log(`🚀 Product Service running on port ${PORT}`)
);

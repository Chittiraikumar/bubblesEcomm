const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");
const errorHandler = require("../../shared/middlewares/errorHandler");
const pool = require("./database/db-config");
const productRoutes = require("./routes/productRoutes");
const vendorRoutes = require("./routes/vendorRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const variantRoutes = require("./routes/variantRoutes");
const attributeRoutes = require("./routes/attributeRoutes");
const mediaRoutes = require("./routes/mediaRoutes");
const inventoryRoutes = require("./routes/inventoryRoutes");
const historyRoutes = require("./routes/historyRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const {
  formatResponse,
} = require("../../shared/middlewares/responseFormatter");

dotenv.config({ path: require("path").resolve(__dirname, "./.env") });

const app = express();
app.use(express.json());
app.use(cors());
app.use(morgan("dev"));
app.use(errorHandler);

// ✅ Improved Database Connection Check
pool.getConnection((err, connection) => {
  if (err) {
    console.error("❌ Database connection failed:", err.message);
    process.exit(1);
  } else {
    console.log("✅ Database connected successfully_test");
    connection.release();
  }
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: {
    status: "error",
    message: "Too many requests, please try again later.",
  },
});
app.use(apiLimiter);

// ✅ Routes
app.use("/api/products", productRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/vendors", vendorRoutes);
app.use("/api/variants", variantRoutes);
app.use("/api/attributes", attributeRoutes);
app.use("/api/media", mediaRoutes);
app.use("/uploads", express.static("uploads"));
app.use("/api/inventory", inventoryRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/reviews", reviewRoutes);

// ✅ Health Check Route
app.get("/api/health", (req, res) => {
  res.status(200).json(
    formatResponse("success", "Product Service is running!", {
      service: "Product Service",
      status: "online",
      uptime: `${process.uptime().toFixed(2)} seconds`,
    })
  );
});

// ✅ Handle Unknown Routes with Detailed Response
app.use((req, res) => {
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

const PORT = process.env.PORT || 5003;
app.listen(PORT, () =>
  console.log(`🚀 Product Service running on port ${PORT}`)
);

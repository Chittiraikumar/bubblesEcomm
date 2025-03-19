const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");

const productRoutes = require("./routes/productRoutes");
const vendorRoutes = require("./routes/vendorRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const variantRoutes = require("./routes/variantRoutes");
const attributeRoutes = require("./routes/attributeRoutes");
const mediaRoutes = require("./routes/mediaRoutes");
const inventoryRoutes = require("./routes/inventoryRoutes");
const historyRoutes = require("./routes/historyRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const productRoutes = require("./routes/productRoutes");


dotenv.config();

const app = express();
app.use(express.json());
app.use(cors());
app.use(morgan("dev"));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: { status: "error", message: "Too many requests, please try again later." }
});
app.use(apiLimiter);

// ✅ Health Check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "success",
    message: "Product Service is running!",
    uptime: `${process.uptime().toFixed(2)} seconds`
  });
});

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
app.use("/api/products", productRoutes);


app.use((req, res) => {
  res.status(404).json({ status: "error", message: "Route not found", path: req.originalUrl });
});

app.use((err, req, res, next) => {
  console.error("❌ Global Error:", err);
  res.status(500).json({ status: "error", message: "Internal server error" });
});

const PORT = process.env.PORT || 5003;
app.listen(PORT, () => console.log(`🚀 Product Service running on port ${PORT}`));
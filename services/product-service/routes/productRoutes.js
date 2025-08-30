// ✅ Product Routes (Cleaned & Deduplicated)
const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");

// ✅ Controllers
const productController = require("../controllers/productController");
const productBulkController = require("../controllers/productBulkController");

// ✅ Middlewares
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

// ✅ Multer Storage (for bulk imports)
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(__dirname, "../../../uploads/imports");
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, `import-${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ["text/csv", "application/vnd.ms-excel"];
  if (
    allowedTypes.includes(file.mimetype) ||
    file.originalname.endsWith(".csv")
  ) {
    cb(null, true);
  } else {
    cb(new Error("Only CSV files are allowed"), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
});

/* ================================
   BULK OPERATIONS (CSV Import/Export)
   ================================ */
router.get(
  "/template",
  verifyToken,
  verifyPermission("products", "view"),
  productBulkController.getImportTemplate
);

router.get(
  "/export",
  verifyToken,
  verifyPermission("products", "view"),
  productBulkController.exportProducts
);

router.post(
  "/import",
  verifyToken,
  verifyPermission("products", "create"),
  upload.single("file"),
  productBulkController.importProductsCSV
);

/* ================================
   STANDARD CRUD
   ================================ */
// List products with filters/pagination
router.get(
  "/",
  verifyToken,
  verifyPermission("products", "view"),
  productController.getAllProducts
);

// Search products
router.get(
  "/search",
  verifyToken,
  verifyPermission("products", "view"),
  productController.searchProducts
);

// Get product by UUID
router.get(
  "/:uuid",
  verifyToken,
  verifyPermission("products", "view"),
  productController.getProductByUUID
);

// Create product
router.post(
  "/",
  verifyToken,
  verifyPermission("products", "create"),
  productController.createProduct
);

// Create product with features
router.post(
  "/create-with-features",
  verifyToken,
  verifyPermission("products", "create"),
  productController.createProductWithFeatures
);

// Update product
router.put(
  "/:uuid",
  verifyToken,
  verifyPermission("products", "edit"),
  productController.updateProduct
);

// Update product with features
router.put(
  "/update-with-features/:uuid",
  verifyToken,
  verifyPermission("products", "edit"),
  productController.updateProductWithFeatures
);

// Delete product
router.delete(
  "/:uuid",
  verifyToken,
  verifyPermission("products", "delete"),
  productController.deleteProduct
);

/* ================================
   ADVANCED OPERATIONS (if implemented)
   ================================ */
if (productController.updateProductStatus) {
  router.patch(
    "/:uuid/status",
    verifyToken,
    verifyPermission("products", "edit"),
    productController.updateProductStatus
  );
}

if (productController.getProductVariants) {
  router.get(
    "/:uuid/variants",
    verifyToken,
    verifyPermission("products", "view"),
    productController.getProductVariants
  );
}

if (productController.getProductAttributes) {
  router.get(
    "/:uuid/attributes",
    verifyToken,
    verifyPermission("products", "view"),
    productController.getProductAttributes
  );
}

if (productController.getProductMedia) {
  router.get(
    "/:uuid/media",
    verifyToken,
    verifyPermission("products", "view"),
    productController.getProductMedia
  );
}

if (productController.getProductInventory) {
  router.get(
    "/:uuid/inventory",
    verifyToken,
    verifyPermission("products", "view"),
    productController.getProductInventory
  );
}

if (productController.duplicateProduct) {
  router.post(
    "/:uuid/duplicate",
    verifyToken,
    verifyPermission("products", "create"),
    productController.duplicateProduct
  );
}

/* ================================
   BULK OPS ON EXISTING PRODUCTS
   ================================ */
if (productController.bulkUpdateStatus) {
  router.patch(
    "/bulk/status",
    verifyToken,
    verifyPermission("products", "edit"),
    productController.bulkUpdateStatus
  );
}

if (productController.bulkDeleteProducts) {
  router.delete(
    "/bulk",
    verifyToken,
    verifyPermission("products", "delete"),
    productController.bulkDeleteProducts
  );
}

/* ================================
   ERROR HANDLING FOR MULTER
   ================================ */
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        status: "error",
        message: "File too large. Max 10MB allowed.",
      });
    }
    return res.status(400).json({ status: "error", message: error.message });
  } else if (error) {
    return res.status(400).json({ status: "error", message: error.message });
  }
  next();
});

module.exports = router;

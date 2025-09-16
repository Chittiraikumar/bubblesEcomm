const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const sharedUpload = require("../../../shared/utils/upload");

// ✅ Controllers
const productController = require("../controllers/productController");
const productBulkController = require("../controllers/productBulkController");

// ✅ Middlewares
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

// ✅ SOLUTION 5: Use absolute paths with process.cwd()
const projectRoot = process.cwd();
const uploadDir = path.join(projectRoot, "uploads", "imports");

// ✅ SOLUTION 1: Create upload directory programmatically
const ensureUploadDirectory = () => {
  try {
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
      console.log("📁 Upload directory created:", uploadDir);
    }
  } catch (error) {
    console.error("❌ Error creating upload directory:", error);
    throw new Error("Failed to create upload directory");
  }
};

// ✅ Ensure directory exists on module load
ensureUploadDirectory();

// ✅ Enhanced Multer Storage with Error Handling
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // ✅ Double-check directory exists before each upload
    try {
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
      cb(null, uploadDir);
    } catch (error) {
      console.error("❌ Upload destination error:", error);
      cb(error);
    }
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, `import-${uniqueSuffix}${path.extname(file.originalname)}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowedTypes = ["text/csv", "application/vnd.ms-excel"];
  const isCSV = file.originalname.toLowerCase().endsWith(".csv");

  if (allowedTypes.includes(file.mimetype) || isCSV) {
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

// Enhanced Middleware to set upload folder for products with path resolution and logging
const setProductUploadFolder = (req, res, next) => {
  const folder = "products";
  req.headers["x-upload-folder"] = folder;
  req.uploadFolder = folder;

  // Resolve absolute path using process.cwd() for consistency
  const uploadPath = path.join(process.cwd(), "uploads", folder);
  req.uploadPath = uploadPath;

  console.log(`📁 Product upload path set to: ${uploadPath}`);

  // Ensure directory exists before proceeding
  try {
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
      console.log(`📁 Created products upload directory: ${uploadPath}`);
    }
  } catch (error) {
    console.error(
      `❌ Failed to create/verify products directory: ${error.message}`
    );
    return next(error);
  }

  next();
};

/* ================================
BULK OPERATIONS (CSV Import/Export)
================================ */

// ✅ FIXED: Only include routes for functions that actually exist
router.get(
  "/template",
  verifyToken,
  verifyPermission("products", "view"),
  productBulkController.getImportTemplate
);

// ✅ REMOVED: exportProducts route since function doesn't exist
// router.get(
//   "/export",
//   verifyToken,
//   verifyPermission("products", "view"),
//   productBulkController.exportProducts  // ❌ This function doesn't exist
// );

// ✅ Enhanced Import Route with Better Error Handling
router.post(
  "/import",
  verifyToken,
  verifyPermission("products", "create"),
  (req, res, next) => {
    upload.single("file")(req, res, (err) => {
      if (err) {
        console.error("❌ Upload Error:", err);

        // ✅ Handle specific error types
        if (err.code === "ENOENT") {
          return res.status(500).json({
            status: "error",
            message:
              "Upload directory not accessible. Please contact administrator.",
            details: "File system error during upload",
          });
        }

        if (err instanceof multer.MulterError) {
          if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({
              status: "error",
              message: "File too large. Maximum 10MB allowed.",
            });
          }
        }

        return res.status(400).json({
          status: "error",
          message: err.message || "File upload failed",
        });
      }
      next();
    });
  },
  productBulkController.importProductsCSV
);

/* ================================
STANDARD CRUD OPERATIONS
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

// ✅ Media upload for a product (single file)
router.post(
  "/upload-media",
  verifyToken, // optional if your project requires auth
  setProductUploadFolder,
  sharedUpload.single("file"),
  productController.uploadProductMedia
);

/* ================================
OPTIONAL: Add Export Function to Controller
================================ */

// ✅ If you want to add export functionality, add this to productBulkController.js:
/*
exportProducts: asyncHandler(async (req, res) => {
  const { storeId } = req.user;
  
  if (!storeId) {
    return res.status(400).json(
      formatResponse("error", "Store ID missing in token")
    );
  }

  try {
    // Get all products for the store
    const result = await productModel.getAllProducts(storeId, 'admin', {}, 1000, 0);
    
    if (!result.products || result.products.length === 0) {
      return res.status(404).json(
        formatResponse("error", "No products found to export")
      );
    }

    // Convert to CSV format
    const csvData = result.products.map(product => ({
      "Product Name": product.name,
      "Category": product.category_name,
      "Description": product.description,
      "Status": product.status,
      "Created At": product.created_at
    }));

    // Create exports directory
    const projectRoot = process.cwd();
    const exportsDir = path.join(projectRoot, "exports");
    await fs.mkdir(exportsDir, { recursive: true });

    const filename = `products-export-${Date.now()}.csv`;
    const outputPath = path.join(exportsDir, filename);

    await jsonToCSV(csvData, outputPath);

    return res.download(outputPath, filename, async (err) => {
      if (err) {
        console.error("❌ Export download error:", err);
        return res.status(500).json(
          formatResponse("error", "Export download failed")
        );
      }

      // Clean up file after download
      try {
        await fs.unlink(outputPath);
      } catch (cleanupError) {
        console.error("❌ Export cleanup error:", cleanupError);
      }
    });
  } catch (error) {
    console.error("❌ Export error:", error);
    return res.status(500).json(
      formatResponse("error", "Export failed due to internal error")
    );
  }
}),
*/

/* ================================
ADVANCED OPERATIONS (Only if functions exist)
================================ */

// ✅ Only add routes for functions that actually exist in controller
if (typeof productController.updateProductStatus === "function") {
  router.patch(
    "/:uuid/status",
    verifyToken,
    verifyPermission("products", "edit"),
    productController.updateProductStatus
  );
}

if (typeof productController.getProductVariants === "function") {
  router.get(
    "/:uuid/variants",
    verifyToken,
    verifyPermission("products", "view"),
    productController.getProductVariants
  );
}

if (typeof productController.getProductAttributes === "function") {
  router.get(
    "/:uuid/attributes",
    verifyToken,
    verifyPermission("products", "view"),
    productController.getProductAttributes
  );
}

if (typeof productController.getProductMedia === "function") {
  router.get(
    "/:uuid/media",
    verifyToken,
    verifyPermission("products", "view"),
    productController.getProductMedia
  );
}

if (typeof productController.getProductInventory === "function") {
  router.get(
    "/:uuid/inventory",
    verifyToken,
    verifyPermission("products", "view"),
    productController.getProductInventory
  );
}

if (typeof productController.duplicateProduct === "function") {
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

if (typeof productController.bulkUpdateStatus === "function") {
  router.patch(
    "/bulk/status",
    verifyToken,
    verifyPermission("products", "edit"),
    productController.bulkUpdateStatus
  );
}

if (typeof productController.bulkDeleteProducts === "function") {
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

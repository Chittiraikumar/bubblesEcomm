const express = require("express");
const router = express.Router();
const multer = require("multer");
const upload = require("../utils/upload");
const productController = require("../controllers/productController");
const productBulkController = require("../controllers/productBulkController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

router.get("/search", verifyToken, productController.searchProducts);
router.get("/", verifyToken, productController.getAllProducts);
router.get("/:uuid", verifyToken, productController.getProductByUUID);

// ✅ Product Routes (UUID-based)

router.post(
  "/",
  verifyToken,
  verifyPermission("products", "create"),
  productController.createProduct
);
router.post(
  "/create-with-features",
  verifyToken,
  verifyPermission("products", "create"),
  productController.createProductWithFeatures
);
router.put(
  "/update-with-features/:uuid",
  verifyToken,
  verifyPermission("products", "edit"),
  productController.updateProductWithFeatures
);

router.put(
  "/:uuid",
  verifyToken,
  verifyPermission("products", "edit"),
  productController.updateProduct
);
router.delete(
  "/:uuid",
  verifyToken,
  verifyPermission("products", "delete"),
  productController.deleteProduct
);

router.get(
  "/export",
  verifyToken,
  verifyPermission("products", "export"),
  productBulkController.exportProducts
);

router.post(
  "/import",
  verifyToken,
  verifyPermission("products", "import"),
  upload.single("file"),
  productBulkController.importProductsCSV
);

// ✅ Media upload for a product (single file)
router.post(
  "/upload-media",
  verifyToken, // optional if your project requires auth
  upload.single("file"),
  productController.uploadProductMedia
);

module.exports = router;

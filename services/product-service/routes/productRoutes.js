
const express = require("express");
const router = express.Router();
const multer = require("multer");
const upload = multer({ dest: "uploads/" });
const productController = require("../controllers/productController");
const productBulkController = require("../controllers/productBulkController");
const extractDomain = require("../middlewares/extractDomain");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");



//router.get("/uuid/:uuid", verifyToken, verifyPermission("products", "view"), productController.getProductByUUID);
router.post("/", verifyToken, extractDomain, verifyPermission("products", "create"), productController.createProduct);
router.get("/", productController.getAllProducts);
router.get("/:id", productController.getProductById);
router.put("/:id", verifyToken, extractDomain, verifyPermission("products", "edit"), productController.updateProduct);
router.delete("/:id", verifyToken, verifyPermission("products", "delete"), productController.deleteProduct);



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
  

module.exports = router;

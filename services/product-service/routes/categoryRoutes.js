const express = require("express");
const router = express.Router();
const multer = require("multer");
const upload = multer({ dest: "uploads/" });

const categoryController = require("../controllers/categoryController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

// ✅ CRUD routes for Categories
router.post(
  "/",
  verifyToken,
  verifyPermission("products", "create"),
  categoryController.createCategory
);
router.get("/", verifyToken, categoryController.getAllCategories);
router.get("/:id", verifyToken, categoryController.getCategoryById);
router.put(
  "/:id",
  verifyToken,
  verifyPermission("products", "edit"),
  categoryController.updateCategory
);
router.delete(
  "/:id",
  verifyToken,
  verifyPermission("products", "delete"),
  categoryController.deleteCategory
);

// ✅ Category Tree (Storefront / Admin)
router.get("/tree", categoryController.getCategoryTree);

// ✅ Export Categories (CSV/JSON)
router.get(
  "/export",
  verifyToken,
  verifyPermission("products", "export"),
  categoryController.exportCategories
);

// ✅ Import Categories (CSV upload)
router.post(
  "/import",
  verifyToken,
  verifyPermission("products", "import"),
  upload.single("file"),
  categoryController.importCategories
);

module.exports = router;

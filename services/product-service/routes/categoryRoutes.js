const express = require("express");
const router = express.Router();
const path = require("path");
const fs = require("fs");
const upload = require("../../../shared/utils/upload");
const sharedUpload = require("../../../shared/utils/upload");

const categoryController = require("../controllers/categoryController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

// Enhanced Middleware to set upload folder for categories with path resolution and logging
const setCategoryUploadFolder = (req, res, next) => {
  const folder = "categories";
  req.headers["x-upload-folder"] = folder;
  req.uploadFolder = folder;

  // Resolve absolute path using process.cwd() for consistency
  const uploadPath = path.join(process.cwd(), "uploads", folder);
  req.uploadPath = uploadPath;

  console.log(`📁 Category upload path set to: ${uploadPath}`);

  // Ensure directory exists before proceeding
  try {
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
      console.log(`📁 Created categories upload directory: ${uploadPath}`);
    }
  } catch (error) {
    console.error(
      `❌ Failed to create/verify categories directory: ${error.message}`
    );
    return next(error);
  }

  next();
};

// ✅ CRUD routes for Categories
router.post(
  "/",
  verifyToken,
  verifyPermission("products", "create"),
  setCategoryUploadFolder,
  upload.single("image"),
  categoryController.createCategory
);
router.get("/", verifyToken, categoryController.getAllCategories);
router.get("/:id", verifyToken, categoryController.getCategoryById);
router.put(
  "/:id",
  verifyToken,
  verifyPermission("products", "edit"),
  setCategoryUploadFolder,
  upload.single("image"),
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

router.post(
  "/upload-media",
  verifyToken,
  verifyPermission("products", "edit"),
  setCategoryUploadFolder,
  sharedUpload.single("file"),
  categoryController.uploadCategoryMedia
);

module.exports = router;

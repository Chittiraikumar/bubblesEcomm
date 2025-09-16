const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const sharedUpload = require("../../../shared/utils/upload");
const variantController = require("../controllers/variantController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

// Enhanced Middleware to set upload folder for variants with path resolution and logging
const setVariantUploadFolder = (req, res, next) => {
  const folder = "variants";
  req.headers["x-upload-folder"] = folder;
  req.uploadFolder = folder;

  // Resolve absolute path using process.cwd() for consistency
  const uploadPath = path.join(process.cwd(), "uploads", folder);
  req.uploadPath = uploadPath;

  console.log(`📁 Variant upload path set to: ${uploadPath}`);

  // Ensure directory exists before proceeding
  try {
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
      console.log(`📁 Created variants upload directory: ${uploadPath}`);
    }
  } catch (error) {
    console.error(
      `❌ Failed to create/verify variants directory: ${error.message}`
    );
    return next(error);
  }

  next();
};

// ✅ CRUD Routes for Variants
router.post(
  "/",
  verifyToken,
  verifyPermission("products", "create"),
  variantController.createVariant
);
router.get(
  "/product/:productId",
  verifyToken,
  verifyPermission("products", "view"),
  variantController.getVariantsByProductId
);
router.get(
  "/:id",
  verifyToken,
  verifyPermission("products", "view"),
  variantController.getVariantById
);
router.put(
  "/:id",
  verifyToken,
  verifyPermission("products", "edit"),
  variantController.updateVariant
);
router.delete(
  "/:id",
  verifyToken,
  verifyPermission("products", "delete"),
  variantController.deleteVariant
);

router.post(
  "/upload-media",
  verifyToken,
  verifyPermission("products", "edit"),
  setVariantUploadFolder,
  sharedUpload.single("file"),
  variantController.uploadVariantMedia
);

module.exports = router;

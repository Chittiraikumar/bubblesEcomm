const express = require("express");
const router = express.Router();
const mediaController = require("../controllers/mediaController");
const upload = require("../utils/upload");

const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

// ✅ Upload Media (Local)
router.post(
  "/upload",
  verifyToken,
  verifyPermission("products", "create"),
  upload.single("file"),
  mediaController.uploadMediaFile
);

// ✅ Create Media
router.post(
  "/",
  verifyToken,
  verifyPermission("products", "create"),
  mediaController.createMedia
);

// ✅ Get Media by Product
router.get(
  "/product/:productId",
  verifyToken,
  verifyPermission("products", "edit"),
  mediaController.getMediaByProductId
);

// ✅ Get Media by ID
router.get(
  "/:id",
  verifyToken,
  verifyPermission("products", "view"),
  mediaController.getMediaById
);

// ✅ Update Media
router.put(
  "/:id",
  verifyToken,
  verifyPermission("products", "edit"),
  mediaController.updateMedia
);

// ✅ Soft Delete Media
router.delete(
  "/:id",
  verifyToken,
  verifyPermission("products", "delete"),
  mediaController.deleteMedia
);

module.exports = router;

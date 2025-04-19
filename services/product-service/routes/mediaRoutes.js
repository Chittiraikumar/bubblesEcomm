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

// ✅ CRUD Routes for Media
router.post(
  "/",
  verifyToken,
  verifyPermission("products", "create"),
  mediaController.createMedia
);
router.get(
  "/product/:productId",
  verifyToken,
  verifyPermission("products", "edit"),
  mediaController.getMediaByProductId
);
router.get(
  "/:id",
  verifyToken,
  verifyPermission("products", "view"),
  mediaController.getMediaById
);
router.put(
  "/:id",
  verifyToken,
  verifyPermission("products", "edit"),
  mediaController.updateMedia
);
router.delete(
  "/:id",
  verifyToken,
  verifyPermission("products", "delete"),
  mediaController.deleteMedia
);

module.exports = router;

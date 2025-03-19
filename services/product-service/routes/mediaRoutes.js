const express = require("express");
const router = express.Router();
const mediaController = require("../controllers/mediaController");
const upload = require("../utils/upload");

const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");

// ✅ Upload Media (Local)
router.post(
  "/upload",
  verifyToken,
  verifyPermission("media", "create"),
  upload.single("file"),
  mediaController.uploadMediaFile
);

// ✅ CRUD Routes for Media
router.post("/", verifyToken, verifyPermission("media", "create"), mediaController.createMedia);
router.get("/product/:productId", mediaController.getMediaByProductId);
router.get("/:id", mediaController.getMediaById);
router.put("/:id", verifyToken, verifyPermission("media", "edit"), mediaController.updateMedia);
router.delete("/:id", verifyToken, verifyPermission("media", "delete"), mediaController.deleteMedia);

module.exports = router;

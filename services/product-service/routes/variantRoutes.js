const express = require("express");
const router = express.Router();
const variantController = require("../controllers/variantController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");

// ✅ CRUD Routes for Variants
router.post("/", verifyToken, verifyPermission("variants", "create"), variantController.createVariant);
router.get("/product/:productId", variantController.getVariantsByProductId);
router.get("/:id", variantController.getVariantById);
router.put("/:id", verifyToken, verifyPermission("variants", "edit"), variantController.updateVariant);
router.delete("/:id", verifyToken, verifyPermission("variants", "delete"), variantController.deleteVariant);

module.exports = router;

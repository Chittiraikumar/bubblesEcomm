const express = require("express");
const router = express.Router();
const variantController = require("../controllers/variantController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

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

module.exports = router;

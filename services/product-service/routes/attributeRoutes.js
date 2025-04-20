const express = require("express");
const router = express.Router();
const attributeController = require("../controllers/attributeController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

// ✅ Create Attribute for Variant
router.post(
  "/",
  verifyToken,
  verifyPermission("products", "create"),
  attributeController.createAttribute
);

// ✅ Get Attributes by Variant ID
router.get(
  "/variant/:variantId",
  verifyToken,
  verifyPermission("products", "view"),
  attributeController.getAttributesByVariantId
);

// ✅ Update Attribute by ID
router.put(
  "/:id",
  verifyToken,
  verifyPermission("products", "edit"),
  attributeController.updateAttribute
);

// ✅ Delete Attribute by ID
router.delete(
  "/:id",
  verifyToken,
  verifyPermission("products", "delete"),
  attributeController.deleteAttribute
);

module.exports = router;

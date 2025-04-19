const express = require("express");
const router = express.Router();
const attributeController = require("../controllers/attributeController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

// ✅ CRUD Routes for products
router.post(
  "/",
  verifyToken,
  verifyPermission("products", "create"),
  attributeController.createAttribute
);
router.get(
  "/product/:productId",
  verifyToken,
  verifyPermission("products", "view"),
  attributeController.getAttributesByProductId
);
router.put(
  "/:id",
  verifyToken,
  verifyPermission("products", "edit"),
  attributeController.updateAttribute
);
router.delete(
  "/:id",
  verifyToken,
  verifyPermission("products", "delete"),
  attributeController.deleteAttribute
);

module.exports = router;

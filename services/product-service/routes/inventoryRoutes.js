const express = require("express");
const router = express.Router();
const inventoryController = require("../controllers/inventoryController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

// ✅ CRUD Routes for Inventory
router.post(
  "/",
  verifyToken,
  verifyPermission("inventory", "create"),
  inventoryController.createInventory
);

router.get(
  "/",
  verifyToken,
  verifyPermission("inventory", "view"),
  inventoryController.getAllInventory
);

router.get(
  "/:id",
  verifyToken,
  verifyPermission("inventory", "view"),
  inventoryController.getInventoryById
);

router.put(
  "/:id",
  verifyToken,
  verifyPermission("inventory", "edit"),
  inventoryController.updateInventory
);

router.delete(
  "/:id",
  verifyToken,
  verifyPermission("inventory", "delete"),
  inventoryController.deleteInventory
);

router.get(
  "/variant/:variantId",
  verifyToken,
  verifyPermission("inventory", "view"),
  inventoryController.getInventoryByVariantAndStoreType
);

router.get(
  "/variant/:variantId/available",
  verifyToken,
  verifyPermission("inventory", "view"),
  inventoryController.getAvailableInventory
);

router.get(
  "/variant/:variantId/summary",
  verifyToken,
  verifyPermission("inventory", "view"),
  inventoryController.getInventorySummary
);

module.exports = router;

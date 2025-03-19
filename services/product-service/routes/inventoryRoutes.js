const express = require("express");
const router = express.Router();
const inventoryController = require("../controllers/inventoryController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");

// ✅ CRUD Routes for Inventory
router.post("/", verifyToken, verifyPermission("inventory", "create"), inventoryController.createInventory);
router.get("/variant/:variantId", inventoryController.getInventoryByVariantId);
router.get("/:id", inventoryController.getInventoryById);
router.put("/:id", verifyToken, verifyPermission("inventory", "edit"), inventoryController.updateInventory);
router.delete("/:id", verifyToken, verifyPermission("inventory", "delete"), inventoryController.deleteInventory);

module.exports = router;
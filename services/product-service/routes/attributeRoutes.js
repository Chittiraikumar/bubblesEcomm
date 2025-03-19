const express = require("express");
const router = express.Router();
const attributeController = require("../controllers/attributeController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");

// ✅ CRUD Routes for Attributes
router.post("/", verifyToken, verifyPermission("attributes", "create"), attributeController.createAttribute);
router.get("/product/:productId", attributeController.getAttributesByProductId);
router.get("/:id", attributeController.getAttributeById);
router.put("/:id", verifyToken, verifyPermission("attributes", "edit"), attributeController.updateAttribute);
router.delete("/:id", verifyToken, verifyPermission("attributes", "delete"), attributeController.deleteAttribute);

module.exports = router;

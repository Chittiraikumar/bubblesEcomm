const express = require("express");
const router = express.Router();
const historyController = require("../controllers/historyController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");

// ✅ View product history (admin only)
router.get("/product/:productId", verifyToken, verifyPermission("history", "view"), historyController.getHistoryByProductId);
router.get("/:id", verifyToken, verifyPermission("history", "view"), historyController.getHistoryById);

// ✅ Rollback Product to Previous Version (Admin only)
router.post(
    "/rollback/:id",
    verifyToken,
    verifyPermission("history", "rollback"),
    historyController.rollbackProduct
  );
// ✅ Bulk rollback multiple products (Admin only)
router.post(
    "/bulk-rollback",
    verifyToken,
    verifyPermission("history", "rollback"),
    historyController.rollbackMultipleProducts
  );

  router.post(
    "/rollback/version/:productId/:version",
    verifyToken,
    verifyPermission("history", "rollback"),
    historyController.rollbackToVersion
  );
  

module.exports = router;

const express = require("express");
const router = express.Router();
const cartController = require("../controllers/cartController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");

router.get("/", verifyToken, cartController.getCart);
router.post("/add", verifyToken, cartController.addItem);
router.put("/item/:itemId", verifyToken, cartController.updateItem);
router.delete("/item/:itemId", verifyToken, cartController.deleteItem);
router.delete("/clear", verifyToken, cartController.clearCart);

module.exports = router;

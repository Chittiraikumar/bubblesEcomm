const express = require("express");
const router = express.Router();
const cartController = require("../controllers/cartController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");

// -----------------------------------
// ONLINE USER ROUTES
// -----------------------------------
router.get("/", verifyToken, cartController.getCart); // Get current user's latest cart
router.post("/add", verifyToken, cartController.addItem); // Add item (online or offline if cartId is provided)
router.put("/item/:itemId", verifyToken, cartController.updateItem); // Update item quantity
router.delete("/item/:itemId", verifyToken, cartController.deleteItem); // Delete single item
router.delete("/clear", verifyToken, cartController.clearCart); // Clear current user's latest cart

// -----------------------------------
// ADMIN/OFFLINE CART ROUTES
// -----------------------------------
// Create a new cart (offline or online explicitly)
router.post("/create", verifyToken, cartController.createCart);

// List all carts (with filters: storeType=offline, cartType=draft, etc.)
router.get("/list", verifyToken, cartController.listCarts);

// Get specific cart by ?cartId= (for offline or admin)
router.get("/view", verifyToken, cartController.getCart); // same getCart handles ?cartId= as well

router.delete("/clear/:cartId", verifyToken, cartController.clearCart); // Clear a specific cart by ID (admin or offline management)

router.get("/by-type/:cartType", verifyToken, cartController.getCartsByType);
router.get("/items/:cartId", verifyToken, cartController.getCartItems);
router.get("/products/:cartId", verifyToken, cartController.getCartProducts);

module.exports = router;

const cartModel = require("../models/cartModel");
const { validateProductVariant } = require("../utils/validateProductVariant");
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");

const cartController = {
  getCart: async (req, res) => {
    try {
      const userId = req.user.id;
      const cart = await cartModel.getCartByUserId(userId);
      if (!cart) {
        return res
          .status(200)
          .json(formatResponse("success", "Cart is empty", {}));
      }
      res.status(200).json(formatResponse("success", "Cart fetched", cart));
    } catch (error) {
      console.error("❌ Get Cart Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  addItem: async (req, res) => {
    try {
      const userId = req.user.id;
      const { productId, productUUID, variantId, quantity } = req.body;

      const valid = await validateProductVariant(variantId);

      if (!valid) {
        return res.status(400).json({
          status: "error",
          message: `Variant ID ${variantId} does not exist in product DB`,
        });
      }

      let cart = await cartModel.getCartByUserId(userId);

      if (!cart) {
        const newCart = await cartModel.createCart(userId);
        cart = { id: newCart.id };
      }

      await cartModel.addItemToCart(
        cart.id,
        productId,
        productUUID,
        variantId,
        quantity || 1
      );
      res.status(201).json(formatResponse("success", "Item added to cart"));
    } catch (error) {
      console.error("❌ Add Item Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  updateItem: async (req, res) => {
    try {
      const { itemId } = req.params;
      const { quantity } = req.body;

      if (!itemId) {
        return res
          .status(400)
          .json({ status: "error", message: "Item ID is required" });
      }

      if (quantity <= 0) {
        return res.status(400).json({
          status: "error",
          message: "Quantity must be greater than 0",
        });
      }

      // Optional: check if item exists
      const item = await cartModel.getCartItemById(itemId);
      if (!item) {
        return res
          .status(404)
          .json({ status: "error", message: "Cart item not found" });
      }

      await cartModel.updateItemQuantity(itemId, quantity);
      res.status(200).json(formatResponse("success", "Item quantity updated"));
    } catch (error) {
      console.error("❌ Update Item Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  deleteItem: async (req, res) => {
    try {
      const { itemId } = req.params;

      const item = await cartModel.getCartItemById(itemId);
      if (!item) {
        return res
          .status(404)
          .json({ status: "error", message: "Cart item not found" });
      }

      await cartModel.deleteItem(itemId);
      res.status(200).json(formatResponse("success", "Item removed from cart"));
    } catch (error) {
      console.error("❌ Delete Item Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  clearCart: async (req, res) => {
    try {
      const userId = req.user.id;
      const cart = await cartModel.getCartByUserId(userId);
      if (cart) await cartModel.clearCart(cart.id);
      res.status(200).json(formatResponse("success", "Cart cleared"));
    } catch (error) {
      console.error("❌ Clear Cart Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },
};

module.exports = cartController;

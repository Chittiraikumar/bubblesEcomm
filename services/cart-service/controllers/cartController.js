const cartModel = require("../models/cartModel");
const { validateProductVariant } = require("../utils/validateProductVariant");
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");

// Helper: choose cart to work with
async function resolveCartForAdd({ req, storeType, cartType, cartIdFromBody }) {
  const userId = req.user.id; // employee or customer depending on token

  // If cartId is explicitly provided (offline admin flow), use it.
  if (cartIdFromBody) {
    const cart = await cartModel.getCartById(cartIdFromBody);
    if (cart) return cart;
    throw new Error(`Cart ID ${cartIdFromBody} not found.`);
  }

  // Otherwise, online flow: get latest cart for this user.
  let cart = await cartModel.getLatestCartForUser(userId);
  if (cart) return cart;

  // Create new (online if nothing passed)
  const st = storeType || "online";
  const ct = cartType || "checkout";
  const created = await cartModel.createCart(userId, st, ct);
  // If alreadyExists happens (shouldn't here), fetch that cart
  if (created.alreadyExists) {
    cart = await cartModel.getCartById(created.id);
    return cart;
  }
  return { id: created.id, ...created };
}

const cartController = {
  // -----------------------------------
  // CREATE CART (admin/offline or online explicit)
  // -----------------------------------
  createCart: async (req, res) => {
    try {
      const userId = req.user.id;
      const { storeType, cartType } = req.body;
      if (!userId || !storeType || !cartType) {
        return res.status(400).json({
          status: "error",
          message: "userId, storeType, cartType required.",
        });
      }

      const created = await cartModel.createCart(userId, storeType, cartType);

      if (created.alreadyExists) {
        return res.status(400).json({
          status: "error",
          message: created.message,
          cart_id: created.id,
        });
      }

      res.status(201).json(formatResponse("success", "Cart created", created));
    } catch (err) {
      console.error("❌ Create Cart Error:", err);
      res.status(500).json({
        status: "error",
        message: "Internal Server Error",
        error: err.message,
      });
    }
  },

  // -----------------------------------
  // LIST CARTS (admin/offline mgmt)
  // GET /api/cart/list?storeType=offline&cartType=draft
  // -----------------------------------
  listCarts: async (req, res) => {
    try {
      const { storeType, cartType, userId, limit, offset } = req.query;
      const carts = await cartModel.listCarts({
        userId: userId ? Number(userId) : null,
        storeType,
        cartType,
        limit,
        offset,
      });
      res.status(200).json(formatResponse("success", "Carts fetched", carts));
    } catch (err) {
      console.error("❌ List Carts Error:", err);
      res.status(500).json({
        status: "error",
        message: "Internal Server Error",
        error: err.message,
      });
    }
  },

  // -----------------------------------
  // GET CART (online: current user; offline: use ?cartId=)
  // -----------------------------------
  getCart: async (req, res) => {
    try {
      const { cartId } = req.query;
      let cart;

      if (cartId) {
        cart = await cartModel.getCartById(Number(cartId));
      } else {
        cart = await cartModel.getLatestCartForUser(req.user.id);
      }

      if (!cart) {
        return res
          .status(200)
          .json(formatResponse("success", "Cart is empty", {}));
      }

      res.status(200).json(formatResponse("success", "Cart fetched", cart));
    } catch (error) {
      console.error("❌ Get Cart Error:", error);
      res.status(500).json({
        status: "error",
        message: "Internal Server Error",
        error: error.message,
      });
    }
  },

  // -----------------------------------
  // ADD ITEM (supports online & offline)
  // If offline, pass cartId in body.
  // -----------------------------------
  addItem: async (req, res) => {
    try {
      const userId = req.user.id;
      const storeType = req.body.store_type; // default to online
      console.log(
        "Adding item to cart for user:",
        userId,
        "storeType:",
        storeType
      );
      const {
        productId,
        productUUID,
        variantId,
        quantity,
        cartProduct,
        cartId,
        cartType,
      } = req.body;

      // Resolve target cart (online auto or offline scripted)
      const cart = await resolveCartForAdd({
        req,
        storeType,
        cartType,
        cartIdFromBody: cartId,
      });

      // let cart = await cartModel.getCartByUserId(userId);

      if (!cart) {
        const newCart = await cartModel.createCart(userId, storeType, cartType);
        cart = { id: newCart.id };
      }

      await cartModel.addItemToCart(
        cart.id,
        productId,
        productUUID,
        variantId,
        quantity || 1,
        cartProduct,
        storeType
      );

      res
        .status(201)
        .json(
          formatResponse("success", "Item added to cart", { cartId: cart.id })
        );
    } catch (error) {
      console.error("❌ Add Item Error:", error);
      res.status(500).json({
        status: "error",
        message: "Internal Server Error",
        error: error.message,
      });
    }
  },

  // -----------------------------------
  // UPDATE ITEM QUANTITY
  // -----------------------------------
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
        return res
          .status(400)
          .json({ status: "error", message: "Quantity must be > 0" });
      }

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
      res.status(500).json({
        status: "error",
        message: "Internal Server Error",
        error: error.message,
      });
    }
  },

  // -----------------------------------
  // DELETE ITEM
  // -----------------------------------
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
      res.status(500).json({
        status: "error",
        message: "Internal Server Error",
        error: error.message,
      });
    }
  },

  // -----------------------------------
  // CLEAR CART (online: user's latest; offline: ?cartId=)
  // -----------------------------------
  clearCart: async (req, res) => {
    try {
      const { cartId } = req.params;
      let cart;

      if (cartId) {
        cart = await cartModel.getCartById(Number(cartId));
      } else {
        cart = await cartModel.getLatestCartForUser(req.user.id);
      }

      if (!cart) {
        return res
          .status(404)
          .json({ status: "error", message: "Cart not found" });
      }

      await cartModel.clearCart(cart.id);
      res.status(200).json(formatResponse("success", "Cart cleared"));
    } catch (error) {
      console.error("❌ Clear Cart Error:", error);
      res.status(500).json({
        status: "error",
        message: "Internal Server Error",
        error: error.message,
      });
    }
  },
  getCartsByType: async (req, res) => {
    try {
      const userId = req.user.id;
      const { cartType } = req.params;

      const carts = await cartModel.listCarts({
        userId,
        cartType,
      });

      res.status(200).json(formatResponse("success", "Carts fetched", carts));
    } catch (error) {
      console.error("❌ Get Carts By Type Error:", error);
      res.status(500).json({
        status: "error",
        message: "Internal Server Error",
        error: error.message,
      });
    }
  },
  getCartItems: async (req, res) => {
    try {
      const { cartId } = req.params;
      const cart = await cartModel.getCartById(Number(cartId));

      if (!cart) {
        return res.status(404).json({
          status: "error",
          message: "Cart not found",
        });
      }

      res
        .status(200)
        .json(
          formatResponse("success", "Cart items fetched", cart.items || [])
        );
    } catch (error) {
      console.error("❌ Get Cart Items Error:", error);
      res.status(500).json({
        status: "error",
        message: "Internal Server Error",
        error: error.message,
      });
    }
  },
  getCartProducts: async (req, res) => {
    try {
      const { cartId } = req.params;
      const cart = await cartModel.getCartProductBycartId(Number(cartId));

      if (!cart) {
        return res.status(404).json({
          status: "error",
          message: "Cart not found",
        });
      }

      const products = (cart.items || []).map((item) => ({
        cartItemId: item.cart_item_id,
        productId: item.product_id,
        variantId: item.product_variant_id,
        quantity: item.quantity,
        productName: item.product_name,
        sku: item.sku,
        imageUrl: item.image_url,
        attributeName: item.attribute_name,
        attributeValue: item.attribute_value,
        attributeUnit: item.attribute_unit,
        price: item.price,
      }));
      console.log("Fetched products:", cart);
      res
        .status(200)
        .json(formatResponse("success", "Cart products fetched", products));
    } catch (error) {
      console.error("❌ Get Cart Products Error:", error);
      res.status(500).json({
        status: "error",
        message: "Internal Server Error",
        error: error.message,
      });
    }
  },
};

module.exports = cartController;

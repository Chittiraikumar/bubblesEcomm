const orderModel = require("../models/checkoutModel");
const cartModel = require("../../cart-service/models/cartModel"); // <-- adjust path!
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");

/* extract minimal shipping/billing snapshot from request body */
function normalizeAddress(bodyAddr) {
  if (!bodyAddr) return null;
  return {
    contact_name: bodyAddr.contact_name,
    phone: bodyAddr.phone,
    email: bodyAddr.email || null,
    addr_line1: bodyAddr.addr_line1,
    addr_line2: bodyAddr.addr_line2 || null,
    addr_line3: bodyAddr.addr_line3 || null,
    city: bodyAddr.city,
    state: bodyAddr.state,
    postal_code: bodyAddr.postal_code,
    country: bodyAddr.country || "India",
    latitude: bodyAddr.latitude || null,
    longitude: bodyAddr.longitude || null,
    source_customer_address_id: bodyAddr.source_customer_address_id || null,
    source_store_id: bodyAddr.source_store_id || null,
  };
}

const checkoutController = {
  /* -------------------------------------------
   * POST /api/orders/checkout
   * body: { cartId, shippingAddress?, billingAddress? }
   * ------------------------------------------- */
  checkout: async (req, res) => {
    try {
      const userId = req.user.id;
      const { cartId, shippingAddress, billingAddress } = req.body;

      if (!cartId) {
        return res
          .status(400)
          .json(formatResponse("error", "cartId is required"));
      }

      // Pull full cart (already enriched with product snapshot fields)
      const cart = await cartModel.getCartById(cartId);
      if (!cart || !cart.items?.length) {
        return res
          .status(400)
          .json(formatResponse("error", "Cart is empty", {}));
      }

      // Build snapshot addresses
      const shipSnap = normalizeAddress(shippingAddress);
      const billSnap = normalizeAddress(billingAddress);

      // create order
      const created = await orderModel.createOrderFromCart({
        userId,
        placedBy: req.user.id, // same as user for online; for POS override
        storeId: req.user.storeId || null,
        cart,
        shippingAddress: shipSnap,
        billingAddress: billSnap,
      });

      if (created.error) {
        return res.status(400).json(formatResponse("error", created.error));
      }

      return res
        .status(201)
        .json(formatResponse("success", "Order created successfully", created));
    } catch (err) {
      console.error("❌ Checkout Error:", err);
      return res.status(500).json(
        formatResponse("error", "Internal Server Error", {
          error: err.message,
        })
      );
    }
  },

  /* -------------------------------------------
   * POST /api/orders/:orderId/payment
   * body: { amount, paymentMethodCode, paymentRef? }
   * ------------------------------------------- */
  recordPayment: async (req, res) => {
    try {
      const { orderId } = req.params;
      const { amount, paymentMethodCode, paymentRef } = req.body;

      if (!amount || !paymentMethodCode) {
        return res
          .status(400)
          .json(
            formatResponse("error", "amount and paymentMethodCode required")
          );
      }

      const result = await orderModel.recordPayment({
        orderId,
        amount,
        paymentMethodCode,
        paymentRef,
      });

      if (result.error) {
        return res.status(400).json(formatResponse("error", result.error));
      }

      return res
        .status(200)
        .json(formatResponse("success", "Payment recorded", result));
    } catch (err) {
      console.error("❌ Record Payment Error:", err);
      return res.status(500).json(
        formatResponse("error", "Internal Server Error", {
          error: err.message,
        })
      );
    }
  },

  /* -------------------------------------------
   * POST /api/orders/:orderId/shipment
   * body: { carrier?, trackingNumber?, notes? }
   * ------------------------------------------- */
  createShipment: async (req, res) => {
    try {
      const { orderId } = req.params;
      const { carrier, trackingNumber, notes } = req.body;
      const result = await orderModel.createShipment({
        orderId,
        carrier,
        trackingNumber,
        notes,
      });
      if (result.error) {
        return res.status(400).json(formatResponse("error", result.error));
      }
      return res
        .status(201)
        .json(formatResponse("success", "Shipment created", result));
    } catch (err) {
      console.error("❌ Create Shipment Error:", err);
      return res.status(500).json(
        formatResponse("error", "Internal Server Error", {
          error: err.message,
        })
      );
    }
  },

  /* -------------------------------------------
   * PATCH /api/orders/shipment/:shipmentId/status
   * body: { status, message? }
   * ------------------------------------------- */
  updateShipmentStatus: async (req, res) => {
    try {
      const { shipmentId } = req.params;
      const { status, message } = req.body;
      if (!status) {
        return res
          .status(400)
          .json(formatResponse("error", "status is required"));
      }
      const result = await orderModel.updateShipmentStatus({
        shipmentId,
        toStatus: status,
        message,
      });
      if (result.error) {
        return res.status(400).json(formatResponse("error", result.error));
      }
      return res
        .status(200)
        .json(formatResponse("success", "Shipment status updated", result));
    } catch (err) {
      console.error("❌ Update Shipment Status Error:", err);
      return res.status(500).json(
        formatResponse("error", "Internal Server Error", {
          error: err.message,
        })
      );
    }
  },

  /* -------------------------------------------
   * GET /api/orders/:orderId
   * ------------------------------------------- */
  getOrder: async (req, res) => {
    try {
      const { orderId } = req.params;
      const order = await orderModel.getOrderById(orderId);
      if (!order) {
        return res
          .status(404)
          .json(formatResponse("error", "Order not found", {}));
      }
      return res
        .status(200)
        .json(formatResponse("success", "Order fetched", order));
    } catch (err) {
      console.error("❌ Get Order Error:", err);
      return res.status(500).json(
        formatResponse("error", "Internal Server Error", {
          error: err.message,
        })
      );
    }
  },

  /* -------------------------------------------
   * GET /api/orders
   * query: ?storeType=&status=
   * ------------------------------------------- */
  listOrders: async (req, res) => {
    try {
      const userId = req.user.id;
      const { storeType, status, limit, offset } = req.query;
      const orders = await orderModel.listOrders({
        userId,
        storeType,
        status,
        limit,
        offset,
      });
      return res
        .status(200)
        .json(formatResponse("success", "Orders fetched", orders));
    } catch (err) {
      console.error("❌ List Orders Error:", err);
      return res.status(500).json(
        formatResponse("error", "Internal Server Error", {
          error: err.message,
        })
      );
    }
  },

  /* -------------------------------------------
   * PATCH /api/orders/:orderId/cancel
   * ------------------------------------------- */
  cancelOrder: async (req, res) => {
    try {
      const { orderId } = req.params;
      const { note } = req.body;
      const result = await orderModel.cancelOrder({
        orderId,
        note,
        changedBy: req.user.id,
      });
      if (result.error) {
        return res.status(400).json(formatResponse("error", result.error));
      }
      return res
        .status(200)
        .json(formatResponse("success", "Order cancelled", result));
    } catch (err) {
      console.error("❌ Cancel Order Error:", err);
      return res.status(500).json(
        formatResponse("error", "Internal Server Error", {
          error: err.message,
        })
      );
    }
  },
};

module.exports = checkoutController;

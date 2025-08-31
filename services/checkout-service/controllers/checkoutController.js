const orderModel = require("../models/checkoutModel");
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");
const path = require("path");
const { generateInvoicePDFFile } = require("../services/pdfService");

// ✅ FIXED: Import using destructuring to get checkoutPool
const { checkoutPool } = require("../database/db-config");

/* Extract minimal shipping/billing snapshot from request body */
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

// ✅ FIXED: Remove dynamic database switching
async function findMatchingCustomerAddress({ userId, addr }) {
  const connection = await checkoutPool.getConnection(); // ✅ Now checkoutPool is defined
  try {
    // ✅ No USE statement needed - checkoutPool connects to checkout DB
    const [rows] = await connection.query(
      `SELECT id FROM order_addresses
       WHERE user_id = ? AND contact_name = ? AND phone = ? AND addr_line1 = ? AND postal_code = ? LIMIT 1`,
      [userId, addr.contact_name, addr.phone, addr.addr_line1, addr.postal_code]
    );
    return rows.length ? rows[0].id : null;
  } finally {
    connection.release();
  }
}

const checkoutController = {
  /* Checkout - create order from cart */
  checkout: async (req, res) => {
    try {
      const userId = req.user?.id;
      const { cartId, shippingAddress, billingAddress } = req.body;

      if (!cartId) {
        return res
          .status(400)
          .json(formatResponse("error", "cartId is required"));
      }

      const cartst = await orderModel.getCartById(cartId);
      if (!cartst) {
        return res
          .status(404)
          .json(
            formatResponse(
              "error",
              "No Active Cart Please add item to cart",
              {}
            )
          );
      }

      if (!cartst || !cartst.items?.length) {
        return res
          .status(400)
          .json(formatResponse("error", "Cart is empty or invalid"));
      }

      const cart = {
        id: cartId,
        cart_label: cartst.cart_label,
        store_type: cartst.store_type,
        items: cartst.items,
      };

      if (!cart || !cart.items?.length) {
        return res
          .status(400)
          .json(formatResponse("error", "Cart is empty", {}));
      }

      const shipSnap = normalizeAddress(shippingAddress);
      const billSnap = normalizeAddress(billingAddress);

      // ✅ Attempt to re-use customer address
      if (shipSnap) {
        const existingShipId = await findMatchingCustomerAddress({
          userId,
          addr: shipSnap,
        });
        if (existingShipId) {
          shipSnap.source_customer_address_id = existingShipId;
        }
      }

      if (billSnap) {
        const existingBillId = await findMatchingCustomerAddress({
          userId,
          addr: billSnap,
        });
        if (existingBillId) {
          billSnap.source_customer_address_id = existingBillId;
        }
      }

      const created = await orderModel.createOrderFromCart({
        userId,
        placedBy: userId,
        storeId: req.user?.storeId || null,
        items: cart.items,
        shippingAddress: shipSnap,
        billingAddress: billSnap,
        cartId: cart.id,
        cartLabel: cart.cart_label,
        storeType: cart.store_type,
        channel: req.user?.channel || "web",
      });

      if (created.error) {
        return res.status(400).json(formatResponse("error", created.error));
      }

      // ✅ Mark cart as used (soft delete)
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

  /* Record Payment */
  recordPayment: async (req, res) => {
    try {
      const { orderId } = req.params;
      const { amount, paymentMethodCode, paymentRef } = req.body;
      const userId = req.user?.id;

      if (!amount || !paymentMethodCode) {
        return res
          .status(400)
          .json(
            formatResponse("error", "amount and paymentMethodCode required")
          );
      }

      const result = await orderModel.recordPayment({
        orderId,
        userId,
        amount,
        paymentMethodCode,
        paymentRef,
      });

      if (result.error) {
        return res.status(400).json(formatResponse("error", result.error));
      }

      // ✅ If fully paid -> create invoice + PDF
      if (result.payment_status === "paid") {
        const invoice = await orderModel.createInvoiceFromOrder({
          orderId,
          userId,
        });

        if (invoice) {
          // 🔑 Fetch full order details (with items, addresses, store)
          const fullOrder = await orderModel.getOrderById(orderId);
          // enrich with invoice info
          fullOrder.invoice_id = invoice.id;
          fullOrder.invoice_number = invoice.invoice_number;
          fullOrder.invoice_items = fullOrder.items;

          const filePath = path.join(
            __dirname,
            `../../storage/invoices/${invoice.id}.pdf`
          );

          await generateInvoicePDFFile(fullOrder, filePath);
          await orderModel.updateInvoicePDFPath(
            invoice.id,
            `storage/invoices/${invoice.id}.pdf`
          );
        }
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

  /* Get Order */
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

  /* List Orders */
  listOrders: async (req, res) => {
    try {
      const userId = req.user?.id;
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

  /* Cancel Order */
  cancelOrder: async (req, res) => {
    try {
      const { orderId } = req.params;
      const { note } = req.body;

      const result = await orderModel.cancelOrder({
        orderId,
        note,
        changedBy: req.user?.id || 1,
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

  /* Create Shipment */
  createShipment: async (req, res) => {
    try {
      const { orderId } = req.params;
      const { items, carrierCode, trackingNumber } = req.body;

      // Format shipment data
      const shipmentData = {
        items: items || [],
        carrier: carrierCode,
        tracking_number: trackingNumber,
        notes: req.body.notes || null,
      };

      const result = await orderModel.createShipment({
        orderId,
        userId: req.user?.id,
        shipmentData,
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

  /* Update Shipment Status */
  updateShipmentStatus: async (req, res) => {
    try {
      const { shipmentId } = req.params;
      const { status, note } = req.body;

      const result = await orderModel.updateShipmentStatus({
        shipmentId,
        toStatus: status,
        message: note,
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
};

module.exports = checkoutController;

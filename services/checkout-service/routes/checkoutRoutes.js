const express = require("express");
const router = express.Router();
const orderController = require("../controllers/checkoutController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

/* Checkout (create order from cart) */
router.post(
  "/checkout",
  verifyToken,
  verifyPermission("orders", "create"),
  orderController.checkout
);

/* List current user's orders (online) */
router.get(
  "/",
  verifyToken,
  verifyPermission("orders", "view"),
  orderController.listOrders
);

/* Get specific order */
router.get(
  "/:orderId",
  verifyToken,
  verifyPermission("orders", "view"),
  orderController.getOrder
);

/* Record a payment for an order */
router.post(
  "/:orderId/payment",
  verifyToken,
  verifyPermission("orders", "edit"),
  orderController.recordPayment
);

/* Create shipment for an order */
router.post(
  "/:orderId/shipment",
  verifyToken,
  verifyPermission("orders", "edit"),
  orderController.createShipment
);

/* Update shipment status */
router.patch(
  "/shipment/:shipmentId/status",
  verifyToken,
  verifyPermission("orders", "edit"),
  orderController.updateShipmentStatus
);

/* Cancel order */
router.patch(
  "/:orderId/cancel",
  verifyToken,
  verifyPermission("orders", "delete"),
  orderController.cancelOrder
);

module.exports = router;

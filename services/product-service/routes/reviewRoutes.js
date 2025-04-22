const express = require("express");
const router = express.Router();
const reviewController = require("../controllers/reviewController");

const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");

// ✅ Customer submits review
router.post(
  "/",
  verifyToken,
  verifyPermission("review", "create"),
  reviewController.createReview
);

// ✅ Storefront: Get approved reviews for a product
router.get(
  "/product/:productId",
  verifyToken,
  verifyPermission("review", "view"),
  reviewController.getProductReviews
);

// ✅ Admin Panel CRUD for reviews
router.get(
  "/",
  verifyToken,
  verifyPermission("review", "view"),
  reviewController.getAllReviews
);
router.put(
  "/:id",
  verifyToken,
  verifyPermission("review", "edit"),
  reviewController.updateReview
);
router.delete(
  "/:id",
  verifyToken,
  verifyPermission("review", "delete"),
  reviewController.deleteReview
);

module.exports = router;

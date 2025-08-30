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

// ✅ NEW: Get review statistics for a product
router.get(
  "/product/:productId/stats",
  verifyToken,
  verifyPermission("review", "view"),
  reviewController.getReviewStats
);

// ✅ Admin Panel CRUD for reviews
router.get(
  "/",
  verifyToken,
  verifyPermission("review", "view"),
  reviewController.getAllReviews
);

router.get(
  "/:id",
  verifyToken,
  verifyPermission("review", "view"),
  reviewController.getReviewById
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

// ✅ NEW: Admin dashboard stats
router.get(
  "/admin/dashboard/stats",
  verifyToken,
  verifyPermission("review", "view"),
  reviewController.getDashboardStats
);

// ✅ NEW: Bulk update review status
router.patch(
  "/bulk/status",
  verifyToken,
  verifyPermission("review", "edit"),
  reviewController.bulkUpdateStatus
);

module.exports = router;

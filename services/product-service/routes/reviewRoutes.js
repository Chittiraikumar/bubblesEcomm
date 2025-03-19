const express = require("express");
const router = express.Router();
const reviewController = require("../controllers/reviewController");

const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");

// ✅ Customer submits review
router.post("/", verifyToken, reviewController.createReview);

// ✅ Storefront: Get approved reviews for a product
router.get("/product/:productId", reviewController.getProductReviews);

// ✅ Admin Panel CRUD for reviews
router.get("/", verifyToken, verifyPermission("reviews", "view"), reviewController.getAllReviews);
router.put("/:id", verifyToken, verifyPermission("reviews", "edit"), reviewController.updateReview);
router.delete("/:id", verifyToken, verifyPermission("reviews", "delete"), reviewController.deleteReview);

module.exports = router;

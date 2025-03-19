const reviewModel = require("../models/reviewModel");

const reviewController = {
  // ✅ Create Review (Customer-facing)
  createReview: async (req, res) => {
    try {
      const data = {
        product_id: req.body.product_id,
        user_id: req.user.id, // from auth middleware
        rating: req.body.rating,
        comment: req.body.comment,
        status: "pending" // Optional: auto-approve
      };

      if (!data.rating || data.rating < 1 || data.rating > 5) {
        return res.status(400).json({ status: "error", message: "Rating must be between 1 and 5" });
      }

      const review = await reviewModel.createReview(data);

      res.status(201).json({ status: "success", message: "Review submitted for approval", data: review });
    } catch (error) {
      console.error("❌ Create Review Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Get Approved Reviews for Storefront
  getProductReviews: async (req, res) => {
    try {
      const productId = req.params.productId;
      const reviews = await reviewModel.getReviewsByProductId(productId, 'approved');

      res.status(200).json({ status: "success", data: reviews });
    } catch (error) {
      console.error("❌ Get Product Reviews Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Admin: Get All Reviews (filter, paginate)
  getAllReviews: async (req, res) => {
    try {
      const { status, page, limit } = req.query;
      const result = await reviewModel.getAllReviews({ status, page, limit });

      res.status(200).json({ status: "success", data: result.reviews, pagination: result.pagination });
    } catch (error) {
      console.error("❌ Get All Reviews Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Admin: Approve/Reject Review
  updateReview: async (req, res) => {
    try {
      const id = req.params.id;
      const { rating, comment, status } = req.body;

      const updated = await reviewModel.updateReview(id, { rating, comment, status });

      if (!updated) {
        return res.status(404).json({ status: "error", message: "Review not found" });
      }

      res.status(200).json({ status: "success", message: "Review updated successfully" });
    } catch (error) {
      console.error("❌ Update Review Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Admin: Delete Review
  deleteReview: async (req, res) => {
    try {
      const id = req.params.id;

      const deleted = await reviewModel.deleteReview(id);

      if (!deleted) {
        return res.status(404).json({ status: "error", message: "Review not found" });
      }

      res.status(200).json({ status: "success", message: "Review deleted successfully" });
    } catch (error) {
      console.error("❌ Delete Review Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  }
};

module.exports = reviewController;
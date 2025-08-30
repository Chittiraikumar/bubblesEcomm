const reviewModel = require("../models/reviewModel");
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");

// ✅ Async handler wrapper for consistent error handling
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const reviewController = {
  /**
   * ✅ Create Review with Enhanced Validation
   */
  createReview: asyncHandler(async (req, res) => {
    const { product_id, rating, comment } = req.body;
    const user_id = req.user.id;

    // ✅ Input validation
    if (!product_id || !rating) {
      return res
        .status(400)
        .json(formatResponse("error", "product_id and rating are required"));
    }

    // ✅ Validate rating range
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res
        .status(400)
        .json(
          formatResponse("error", "Rating must be an integer between 1 and 5")
        );
    }

    // ✅ Check if user already reviewed this product
    const hasReviewed = await reviewModel.hasUserReviewed(product_id, user_id);
    if (hasReviewed) {
      return res
        .status(409)
        .json(
          formatResponse("error", "You have already reviewed this product")
        );
    }

    const reviewData = {
      product_id,
      user_id,
      rating,
      comment: comment?.trim() || "",
      status: "pending", // All reviews start as pending
    };

    const review = await reviewModel.createReview(reviewData);

    res
      .status(201)
      .json(formatResponse("success", "Review submitted for approval", review));
  }),

  /**
   * ✅ Get Product Reviews with Enhanced Features
   */
  getProductReviews: asyncHandler(async (req, res) => {
    const { productId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 100); // Max 100
    const offset = (page - 1) * limit;
    const includeStats = req.query.include_stats === "true";

    // ✅ Validate product ID
    if (!productId || isNaN(productId)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid product ID is required"));
    }

    const [reviews, stats] = await Promise.all([
      reviewModel.getReviewsByProductId(productId, "approved", limit, offset),
      includeStats
        ? reviewModel.getProductReviewStats(productId)
        : Promise.resolve(null),
    ]);

    const totalReviews = stats ? stats.total_reviews : reviews.length;

    res.status(200).json(
      formatResponse("success", "Product reviews fetched successfully", {
        productId: parseInt(productId),
        reviews,
        ...(stats && { statistics: stats }),
        pagination: {
          currentPage: page,
          pageSize: limit,
          totalItems: totalReviews,
          totalPages: Math.ceil(totalReviews / limit),
          hasNext: page < Math.ceil(totalReviews / limit),
          hasPrev: page > 1,
        },
      })
    );
  }),

  /**
   * ✅ Get All Reviews with Enhanced Filtering
   */
  getAllReviews: asyncHandler(async (req, res) => {
    const { status, rating, product_id, user_id, page, limit } = req.query;

    // ✅ Validate rating if provided
    if (rating && (isNaN(rating) || rating < 1 || rating > 5)) {
      return res
        .status(400)
        .json(formatResponse("error", "Rating must be between 1 and 5"));
    }

    // ✅ Validate status if provided
    const validStatuses = ["pending", "approved", "rejected"];
    if (status && !validStatuses.includes(status)) {
      return res
        .status(400)
        .json(
          formatResponse(
            "error",
            `Status must be one of: ${validStatuses.join(", ")}`
          )
        );
    }

    const result = await reviewModel.getAllReviews({
      status,
      rating: rating ? parseInt(rating) : undefined,
      product_id: product_id ? parseInt(product_id) : undefined,
      user_id: user_id ? parseInt(user_id) : undefined,
      page: page ? parseInt(page) : 1,
      limit: limit ? parseInt(limit) : 10,
    });

    res
      .status(200)
      .json(formatResponse("success", "Reviews fetched successfully", result));
  }),

  /**
   * ✅ Get Review by ID with Enhanced Response
   */
  getReviewById: asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid review ID is required"));
    }

    const review = await reviewModel.getReviewById(id);

    if (!review) {
      return res.status(404).json(formatResponse("error", "Review not found"));
    }

    res
      .status(200)
      .json(formatResponse("success", "Review fetched successfully", review));
  }),

  /**
   * ✅ Update Review with Enhanced Validation
   */
  updateReview: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { rating, comment, status } = req.body;

    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid review ID is required"));
    }

    // ✅ Validate rating if provided
    if (
      rating !== undefined &&
      (!Number.isInteger(rating) || rating < 1 || rating > 5)
    ) {
      return res
        .status(400)
        .json(
          formatResponse("error", "Rating must be an integer between 1 and 5")
        );
    }

    // ✅ Validate status if provided
    const validStatuses = ["pending", "approved", "rejected"];
    if (status && !validStatuses.includes(status)) {
      return res
        .status(400)
        .json(
          formatResponse(
            "error",
            `Status must be one of: ${validStatuses.join(", ")}`
          )
        );
    }

    // ✅ Check if review exists
    const existingReview = await reviewModel.getReviewById(id);
    if (!existingReview) {
      return res.status(404).json(formatResponse("error", "Review not found"));
    }

    const updateData = {};
    if (rating !== undefined) updateData.rating = rating;
    if (comment !== undefined) updateData.comment = comment.trim();
    if (status !== undefined) updateData.status = status;

    const result = await reviewModel.updateReview(id, updateData);

    if (!result.success) {
      return res
        .status(400)
        .json(formatResponse("error", result.message || "Update failed"));
    }

    res.status(200).json(
      formatResponse("success", "Review updated successfully", {
        reviewId: parseInt(id),
        affectedRows: result.affectedRows,
      })
    );
  }),

  /**
   * ✅ Delete Review with Enhanced Options
   */
  deleteReview: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { hard_delete } = req.query; // Optional: hard delete vs soft delete

    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid review ID is required"));
    }

    // ✅ Check if review exists
    const existingReview = await reviewModel.getReviewById(id);
    if (!existingReview) {
      return res.status(404).json(formatResponse("error", "Review not found"));
    }

    let deleted;
    if (hard_delete === "true") {
      deleted = await reviewModel.deleteReview(id);
    } else {
      deleted = await reviewModel.softDeleteReview(id);
    }

    if (!deleted) {
      return res
        .status(500)
        .json(formatResponse("error", "Failed to delete review"));
    }

    res.status(200).json(
      formatResponse("success", "Review deleted successfully", {
        deletionType: hard_delete === "true" ? "hard" : "soft",
      })
    );
  }),

  /**
   * ✅ Get Review Statistics
   */
  getReviewStats: asyncHandler(async (req, res) => {
    const { productId } = req.params;

    if (!productId || isNaN(productId)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid product ID is required"));
    }

    const stats = await reviewModel.getProductReviewStats(productId);

    res
      .status(200)
      .json(
        formatResponse(
          "success",
          "Review statistics fetched successfully",
          stats
        )
      );
  }),

  /**
   * ✅ Get Review Dashboard Stats (Admin)
   */
  getDashboardStats: asyncHandler(async (req, res) => {
    const statusCounts = await reviewModel.getReviewsCountByStatus();

    res.status(200).json(
      formatResponse("success", "Dashboard statistics fetched successfully", {
        reviewCounts: statusCounts,
        totalReviews: Object.values(statusCounts).reduce(
          (sum, count) => sum + count,
          0
        ),
      })
    );
  }),

  /**
   * ✅ Bulk Update Review Status (Admin)
   */
  bulkUpdateStatus: asyncHandler(async (req, res) => {
    const { review_ids, status } = req.body;

    if (!Array.isArray(review_ids) || review_ids.length === 0) {
      return res
        .status(400)
        .json(
          formatResponse(
            "error",
            "review_ids array is required and cannot be empty"
          )
        );
    }

    const validStatuses = ["pending", "approved", "rejected"];
    if (!status || !validStatuses.includes(status)) {
      return res
        .status(400)
        .json(
          formatResponse(
            "error",
            `Status must be one of: ${validStatuses.join(", ")}`
          )
        );
    }

    // ✅ Validate all IDs are numbers
    const invalidIds = review_ids.filter((id) => isNaN(id));
    if (invalidIds.length > 0) {
      return res
        .status(400)
        .json(formatResponse("error", "All review IDs must be valid numbers"));
    }

    const result = await reviewModel.bulkUpdateStatus(review_ids, status);

    res.status(200).json(
      formatResponse("success", "Reviews updated successfully", {
        requestedCount: review_ids.length,
        updatedCount: result.updatedCount,
        status,
      })
    );
  }),
};

module.exports = reviewController;

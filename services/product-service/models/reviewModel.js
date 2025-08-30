const pool = require("../database/db-config");

const reviewModel = {
  /**
   * ✅ Create Review with Enhanced Security and Validation
   */
  createReview: async (data) => {
    try {
      // ✅ Use execute() for prepared statements (SQL injection protection)
      const [result] = await pool.execute(
        `INSERT INTO product_reviews (product_id, user_id, rating, comment, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
        [
          data.product_id,
          data.user_id,
          data.rating,
          data.comment || "",
          data.status || "pending",
        ]
      );

      return {
        reviewId: result.insertId,
        success: true,
      };
    } catch (error) {
      console.error("❌ Error creating review:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Reviews by Product ID with Enhanced Features
   */
  getReviewsByProductId: async (
    productId,
    status = "approved",
    limit = 50,
    offset = 0
  ) => {
    try {
      const [reviews] = await pool.execute(
        `SELECT pr.*, u.name as reviewer_name, u.email as reviewer_email
         FROM product_reviews pr
         LEFT JOIN users u ON pr.user_id = u.id
         WHERE pr.product_id = ? AND pr.status = ?
         ORDER BY pr.created_at DESC
         LIMIT ? OFFSET ?`,
        [productId, status, limit, offset]
      );
      return reviews;
    } catch (error) {
      console.error("❌ Error fetching reviews by product ID:", error);
      throw error;
    }
  },

  /**
   * ✅ Get All Reviews with Enhanced Pagination and Filtering
   */
  getAllReviews: async ({
    status,
    rating,
    product_id,
    user_id,
    page = 1,
    limit = 10,
  }) => {
    try {
      const offset = (page - 1) * limit;
      const filters = [];
      const whereConditions = [];

      // ✅ Build dynamic WHERE clause
      if (status) {
        whereConditions.push("pr.status = ?");
        filters.push(status);
      }
      if (rating) {
        whereConditions.push("pr.rating = ?");
        filters.push(rating);
      }
      if (product_id) {
        whereConditions.push("pr.product_id = ?");
        filters.push(product_id);
      }
      if (user_id) {
        whereConditions.push("pr.user_id = ?");
        filters.push(user_id);
      }

      const whereClause =
        whereConditions.length > 0
          ? `WHERE ${whereConditions.join(" AND ")}`
          : "";

      // ✅ Get reviews with user and product information
      const [reviews] = await pool.execute(
        `SELECT pr.*, u.name as reviewer_name, u.email as reviewer_email, 
                p.name as product_name
         FROM product_reviews pr
         LEFT JOIN users u ON pr.user_id = u.id
         LEFT JOIN products p ON pr.product_id = p.id
         ${whereClause}
         ORDER BY pr.created_at DESC
         LIMIT ? OFFSET ?`,
        [...filters, parseInt(limit), parseInt(offset)]
      );

      // ✅ Get total count for pagination
      const [[{ count }]] = await pool.execute(
        `SELECT COUNT(*) AS count FROM product_reviews pr ${whereClause}`,
        filters
      );

      return {
        reviews,
        pagination: {
          total: count,
          page: parseInt(page),
          limit: parseInt(limit),
          pages: Math.ceil(count / limit),
          hasNext: page < Math.ceil(count / limit),
          hasPrev: page > 1,
        },
      };
    } catch (error) {
      console.error("❌ Error fetching all reviews:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Review by ID with Enhanced Data
   */
  getReviewById: async (id) => {
    try {
      const [reviews] = await pool.execute(
        `SELECT pr.*, u.name as reviewer_name, u.email as reviewer_email,
                p.name as product_name
         FROM product_reviews pr
         LEFT JOIN users u ON pr.user_id = u.id
         LEFT JOIN products p ON pr.product_id = p.id
         WHERE pr.id = ?
         LIMIT 1`,
        [id]
      );
      return reviews[0] || null;
    } catch (error) {
      console.error("❌ Error fetching review by ID:", error);
      throw error;
    }
  },

  /**
   * ✅ Update Review with Enhanced Validation
   */
  updateReview: async (id, data) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // ✅ Check if review exists
      const [existingReview] = await connection.execute(
        `SELECT id FROM product_reviews WHERE id = ?`,
        [id]
      );

      if (existingReview.length === 0) {
        throw new Error("Review not found");
      }

      // ✅ Build dynamic update query
      const fields = [];
      const values = [];

      if (data.rating !== undefined) {
        fields.push("rating = ?");
        values.push(data.rating);
      }
      if (data.comment !== undefined) {
        fields.push("comment = ?");
        values.push(data.comment);
      }
      if (data.status !== undefined) {
        fields.push("status = ?");
        values.push(data.status);
      }

      if (fields.length === 0) {
        return {
          success: false,
          message: "No fields to update",
        };
      }

      fields.push("updated_at = NOW()");
      values.push(id);

      const [result] = await connection.execute(
        `UPDATE product_reviews SET ${fields.join(", ")} WHERE id = ?`,
        values
      );

      await connection.commit();

      return {
        success: result.affectedRows > 0,
        affectedRows: result.affectedRows,
      };
    } catch (error) {
      await connection.rollback();
      console.error("❌ Error updating review:", error);
      throw error;
    } finally {
      connection.release();
    }
  },

  /**
   * ✅ Soft Delete Review (Recommended)
   */
  softDeleteReview: async (id) => {
    try {
      const [result] = await pool.execute(
        `UPDATE product_reviews 
         SET status = 'deleted', updated_at = NOW() 
         WHERE id = ? AND status != 'deleted'`,
        [id]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error("❌ Error soft deleting review:", error);
      throw error;
    }
  },

  /**
   * ✅ Hard Delete Review (Use with caution)
   */
  deleteReview: async (id) => {
    try {
      const [result] = await pool.execute(
        `DELETE FROM product_reviews WHERE id = ?`,
        [id]
      );
      return result.affectedRows > 0;
    } catch (error) {
      console.error("❌ Error deleting review:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Product Review Statistics
   */
  getProductReviewStats: async (productId) => {
    try {
      const [stats] = await pool.execute(
        `SELECT 
           COUNT(*) as total_reviews,
           AVG(rating) as average_rating,
           COUNT(CASE WHEN rating = 5 THEN 1 END) as five_star,
           COUNT(CASE WHEN rating = 4 THEN 1 END) as four_star,
           COUNT(CASE WHEN rating = 3 THEN 1 END) as three_star,
           COUNT(CASE WHEN rating = 2 THEN 1 END) as two_star,
           COUNT(CASE WHEN rating = 1 THEN 1 END) as one_star
         FROM product_reviews 
         WHERE product_id = ? AND status = 'approved'`,
        [productId]
      );

      const result = stats[0];
      return {
        ...result,
        average_rating: parseFloat(result.average_rating || 0).toFixed(1),
        rating_distribution: {
          5: result.five_star,
          4: result.four_star,
          3: result.three_star,
          2: result.two_star,
          1: result.one_star,
        },
      };
    } catch (error) {
      console.error("❌ Error fetching review stats:", error);
      throw error;
    }
  },

  /**
   * ✅ Check if User Already Reviewed Product
   */
  hasUserReviewed: async (productId, userId) => {
    try {
      const [reviews] = await pool.execute(
        `SELECT COUNT(*) as count 
         FROM product_reviews 
         WHERE product_id = ? AND user_id = ? AND status != 'deleted'`,
        [productId, userId]
      );
      return reviews[0].count > 0;
    } catch (error) {
      console.error("❌ Error checking user review:", error);
      throw error;
    }
  },

  /**
   * ✅ Get Reviews Count by Status
   */
  getReviewsCountByStatus: async () => {
    try {
      const [counts] = await pool.execute(
        `SELECT status, COUNT(*) as count 
         FROM product_reviews 
         WHERE status != 'deleted'
         GROUP BY status`
      );

      const result = {
        pending: 0,
        approved: 0,
        rejected: 0,
      };

      counts.forEach((row) => {
        result[row.status] = row.count;
      });

      return result;
    } catch (error) {
      console.error("❌ Error getting review counts:", error);
      throw error;
    }
  },

  /**
   * ✅ Bulk Update Review Status
   */
  bulkUpdateStatus: async (reviewIds, status) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      if (!Array.isArray(reviewIds) || reviewIds.length === 0) {
        throw new Error("No review IDs provided");
      }

      const placeholders = reviewIds.map(() => "?").join(",");
      const [result] = await connection.execute(
        `UPDATE product_reviews 
         SET status = ?, updated_at = NOW() 
         WHERE id IN (${placeholders}) AND status != 'deleted'`,
        [status, ...reviewIds]
      );

      await connection.commit();
      return {
        success: true,
        updatedCount: result.affectedRows,
      };
    } catch (error) {
      await connection.rollback();
      console.error("❌ Error bulk updating reviews:", error);
      throw error;
    } finally {
      connection.release();
    }
  },
};

module.exports = reviewModel;

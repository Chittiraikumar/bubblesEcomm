const pool = require("../../../database/db-config");

const reviewModel = {
  // ✅ Create Review
  createReview: async (data) => {
    const [result] = await pool.query(
      `INSERT INTO product_reviews (product_id, user_id, rating, comment, status)
       VALUES (?, ?, ?, ?, ?)`,
      [
        data.product_id,
        data.user_id,
        data.rating,
        data.comment || "",
        data.status || "pending"
      ]
    );
    return { reviewId: result.insertId };
  },

  // ✅ Get Reviews by Product ID
  getReviewsByProductId: async (productId, status = 'approved') => {
    const [reviews] = await pool.query(
      `SELECT * FROM product_reviews WHERE product_id = ? AND status = ? ORDER BY created_at DESC`,
      [productId, status]
    );
    return reviews;
  },

  // ✅ Get All Reviews (Admin Panel with filters)
  getAllReviews: async ({ status, page = 1, limit = 10 }) => {
    const offset = (page - 1) * limit;
    const whereClause = status ? `WHERE status = ?` : "";
    const values = status ? [status] : [];

    const [reviews] = await pool.query(
      `SELECT * FROM product_reviews ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...values, Number(limit), Number(offset)]
    );

    const [[{ count }]] = await pool.query(
      `SELECT COUNT(*) AS count FROM product_reviews ${whereClause}`,
      values
    );

    return {
      reviews,
      pagination: {
        total: count,
        page: Number(page),
        limit: Number(limit),
        pages: Math.ceil(count / limit)
      }
    };
  },

  // ✅ Get Review by ID
  getReviewById: async (id) => {
    const [reviews] = await pool.query(
      `SELECT * FROM product_reviews WHERE id = ?`,
      [id]
    );
    return reviews[0] || null;
  },

  // ✅ Update Review (Status, Comment, Rating)
  updateReview: async (id, data) => {
    const [result] = await pool.query(
      `UPDATE product_reviews SET rating = ?, comment = ?, status = ? WHERE id = ?`,
      [
        data.rating,
        data.comment || "",
        data.status,
        id
      ]
    );
    return result.affectedRows > 0;
  },

  // ✅ Delete Review (Soft delete not implemented here)
  deleteReview: async (id) => {
    const [result] = await pool.query(
      `DELETE FROM product_reviews WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }
};

module.exports = reviewModel;
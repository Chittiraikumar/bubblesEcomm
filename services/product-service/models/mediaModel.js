const pool = require("../database/db-config");

const mediaModel = {
  // ✅ Create Media
  createMedia: async (data) => {
    const [result] = await pool.query(
      `INSERT INTO product_media (product_id, url, type, is_primary)
       VALUES (?, ?, ?, ?)`,
      [
        data.product_id,
        data.url,
        data.type || "image",
        data.is_primary || false,
      ]
    );
    return { mediaId: result.insertId };
  },

  getMediaByURL: async (productId, mediaUrl) => {
    try {
      const [rows] = await pool.query(
        `SELECT * FROM product_media WHERE product_id = ? AND url = ? AND status != 'deleted'`,
        [productId, mediaUrl]
      );
      return rows[0] || null;
    } catch (error) {
      console.error("❌ Error in getMediaByURL:", error);
      throw error;
    }
  },

  // ✅ Get Media by ID
  getMediaById: async (id) => {
    const [media] = await pool.query(
      `SELECT * FROM product_media WHERE id = ?`,
      [id]
    );
    return media[0] || null;
  },

  getAllMediaURLsByProductId: async (productId) => {
    const [rows] = await pool.query(
      `SELECT * FROM product_media WHERE product_id = ? AND status != 'deleted'`,
      [productId]
    );
    return rows;
  },

  // ✅ Update Media
  updateMedia: async (id, data) => {
    try {
      const fields = [];
      const values = [];

      if (data.url !== undefined) {
        fields.push("url = ?");
        values.push(data.url);
      }
      if (data.type !== undefined) {
        fields.push("type = ?");
        values.push(data.type);
      }
      if (data.is_primary !== undefined) {
        fields.push("is_primary = ?");
        values.push(data.is_primary);
      }
      if (data.status !== undefined) {
        fields.push("status = ?");
        values.push(data.status);
      }

      if (fields.length === 0) return false;

      values.push(id);
      const query = `UPDATE product_media SET ${fields.join(
        ", "
      )} WHERE id = ?`;
      const [result] = await pool.query(query, values);

      return result.affectedRows > 0;
    } catch (error) {
      console.error("❌ Error updating media:", error);
      throw new Error("Failed to update media.");
    }
  },

  // ✅ Soft delete media
  softDeleteMedia: async (id) => {
    const [result] = await pool.query(
      `UPDATE product_media SET status = 'deleted' WHERE product_id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  },

  // Ensure this function exists
  deleteAllMediaByProductId: async (productId) => {
    const [result] = await pool.query(
      `UPDATE product_media SET status = 'deleted' WHERE product_id = ?`,
      [productId]
    );
    return result.affectedRows;
  },
  getMediaByProductId: async (productId) => {
    const [media] = await pool.query(
      `SELECT * FROM product_media WHERE product_id = ? AND status != 'deleted'`,
      [productId]
    );
    return media;
  },

  // ✅ Delete Media
  deleteMedia: async (id) => {
    const [result] = await pool.query(
      `DELETE FROM product_media WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  },
};

module.exports = mediaModel;

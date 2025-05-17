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

  // ✅ Get Media by ID
  getMediaById: async (id) => {
    const [media] = await pool.query(
      `SELECT * FROM product_media WHERE id = ?`,
      [id]
    );
    return media[0] || null;
  },

  // ✅ Get Media by Product ID
  getMediaByProductId: async (productId) => {
    const [media] = await pool.query(
      `SELECT * FROM product_media WHERE product_id = ? AND status != 'deleted'`,
      [productId]
    );
    return media;
  },

  // ✅ Update Media
  updateMedia: async (id, data) => {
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
    const query = `UPDATE product_media SET ${fields.join(", ")} WHERE id = ?`;
    const [result] = await pool.query(query, values);

    return result.affectedRows > 0;
  },

  // ✅ Soft delete by ID
  softDeleteMediaById: async (id) => {
    const [result] = await pool.query(
      `UPDATE product_media SET status = 'deleted' WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  },

  // ✅ Soft delete all media for a product
  deleteAllMediaByProductId: async (productId) => {
    const [result] = await pool.query(
      `UPDATE product_media SET status = 'deleted' WHERE product_id = ?`,
      [productId]
    );
    return result.affectedRows;
  },

  // ✅ Get by URL
  getMediaByURL: async (productId, mediaUrl) => {
    const [rows] = await pool.query(
      `SELECT * FROM product_media WHERE product_id = ? AND url = ? AND status != 'deleted'`,
      [productId, mediaUrl]
    );
    return rows[0] || null;
  },

  // Optional hard delete (not used)
  deleteMedia: async (id) => {
    const [result] = await pool.query(
      `DELETE FROM product_media WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  },
};

module.exports = mediaModel;

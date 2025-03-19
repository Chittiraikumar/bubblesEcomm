const pool = require("../../../database/db-config");

const mediaModel = {
  // ✅ Create Media
  createMedia: async (data) => {
    const [result] = await pool.query(
      `INSERT INTO product_media (product_id, url, type, is_primary)
       VALUES (?, ?, ?, ?)`,
      [
        data.product_id,
        data.url,
        data.type || 'image',
        data.is_primary || false
      ]
    );
    return { mediaId: result.insertId };
  },

  // ✅ Get Media by Product ID
  getMediaByProductId: async (productId) => {
    const [media] = await pool.query(
      `SELECT * FROM product_media WHERE product_id = ?`,
      [productId]
    );
    return media;
  },

  // ✅ Get Media by ID
  getMediaById: async (id) => {
    const [media] = await pool.query(
      `SELECT * FROM product_media WHERE id = ?`,
      [id]
    );
    return media[0] || null;
  },

  // ✅ Update Media
  updateMedia: async (id, data) => {
    const [result] = await pool.query(
      `UPDATE product_media
       SET url = ?, type = ?, is_primary = ?
       WHERE id = ?`,
      [
        data.url,
        data.type || 'image',
        data.is_primary || false,
        id
      ]
    );
    return result.affectedRows > 0;
  },

  // ✅ Delete Media
  deleteMedia: async (id) => {
    const [result] = await pool.query(
      `DELETE FROM product_media WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }
};

module.exports = mediaModel;
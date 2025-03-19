const pool = require("../../../database/db-config");

const variantModel = {
  // ✅ Create Variant
  createVariant: async (data) => {
    const [result] = await pool.query(
      `INSERT INTO product_variants (product_id, sku, price, online_stock, offline_stock, weight, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        data.product_id,
        data.sku,
        data.price,
        data.online_stock || 0,
        data.offline_stock || 0,
        data.weight || 0,
        data.status || 'active'
      ]
    );
    return { variantId: result.insertId };
  },

  // ✅ Get Variants by Product ID
  getVariantsByProductId: async (productId) => {
    const [variants] = await pool.query(
      `SELECT * FROM product_variants WHERE product_id = ? AND status != 'deleted'`,
      [productId]
    );
    return variants;
  },

  // ✅ Get Variant by ID
  getVariantById: async (id) => {
    const [variants] = await pool.query(
      `SELECT * FROM product_variants WHERE id = ? AND status != 'deleted'`,
      [id]
    );
    return variants[0] || null;
  },

  // ✅ Update Variant
  updateVariant: async (id, data) => {
    const [result] = await pool.query(
      `UPDATE product_variants
       SET sku = ?, price = ?, online_stock = ?, offline_stock = ?, weight = ?, status = ?
       WHERE id = ?`,
      [
        data.sku,
        data.price,
        data.online_stock || 0,
        data.offline_stock || 0,
        data.weight || 0,
        data.status,
        id
      ]
    );
    return result.affectedRows > 0;
  },

  // ✅ Delete Variant (Soft Delete)
  deleteVariant: async (id) => {
    const [result] = await pool.query(
      `UPDATE product_variants SET status = 'deleted' WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  },

  deleteAllVariantsByProductId: async (productId) => {
    const [result] = await pool.query(
      `DELETE FROM product_variants WHERE product_id = ?`,
      [productId]
    );
    return result.affectedRows;
  }
  
};

module.exports = variantModel;
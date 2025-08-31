const { prodPool } = require("../database/db-config");

/**
 * Checks if a product variant exists in the product DB
 * @param {number} variantId - ID of the product variant to check
 * @returns {Promise} - True if exists, false otherwise
 */
async function validateProductVariant(variantId) {
  const connection = await prodPool.getConnection();
  try {
    // ✅ No USE statement needed - prodPool is already connected to product DB
    const [rows] = await connection.query(
      `SELECT id FROM product_variants WHERE id = ? LIMIT 1`,
      [variantId]
    );
    return rows.length > 0;
  } catch (error) {
    console.error("❌ Error validating product_variant_id:", error);
    return false;
  } finally {
    connection.release();
  }
}

module.exports = { validateProductVariant };

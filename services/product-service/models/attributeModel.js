const pool = require("../../../database/db-config");

const attributeModel = {
  // ✅ Create Attribute
  createAttribute: async (data) => {
    const [result] = await pool.query(
      `INSERT INTO product_attributes (product_id, attribute_name, attribute_value, unit)
       VALUES (?, ?, ?, ?)`,
      [
        data.product_id,
        data.attribute_name,
        data.attribute_value,
        data.unit || null
      ]
    );
    return { attributeId: result.insertId };
  },

  // ✅ Get Attributes by Product ID
  getAttributesByProductId: async (productId) => {
    const [attributes] = await pool.query(
      `SELECT * FROM product_attributes WHERE product_id = ?`,
      [productId]
    );
    return attributes;
  },

  // ✅ Get Attribute by ID
  getAttributeById: async (id) => {
    const [attributes] = await pool.query(
      `SELECT * FROM product_attributes WHERE id = ?`,
      [id]
    );
    return attributes[0] || null;
  },

  // ✅ Update Attribute
  updateAttribute: async (id, data) => {
    const [result] = await pool.query(
      `UPDATE product_attributes
       SET attribute_name = ?, attribute_value = ?, unit = ?
       WHERE id = ?`,
      [
        data.attribute_name,
        data.attribute_value,
        data.unit || null,
        id
      ]
    );
    return result.affectedRows > 0;
  },

  // ✅ Delete Attribute
  deleteAttribute: async (id) => {
    const [result] = await pool.query(
      `DELETE FROM product_attributes WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  },

  deleteAllAttributesByProductId: async (productId) => {
    const [result] = await pool.query(
      `DELETE FROM product_attributes WHERE product_id = ?`,
      [productId]
    );
    return result.affectedRows;
  }
    
};

module.exports = attributeModel;
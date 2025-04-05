const pool = require("../database/db-config");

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
        data.unit || null,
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
  getAttributeByName: async (productId, attributeName) => {
    const [rows] = await pool.query(
      `SELECT * FROM product_attributes 
     WHERE product_id = ? AND attribute_name = ? AND status != 'deleted' 
     LIMIT 1`,
      [productId, attributeName]
    );
    return rows[0] || null;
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
    const fields = [];
    const values = [];

    if (data.attribute_name !== undefined) {
      fields.push("attribute_name = ?");
      values.push(data.attribute_name);
    }
    if (data.attribute_value !== undefined) {
      fields.push("attribute_value = ?");
      values.push(data.attribute_value);
    }
    if (data.unit !== undefined) {
      fields.push("unit = ?");
      values.push(data.unit);
    }
    if (data.status !== undefined) {
      fields.push("status = ?");
      values.push(data.status);
    }

    if (fields.length === 0) return false;

    values.push(id);
    const query = `UPDATE product_attributes SET ${fields.join(
      ", "
    )} WHERE id = ?`;
    const [result] = await pool.query(query, values);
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
  },
};

module.exports = attributeModel;

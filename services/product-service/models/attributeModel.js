const pool = require("../database/db-config");

const attributeModel = {
  // ✅ Create Attribute for Variant
  createAttribute: async (data) => {
    const [result] = await pool.query(
      `INSERT INTO product_attributes (variant_id, attribute_name, attribute_value, unit)
       VALUES (?, ?, ?, ?)`,
      [
        data.variant_id,
        data.attribute_name,
        data.attribute_value,
        data.unit || null,
      ]
    );
    return { attributeId: result.insertId };
  },

  // ✅ Get Attributes by Variant ID
  getAttributesByVariantId: async (variantId) => {
    const [attributes] = await pool.query(
      `SELECT * FROM product_attributes WHERE variant_id = ?`,
      [variantId]
    );
    return attributes;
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
  softDeleteAllAttributesByVariantIds: async (variantIds) => {
    if (variantIds.length === 0) return;
    await pool.query(
      `UPDATE product_attributes SET status = 'deleted' WHERE variant_id IN (?)`,
      [variantIds]
    );
  },

  deleteAllAttributesByVariantId: async (variantId) => {
    const [result] = await pool.query(
      `DELETE FROM product_attributes WHERE variant_id = ?`,
      [variantId]
    );
    return result.affectedRows;
  },
};

module.exports = attributeModel;

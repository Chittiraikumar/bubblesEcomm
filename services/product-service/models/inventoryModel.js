const pool = require("../../../database/db-config");

const inventoryModel = {
  // ✅ Create Inventory Record
  createInventory: async (data) => {
    const [result] = await pool.query(
      `INSERT INTO product_inventory (product_id, variant_id, store_type, stock_in, stock_out, current_stock)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        data.product_id,
        data.variant_id,
        data.store_type || 'online',
        data.stock_in || 0,
        data.stock_out || 0,
        data.current_stock || 0
      ]
    );
    return { inventoryId: result.insertId };
  },

  // ✅ Get Inventory by Variant ID
  getInventoryByVariantId: async (variantId) => {
    const [inventory] = await pool.query(
      `SELECT * FROM product_inventory WHERE variant_id = ?`,
      [variantId]
    );
    return inventory;
  },

  // ✅ Get Inventory by ID
  getInventoryById: async (id) => {
    const [inventory] = await pool.query(
      `SELECT * FROM product_inventory WHERE id = ?`,
      [id]
    );
    return inventory[0] || null;
  },

  // ✅ Update Inventory Record (stock_in / stock_out / current_stock)
  updateInventory: async (id, data) => {
    const [result] = await pool.query(
      `UPDATE product_inventory
       SET stock_in = ?, stock_out = ?, current_stock = ?, store_type = ?
       WHERE id = ?`,
      [
        data.stock_in || 0,
        data.stock_out || 0,
        data.current_stock || 0,
        data.store_type || 'online',
        id
      ]
    );
    return result.affectedRows > 0;
  },

  // ✅ Delete Inventory Record
  deleteInventory: async (id) => {
    const [result] = await pool.query(
      `DELETE FROM product_inventory WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }
};

module.exports = inventoryModel;
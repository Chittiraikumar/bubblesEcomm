const pool = require("../database/db-config");

const inventoryModel = {
  // ✅ Create Inventory Record
  createInventory: async (data) => {
    const [result] = await pool.query(
      `INSERT INTO product_inventory 
        (product_id, variant_id, store_type, stock_in, stock_out, transaction_type)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        data.product_id,
        data.variant_id,
        data.store_type || "online",
        data.stock_in || 0,
        data.stock_out || 0,
        data.transaction_type || "restock",
      ]
    );
    return { inventoryId: result.insertId };
  },

  // ✅ Get All Inventory
  getAllInventory: async () => {
    const [inventory] = await pool.query(
      `SELECT * FROM product_inventory ORDER BY created_at DESC`
    );
    return inventory;
  },

  // ✅ Get Inventory by Variant ID (all store types)
  getInventoryByVariantId: async (variantId) => {
    const [inventory] = await pool.query(
      `SELECT * FROM product_inventory 
       WHERE variant_id = ? 
       ORDER BY created_at DESC`,
      [variantId]
    );
    return inventory;
  },

  // ✅ Get Inventory by Variant ID and Store Type
  getInventoryByVariantAndStoreType: async (
    variantId,
    storeType = "online"
  ) => {
    const [inventory] = await pool.query(
      `SELECT * FROM product_inventory 
       WHERE variant_id = ? AND store_type = ? 
       ORDER BY created_at DESC`,
      [variantId, storeType]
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

  // ✅ Update Inventory Record (editable fields)
  updateInventory: async (id, data) => {
    const [result] = await pool.query(
      `UPDATE product_inventory
       SET stock_in = ?, stock_out = ?, 
           store_type = ?, transaction_type = ?
       WHERE id = ?`,
      [
        data.stock_in,
        data.stock_out,
        data.store_type || "online",
        data.transaction_type || "restock",
        id,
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
  },
};

module.exports = inventoryModel;

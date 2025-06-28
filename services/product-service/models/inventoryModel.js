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

  // ✅ Get Available Inventory (stock_in - stock_out)
  getAvailableInventory: async (variantId) => {
    const [rows] = await pool.query(
      `
      SELECT store_type, 
             SUM(stock_in) - SUM(stock_out) AS available_stock
      FROM product_inventory
      WHERE variant_id = ?
      GROUP BY store_type
    `,
      [variantId]
    );

    const stockMap = {
      online: 0,
      offline: 0,
    };

    for (const row of rows) {
      const type = row.store_type?.toLowerCase();
      if (type === "online" || type === "offline") {
        stockMap[type] = row.available_stock || 0;
      }
    }

    return stockMap;
  },

  getInventorySummaryByTypeForAllStores: async (variantId) => {
    const [rows] = await pool.query(
      `
      SELECT store_type, transaction_type, 
             SUM(stock_in - stock_out) AS quantity
      FROM product_inventory
      WHERE variant_id = ?
      GROUP BY store_type, transaction_type
    `,
      [variantId]
    );

    const summary = {
      online: { restock: 0, sale: 0, returned: 0, damaged: 0 },
      offline: { restock: 0, sale: 0, returned: 0, damaged: 0 },
    };

    const typeMap = {
      restock: "restock",
      sale: "sale",
      returned: "returned",
      return: "returned", // handle alias
      damaged: "damaged",
      damage: "damaged", // handle alias
    };

    for (const row of rows) {
      if (!row.store_type || !row.transaction_type) continue;
      const store = String(row.store_type).toLowerCase();
      const rawType = String(row.transaction_type).toLowerCase();
      const type = typeMap[rawType];

      if (summary[store] && type && summary[store].hasOwnProperty(type)) {
        summary[store][type] += Number(row.quantity) || 0;
      }
    }

    return summary;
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

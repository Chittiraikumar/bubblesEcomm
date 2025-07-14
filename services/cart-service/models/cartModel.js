const pool = require("../database/db-config");
const { v4: uuidv4 } = require("uuid");

const cartModel = {
  createCart: async (userId) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);
      console.log(
        "Creating cart for user:",
        await connection.query(`USE ${process.env.DB_NAME}`)
      );
      const uuid = uuidv4();
      const [result] = await connection.query(
        `INSERT INTO carts (uuid, user_id) VALUES (?, ?)`,
        [uuid, userId]
      );
      return { id: result.insertId, uuid };
    } finally {
      connection.release();
    }
  },

  getCartByUserId: async (userId) => {
    const connection = await pool.getConnection();

    try {
      await connection.query(`USE ${process.env.DB_NAME}`);

      const [carts] = await connection.query(
        `SELECT * FROM carts WHERE user_id = ? ORDER BY created_at DESC LIMIT 1`,
        [userId]
      );
      if (!carts.length) return null;

      const [items] = await connection.query(
        `SELECT * FROM cart_items WHERE cart_id = ?`,
        [carts[0].id]
      );

      return { ...carts[0], items };
    } finally {
      connection.release();
    }
  },

  getCartItemById: async (itemId) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);
      const [rows] = await connection.query(
        `SELECT * FROM cart_items WHERE id = ?`,
        [itemId]
      );
      return rows[0] || null;
    } finally {
      connection.release();
    }
  },

  addItemToCart: async (
    cartId,
    productId,
    productUUID,
    variantId,
    quantity
  ) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);
      const [existing] = await connection.query(
        `SELECT id FROM cart_items WHERE cart_id = ? AND product_variant_id = ?`,
        [cartId, variantId]
      );

      if (existing.length) {
        await connection.query(
          `UPDATE cart_items SET quantity = quantity + ? WHERE id = ?`,
          [quantity, existing[0].id]
        );
      } else {
        await connection.query(
          `INSERT INTO cart_items (cart_id, product_id, product_uuid, product_variant_id, quantity) VALUES (?, ?, ?, ?, ?)`,
          [cartId, productId, productUUID, variantId, quantity]
        );
      }
    } finally {
      connection.release();
    }
  },

  updateItemQuantity: async (itemId, quantity) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);
      await connection.query(
        `UPDATE cart_items SET quantity = ? WHERE id = ?`,
        [quantity, itemId]
      );
    } finally {
      connection.release();
    }
  },

  deleteItem: async (itemId) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);
      await connection.query(`DELETE FROM cart_items WHERE id = ?`, [itemId]);
    } finally {
      connection.release();
    }
  },

  clearCart: async (cartId) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);
      await connection.query(`DELETE FROM cart_items WHERE cart_id = ?`, [
        cartId,
      ]);
    } finally {
      connection.release();
    }
  },
};

module.exports = cartModel;

const pool = require("../database/db-config");
const { v4: uuidv4 } = require("uuid");

const cartModel = {
  createCart: async (userId) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);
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

      // 1️⃣ Fetch the active cart
      const [carts] = await connection.query(
        `SELECT * FROM carts WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1`,
        [userId]
      );

      if (!carts.length) return null;
      const cart = carts[0];

      // 2️⃣ Fetch cart items joined with cart_products
      const [items] = await connection.query(
        `SELECT 
         ci.id AS cart_item_id,
         ci.cart_id,
         ci.product_id,
         ci.product_uuid,
         ci.product_variant_id,
         ci.quantity,
         ci.created_at AS item_created_at,
         ci.updated_at AS item_updated_at,
         cp.id AS cart_product_id,
         cp.image_url,
         cp.product_name,
         cp.category_name,
         cp.sku,
         cp.attribute_name,
         cp.attribute_value,
         cp.attribute_unit,
         cp.price,
         cp.store_type,
         cp.created_at AS product_created_at,
         cp.updated_at AS product_updated_at
       FROM cart_items ci
       LEFT JOIN cart_products cp ON cp.cart_item_id = ci.id AND cp.deleted_at IS NULL
       WHERE ci.cart_id = ? AND ci.deleted_at IS NULL`,
        [cart.id]
      );

      // 3️⃣ Return cart with enriched item list
      return { ...cart, items };
    } finally {
      connection.release();
    }
  },

  getCartItemById: async (itemId) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);

      const [rows] = await connection.query(
        `SELECT 
         ci.id AS cart_item_id,
         ci.cart_id,
         ci.product_id,
         ci.product_uuid,
         ci.product_variant_id,
         ci.quantity,
         ci.created_at AS item_created_at,
         ci.updated_at AS item_updated_at,
         cp.id AS cart_product_id,
         cp.image_url,
         cp.product_name,
         cp.category_name,
         cp.sku,
         cp.attribute_name,
         cp.attribute_value,
         cp.attribute_unit,
         cp.price,
         cp.store_type,
         cp.created_at AS product_created_at,
         cp.updated_at AS product_updated_at
       FROM cart_items ci
       LEFT JOIN cart_products cp ON cp.cart_item_id = ci.id AND cp.deleted_at IS NULL
       WHERE ci.id = ? AND ci.deleted_at IS NULL
       LIMIT 1`,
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
    quantity,
    cartProduct
  ) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);

      const [existing] = await connection.query(
        `SELECT id FROM cart_items WHERE cart_id = ? AND product_variant_id = ? AND deleted_at IS NULL`,
        [cartId, variantId]
      );

      if (existing.length) {
        await connection.query(
          `UPDATE cart_items SET quantity = quantity + ? WHERE id = ?`,
          [quantity, existing[0].id]
        );
      } else {
        const [result] = await connection.query(
          `INSERT INTO cart_items (cart_id, product_id, product_uuid, product_variant_id, quantity)
         VALUES (?, ?, ?, ?, ?)`,
          [cartId, productId, productUUID, variantId, quantity]
        );

        const cartItemId = result.insertId;

        if (cartProduct) {
          const {
            image_url,
            product_name,
            category_name,
            sku,
            attribute_name,
            attribute_value,
            attribute_unit,
            price,
            store_type,
          } = cartProduct;

          await connection.query(
            `INSERT INTO cart_products 
           (cart_item_id, product_id, image_url, product_name, category_name, sku, 
            attribute_name, attribute_value, attribute_unit, price, store_type)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              cartItemId,
              productId,
              image_url,
              product_name,
              category_name,
              sku,
              attribute_name,
              attribute_value,
              attribute_unit,
              price,
              store_type || "online",
            ]
          );
        }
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

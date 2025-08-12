const pool = require("../database/db-config");
const { v4: uuidv4 } = require("uuid");
const MAX_CART_SUFFIX = parseInt(process.env.MAX_CART_SUFFIX || "100");

const cartModel = {
  // -------------------------------------------------
  // CREATE CART (enforces online rules, auto-suffix offline)
  // -------------------------------------------------
  createCart: async (userId, storeType, cartType) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);

      // 1 cart per cart_type for ONLINE
      if (storeType === "online") {
        const [existing] = await connection.query(
          `SELECT id FROM carts
           WHERE user_id = ? AND store_type = 'online' AND cart_type = ? AND deleted_at IS NULL`,
          [userId, cartType]
        );
        if (existing.length) {
          return {
            alreadyExists: true,
            message: `An active '${cartType}' online cart already exists.`,
            id: existing[0].id,
          };
        }
      }

      // MULTI for OFFLINE → label suffix
      let cartLabel = cartType;
      if (storeType === "offline") {
        const [countRows] = await connection.query(
          `SELECT COUNT(*) AS cnt
             FROM carts
            WHERE user_id = ? AND store_type = 'offline' AND cart_type = ? AND deleted_at IS NULL`,
          [userId, cartType]
        );
        const suffix = countRows[0].cnt + 1;
        if (suffix > MAX_CART_SUFFIX) {
          throw new Error("Exceeded max allowed offline carts.");
        }
        cartLabel = `${cartType}-${suffix}`;
      }

      const uuid = uuidv4();
      const [result] = await connection.query(
        `INSERT INTO carts (uuid, user_id, store_type, cart_type, cart_label)
         VALUES (?, ?, ?, ?, ?)`,
        [uuid, userId, storeType, cartType, cartLabel]
      );

      return {
        id: result.insertId,
        uuid,
        user_id: userId,
        store_type: storeType,
        cart_type: cartType,
        cart_label: cartLabel,
      };
    } finally {
      connection.release();
    }
  },

  // -------------------------------------------------
  // GET SINGLE CART BY ID (used in offline flows)
  // -------------------------------------------------
  getCartById: async (cartId) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);
      const [carts] = await connection.query(
        `SELECT * FROM carts WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
        [cartId]
      );
      if (!carts.length) return null;

      const cart = carts[0];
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
           cp.created_at AS product_created_at,
           cp.updated_at AS product_updated_at
         FROM cart_items ci
         LEFT JOIN cart_products cp ON cp.cart_item_id = ci.id
         WHERE ci.cart_id = ?`,
        [cart.id]
      );

      return { ...cart, items };
    } finally {
      connection.release();
    }
  },

  getCartProductBycartId: async (cartId) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);

      // Check cart exists
      const [carts] = await connection.query(
        `SELECT * FROM carts WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
        [cartId]
      );
      if (!carts.length) return null;
      const cart = carts[0];

      // Join cart_items + cart_products to fetch full info
      const [items] = await connection.query(
        `SELECT 
         ci.id AS cart_item_id,
         ci.product_id,
         ci.product_uuid,
         ci.product_variant_id,
         ci.quantity,
         cp.image_url,
         cp.product_name,
         cp.category_name,
         cp.sku,
         cp.attribute_name,
         cp.attribute_value,  
         cp.attribute_unit,
         cp.price
       FROM cart_items ci
       LEFT JOIN cart_products cp ON cp.cart_item_id = ci.id
       WHERE ci.cart_id = ?`,
        [cartId]
      );

      return { ...cart, items };
    } finally {
      connection.release();
    }
  },

  // -------------------------------------------------
  // GET LATEST CART FOR USER (ONLINE UX)
  // -------------------------------------------------
  getLatestCartForUser: async (userId) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);
      const [carts] = await connection.query(
        `SELECT * FROM carts
          WHERE user_id = ? AND store_type = "online" AND deleted_at IS NULL
          ORDER BY created_at DESC
          LIMIT 1`,
        [userId]
      );
      if (!carts.length) return null;

      const cart = carts[0];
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
           cp.created_at AS product_created_at,
           cp.updated_at AS product_updated_at
         FROM cart_items ci
         LEFT JOIN cart_products cp ON cp.cart_item_id = ci.id
         WHERE ci.cart_id = ?`,
        [cart.id]
      );

      return { ...cart, items };
    } finally {
      connection.release();
    }
  },

  // -------------------------------------------------
  // LIST CARTS (for admin/offline view)
  // Optional filters: userId, storeType, cartType
  // -------------------------------------------------
  listCarts: async ({
    userId,
    storeType,
    cartType,
    limit = 50,
    offset = 0,
  }) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);

      const where = [];
      const params = [];
      if (userId != null) {
        where.push("user_id = ?");
        params.push(userId);
      }
      if (storeType) {
        where.push("store_type = ?");
        params.push(storeType);
      }
      if (cartType) {
        where.push("cart_type = ?");
        params.push(cartType);
      }
      where.push("deleted_at IS NULL");

      const sql = `
        SELECT *
          FROM carts
         WHERE ${where.join(" AND ")}
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`;
      params.push(Number(limit), Number(offset));

      const [rows] = await connection.query(sql, params);
      return rows;
    } finally {
      connection.release();
    }
  },

  // -------------------------------------------------
  // GET CART ITEM BY ID (joins product snapshot)
  // -------------------------------------------------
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
           cp.created_at AS product_created_at,
           cp.updated_at AS product_updated_at
         FROM cart_items ci
         LEFT JOIN cart_products cp ON cp.cart_item_id = ci.id
         WHERE ci.id = ?
         LIMIT 1`,
        [itemId]
      );
      return rows[0] || null;
    } finally {
      connection.release();
    }
  },

  // -------------------------------------------------
  // ADD ITEM TO CART
  // -------------------------------------------------
  addItemToCart: async (
    cartId,
    productId,
    productUUID,
    variantId,
    quantity,
    cartProduct,
    storeType
  ) => {
    const connection = await pool.getConnection();
    try {
      // 2. Check stock in product DB
      await connection.query(`USE ${process.env.PRODUCT_DB_NAME}`);
      const [stockRows] = await connection.query(
        `SELECT store_type, (SUM(stock_in) - SUM(stock_out)) AS available_stock
         FROM product_inventory
         WHERE variant_id = ?
         GROUP BY store_type`,
        [variantId]
      );
      console.log("Stock rows:", stockRows);

      const stockMap = { online: 0, offline: 0 };
      for (const r of stockRows)
        stockMap[r.store_type] = r.available_stock || 0;
      const availableStock = stockMap[storeType] || 0;

      // 3. Switch back to cart DB
      await connection.query(`USE ${process.env.DB_NAME}`);

      // Check if variant already in cart
      const [existing] = await connection.query(
        `SELECT id, quantity FROM cart_items WHERE cart_id = ? AND product_variant_id = ?`,
        [cartId, variantId]
      );

      const currentQty = existing.length ? existing[0].quantity : 0;
      if (currentQty + quantity > availableStock) {
        throw new Error(
          `Only ${availableStock} units available for this variant. You already have ${currentQty} in cart.`
        );
      }

      if (existing.length) {
        await connection.query(
          `UPDATE cart_items SET quantity = quantity + ? WHERE id = ?`,
          [quantity, existing[0].id]
        );
        return existing[0].id;
      }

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
        } = cartProduct;

        await connection.query(
          `INSERT INTO cart_products
             (cart_item_id, product_id, image_url, product_name, category_name, sku,
              attribute_name, attribute_value, attribute_unit, price)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
          ]
        );
      }
      return cartItemId;
    } finally {
      connection.release();
    }
  },

  // UPDATE ITEM QTY (with stock validation)
  updateItemQuantity: async (itemId, quantity) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);
      const [items] = await connection.query(
        `SELECT ci.*, c.store_type
         FROM cart_items ci
         JOIN carts c ON ci.cart_id = c.id
        WHERE ci.id = ? LIMIT 1`,
        [itemId]
      );

      if (!items.length) {
        throw new Error(`Cart item ${itemId} not found.`);
      }

      const item = items[0];
      const storeType = item.store_type; // 'online' or 'offline'

      // Check stock for this variant in both store types
      await connection.query(`USE ${process.env.PRODUCT_DB_NAME}`);
      const [stockRows] = await connection.query(
        `SELECT store_type, 
              COALESCE(SUM(stock_in),0) - COALESCE(SUM(stock_out),0) AS available_stock
         FROM product_inventory
        WHERE variant_id = ?
        GROUP BY store_type`,
        [item.product_variant_id]
      );

      const stockMap = { online: 0, offline: 0 };
      for (const r of stockRows) {
        stockMap[r.store_type] = r.available_stock || 0;
      }

      const availableStock = stockMap[storeType] || 0;

      // Validate quantity against that store type's available stock
      if (quantity > availableStock) {
        throw new Error(
          `Only ${availableStock} unit(s) available in ${storeType} store.`
        );
      }

      // Switch back to cart DB and update
      await connection.query(`USE ${process.env.DB_NAME}`);
      await connection.query(
        `UPDATE cart_items SET quantity = ? WHERE id = ?`,
        [quantity, itemId]
      );
    } finally {
      connection.release();
    }
  },

  // DELETE ITEM
  deleteItem: async (itemId) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);
      await connection.query(`DELETE FROM cart_items WHERE id = ?`, [itemId]);
      await connection.query(
        `DELETE FROM cart_products WHERE cart_item_id = ?`,
        [itemId]
      );
    } finally {
      connection.release();
    }
  },

  // CLEAR CART
  clearCart: async (cartId) => {
    const connection = await pool.getConnection();
    try {
      await connection.query(`USE ${process.env.DB_NAME}`);
      await connection.query(
        `DELETE FROM cart_products WHERE cart_item_id IN (SELECT id FROM cart_items WHERE cart_id = ?)`,
        [cartId]
      );
      await connection.query(`DELETE FROM cart_items WHERE cart_id = ?`, [
        cartId,
      ]);
      await connection.query(`DELETE FROM carts WHERE id = ?`, [cartId]);
    } finally {
      connection.release();
    }
  },
};

module.exports = cartModel;

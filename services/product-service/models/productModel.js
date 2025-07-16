// ✅ productModel.js
const pool = require("../database/db-config");
const { v4: uuidv4 } = require("uuid");

const productModel = {
  createProduct: async ({
    productData,
    variants = [],
    media = [],
    createdBy,
  }) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const productUUID = uuidv4();
      const [productResult] = await connection.query(
        `INSERT INTO products (uuid, store_id, vendor_id, category_id, name, slug, description, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          productUUID,
          productData.store_id,
          productData.vendor_id,
          productData.category_id,
          productData.name,
          productData.slug,
          productData.description,
          productData.status || "draft",
        ]
      );

      const productId = productResult.insertId;

      // 🔁 Add variants with their attributes
      for (const variant of variants) {
        const [variantResult] = await connection.query(
          `INSERT INTO product_variants (product_id, sku, price, online_stock, offline_stock)
           VALUES (?, ?, ?, ?, ?)`,
          [
            productId,
            variant.sku,
            variant.price,
            variant.online_stock || 0,
            variant.offline_stock || 0,
          ]
        );

        const variantId = variantResult.insertId;
        const attributes = variant.attributes || [];

        for (const attr of attributes) {
          await connection.query(
            `INSERT INTO product_attributes (variant_id, attribute_name, attribute_value, unit)
             VALUES (?, ?, ?, ?)`,
            [
              variantId,
              attr.attribute_name,
              attr.attribute_value,
              attr.unit || null,
            ]
          );
        }
      }

      // 🖼️ Add media
      for (let i = 0; i < media.length; i++) {
        const m = media[i];
        await connection.query(
          `INSERT INTO product_media (product_id, url, type, is_primary)
           VALUES (?, ?, ?, ?)`,
          [productId, m.url, m.type || "image", m.is_primary || i === 0]
        );
      }

      // 📜 Add product history
      await connection.query(
        `INSERT INTO product_history (product_id, action, changed_by, changes)
         VALUES (?, 'created', ?, ?)`,
        [
          productId,
          createdBy,
          JSON.stringify({ product: productData, variants, media }),
        ]
      );

      await connection.commit();
      return { productId, uuid: productUUID };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },

  getProductByUUID: async (uuid) => {
    const [rows] = await pool.query(
      `SELECT p.id, p.uuid, p.name, p.slug, p.description, p.status,
              p.category_id, p.vendor_id,
              c.name AS category_name,
              v.name AS vendor_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       LEFT JOIN vendors v ON p.vendor_id = v.id
       WHERE p.uuid = ? AND p.is_deleted = FALSE
       LIMIT 1`,
      [uuid]
    );
    return rows[0] || null;
  },
  // ✅ Only update name, description, status
  updateProduct: async (storeId, uuid, data) => {
    const connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      // 1. Fetch existing product by UUID and store
      const [existingRows] = await connection.query(
        "SELECT id FROM products WHERE uuid = ? AND store_id = ? AND deleted_at IS NULL",
        [uuid, storeId]
      );

      if (existingRows.length === 0) {
        throw new Error("Product not found");
      }

      const productId = existingRows[0].id;

      // 2. Filter allowed fields
      const allowedFields = ["name", "description", "status"];
      const fields = [];
      const values = [];

      for (const [key, value] of Object.entries(data)) {
        if (allowedFields.includes(key)) {
          fields.push(`${key} = ?`);
          values.push(value);
        }
      }

      if (fields.length > 0) {
        await connection.query(
          `UPDATE products SET ${fields.join(
            ", "
          )}, updated_at = NOW() WHERE id = ?`,
          [...values, productId]
        );
      } else {
        console.log("✅ No allowed product fields to update.");
      }

      await connection.commit();
      return { uuid, message: "Product updated successfully" };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  },

  // ✅ Get Product by ID
  getProductById: async (id) => {
    const [rows] = await pool.query(
      `SELECT * FROM products WHERE id = ? AND is_deleted = FALSE`,
      [id]
    );

    return rows[0] || null;
  },

  // ✅ Delete Product (Soft delete recommended)
  delete: async (id) => {
    const [result] = await pool.query(`DELETE FROM products WHERE id = ?`, [
      id,
    ]);
    return result.affectedRows > 0;
  },
  // Soft delete the product by setting deleted_at
  deleteProduct: async (id) => {
    const [result] = await pool.query(
      `UPDATE products SET deleted_at = NOW(), is_deleted = true WHERE id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  },

  // ✅ Get All Products (Pagination + Search + Filter)
  getAllProducts: async (
    storeId,
    role,
    filters = {},
    limit = 10,
    offset = 0
  ) => {
    try {
      const values = [storeId];
      let whereClause = `WHERE p.store_id = ? AND p.is_deleted = 0`;

      if (filters.name) {
        whereClause += ` AND p.name LIKE ?`;
        values.push(`%${filters.name}%`);
      }

      // Total count for pagination
      const countQuery = `
        SELECT COUNT(*) AS total
        FROM products p
        ${whereClause}
      `;
      const [countResult] = await pool.query(countQuery, values);
      const totalItems = countResult[0].total;

      // Main product fetch
      const productQuery = `
        SELECT p.id, p.uuid, p.name, p.slug, p.description, p.status, p.category_id, p.vendor_id,
               c.name AS category_name,
               v.name AS vendor_name
        FROM products p
        LEFT JOIN categories c ON p.category_id = c.id
        LEFT JOIN vendors v ON p.vendor_id = v.id
        ${whereClause}
        ORDER BY p.created_at DESC
        LIMIT ? OFFSET ?
      `;
      const [products] = await pool.query(productQuery, [
        ...values,
        limit,
        offset,
      ]);
      if (products.length === 0) return { products: [], totalItems };

      const productIds = products.map((p) => p.id);

      // ✅ Batch fetch variants
      const [variants] = await pool.query(
        `SELECT id, product_id, sku, price, weight
         FROM product_variants
         WHERE product_id IN (?) AND status != 'deleted'`,
        [productIds]
      );

      const variantIds = variants.map((v) => v.id);

      // ✅ Batch fetch attributes
      const [attributes] = variantIds.length
        ? await pool.query(
            `SELECT variant_id, attribute_name, attribute_value, unit
             FROM product_attributes
             WHERE variant_id IN (?) AND status != 'deleted'`,
            [variantIds]
          )
        : [[]];

      // ✅ Batch fetch inventory
      const [inventories] = variantIds.length
        ? await pool.query(
            `SELECT variant_id, store_type, SUM(stock_in) AS stock_in, SUM(stock_out) AS stock_out
             FROM product_inventory
             WHERE variant_id IN (?)
             GROUP BY variant_id, store_type`,
            [variantIds]
          )
        : [[]];

      // 🧩 Group attributes by variant_id
      const attrMap = {};
      attributes.forEach((attr) => {
        if (!attrMap[attr.variant_id]) attrMap[attr.variant_id] = [];
        attrMap[attr.variant_id].push(attr);
      });

      // 🧩 Group inventory by variant_id
      const inventoryMap = {};
      inventories.forEach((inv) => {
        if (!inventoryMap[inv.variant_id]) inventoryMap[inv.variant_id] = [];
        inventoryMap[inv.variant_id].push({
          store_type: inv.store_type,
          stock_in: inv.stock_in,
          stock_out: inv.stock_out,
        });
      });

      // 🧩 Group variants by product_id and attach attributes & inventory
      const variantMap = {};
      variants.forEach((variant) => {
        variant.attributes = attrMap[variant.id] || [];
        variant.inventory = inventoryMap[variant.id] || [];

        if (!variantMap[variant.product_id])
          variantMap[variant.product_id] = [];
        variantMap[variant.product_id].push(variant);
      });

      // 🔁 Attach variants to each product
      const fullProducts = products.map((product) => ({
        ...product,
        variants: variantMap[product.id] || [],
      }));

      return {
        products: fullProducts,
        totalItems,
      };
    } catch (error) {
      console.error("❌ Error in getAllProducts:", error);
      throw error;
    }
  },

  getProductWithDetails: async (productId) => {
    const [rows] = await pool.query(
      `
    SELECT 
      p.uuid AS product_uuid,
      p.name AS product_name,
      s.name AS store_name,
      v.name AS vendor_name,
      c.name AS category_name,
      (
        SELECT url 
        FROM product_media 
        WHERE product_id = p.id AND status = 'active' 
        ORDER BY is_primary DESC, id ASC 
        LIMIT 1
      ) AS image_url
    FROM products p
    LEFT JOIN stores s ON p.store_id = s.id
    LEFT JOIN vendors v ON p.vendor_id = v.id
    LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.id = ?
    `,
      [productId]
    );

    return rows[0] || null;
  },

  searchProductsWithInventoryByName: async (storeId, name) => {
    if (!name) return [];

    const [products] = await pool.query(
      `SELECT 
  p.id AS product_id, 
  p.uuid, 
  p.name AS product_name, 
  p.slug, 
  c.name AS category_name,
  (
    SELECT url 
    FROM product_media 
    WHERE product_id = p.id AND is_primary = TRUE AND status = 'active' 
    LIMIT 1
  ) AS image_url
FROM products p
LEFT JOIN categories c ON p.category_id = c.id
WHERE p.store_id = ? AND p.is_deleted = FALSE AND p.name LIKE ?
LIMIT 20`,
      [storeId, `%${name}%`]
    );

    if (!products.length) return [];

    const productIds = products.map((p) => p.product_id);

    // ✅ Fetch variants
    const [variants] = await pool.query(
      `SELECT id, product_id, sku, price FROM product_variants 
     WHERE product_id IN (?) AND status != 'deleted'`,
      [productIds]
    );

    const variantIds = variants.map((v) => v.id);

    // ✅ Fetch attributes
    const [attributes] = variantIds.length
      ? await pool.query(
          `SELECT variant_id, attribute_name, attribute_value, unit
         FROM product_attributes
         WHERE variant_id IN (?) AND status != 'deleted'`,
          [variantIds]
        )
      : [[]];

    // ✅ Fetch inventory
    const [inventories] = variantIds.length
      ? await pool.query(
          `
        SELECT variant_id, store_type, 
               SUM(stock_in) AS stock_in, SUM(stock_out) AS stock_out
        FROM product_inventory
        WHERE variant_id IN (?)
        GROUP BY variant_id, store_type
      `,
          [variantIds]
        )
      : [[]];

    // Group inventories
    const inventoryMap = {};
    for (const inv of inventories) {
      const stock = (inv.stock_in || 0) - (inv.stock_out || 0);
      if (!inventoryMap[inv.variant_id]) inventoryMap[inv.variant_id] = {};
      inventoryMap[inv.variant_id][inv.store_type] = stock;
    }

    // Group attributes
    const attributeMap = {};
    for (const attr of attributes) {
      if (!attributeMap[attr.variant_id]) attributeMap[attr.variant_id] = [];
      attributeMap[attr.variant_id].push({
        attribute_name: attr.attribute_name,
        attribute_value: attr.attribute_value,
        unit: attr.unit,
      });
    }

    // Group variants by product
    const variantMap = {};
    for (const v of variants) {
      const stock = inventoryMap[v.id] || {};
      const attrs = attributeMap[v.id] || [];

      const variantData = {
        id: v.id,
        sku: v.sku,
        price: v.price,
        inventory: {
          online: stock.online || 0,
          offline: stock.offline || 0,
        },
        attributes: attrs,
      };

      if (!variantMap[v.product_id]) variantMap[v.product_id] = [];
      variantMap[v.product_id].push(variantData);
    }

    // Final structure
    return products.map((product) => ({
      id: product.product_id,
      uuid: product.uuid,
      image_url: product.image_url || null,
      name: product.product_name,
      slug: product.slug,
      category: product.category_name,
      variants: variantMap[product.product_id] || [],
    }));
  },
};

module.exports = productModel;

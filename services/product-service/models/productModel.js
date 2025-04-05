const pool = require("../database/db-config");
const { v4: uuidv4 } = require("uuid");

const productModel = {
  // ✅ Create Product
  createProduct: async ({
    productData,
    variants = [],
    attributes = [],
    media = [],
    createdBy,
  }) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const productUUID = uuidv4();

      // 1. Create product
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

      // 2. Add variants
      for (const variant of variants) {
        await connection.query(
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
      }

      // 3. Add attributes
      for (const attr of attributes) {
        await connection.query(
          `INSERT INTO product_attributes (product_id, attribute_name, attribute_value, unit)
         VALUES (?, ?, ?, ?)`,
          [
            productId,
            attr.attribute_name,
            attr.attribute_value,
            attr.unit || null,
          ]
        );
      }

      // 4. Add media
      for (let i = 0; i < media.length; i++) {
        const m = media[i];
        await connection.query(
          `INSERT INTO product_media (product_id, url, type, is_primary)
         VALUES (?, ?, ?, ?)`,
          [productId, m.url, m.type || "image", m.is_primary || i === 0]
        );
      }

      // 5. Insert product history
      await connection.query(
        `INSERT INTO product_history (product_id, action, changed_by, changes)
       VALUES (?, 'created', ?, ?)`,
        [
          productId,
          createdBy,
          JSON.stringify({ product: productData, variants, attributes, media }),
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

      // 2. Basic product field updates
      const fields = [];
      const values = [];

      for (const [key, value] of Object.entries(data)) {
        fields.push(`${key} = ?`);
        values.push(value);
      }

      if (fields.length > 0) {
        await connection.query(
          `UPDATE products SET ${fields.join(
            ", "
          )}, updated_at = NOW() WHERE id = ?`,
          [...values, productId]
        );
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

  getProductByUUID: async (uuid) => {
    const [rows] = await pool.query(
      `SELECT * FROM products WHERE uuid = ? AND is_deleted = FALSE`,
      [uuid]
    );
    return rows[0] || null;
  },

  // ✅ Get Product by ID
  getProductById: async (id) => {
    const [rows] = await pool.query(`SELECT * FROM products WHERE id = ?`, [
      id,
    ]);
    return rows[0] || null;
  },

  // ✅ Delete Product (Soft delete recommended)
  deleteProduct: async (id) => {
    const [result] = await pool.query(`DELETE FROM products WHERE id = ?`, [
      id,
    ]);
    return result.affectedRows > 0;
  },

  // ✅ Get All Products (Pagination + Search + Filter)
  getProducts: async ({
    storeId,
    search,
    categoryId,
    status,
    priceMin,
    priceMax,
    ratingMin,
    page = 1,
    limit = 10,
  }) => {
    const offset = (page - 1) * limit;
    const filters = [`store_id = ?`];
    const values = [storeId];

    if (categoryId) {
      filters.push(`category_id = ?`);
      values.push(categoryId);
    }

    if (status) {
      filters.push(`status = ?`);
      values.push(status);
    }

    if (search) {
      filters.push(`(name LIKE ? OR description LIKE ?)`);
      values.push(`%${search}%`, `%${search}%`);
    }

    if (priceMin !== undefined) {
      filters.push(
        `id IN (SELECT product_id FROM product_variants WHERE price >= ?)`
      );
      values.push(priceMin);
    }

    if (priceMax !== undefined) {
      filters.push(
        `id IN (SELECT product_id FROM product_variants WHERE price <= ?)`
      );
      values.push(priceMax);
    }

    const whereClause = filters.length ? `WHERE ${filters.join(" AND ")}` : "";

    const [products] = await pool.query(
      `SELECT * FROM products ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...values, Number(limit), Number(offset)]
    );

    const [[{ count }]] = await pool.query(
      `SELECT COUNT(*) AS count FROM products ${whereClause}`,
      values
    );

    return {
      products,
      pagination: {
        total: count,
        page: Number(page),
        limit: Number(limit),
        pages: Math.ceil(count / limit),
      },
    };
  },
  getProductWithDetails: async (productId) => {
    const [rows] = await pool.query(
      `
    SELECT 
      p.uuid AS product_uuid,
      p.name AS product_name,
      s.store_name AS store_name,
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
    LEFT JOIN pm2_bubbles_ecomm_store_db.stores s ON p.store_id = s.id
    LEFT JOIN vendors v ON p.vendor_id = v.id
    LEFT JOIN categories c ON p.category_id = c.id
    WHERE p.id = ?
    `,
      [productId]
    );

    return rows[0] || null;
  },
};

module.exports = productModel;

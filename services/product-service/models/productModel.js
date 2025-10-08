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

      // ✅ FIXED: Use correct columns matching your schema
      const [productResult] = await connection.execute(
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
        // ✅ FIXED: Use correct columns (weight, status) instead of (online_stock, offline_stock)
        const [variantResult] = await connection.execute(
          `INSERT INTO product_variants (product_id, sku, price, weight, status)
           VALUES (?, ?, ?, ?, ?)`,
          [
            productId,
            variant.sku,
            variant.price,
            variant.weight || 0,
            variant.status || "active",
          ]
        );

        const variantId = variantResult.insertId;
        const attributes = variant.attributes || [];

        for (const attr of attributes) {
          await connection.execute(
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
        await connection.execute(
          `INSERT INTO product_media (product_id, url, type, is_primary)
           VALUES (?, ?, ?, ?)`,
          [
            productId,
            m.url,
            m.type || "image",
            m.is_primary || (i === 0 ? 1 : 0),
          ]
        );
      }

      // 📜 Add product history
      await connection.execute(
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

  // ✅ ENHANCED: Complete getProductByUUID with image_url, variants, attributes, and formatted media
  // ✅ ENHANCED: Complete getProductByUUID with variants, attributes, and formatted media (no image_url fields)
  getProductByUUID: async (uuid) => {
    try {
      // 1) Product basic info (remove image_url subquery)
      const [productRows] = await pool.execute(
        `SELECT 
         p.id, p.uuid, p.name, p.slug, p.description, p.status, 
         p.category_id, p.vendor_id, p.store_id, p.is_deleted, p.deleted_at,
         c.name AS category_name, 
         v.name AS vendor_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       LEFT JOIN vendors v ON p.vendor_id = v.id
       WHERE p.uuid = ? AND p.is_deleted = FALSE
       LIMIT 1`,
        [uuid]
      );
      if (!productRows.length) return null;
      const product = productRows[0];

      // 2) Variants + attributes
      const [variantAttributeRows] = await pool.execute(
        `SELECT 
         pv.id, pv.sku, pv.price, pv.weight, pv.status,
         pa.id AS attribute_id, pa.attribute_name, pa.attribute_value, pa.unit
       FROM product_variants pv
       LEFT JOIN product_attributes pa 
         ON pv.id = pa.variant_id AND pa.status != 'deleted'
       WHERE pv.product_id = ? AND pv.status != 'deleted'
       ORDER BY pv.id, pa.id`,
        [product.id]
      );

      const variantMap = {};
      variantAttributeRows.forEach((row) => {
        if (!variantMap[row.id]) {
          variantMap[row.id] = {
            id: row.id,
            sku: row.sku,
            price: row.price,
            weight: row.weight,
            status: row.status,
            attributes: [],
            images: [], // will populate below, no image_url field
          };
        }
        if (row.attribute_id) {
          variantMap[row.id].attributes.push({
            id: row.attribute_id,
            attribute_name: row.attribute_name,
            attribute_value: row.attribute_value,
            unit: row.unit,
          });
        }
      });
      const variants = Object.values(variantMap);

      // 3) Product-level media (all active, primary first)
      const [mediaRows] = await pool.execute(
        `SELECT id, product_id, variant_id, category_id, url, is_primary, type, status
       FROM product_media 
       WHERE product_id = ? AND status = 'active' 
       ORDER BY is_primary DESC, id ASC`,
        [product.id]
      );

      // Build product images array
      const productImages = mediaRows.map((m) => ({
        id: m.id,
        url: m.url,
        type: m.type,
        is_primary: !!m.is_primary,
      }));

      // 4) Variant-level images (batch, primary first)
      if (variants.length) {
        const variantIds = variants.map((v) => v.id);
        const [variantMediaRows] = await pool.execute(
          `SELECT id, variant_id, url, is_primary, type
         FROM product_media
         WHERE variant_id IN (${variantIds.map(() => "?").join(",")}) 
           AND status = 'active'
         ORDER BY is_primary DESC, id ASC`,
          variantIds
        );

        // Map: variant_id -> images[]
        const vImagesMap = {};
        for (const m of variantMediaRows) {
          if (!vImagesMap[m.variant_id]) vImagesMap[m.variant_id] = [];
          vImagesMap[m.variant_id].push({
            id: m.id,
            url: m.url,
            type: m.type,
            is_primary: !!m.is_primary,
          });
        }

        variants.forEach((v) => {
          v.images = vImagesMap[v.id] || [];
        });
      }

      // 5) Final structured response (no image_url fields, only images arrays)
      return {
        uuid: product.uuid,
        name: product.name,
        slug: product.slug,
        description: product.description,
        status: product.status,
        store_id: product.store_id,
        category: {
          id: product.category_id,
          name: product.category_name,
        },
        vendor: {
          id: product.vendor_id,
          name: product.vendor_name,
        },
        images: productImages, // all product images, no image_url
        variants, // each variant contains only images array, no image_url
        meta: {
          id: product.id,
          is_deleted: !!product.is_deleted,
          deleted_at: product.deleted_at,
        },
      };
    } catch (error) {
      console.error("❌ Error in getProductByUUID:", error);
      throw error;
    }
  },

  // ✅ Only update name, description, status
  updateProduct: async (storeId, uuid, data) => {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // 1. Fetch existing product by UUID and store
      const [existingRows] = await connection.execute(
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
        await connection.execute(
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
  // ✅ Get Product by ID with primary-first image_url
  getProductById: async (id) => {
    const [rows] = await pool.execute(
      `SELECT 
       p.*,
       (
         SELECT url 
         FROM product_media 
         WHERE product_id = p.id AND status = 'active' 
         ORDER BY is_primary DESC, id ASC 
         LIMIT 1
       ) AS image_url
     FROM products p
     WHERE p.id = ? AND p.is_deleted = FALSE
     LIMIT 1`,
      [id]
    );

    return rows[0] || null;
  },

  // ✅ Delete Product (Hard delete - use with caution)
  delete: async (id) => {
    const [result] = await pool.execute(`DELETE FROM products WHERE id = ?`, [
      id,
    ]);
    return result.affectedRows > 0;
  },

  // Soft delete the product by setting deleted_at
  deleteProduct: async (id) => {
    const [result] = await pool.execute(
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

      const countQuery = `
      SELECT COUNT(*) AS total
      FROM products p
      ${whereClause}
    `;
      const [countResult] = await pool.execute(countQuery, values);
      const totalItems = countResult[0].total;

      // Keep your original fetch; do not alter joins/filters/order
      const productQuery = `
      SELECT p.id, p.uuid, p.name, p.slug, p.description, p.status, p.category_id, p.vendor_id,
             c.name AS category_name,
             v.name AS vendor_name,
             (
               SELECT url
               FROM product_media
               WHERE product_id = p.id AND status = 'active'
               ORDER BY is_primary DESC, id ASC
               LIMIT 1
             ) AS image_url
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN vendors v ON p.vendor_id = v.id
      ${whereClause}
      ORDER BY p.created_at DESC
      LIMIT ? OFFSET ?
    `;
      const [products] = await pool.execute(productQuery, [
        ...values,
        limit,
        offset,
      ]);
      if (products.length === 0) return { products: [], totalItems };

      const productIds = products.map((p) => p.id);

      // Variants, attributes, inventory — unchanged
      const [variants] = await pool.execute(
        `SELECT id, product_id, sku, price, weight
       FROM product_variants
       WHERE product_id IN (${productIds
         .map(() => "?")
         .join(",")}) AND status != 'deleted'`,
        productIds
      );
      const variantIds = variants.map((v) => v.id);

      const [attributes] = variantIds.length
        ? await pool.execute(
            `SELECT variant_id, attribute_name, attribute_value, unit
           FROM product_attributes
           WHERE variant_id IN (${variantIds
             .map(() => "?")
             .join(",")}) AND status != 'deleted'`,
            variantIds
          )
        : [[]];

      const [inventories] = variantIds.length
        ? await pool.execute(
            `SELECT variant_id, store_type, SUM(stock_in) AS stock_in, SUM(stock_out) AS stock_out
           FROM product_inventory
           WHERE variant_id IN (${variantIds.map(() => "?").join(",")})
           GROUP BY variant_id, store_type`,
            variantIds
          )
        : [[]];

      const attrMap = {};
      attributes.forEach((a) => {
        if (!attrMap[a.variant_id]) attrMap[a.variant_id] = [];
        attrMap[a.variant_id].push(a);
      });

      const invMap = {};
      inventories.forEach((inv) => {
        if (!invMap[inv.variant_id]) invMap[inv.variant_id] = [];
        invMap[inv.variant_id].push({
          store_type: inv.store_type,
          stock_in: inv.stock_in,
          stock_out: inv.stock_out,
        });
      });

      const variantMap = {};
      variants.forEach((v) => {
        v.attributes = attrMap[v.id] || [];
        v.inventory = invMap[v.id] || [];
        if (!variantMap[v.product_id]) variantMap[v.product_id] = [];
        variantMap[v.product_id].push(v);
      });

      const fullProducts = products.map((p) => ({
        ...p,
        image_url: p.image_url || null, // product-level image only
        variants: variantMap[p.id] || [],
      }));

      return { products: fullProducts, totalItems };
    } catch (error) {
      console.error("❌ Error in getAllProducts:", error);
      throw error;
    }
  },

  getProductWithDetails: async (productId) => {
    // Base details + primary-first image_url
    const [rows] = await pool.execute(
      `
    SELECT 
      p.id,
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

    const base = rows[0] || null;
    if (!base) return null;

    // Optional: include full media list, primary first
    const [mediaRows] = await pool.execute(
      `SELECT id, url, type, is_primary, status, created_at
     FROM product_media 
     WHERE product_id = ? AND status = 'active'
     ORDER BY is_primary DESC, created_at ASC`,
      [base.id]
    );

    // Return without internal id
    // eslint-disable-next-line no-unused-vars
    const { id, ...rest } = base;
    return {
      ...rest,
      media: mediaRows,
    };
  },

  searchProductsWithInventoryByName: async (storeId, name) => {
    if (!name) return [];

    const [products] = await pool.execute(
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
    const [variants] = await pool.execute(
      `SELECT id, product_id, sku, price FROM product_variants 
     WHERE product_id IN (${productIds
       .map(() => "?")
       .join(",")}) AND status != 'deleted'`,
      productIds
    );

    const variantIds = variants.map((v) => v.id);

    // ✅ Fetch attributes
    const [attributes] = variantIds.length
      ? await pool.execute(
          `SELECT variant_id, attribute_name, attribute_value, unit
         FROM product_attributes
         WHERE variant_id IN (${variantIds
           .map(() => "?")
           .join(",")}) AND status != 'deleted'`,
          variantIds
        )
      : [[]];

    // ✅ Fetch inventory
    const [inventories] = variantIds.length
      ? await pool.execute(
          `
        SELECT variant_id, store_type, 
               SUM(stock_in) AS stock_in, SUM(stock_out) AS stock_out
        FROM product_inventory
        WHERE variant_id IN (${variantIds.map(() => "?").join(",")})
        GROUP BY variant_id, store_type
      `,
          variantIds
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
        weight: v.weight,
        status: v.status,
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

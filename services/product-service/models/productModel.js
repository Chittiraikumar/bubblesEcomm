const pool = require("../database/db-config");

const productModel = {
  // ✅ Create Product
  createProduct: async (store_id, data) => {
    try {
      const { slug, sku } = data;
      const [existingProduct] = await pool.query(
        `SELECT * FROM products WHERE slug = ?`,
        [slug]
      );
      if (existingProduct.length > 0) {
        const error = new Error(`Product with slug '${slug}' already exists.`);
        error.statusCode = 409;
        throw error;
      }

      const [existingVariant] = await pool.query(
        `SELECT * FROM product_variants WHERE sku = ?`,
        [sku]
      );
      if (existingVariant.length > 0) {
        const error = new Error(`Variant with SKU '${sku}' already exists.`);
        error.statusCode = 409;
        throw error;
      }

      const [result] = await pool.query(
        `INSERT INTO products (uuid, store_id, vendor_id, category_id, name, slug, description, status)
       VALUES (UUID(),?, ?, ?, ?, ?, ?, ?)`,
        [
          store_id,
          data.vendor_id || null,
          data.category_id,
          data.name,
          slug,
          data.description || "",
          data.status || "draft",
        ]
      );

      return { productId: result.insertId };
    } catch (error) {
      console.error(`❌ Create Product Error: ${error.message}`);
      throw error;
    }
  },

  updateProduct: async (store_id, uuid, updateFields = {}) => {
    try {
      if (typeof updateFields !== "object" || Array.isArray(updateFields)) {
        return {
          status: "error",
          code: 400,
          message: "Invalid update data format",
        };
      }

      // ✅ 1️⃣ Fetch Existing Product
      const [[existingProduct]] = await pool.query(
        "SELECT * FROM products WHERE uuid = ? AND store_id = ?",
        [uuid, store_id]
      );
      if (!existingProduct) {
        return { status: "error", code: 404, message: "Product not found" };
      }

      // ✅ 2️⃣ Extract Allowed Updates
      const {
        product = {},
        variants = [],
        attributes = [],
        media = [],
      } = updateFields;

      const allowedUpdates = {};
      if (updateFields.name !== undefined)
        allowedUpdates.name = updateFields.name;
      if (updateFields.description !== undefined)
        allowedUpdates.description = updateFields.description;
      if (updateFields.category_id !== undefined)
        allowedUpdates.category_id = updateFields.category_id;
      if (updateFields.slug !== undefined)
        allowedUpdates.slug = updateFields.slug;

      console.log("🔍 Allowed Updates:", allowedUpdates);

      // ✅ 3️⃣ Update Product Details (Only if necessary)
      if (Object.keys(allowedUpdates).length > 0) {
        const updateFieldsQuery = Object.keys(allowedUpdates)
          .map((key) => `${key} = ?`)
          .join(", ");

        const updateValues = [...Object.values(allowedUpdates), uuid, store_id];

        const [updateResult] = await pool.query(
          `UPDATE products SET ${updateFieldsQuery}, updated_at = NOW() WHERE uuid = ? AND store_id = ?`,
          updateValues
        );
        console.log("🔄 Old Product Data:", existingProduct);
        console.log("🆕 New Update Data:", allowedUpdates);

        if (updateResult.affectedRows === 0) {
          return { status: "error", code: 400, message: "No changes detected" };
        }
      }

      // ✅ 4️⃣ Soft Delete & Update Variants
      if (variants.length > 0) {
        await pool.query(
          "UPDATE product_variants SET status = 'inactive' WHERE product_id = ?",
          [existingProduct.id]
        );

        for (const variant of variants) {
          const [existingVariantRows] = await pool.query(
            "SELECT * FROM product_variants WHERE product_id = ? AND sku = ?",
            [existingProduct.id, variant.sku]
          );
          const existingVariant = existingVariantRows[0];

          if (existingVariant) {
            await pool.query(
              "UPDATE product_variants SET online_stock = ?, price = ?, updated_at = NOW(), status = 'active' WHERE id = ?",
              [
                variant.stock ?? existingVariant.online_stock,
                variant.price ?? existingVariant.price,
                existingVariant.id,
              ]
            );
          } else {
            await pool.query(
              "INSERT INTO product_variants (product_id, sku, price, online_stock, status) VALUES (?, ?, ?, ?, ?)",
              [
                existingProduct.id,
                variant.sku,
                variant.price || 0,
                variant.stock || 0,
                "active",
              ]
            );
          }
        }
      }

      // ✅ 5️⃣ Soft Delete & Update Attributes
      if (attributes.length > 0) {
        await pool.query(
          "UPDATE product_attributes SET status = 'inactive' WHERE product_id = ?",
          [existingProduct.id]
        );

        for (const attr of attributes) {
          if (!attr.name || !attr.value) {
            return {
              status: "error",
              code: 400,
              message: "Attribute name and value are required",
            };
          }

          await pool.query(
            "INSERT INTO product_attributes (product_id, attribute_name, attribute_value, unit, status) VALUES (?, ?, ?, ?, 'active')",
            [existingProduct.id, attr.name, attr.value, attr.unit || null]
          );
        }
      }

      // ✅ 6️⃣ Soft Delete & Update Media
      if (media.length > 0) {
        // 🛑 Ensure old media is deactivated before inserting new ones
        await pool.query(
          "UPDATE product_media SET status = 'inactive' WHERE product_id = ?",
          [existingProduct.id]
        );

        for (const m of media) {
          if (!m.url || !m.type) {
            return {
              status: "error",
              code: 400,
              message: "Media URL and type are required",
            };
          }

          // 🧐 Check if the same media already exists (inactive)
          const [existingMediaRows] = await pool.query(
            "SELECT id FROM product_media WHERE product_id = ? AND url = ?",
            [existingProduct.id, m.url]
          );

          if (existingMediaRows.length > 0) {
            // ✅ If media already exists, reactivate it instead of inserting a new row
            await pool.query(
              "UPDATE product_media SET status = 'active' WHERE id = ?",
              [existingMediaRows[0].id]
            );
          } else {
            // ✅ Otherwise, insert new media
            await pool.query(
              "INSERT INTO product_media (product_id, type, url, status) VALUES (?, ?, ?, 'active')",
              [existingProduct.id, m.type, m.url]
            );
          }
        }
      }

      // ✅ 7️⃣ Fetch and return updated product
      const [updatedProductRows] = await pool.query(
        "SELECT * FROM products WHERE uuid = ?",
        [uuid]
      );
      const updatedProduct = updatedProductRows[0];

      return {
        status: "success",
        code: 200,
        message: "Product updated successfully",
        product: updatedProduct,
      };
    } catch (error) {
      console.error("❌ Update Product Error:", error);
      return {
        status: "error",
        code: 500,
        message:
          error.sqlMessage || "An error occurred while updating the product",
      };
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
};

module.exports = productModel;

const pool = require("../database/db-config");

const productModel = {
 // ✅ Create Product
 createProduct: async (store_id, data) => {
  try {
    const { slug, sku } = data;
    const [existingProduct] = await pool.query(
      `SELECT * FROM products WHERE slug = ?`, [slug]
    );
    if (existingProduct.length > 0) {
      const error = new Error(`Product with slug '${slug}' already exists.`);
      error.statusCode = 409;
      throw error;
    }

    const [existingVariant] = await pool.query(
      `SELECT * FROM product_variants WHERE sku = ?`, [sku]
    );
    if (existingVariant.length > 0) {
      const error = new Error(`Variant with SKU '${sku}' already exists.`);
      error.statusCode = 409;
      throw error;
    }

    const [result] = await pool.query(
      `INSERT INTO products (store_id, vendor_id, category_id, name, slug, description, status)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [store_id, data.vendor_id || null, data.category_id, data.name, slug, data.description || '', data.status || 'draft']
    );

    return { productId: result.insertId };
  } catch (error) {
    console.error(`❌ Create Product Error: ${error.message}`);
    throw error;
  }
},
  // ✅ Update Product
  updateProduct: async (id, data) => {
    const [result] = await pool.query(
      `UPDATE products SET
        category_id = ?, name = ?, slug = ?, description = ?, status = ?
       WHERE id = ?`,
      [
        data.category_id,
        data.name,
        data.slug,
        data.description,
        data.status || 'draft',
        id
      ]
    );
    return result.affectedRows > 0;
  },

  // ✅ Get Product by ID
  getProductById: async (id) => {
    const [rows] = await pool.query(`SELECT * FROM products WHERE id = ?`, [id]);
    return rows[0] || null;
  },

  // ✅ Delete Product (Soft delete recommended)
  deleteProduct: async (id) => {
    const [result] = await pool.query(`DELETE FROM products WHERE id = ?`, [id]);
    return result.affectedRows > 0;
  },

  getProductByUUID: async (uuid) => {
    const [rows] = await pool.query(
      `SELECT * FROM products WHERE uuid = ? AND is_deleted = FALSE`, 
      [uuid]
    );
    return rows[0] || null;
  },
  

  // ✅ Get All Products (Pagination + Search + Filter)
  getProducts: async ({ storeId, search, categoryId, status, priceMin, priceMax, ratingMin, page = 1, limit = 10 }) => {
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
      filters.push(`id IN (SELECT product_id FROM product_variants WHERE price >= ?)`);
      values.push(priceMin);
    }
  
    if (priceMax !== undefined) {
      filters.push(`id IN (SELECT product_id FROM product_variants WHERE price <= ?)`);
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
        pages: Math.ceil(count / limit)
      }
    };
  }
    
};

module.exports = productModel;
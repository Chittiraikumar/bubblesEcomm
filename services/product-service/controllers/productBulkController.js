const productModel = require("../models/productModel");
const variantModel = require("../models/variantModel");
const attributeModel = require("../models/attributeModel");
const mediaModel = require("../models/mediaModel");
const { parseCSV, writeCSV } = require("../utils/fileUtils");

const productBulkController = {
  // ✅ Export Products (CSV or JSON)
  exportProducts: async (req, res) => {
    try {
      const storeId = req.query.store_id;
      const format = req.query.format || "json"; // 'csv' or 'json'

      const result = await productModel.getProducts({ storeId, page: 1, limit: 1000 });
      const products = result.products;

      if (!products.length) {
        return res.status(404).json({ status: "error", message: "No products found to export" });
      }

      if (format === "csv") {
        const outputPath = `./exports/products-${Date.now()}.csv`; // dynamic filename
        const file = await jsonToCSV(products, outputPath);
        return res.download(file);
      }

      // JSON export fallback
      res.setHeader("Content-Disposition", "attachment; filename=products.json");
      res.json(products);
    } catch (error) {
      console.error("❌ Export Error:", error);
      res.status(500).json({ status: "error", message: "Export Failed" });
    }
  },

  // ✅ Import Products CSV
  importProductsCSV: async (req, res) => {
    try {
      const storeId = req.body.store_id;
      if (!req.file) {
        return res.status(400).json({ status: "error", message: "CSV file is required" });
      }

      const csvFile = req.file.path;
      const products = await parseCSV(csvFile);

      if (!products.length) {
        return res.status(400).json({ status: "error", message: "No products found in CSV" });
      }

      let imported = 0;
      for (const row of products) {
        const productData = {
          store_id: storeId,
          category_id: row.category_id,
          name: row.name,
          slug: row.slug || row.name.toLowerCase().replace(/ /g, "-"),
          description: row.description || "",
          status: row.status || "draft"
        };

        await productModel.createProduct(productData);
        imported++;
      }

      res.status(201).json({ status: "success", message: `${imported} products imported successfully` });
    } catch (error) {
      console.error("❌ Import Error:", error);
      res.status(500).json({ status: "error", message: "Import Failed" });
    }
  }

};

module.exports = productBulkController;

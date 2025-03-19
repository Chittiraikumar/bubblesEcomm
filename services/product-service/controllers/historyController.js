const productModel = require("../models/productModel");
const historyModel = require("../models/historyModel");


const historyController = {

  rollbackMultipleProducts: async (req, res) => {
    try {
      const historyIds = req.body.history_ids; // Array of history record IDs
      const userId = req.user.id;
  
      if (!historyIds || !Array.isArray(historyIds)) {
        return res.status(400).json({ status: "error", message: "history_ids array is required" });
      }
  
      const rollbackResults = [];
  
      for (const historyId of historyIds) {
        const history = await historyModel.getHistoryById(historyId);
  
        if (!history) {
          rollbackResults.push({ historyId, status: "error", message: "History record not found" });
          continue;
        }
  
        let rollbackData = null;
  
        if (history.action === "updated") {
          rollbackData = history.changes.before;
        } else if (history.action === "deleted") {
          rollbackData = history.changes.deleted;
        } else {
          rollbackResults.push({ historyId, status: "error", message: "Unsupported rollback action" });
          continue;
        }
  
        if (!rollbackData) {
          rollbackResults.push({ historyId, status: "error", message: "No rollback data available" });
          continue;
        }
  
        const productId = history.product_id;
        const existingProduct = await productModel.getProductById(productId);
  
        if (!existingProduct && history.action === "deleted") {
          // Recreate product
          const restored = await productModel.createProduct(rollbackData);
          await historyModel.logHistory({
            product_id: restored.productId,
            action: "restored",
            changed_by: userId,
            changes: { restored_from_history_id: historyId }
          });
  
          rollbackResults.push({ historyId, status: "success", message: "Product restored" });
        } else {
          // Rollback update
          const updated = await productModel.updateProduct(productId, rollbackData);
          if (!updated) {
            rollbackResults.push({ historyId, status: "error", message: "Failed to rollback product" });
            continue;
          }
  
          await historyModel.logHistory({
            product_id: productId,
            action: "rollback",
            changed_by: userId,
            changes: {
              rolled_back_to: rollbackData,
              rolled_back_from_history_id: historyId
            }
          });
  
          rollbackResults.push({ historyId, status: "success", message: "Product rolled back" });
        }
      }
  
      res.status(200).json({
        status: "success",
        message: "Bulk rollback completed",
        results: rollbackResults
      });
    } catch (error) {
      console.error("❌ Bulk Rollback Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },
  
  rollbackToVersion: async (req, res) => {
    try {
      const productId = req.params.productId;
      const version = req.params.version;
      const userId = req.user.id;
  
      const history = await historyModel.getHistoryByProductAndVersion(productId, version);
  
      if (!history) {
        return res.status(404).json({ status: "error", message: "Version not found" });
      }
  
      let rollbackData = null;
  
      if (history.action === "updated") {
        rollbackData = history.changes.before;
      } else if (history.action === "deleted") {
        rollbackData = history.changes.deleted;
      } else {
        return res.status(400).json({ status: "error", message: "Unsupported rollback action" });
      }
  
      const existingProduct = await productModel.getProductById(productId);
  
      if (!existingProduct && history.action === "deleted") {
        const restored = await productModel.createProduct(rollbackData);
  
        await historyModel.logHistory({
          product_id: restored.productId,
          action: "restored",
          changed_by: userId,
          changes: { restored_from_version: version }
        });
  
        return res.status(200).json({
          status: "success",
          message: "Product restored from version",
          data: restored
        });
      } else {
        const updated = await productModel.updateProduct(productId, rollbackData);
  
        if (!updated) {
          return res.status(400).json({ status: "error", message: "Failed to rollback product" });
        }
  
        await historyModel.logHistory({
          product_id: productId,
          action: "rollback",
          changed_by: userId,
          changes: {
            rolled_back_to_version: version,
            rolled_back_data: rollbackData
          }
        });
  
        res.status(200).json({
          status: "success",
          message: `Product rolled back to version ${version}`
        });
      }
    } catch (error) {
      console.error("❌ Rollback To Version Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },  

  // ✅ Rollback product to previous version using history record
  rollbackProduct: async (req, res) => {
    try {
      const historyId = req.params.id;
      const userId = req.user.id;
  
      const history = await historyModel.getHistoryById(historyId);
  
      if (!history) {
        return res.status(404).json({ status: "error", message: "History not found" });
      }
  
      const { product_id } = history;
      const rollbackData = history.changes.before;
  
      if (!rollbackData) {
        return res.status(400).json({ status: "error", message: "No rollback data available" });
      }
  
      // ✅ Rollback product
      await productModel.updateProduct(product_id, rollbackData.product);
  
      // ✅ Rollback variants
      await variantModel.deleteAllVariantsByProductId(product_id);
      for (const variant of rollbackData.variants) {
        delete variant.id; // Remove old ID to avoid conflicts
        variant.product_id = product_id;
        await variantModel.createVariant(variant);
      }
  
      // ✅ Rollback attributes
      await attributeModel.deleteAllAttributesByProductId(product_id);
      for (const attribute of rollbackData.attributes) {
        delete attribute.id; // Remove old ID
        attribute.product_id = product_id;
        await attributeModel.createAttribute(attribute);
      }
  
      // ✅ Log rollback action
      await historyModel.logHistory({
        product_id: product_id,
        action: "rollback",
        changed_by: userId,
        changes: {
          rolled_back_to: rollbackData,
          rolled_back_from_history_id: historyId
        }
      });
  
      res.status(200).json({
        status: "success",
        message: "Product, variants, and attributes rolled back successfully"
      });
    } catch (error) {
      console.error("❌ Rollback Product Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },


  // ✅ Get History by Product ID
  getHistoryByProductId: async (req, res) => {
    try {
      const productId = req.params.productId;
      const history = await historyModel.getHistoryByProductId(productId);

      res.status(200).json({
        status: "success",
        data: history
      });
    } catch (error) {
      console.error("❌ Get Product History Error:", error);
      res.status(500).json({
        status: "error",
        message: "Internal Server Error"
      });
    }
  },

  // ✅ Get History by ID
  getHistoryById: async (req, res) => {
    try {
      const id = req.params.id;
      const history = await historyModel.getHistoryById(id);

      if (!history) {
        return res.status(404).json({ status: "error", message: "History not found" });
      }

      res.status(200).json({
        status: "success",
        data: history
      });
    } catch (error) {
      console.error("❌ Get History Error:", error);
      res.status(500).json({
        status: "error",
        message: "Internal Server Error"
      });
    }
  }
};

module.exports = historyController;
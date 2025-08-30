const productModel = require("../models/productModel");
const historyModel = require("../models/historyModel");
const variantModel = require("../models/variantModel"); // ✅ ADDED: Missing import
const attributeModel = require("../models/attributeModel"); // ✅ ADDED: Missing import
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");

// ✅ Async handler wrapper for consistent error handling
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const historyController = {
  /**
   * ✅ FIXED: Complete Rollback Product with Variants & Attributes
   */
  rollbackProduct: asyncHandler(async (req, res) => {
    const historyId = req.params.id;
    const userId = req.user.id;

    const history = await historyModel.getHistoryById(historyId);
    if (!history) {
      return res
        .status(404)
        .json(formatResponse("error", "History record not found"));
    }

    const { product_id } = history;
    const rollbackData = history.changes.before;

    if (!rollbackData) {
      return res
        .status(400)
        .json(formatResponse("error", "No rollback data available"));
    }

    // ✅ FIXED: Complete rollback implementation
    try {
      // ✅ 1. Rollback main product data
      if (rollbackData.product) {
        await productModel.updateProduct(product_id, rollbackData.product);
      }

      // ✅ 2. ROLLBACK VARIANTS - DELETE & RECREATE
      if (rollbackData.variants && Array.isArray(rollbackData.variants)) {
        // Delete all existing variants for this product
        await variantModel.deleteAllVariantsByProductId(product_id);

        // Recreate variants from rollback data
        for (const variant of rollbackData.variants) {
          delete variant.id; // Remove old ID to avoid conflicts
          variant.product_id = product_id; // Ensure correct product_id
          await variantModel.createVariant(variant);
        }
      }

      // ✅ 3. ROLLBACK ATTRIBUTES - DELETE & RECREATE
      if (rollbackData.attributes && Array.isArray(rollbackData.attributes)) {
        // Delete all existing attributes for this product
        await attributeModel.deleteAllAttributesByProductId(product_id);

        // Recreate attributes from rollback data
        for (const attribute of rollbackData.attributes) {
          delete attribute.id; // Remove old ID to avoid conflicts
          attribute.product_id = product_id; // Ensure correct product_id
          await attributeModel.createAttribute(attribute);
        }
      }

      // ✅ 4. Log rollback action
      await historyModel.logHistory({
        product_id: product_id,
        action: "rollback",
        changed_by: userId,
        changes: {
          rolled_back_to: rollbackData,
          rolled_back_from_history_id: historyId,
          rollback_includes: {
            product: !!rollbackData.product,
            variants: rollbackData.variants?.length || 0,
            attributes: rollbackData.attributes?.length || 0,
          },
        },
      });

      res.status(200).json(
        formatResponse(
          "success",
          "Product, variants, and attributes rolled back successfully",
          {
            productId: product_id,
            historyId: parseInt(historyId),
            rollback_summary: {
              product_updated: !!rollbackData.product,
              variants_restored: rollbackData.variants?.length || 0,
              attributes_restored: rollbackData.attributes?.length || 0,
            },
          }
        )
      );
    } catch (error) {
      console.error("❌ Rollback error:", error);
      return res
        .status(500)
        .json(formatResponse("error", "Failed to complete rollback"));
    }
  }),

  /**
   * ✅ FIXED: Enhanced Rollback Multiple Products
   */
  rollbackMultipleProducts: asyncHandler(async (req, res) => {
    const historyIds = req.body.history_ids;
    const userId = req.user.id;

    if (!historyIds || !Array.isArray(historyIds)) {
      return res
        .status(400)
        .json(formatResponse("error", "history_ids array is required"));
    }

    const rollbackResults = [];

    for (const historyId of historyIds) {
      try {
        const history = await historyModel.getHistoryById(historyId);
        if (!history) {
          rollbackResults.push({
            historyId,
            status: "error",
            message: "History record not found",
          });
          continue;
        }

        let rollbackData = null;
        if (history.action === "updated") {
          rollbackData = history.changes.before;
        } else if (history.action === "deleted") {
          rollbackData = history.changes.deleted;
        } else {
          rollbackResults.push({
            historyId,
            status: "error",
            message: "Unsupported rollback action",
          });
          continue;
        }

        if (!rollbackData) {
          rollbackResults.push({
            historyId,
            status: "error",
            message: "No rollback data available",
          });
          continue;
        }

        const productId = history.product_id;
        const existingProduct = await productModel.getProductById(productId);

        if (!existingProduct && history.action === "deleted") {
          // ✅ Recreate deleted product with all components
          const restored = await productModel.createProduct(
            rollbackData.product || rollbackData
          );

          // ✅ Restore variants if available
          if (rollbackData.variants && Array.isArray(rollbackData.variants)) {
            for (const variant of rollbackData.variants) {
              delete variant.id;
              variant.product_id = restored.productId;
              await variantModel.createVariant(variant);
            }
          }

          // ✅ Restore attributes if available
          if (
            rollbackData.attributes &&
            Array.isArray(rollbackData.attributes)
          ) {
            for (const attribute of rollbackData.attributes) {
              delete attribute.id;
              attribute.product_id = restored.productId;
              await attributeModel.createAttribute(attribute);
            }
          }

          await historyModel.logHistory({
            product_id: restored.productId,
            action: "restored",
            changed_by: userId,
            changes: { restored_from_history_id: historyId },
          });

          rollbackResults.push({
            historyId,
            status: "success",
            message: "Product with variants and attributes restored",
          });
        } else {
          // ✅ Rollback existing product
          await productModel.updateProduct(
            productId,
            rollbackData.product || rollbackData
          );

          // ✅ Rollback variants
          if (rollbackData.variants && Array.isArray(rollbackData.variants)) {
            await variantModel.deleteAllVariantsByProductId(productId);
            for (const variant of rollbackData.variants) {
              delete variant.id;
              variant.product_id = productId;
              await variantModel.createVariant(variant);
            }
          }

          // ✅ Rollback attributes
          if (
            rollbackData.attributes &&
            Array.isArray(rollbackData.attributes)
          ) {
            await attributeModel.deleteAllAttributesByProductId(productId);
            for (const attribute of rollbackData.attributes) {
              delete attribute.id;
              attribute.product_id = productId;
              await attributeModel.createAttribute(attribute);
            }
          }

          await historyModel.logHistory({
            product_id: productId,
            action: "rollback",
            changed_by: userId,
            changes: {
              rolled_back_to: rollbackData,
              rolled_back_from_history_id: historyId,
            },
          });

          rollbackResults.push({
            historyId,
            status: "success",
            message: "Product with variants and attributes rolled back",
          });
        }
      } catch (error) {
        console.error(
          `❌ Error processing rollback for history ${historyId}:`,
          error
        );
        rollbackResults.push({
          historyId,
          status: "error",
          message: "Internal error during rollback",
        });
      }
    }

    res.status(200).json(
      formatResponse("success", "Bulk rollback completed", {
        results: rollbackResults,
        totalProcessed: historyIds.length,
        successCount: rollbackResults.filter((r) => r.status === "success")
          .length,
        errorCount: rollbackResults.filter((r) => r.status === "error").length,
      })
    );
  }),

  /**
   * ✅ FIXED: Enhanced Rollback to Version
   */
  rollbackToVersion: asyncHandler(async (req, res) => {
    const { productId, version } = req.params;
    const userId = req.user.id;

    if (!productId || isNaN(productId)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid product ID is required"));
    }

    if (!version || isNaN(version)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid version number is required"));
    }

    const history = await historyModel.getHistoryByProductAndVersion(
      productId,
      version
    );
    if (!history) {
      return res.status(404).json(formatResponse("error", "Version not found"));
    }

    let rollbackData = null;
    if (history.action === "updated") {
      rollbackData = history.changes.before;
    } else if (history.action === "deleted") {
      rollbackData = history.changes.deleted;
    } else {
      return res
        .status(400)
        .json(formatResponse("error", "Unsupported rollback action"));
    }

    const existingProduct = await productModel.getProductById(productId);

    if (!existingProduct && history.action === "deleted") {
      // ✅ Restore deleted product
      const restored = await productModel.createProduct(
        rollbackData.product || rollbackData
      );

      // ✅ Restore variants
      if (rollbackData.variants && Array.isArray(rollbackData.variants)) {
        for (const variant of rollbackData.variants) {
          delete variant.id;
          variant.product_id = restored.productId;
          await variantModel.createVariant(variant);
        }
      }

      // ✅ Restore attributes
      if (rollbackData.attributes && Array.isArray(rollbackData.attributes)) {
        for (const attribute of rollbackData.attributes) {
          delete attribute.id;
          attribute.product_id = restored.productId;
          await attributeModel.createAttribute(attribute);
        }
      }

      await historyModel.logHistory({
        product_id: restored.productId,
        action: "restored",
        changed_by: userId,
        changes: { restored_from_version: version },
      });

      return res.status(200).json(
        formatResponse("success", "Product restored from version", {
          productId: restored.productId,
          version: parseInt(version),
          action: "restored",
        })
      );
    } else {
      // ✅ Rollback to version
      await productModel.updateProduct(
        productId,
        rollbackData.product || rollbackData
      );

      // ✅ Rollback variants to version
      if (rollbackData.variants && Array.isArray(rollbackData.variants)) {
        await variantModel.deleteAllVariantsByProductId(productId);
        for (const variant of rollbackData.variants) {
          delete variant.id;
          variant.product_id = productId;
          await variantModel.createVariant(variant);
        }
      }

      // ✅ Rollback attributes to version
      if (rollbackData.attributes && Array.isArray(rollbackData.attributes)) {
        await attributeModel.deleteAllAttributesByProductId(productId);
        for (const attribute of rollbackData.attributes) {
          delete attribute.id;
          attribute.product_id = productId;
          await attributeModel.createAttribute(attribute);
        }
      }

      await historyModel.logHistory({
        product_id: productId,
        action: "rollback",
        changed_by: userId,
        changes: {
          rolled_back_to_version: version,
          rolled_back_data: rollbackData,
        },
      });

      res.status(200).json(
        formatResponse("success", `Product rolled back to version ${version}`, {
          productId: parseInt(productId),
          version: parseInt(version),
          action: "rollback",
        })
      );
    }
  }),

  // ✅ Keep existing methods unchanged
  getHistoryByProductId: asyncHandler(async (req, res) => {
    const productId = req.params.productId;
    const history = await historyModel.getHistoryByProductId(productId);
    res.status(200).json({
      status: "success",
      data: history,
    });
  }),

  getHistoryById: asyncHandler(async (req, res) => {
    const id = req.params.id;
    const history = await historyModel.getHistoryById(id);
    if (!history) {
      return res
        .status(404)
        .json({ status: "error", message: "History not found" });
    }
    res.status(200).json({
      status: "success",
      data: history,
    });
  }),
};

module.exports = historyController;

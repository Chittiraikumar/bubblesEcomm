const inventoryModel = require("../models/inventoryModel");
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");

// ✅ Async handler wrapper for consistent error handling
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const inventoryController = {
  /**
   * ✅ Create Inventory with Enhanced Validation
   */
  createInventory: asyncHandler(async (req, res) => {
    const {
      product_id,
      variant_id,
      store_type,
      stock_in,
      stock_out,
      transaction_type,
    } = req.body;

    // ✅ Input validation
    if (!product_id || !variant_id) {
      return res
        .status(400)
        .json(
          formatResponse("error", "product_id and variant_id are required")
        );
    }

    // ✅ Validate numeric fields
    if ((stock_in && isNaN(stock_in)) || (stock_out && isNaN(stock_out))) {
      return res
        .status(400)
        .json(
          formatResponse(
            "error",
            "stock_in and stock_out must be valid numbers"
          )
        );
    }

    // ✅ Validate store_type
    if (store_type && !["online", "offline"].includes(store_type)) {
      return res
        .status(400)
        .json(
          formatResponse("error", "store_type must be 'online' or 'offline'")
        );
    }

    // ✅ Validate transaction_type
    const validTransactionTypes = ["restock", "sale", "return", "damage"];
    if (transaction_type && !validTransactionTypes.includes(transaction_type)) {
      return res
        .status(400)
        .json(
          formatResponse(
            "error",
            `transaction_type must be one of: ${validTransactionTypes.join(
              ", "
            )}`
          )
        );
    }

    const inventory = await inventoryModel.createInventory(req.body);

    res
      .status(201)
      .json(
        formatResponse(
          "success",
          "Inventory record created successfully",
          inventory
        )
      );
  }),

  /**
   * ✅ Get All Inventory with Pagination
   */
  getAllInventory: asyncHandler(async (req, res) => {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 50, 100); // Max 100
    const offset = (page - 1) * limit;

    const [inventory, totalCount] = await Promise.all([
      inventoryModel.getAllInventory(limit, offset),
      inventoryModel.getInventoryCount(),
    ]);

    res.status(200).json(
      formatResponse("success", "Inventory fetched successfully", {
        inventory,
        pagination: {
          totalItems: totalCount,
          totalPages: Math.ceil(totalCount / limit),
          currentPage: page,
          pageSize: limit,
        },
      })
    );
  }),

  /**
   * ✅ Get Available Inventory with Enhanced Response
   */
  getAvailableInventory: asyncHandler(async (req, res) => {
    const { variantId } = req.params;

    if (!variantId || isNaN(variantId)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid variant ID is required"));
    }

    const stock = await inventoryModel.getAvailableInventory(variantId);

    res.status(200).json(
      formatResponse("success", "Available inventory fetched successfully", {
        variantId: parseInt(variantId),
        inventory: stock,
      })
    );
  }),

  /**
   * ✅ Get Inventory Summary with Enhanced Data
   */
  getInventorySummary: asyncHandler(async (req, res) => {
    const { variantId } = req.params;

    if (!variantId || isNaN(variantId)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid variant ID is required"));
    }

    const summary = await inventoryModel.getInventorySummaryByTypeForAllStores(
      variantId
    );

    res.status(200).json(
      formatResponse("success", "Inventory summary fetched successfully", {
        variantId: parseInt(variantId),
        summary,
      })
    );
  }),

  /**
   * ✅ Get Inventory by Variant and Store Type with Enhanced Validation
   */
  getInventoryByVariantAndStoreType: asyncHandler(async (req, res) => {
    const { variantId } = req.params;
    const { store_type } = req.query;

    if (!variantId || isNaN(variantId)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid variant ID is required"));
    }

    const storeType = store_type === "offline" ? "offline" : "online"; // Default to 'online'
    const inventory = await inventoryModel.getInventoryByVariantAndStoreType(
      variantId,
      storeType
    );

    res.status(200).json(
      formatResponse("success", "Inventory fetched successfully", {
        variantId: parseInt(variantId),
        storeType,
        inventory,
      })
    );
  }),

  /**
   * ✅ Get Inventory by ID with Validation
   */
  getInventoryById: asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid inventory ID is required"));
    }

    const inventory = await inventoryModel.getInventoryById(id);

    if (!inventory) {
      return res
        .status(404)
        .json(formatResponse("error", "Inventory record not found"));
    }

    res
      .status(200)
      .json(
        formatResponse(
          "success",
          "Inventory record fetched successfully",
          inventory
        )
      );
  }),

  /**
   * ✅ Update Inventory with Enhanced Validation
   */
  updateInventory: asyncHandler(async (req, res) => {
    const { id } = req.params;
    const updateData = req.body;

    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid inventory ID is required"));
    }

    // ✅ Validate numeric fields
    if (
      (updateData.stock_in !== undefined && isNaN(updateData.stock_in)) ||
      (updateData.stock_out !== undefined && isNaN(updateData.stock_out))
    ) {
      return res
        .status(400)
        .json(
          formatResponse(
            "error",
            "stock_in and stock_out must be valid numbers"
          )
        );
    }

    // ✅ Validate store_type
    if (
      updateData.store_type &&
      !["online", "offline"].includes(updateData.store_type)
    ) {
      return res
        .status(400)
        .json(
          formatResponse("error", "store_type must be 'online' or 'offline'")
        );
    }

    // ✅ Check if inventory exists
    const existingInventory = await inventoryModel.getInventoryById(id);
    if (!existingInventory) {
      return res
        .status(404)
        .json(formatResponse("error", "Inventory record not found"));
    }

    const result = await inventoryModel.updateInventory(id, updateData);

    if (!result.success) {
      return res
        .status(500)
        .json(formatResponse("error", "Failed to update inventory record"));
    }

    res.status(200).json(
      formatResponse("success", "Inventory record updated successfully", {
        inventoryId: id,
        affectedRows: result.affectedRows,
      })
    );
  }),

  /**
   * ✅ Delete Inventory with Enhanced Validation
   */
  deleteInventory: asyncHandler(async (req, res) => {
    const { id } = req.params;

    if (!id || isNaN(id)) {
      return res
        .status(400)
        .json(formatResponse("error", "Valid inventory ID is required"));
    }

    // ✅ Check if inventory exists
    const existingInventory = await inventoryModel.getInventoryById(id);
    if (!existingInventory) {
      return res
        .status(404)
        .json(formatResponse("error", "Inventory record not found"));
    }

    const deleted = await inventoryModel.deleteInventory(id);

    if (!deleted) {
      return res
        .status(500)
        .json(formatResponse("error", "Failed to delete inventory record"));
    }

    res
      .status(200)
      .json(formatResponse("success", "Inventory record deleted successfully"));
  }),

  /**
   * ✅ Bulk Create Inventory Records
   */
  bulkCreateInventory: asyncHandler(async (req, res) => {
    const { inventoryData } = req.body;

    if (!Array.isArray(inventoryData) || inventoryData.length === 0) {
      return res
        .status(400)
        .json(
          formatResponse("error", "inventoryData must be a non-empty array")
        );
    }

    // ✅ Validate each record
    for (let i = 0; i < inventoryData.length; i++) {
      const record = inventoryData[i];
      if (!record.product_id || !record.variant_id) {
        return res
          .status(400)
          .json(
            formatResponse(
              "error",
              `Record ${i + 1}: product_id and variant_id are required`
            )
          );
      }
    }

    const result = await inventoryModel.bulkCreateInventory(inventoryData);

    res.status(201).json(
      formatResponse("success", "Inventory records created successfully", {
        recordsCreated: result.records.length,
        records: result.records,
      })
    );
  }),
};

module.exports = inventoryController;

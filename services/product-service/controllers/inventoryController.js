const inventoryModel = require("../models/inventoryModel");

const inventoryController = {
  // ✅ Create Inventory
  createInventory: async (req, res) => {
    try {
      const data = req.body;
      const inventory = await inventoryModel.createInventory(data);
      res.status(201).json({
        status: "success",
        message: "Inventory record created",
        data: inventory,
      });
    } catch (error) {
      console.error("❌ Create Inventory Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Get All Inventory
  getAllInventory: async (req, res) => {
    try {
      const inventory = await inventoryModel.getAllInventory();
      res.status(200).json({ status: "success", data: inventory });
    } catch (error) {
      console.error("❌ Get All Inventory Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Get Inventory by Variant ID
  getInventoryByVariantId: async (req, res) => {
    try {
      const variantId = req.params.variantId;
      const inventory = await inventoryModel.getInventoryByVariantId(variantId);
      res.status(200).json({ status: "success", data: inventory });
    } catch (error) {
      console.error("❌ Get Inventory Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Get Inventory by Variant ID and Store Type
  getInventoryByVariantAndStoreType: async (req, res) => {
    try {
      const { variantId } = req.params;
      const { store_type } = req.query;

      if (!variantId) {
        return res
          .status(400)
          .json({ error: "variantId is required in params" });
      }

      const storeType = store_type === "offline" ? "offline" : "online"; // default to 'online'
      const inventory = await inventoryModel.getInventoryByVariantAndStoreType(
        variantId,
        storeType
      );

      return res.status(200).json({ data: inventory });
    } catch (error) {
      console.error("Error fetching inventory:", error);
      return res.status(500).json({ error: "Failed to fetch inventory data" });
    }
  },

  // ✅ Get Inventory by ID
  getInventoryById: async (req, res) => {
    try {
      const id = req.params.id;
      const inventory = await inventoryModel.getInventoryById(id);
      if (!inventory) {
        return res
          .status(404)
          .json({ status: "error", message: "Inventory record not found" });
      }
      res.status(200).json({ status: "success", data: inventory });
    } catch (error) {
      console.error("❌ Get Inventory Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Update Inventory
  updateInventory: async (req, res) => {
    try {
      const id = req.params.id;
      const data = req.body;

      const updated = await inventoryModel.updateInventory(id, data);
      if (!updated) {
        return res
          .status(404)
          .json({ status: "error", message: "Inventory record not found" });
      }

      res.status(200).json({ status: "success", message: "Inventory updated" });
    } catch (error) {
      console.error("❌ Update Inventory Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Delete Inventory
  deleteInventory: async (req, res) => {
    try {
      const id = req.params.id;

      const deleted = await inventoryModel.deleteInventory(id);
      if (!deleted) {
        return res
          .status(404)
          .json({ status: "error", message: "Inventory record not found" });
      }

      res
        .status(200)
        .json({ status: "success", message: "Inventory record deleted" });
    } catch (error) {
      console.error("❌ Delete Inventory Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },
};

module.exports = inventoryController;

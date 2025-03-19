const variantModel = require("../models/variantModel");

const variantController = {
  // ✅ Create Variant
  createVariant: async (req, res) => {
    try {
      const data = req.body;
      const variant = await variantModel.createVariant(data);
      res.status(201).json({ status: "success", message: "Variant created", data: variant });
    } catch (error) {
      console.error("❌ Create Variant Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Get Variants by Product ID
  getVariantsByProductId: async (req, res) => {
    try {
      const productId = req.params.productId;
      const variants = await variantModel.getVariantsByProductId(productId);
      res.status(200).json({ status: "success", data: variants });
    } catch (error) {
      console.error("❌ Get Variants Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Get Variant by ID
  getVariantById: async (req, res) => {
    try {
      const id = req.params.id;
      const variant = await variantModel.getVariantById(id);
      if (!variant) {
        return res.status(404).json({ status: "error", message: "Variant not found" });
      }
      res.status(200).json({ status: "success", data: variant });
    } catch (error) {
      console.error("❌ Get Variant Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Update Variant
  updateVariant: async (req, res) => {
    try {
      const id = req.params.id;
      const data = req.body;

      const updated = await variantModel.updateVariant(id, data);
      if (!updated) {
        return res.status(404).json({ status: "error", message: "Variant not found" });
      }

      res.status(200).json({ status: "success", message: "Variant updated" });
    } catch (error) {
      console.error("❌ Update Variant Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Delete Variant
  deleteVariant: async (req, res) => {
    try {
      const id = req.params.id;

      const deleted = await variantModel.deleteVariant(id);
      if (!deleted) {
        return res.status(404).json({ status: "error", message: "Variant not found" });
      }

      res.status(200).json({ status: "success", message: "Variant deleted" });
    } catch (error) {
      console.error("❌ Delete Variant Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  }
};

module.exports = variantController;
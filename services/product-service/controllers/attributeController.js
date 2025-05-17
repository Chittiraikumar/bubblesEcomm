const attributeModel = require("../models/attributeModel");

const attributeController = {
  // ✅ Create Attribute
  createAttribute: async (req, res) => {
    try {
      const data = req.body;
      const attribute = await attributeModel.createAttribute(data);
      res.status(201).json({
        status: "success",
        message: "Attribute created",
        data: attribute,
      });
    } catch (error) {
      console.error("❌ Create Attribute Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Get Attributes by Variant ID
  getAttributesByVariantId: async (req, res) => {
    try {
      const variantId = req.params.variantId;
      const attributes = await attributeModel.getAttributesByVariantId(
        variantId
      );
      res.status(200).json({ status: "success", data: attributes });
    } catch (error) {
      console.error("❌ Get Attributes Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Update Attribute
  updateAttribute: async (req, res) => {
    try {
      const id = req.params.id;
      const data = req.body;

      const updated = await attributeModel.updateAttribute(id, data);
      if (!updated) {
        return res
          .status(404)
          .json({ status: "error", message: "Attribute not found" });
      }

      res.status(200).json({ status: "success", message: "Attribute updated" });
    } catch (error) {
      console.error("❌ Update Attribute Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Delete Attribute
  deleteAttribute: async (req, res) => {
    try {
      const id = req.params.id;

      const deleted = await attributeModel.softDeleteAllAttributesByVariantIds(
        id
      );
      if (!deleted) {
        return res
          .status(404)
          .json({ status: "error", message: "Attribute not found" });
      }

      res.status(200).json({ status: "success", message: "Attribute deleted" });
    } catch (error) {
      console.error("❌ Delete Attribute Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },
};

module.exports = attributeController;

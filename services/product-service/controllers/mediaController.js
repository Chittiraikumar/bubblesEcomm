const mediaModel = require("../models/mediaModel");
const path = require("path");
const fs = require("fs");

const mediaController = {
  // ✅ Upload Media File Handler
  uploadMediaFile: async (req, res) => {
    try {
      if (!req.file) {
        return res
          .status(400)
          .json({ status: "error", message: "No file uploaded" });
      }

      // ✅ Use the folder from header (fallback to general if not set)
      const folder = req.headers["x-upload-folder"] || "general";
      const fileUrl = `${req.protocol}://${req.get("host")}/uploads/${folder}/${
        req.file.filename
      }`;

      return res.status(200).json({
        status: "success",
        message: "File uploaded successfully",
        data: {
          url: fileUrl,
          filename: req.file.filename,
          folder: folder, // ✅ Use the actual folder from header
        },
      });
    } catch (err) {
      console.error(err);
      return res
        .status(500)
        .json({ status: "error", message: "File upload failed" });
    }
  },

  // ✅ This function is reusable
  processMediaUpload: async (req) => {
    if (!req.file) {
      throw new Error("No file uploaded");
    }

    const folder = req.headers["x-upload-folder"] || "general";
    const fileUrl = `${req.protocol}://${req.get("host")}/uploads/${folder}/${
      req.file.filename
    }`;

    return {
      url: fileUrl,
      filename: req.file.filename,
      folder,
    };
  },

  // ✅ Create Media
  createMedia: async (req, res) => {
    try {
      const data = req.body;
      const media = await mediaModel.createMedia(data);
      res
        .status(201)
        .json({ status: "success", message: "Media added", data: media });
    } catch (error) {
      console.error("❌ Create Media Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Get Media by Product ID
  getMediaByProductId: async (req, res) => {
    try {
      const productId = req.params.productId;
      const media = await mediaModel.getMediaByProductId(productId);
      res.status(200).json({ status: "success", data: media });
    } catch (error) {
      console.error("❌ Get Media by Product ID Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Get Media by ID
  getMediaById: async (req, res) => {
    try {
      const id = req.params.id;
      const media = await mediaModel.getMediaById(id);
      if (!media || media.status === "deleted") {
        return res
          .status(404)
          .json({ status: "error", message: "Media not found" });
      }
      res.status(200).json({ status: "success", data: media });
    } catch (error) {
      console.error("❌ Get Media by ID Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Update Media
  updateMedia: async (req, res) => {
    try {
      const id = req.params.id;
      const data = req.body;

      const updated = await mediaModel.updateMedia(id, data);
      if (!updated) {
        return res.status(404).json({
          status: "error",
          message: "Media not found or no valid fields",
        });
      }

      res.status(200).json({ status: "success", message: "Media updated" });
    } catch (error) {
      console.error("❌ Update Media Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },

  // ✅ Delete Media (Soft Delete)
  deleteMedia: async (req, res) => {
    try {
      const id = req.params.id;

      const deleted = await mediaModel.softDeleteMediaById(id);
      if (!deleted) {
        return res
          .status(404)
          .json({ status: "error", message: "Media not found" });
      }

      res.status(200).json({ status: "success", message: "Media deleted" });
    } catch (error) {
      console.error("❌ Delete Media Error:", error);
      res
        .status(500)
        .json({ status: "error", message: "Internal Server Error" });
    }
  },
};

module.exports = mediaController;

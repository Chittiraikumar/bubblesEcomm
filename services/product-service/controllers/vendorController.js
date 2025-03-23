const vendorModel = require("../models/vendorModel");

const vendorController = {
  createVendor: async (req, res) => {
    try {
      const data = req.body;
      const vendor = await vendorModel.createVendor(data);
      res.status(201).json({ status: "success", message: "Vendor application submitted", data: vendor });
    } catch (error) {
      console.error("❌ Create Vendor Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },
  
  getAllVendors: async (req, res) => {
    try {
      const vendors = await vendorModel.getAllVendors();
      res.status(200).json({ status: "success", data: vendors });
    } catch (error) {
      console.error("❌ Get Vendors Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  getVendorById: async (req, res) => {
    try {
      const id = req.params.id;
      const vendor = await vendorModel.getVendorById(id);
      if (!vendor) return res.status(404).json({ status: "error", message: "Vendor not found" });
      res.status(200).json({ status: "success", data: vendor });
    } catch (error) {
      console.error("❌ Get Vendor Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  updateVendor: async (req, res) => {
    try {
      const id = req.params.id;
      const data = req.body;
      const updated = await vendorModel.updateVendor(id, data);
      if (!updated) return res.status(404).json({ status: "error", message: "Vendor not found" });
      res.status(200).json({ status: "success", message: "Vendor updated" });
    } catch (error) {
      console.error("❌ Update Vendor Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  deleteVendor: async (req, res) => {
    try {
      const id = req.params.id;
      const deleted = await vendorModel.deleteVendor(id);
      if (!deleted) return res.status(404).json({ status: "error", message: "Vendor not found" });
      res.status(200).json({ status: "success", message: "Vendor deleted" });
    } catch (error) {
      console.error("❌ Delete Vendor Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  approveVendor: async (req, res) => {
    try {
      const id = req.params.id;
      const approvedBy = req.user.id; // Assuming JWT middleware provides req.user
      const approved = await vendorModel.approveVendor(id, approvedBy);
      if (!approved) return res.status(400).json({ status: "error", message: "Vendor cannot be approved (invalid state)" });
      res.status(200).json({ status: "success", message: "Vendor approved successfully" });
    } catch (error) {
      console.error("❌ Approve Vendor Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  },

  rejectVendor: async (req, res) => {
    try {
      const id = req.params.id;
      const rejectedBy = req.user.id;
      const { reason } = req.body;
      const rejected = await vendorModel.rejectVendor(id, rejectedBy, reason);
      if (!rejected) return res.status(400).json({ status: "error", message: "Vendor cannot be rejected (invalid state)" });
      res.status(200).json({ status: "success", message: "Vendor rejected successfully" });
    } catch (error) {
      console.error("❌ Reject Vendor Error:", error);
      res.status(500).json({ status: "error", message: "Internal Server Error" });
    }
  }
};

module.exports = vendorController;

const vendorModel = require("../models/vendorModel");
const { formatResponse } = require("../../../shared/middlewares/responseFormatter");

const vendorController = {
  createVendor: async (req, res) => {
    try {
      const data = req.body;
      const vendor = await vendorModel.createVendor(data);
      res.status(201).json(formatResponse("success", "Vendor application submitted", vendor));
    } catch (error) {
      console.error("❌ Create Vendor Error:", error);
      res.status(500).json(formatResponse("error", "Internal Server Error"));
    }
  },

  getAllVendors: async (req, res) => {
    try {
      const vendors = await vendorModel.getAllVendors();
      res.status(200).json(formatResponse("success", "Vendors fetched successfully", vendors));
    } catch (error) {
      console.error("❌ Get Vendors Error:", error);
      res.status(500).json(formatResponse("error", "Internal Server Error"));
    }
  },

  getVendorById: async (req, res) => {
    try {
      const id = req.params.id;
      const vendor = await vendorModel.getVendorById(id);
      if (!vendor) return res.status(404).json(formatResponse("error", "Vendor not found"));
      res.status(200).json(formatResponse("success", "Vendor fetched successfully", vendor));
    } catch (error) {
      console.error("❌ Get Vendor Error:", error);
      res.status(500).json(formatResponse("error", "Internal Server Error"));
    }
  },

  updateVendor: async (req, res) => {
    try {
      const id = req.params.id;
      const data = req.body;
      const updated = await vendorModel.updateVendor(id, data);
      if (!updated) return res.status(404).json(formatResponse("error", "Vendor not found"));
      res.status(200).json(formatResponse("success", "Vendor updated successfully"));
    } catch (error) {
      console.error("❌ Update Vendor Error:", error);
      res.status(500).json(formatResponse("error", "Internal Server Error"));
    }
  },

  deleteVendor: async (req, res) => {
    try {
      const id = req.params.id;
      const deletedBy = req.user.id;
      const deleted = await vendorModel.deleteVendor(id, deletedBy);
      if (!deleted) return res.status(404).json(formatResponse("error", "Vendor not found"));
      res.status(200).json(formatResponse("success", "Vendor deleted successfully"));
    } catch (error) {
      console.error("❌ Delete Vendor Error:", error);
      res.status(500).json(formatResponse("error", "Internal Server Error"));
    }
  },

  approveVendor: async (req, res) => {
    try {
      const id = req.params.id;
      const approvedBy = req.user.id;
      const approved = await vendorModel.approveVendor(id, approvedBy);
      if (!approved) return res.status(400).json(formatResponse("error", "Vendor cannot be approved (invalid state)"));
      res.status(200).json(formatResponse("success", "Vendor approved successfully"));
    } catch (error) {
      console.error("❌ Approve Vendor Error:", error);
      res.status(500).json(formatResponse("error", "Internal Server Error"));
    }
  },

  rejectVendor: async (req, res) => {
    try {
      const id = req.params.id;
      const rejectedBy = req.user.id;
      const { reason } = req.body;
      const rejected = await vendorModel.rejectVendor(id, rejectedBy, reason);
      if (!rejected) return res.status(400).json(formatResponse("error", "Vendor cannot be rejected (invalid state)"));
      res.status(200).json(formatResponse("success", "Vendor rejected successfully"));
    } catch (error) {
      console.error("❌ Reject Vendor Error:", error);
      res.status(500).json(formatResponse("error", "Internal Server Error"));
    }
  },

  getVendorApprovalHistory: async (req, res) => {
    try {
      const id = req.params.id;
      const history = await vendorModel.getVendorApprovalHistory(id);
  
      if (!history || history.length === 0) {
        return res.status(404).json(formatResponse("error", "No approval/rejection history found"));
      }
  
      res.status(200).json(formatResponse("success", "Vendor approval history fetched successfully", history));
    } catch (error) {
      console.error("❌ Get Vendor Approval History Error:", error);
      res.status(500).json(formatResponse("error", "Internal Server Error"));
    }
  },
  
};

module.exports = vendorController;
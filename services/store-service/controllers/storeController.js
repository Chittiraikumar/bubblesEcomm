const storeModel = require("../models/storeModel");
const {
  formatResponse,
  handleDatabaseError,
  handleValidationError,
} = require("../../../shared/middlewares/responseFormatter");

const storeController = {
  /**
   * ✅ Create Store - SECURE VERSION
   */
  createStore: async (req, res) => {
    const {
      store_name,
      email,
      phone,
      domain_name,
      location,
      address,
      store_prefix,
      store_suffix,
    } = req.body;

    const uploadFolder = req.headers["x-upload-folder"] || "general";
    const logo = req.file
      ? `uploads/${uploadFolder}/${req.file.filename}`
      : null;

    // Enhanced input validation
    const missingFields = {};
    const validationErrors = {};

    // Required field validation
    if (!store_name?.trim())
      missingFields.store_name = "Store name is required.";
    if (!email?.trim()) missingFields.email = "Email is required.";
    if (!phone?.trim()) missingFields.phone = "Phone number is required.";
    if (!domain_name?.trim())
      missingFields.domain_name = "Domain name is required.";

    // Store prefix validation
    if (
      !store_prefix?.trim() ||
      store_prefix.length < 2 ||
      store_prefix.length > 4
    ) {
      missingFields.store_prefix = "Store prefix must be 2 to 4 characters.";
    }

    // Store suffix validation (optional)
    if (store_suffix && (store_suffix.length < 2 || store_suffix.length > 4)) {
      missingFields.store_suffix = "Store suffix must be 2 to 4 characters.";
    }

    // Email format validation
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      validationErrors.email = "Invalid email format.";
    }

    // Domain format validation
    if (domain_name && !/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(domain_name)) {
      validationErrors.domain_name = "Invalid domain format.";
    }

    // Phone validation (basic)
    if (phone && !/^\+?[\d\s\-\(\)]{8,15}$/.test(phone)) {
      validationErrors.phone = "Invalid phone number format.";
    }

    const allErrors = { ...missingFields, ...validationErrors };
    if (Object.keys(allErrors).length > 0) {
      return res.status(400).json(handleValidationError(allErrors));
    }

    try {
      const result = await storeModel.createStore({
        store_name: store_name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        domain_name: domain_name.trim().toLowerCase(),
        location: location?.trim() || null,
        address: address?.trim() || null,
        store_prefix: store_prefix.trim().toUpperCase(),
        store_suffix: store_suffix?.trim()?.toUpperCase() || null,
        logo,
      });

      return res
        .status(201)
        .json(
          formatResponse("success", "Store created successfully", result.data)
        );
    } catch (error) {
      console.error("❌ Store Creation Error:", error.message);

      if (error.message.includes("already exists")) {
        return res.status(409).json(formatResponse("error", error.message));
      }

      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /**
   * ✅ Get Store by ID - SECURE VERSION
   */
  getStoreById: async (req, res) => {
    const storeId = req.params.id;

    // Validate ID format
    if (!storeId || isNaN(parseInt(storeId))) {
      return res
        .status(400)
        .json(formatResponse("error", "Invalid store ID format"));
    }

    try {
      const store = await storeModel.getStoreById(parseInt(storeId));

      if (!store) {
        return res.status(404).json(formatResponse("error", "Store not found"));
      }

      return res
        .status(200)
        .json(formatResponse("success", "Store fetched successfully", store));
    } catch (error) {
      console.error("❌ Get Store by ID Error:", error.message);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /**
   * ✅ Get Store by Domain - SECURE VERSION
   */
  getStoreByDomain: async (req, res) => {
    const domain = req.query.domain?.toLowerCase().trim();

    if (!domain) {
      return res
        .status(400)
        .json(formatResponse("error", "Domain parameter is required"));
    }

    // Basic domain validation
    if (!/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(domain)) {
      return res
        .status(400)
        .json(formatResponse("error", "Invalid domain format"));
    }

    try {
      const store = await storeModel.getStoreByDomain(domain);

      if (!store) {
        return res
          .status(404)
          .json(
            formatResponse("error", "Store not found for the given domain")
          );
      }

      return res
        .status(200)
        .json(formatResponse("success", "Store fetched successfully", store));
    } catch (error) {
      console.error("❌ Get Store by Domain Error:", error.message);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /**
   * ✅ Delete Store (Soft Delete) - SECURE VERSION
   */
  deleteStore: async (req, res) => {
    const storeId = req.params.id;

    // Validate ID format
    if (!storeId || isNaN(parseInt(storeId))) {
      return res
        .status(400)
        .json(formatResponse("error", "Invalid store ID format"));
    }

    try {
      const result = await storeModel.softDeleteStore(parseInt(storeId));

      if (!result.success) {
        return res.status(404).json(formatResponse("error", result.message));
      }

      return res.status(200).json(
        formatResponse("success", result.message, {
          deletedStore: result.deletedStore,
        })
      );
    } catch (error) {
      console.error("❌ Delete Store Error:", error.message);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /**
   * ✅ Get All Stores - SECURE VERSION
   */
  getAllStores: async (req, res) => {
    const limit = Math.min(parseInt(req.query.limit) || 50, 100); // Max 100
    const offset = Math.max(parseInt(req.query.offset) || 0, 0);
    const searchTerm = req.query.search?.trim() || null;

    try {
      const result = await storeModel.getAllStores(limit, offset, searchTerm);

      return res
        .status(200)
        .json(formatResponse("success", "Stores fetched successfully", result));
    } catch (error) {
      console.error("❌ Get All Stores Error:", error.message);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /**
   * ✅ Update Store - SECURE VERSION
   */
  updateStore: async (req, res) => {
    const storeId = req.params.id;
    const updateData = { ...req.body };

    const uploadFolder = req.headers["x-upload-folder"] || "general";
    if (req.file) {
      updateData.logo = `uploads/${uploadFolder}/${req.file.filename}`;
    }

    // Validate ID format
    if (!storeId || isNaN(parseInt(storeId))) {
      return res
        .status(400)
        .json(formatResponse("error", "Invalid store ID format"));
    }

    // Remove sensitive/protected fields
    const protectedFields = [
      "id",
      "uuid",
      "created_at",
      "updated_at",
      "is_deleted",
    ];
    protectedFields.forEach((field) => delete updateData[field]);

    // Validate update data
    const validationErrors = {};

    if (
      updateData.email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updateData.email)
    ) {
      validationErrors.email = "Invalid email format.";
    }

    if (
      updateData.domain_name &&
      !/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(updateData.domain_name)
    ) {
      validationErrors.domain_name = "Invalid domain format.";
    }

    if (updateData.phone && !/^\+?[\d\s\-\(\)]{8,15}$/.test(updateData.phone)) {
      validationErrors.phone = "Invalid phone number format.";
    }

    if (
      updateData.store_prefix &&
      (updateData.store_prefix.length < 2 || updateData.store_prefix.length > 4)
    ) {
      validationErrors.store_prefix = "Store prefix must be 2 to 4 characters.";
    }

    if (
      updateData.store_suffix &&
      (updateData.store_suffix.length < 2 || updateData.store_suffix.length > 4)
    ) {
      validationErrors.store_suffix = "Store suffix must be 2 to 4 characters.";
    }

    if (Object.keys(validationErrors).length > 0) {
      return res.status(400).json(handleValidationError(validationErrors));
    }

    // Sanitize and format data
    if (updateData.email)
      updateData.email = updateData.email.trim().toLowerCase();
    if (updateData.domain_name)
      updateData.domain_name = updateData.domain_name.trim().toLowerCase();
    if (updateData.store_name)
      updateData.store_name = updateData.store_name.trim();
    if (updateData.phone) updateData.phone = updateData.phone.trim();
    if (updateData.location) updateData.location = updateData.location.trim();
    if (updateData.address) updateData.address = updateData.address.trim();
    if (updateData.store_prefix)
      updateData.store_prefix = updateData.store_prefix.trim().toUpperCase();
    if (updateData.store_suffix)
      updateData.store_suffix = updateData.store_suffix.trim().toUpperCase();

    try {
      const result = await storeModel.updateStore(
        parseInt(storeId),
        updateData
      );

      if (!result.success) {
        const statusCode = result.message.includes("not found") ? 404 : 409;
        return res
          .status(statusCode)
          .json(formatResponse("error", result.message));
      }

      return res.status(200).json(
        formatResponse("success", result.message, {
          updatedFields: result.updatedFields,
        })
      );
    } catch (error) {
      console.error("❌ Update Store Error:", error.message);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /**
   * ✅ Get Store Statistics - BONUS FUNCTION
   */
  getStoreStats: async (req, res) => {
    try {
      const stats = await storeModel.getStoreStats();

      return res
        .status(200)
        .json(
          formatResponse(
            "success",
            "Store statistics fetched successfully",
            stats
          )
        );
    } catch (error) {
      console.error("❌ Get Store Stats Error:", error.message);
      return res.status(500).json(handleDatabaseError(error));
    }
  },
};

module.exports = storeController;

const userModel = require("../models/userModel");
const {
  formatResponse,
  handleDatabaseError,
  handleValidationError,
} = require("../../../shared/middlewares/responseFormatter");
// ❌ REMOVED: const pool = require("../database/db-config");

const userController = {
  /** ✅ Get All Active (Non-deleted) Employees for Current Store */
  getUsersByStore: async (req, res) => {
    try {
      const storeId = req.user?.storeId;

      // Validate store ID
      if (!storeId) {
        return res
          .status(400)
          .json(formatResponse("error", "Store ID is missing in the token"));
      }

      // Fetch users from model
      const users = await userModel.getUsersByStore(storeId);

      // Send success response
      return res
        .status(200)
        .json(formatResponse("success", "Users fetched successfully", users));
    } catch (error) {
      console.error("❌ UserController.getUsersByStore Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /** ✅ Get All Active (Non-deleted) Employees for Current Store */
  getempByStore: async (req, res) => {
    try {
      const storeId = req.user?.storeId;

      // Validate store ID
      if (!storeId) {
        return res
          .status(400)
          .json(formatResponse("error", "Store ID is missing in the token"));
      }

      // Fetch users from model
      const users = await userModel.getempByStore(storeId);

      // Send success response
      return res
        .status(200)
        .json(
          formatResponse("success", "Employee fetched successfully", users)
        );
    } catch (error) {
      console.error("❌ UserController.getempByStore Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /** ✅ Get User Info */
  getUser: async (req, res) => {
    try {
      const user = await userModel.findUserById(req.user.id);
      if (!user) {
        return res.status(404).json(formatResponse("error", "User not found"));
      }

      return res
        .status(200)
        .json(formatResponse("success", "User retrieved successfully", user));
    } catch (error) {
      console.error("❌ Get User Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /** ✅ Get User by UUID (Scoped to Store) */
  getUserByUUID: async (req, res) => {
    const { uuid } = req.params;
    const storeId = req.user?.storeId;

    if (!storeId) {
      return res
        .status(400)
        .json(formatResponse("error", "Store ID missing in token"));
    }

    try {
      const user = await userModel.getUserByUUIDScopedToStore(uuid, storeId);
      if (!user) {
        return res
          .status(404)
          .json(formatResponse("error", "User not found in this store"));
      }

      return res
        .status(200)
        .json(formatResponse("success", "User fetched successfully", user));
    } catch (error) {
      console.error("❌ getUserByUUID Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /** ✅ Update User by UUID (Scoped to Store) */
  updateUser: async (req, res) => {
    const { uuid } = req.params;
    const storeId = req.user?.storeId;
    const { name, phone, email } = req.body;

    const missingFields = {};
    if (!name && !phone && !email) {
      missingFields.update = "At least one field is required to update";
    }

    if (Object.keys(missingFields).length > 0) {
      return res.status(400).json(handleValidationError(missingFields));
    }

    if (!storeId) {
      return res
        .status(400)
        .json(formatResponse("error", "Store ID missing in token"));
    }

    try {
      const userId = await userModel.getUserIdByUUIDScopedToStore(
        uuid,
        storeId
      );

      if (!userId) {
        return res
          .status(404)
          .json(formatResponse("error", "User not found in this store"));
      }

      const updateFields = {};
      if (name) updateFields.name = name;
      if (phone) updateFields.phone = phone;
      if (email) updateFields.email = email;

      const updated = await userModel.updateUserById(userId, updateFields);
      if (!updated) {
        return res
          .status(500)
          .json(formatResponse("error", "Failed to update user"));
      }

      return res
        .status(200)
        .json(formatResponse("success", "User updated successfully"));
    } catch (error) {
      console.error("❌ updateUser Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  /** ✅ Delete User by UUID (Scoped to Store) */
  deleteUser: async (req, res) => {
    const { uuid } = req.params;
    const storeId = req.user?.storeId;

    if (!storeId) {
      return res
        .status(400)
        .json(formatResponse("error", "Store ID missing in token"));
    }

    try {
      const userId = await userModel.getUserIdByUUIDScopedToStore(
        uuid,
        storeId
      );

      if (!userId) {
        return res
          .status(404)
          .json(formatResponse("error", "User not found in this store"));
      }

      const deleted = await userModel.deleteUserById(userId);
      if (!deleted) {
        return res
          .status(500)
          .json(formatResponse("error", "Failed to delete user"));
      }

      return res
        .status(200)
        .json(formatResponse("success", "User deleted successfully"));
    } catch (error) {
      console.error("❌ deleteUser Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  softDeleteUserById: async (req, res) => {
    const { uuid } = req.params;
    const storeId = req.user?.storeId;

    if (!storeId) {
      return res
        .status(400)
        .json(formatResponse("error", "Store ID missing in token"));
    }

    try {
      const userId = await userModel.getUserIdByUUIDScopedToStore(
        uuid,
        storeId
      );

      if (!userId) {
        return res
          .status(404)
          .json(formatResponse("error", "User not found in this store"));
      }

      const deleted = await userModel.softDeleteUserById(userId);
      if (!deleted) {
        return res
          .status(500)
          .json(formatResponse("error", "Failed to soft delete user"));
      }

      return res
        .status(200)
        .json(formatResponse("success", "User soft deleted successfully"));
    } catch (error) {
      console.error("❌ deleteUser Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  restoreUser: async (req, res) => {
    const { uuid } = req.params;
    const storeId = req.user?.storeId;

    if (!storeId) {
      return res
        .status(400)
        .json(formatResponse("error", "Store ID missing in token"));
    }

    try {
      const userId = await userModel.getUserIdByUUIDScopedToStore(
        uuid,
        storeId
      );

      if (!userId) {
        return res
          .status(404)
          .json(formatResponse("error", "User not found in this store"));
      }

      const restored = await userModel.restoreUserById(userId);
      if (!restored) {
        return res
          .status(500)
          .json(formatResponse("error", "Failed to restore user"));
      }

      return res
        .status(200)
        .json(formatResponse("success", "User restored successfully"));
    } catch (error) {
      console.error("❌ restoreUser Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },

  getSoftDeletedUsers: async (req, res) => {
    const storeId = req.user?.storeId;
    console.log("Store ID:", storeId);

    if (!storeId) {
      return res
        .status(400)
        .json(formatResponse("error", "Store ID missing in token"));
    }

    try {
      const users = await userModel.getSoftDeletedUsersByStore(storeId);
      return res
        .status(200)
        .json(formatResponse("success", "Soft-deleted users fetched", users));
    } catch (error) {
      console.error("❌ getSoftDeletedUsers Error:", error);
      return res.status(500).json(handleDatabaseError(error));
    }
  },
};

module.exports = userController;

const express = require("express");
const router = express.Router();
const {
  getUsersByStore,
  getUser,
  getUserByUUID,
  updateUser,
  deleteUser,
  softDeleteUserById,
  restoreUser,
  getSoftDeletedUsers,
} = require("../controllers/userController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");

router.get("/users/employee", verifyToken, getUsersByStore);

// ✅ Get single user by UUID (store-scoped)
router.get("/:uuid", verifyToken, getUserByUUID);

// ✅ Update user by UUID (store-scoped)
router.put("/:uuid", verifyToken, updateUser);

// ✅ Delete user by UUID (store-scoped)
router.delete("/:uuid", verifyToken, deleteUser);

// View all soft-deleted users in the store
router.get("/deleted", verifyToken, getSoftDeletedUsers);

// Soft delete a user (set is_deleted = true)
router.patch("/:uuid/soft-delete", verifyToken, softDeleteUserById);

// Restore a soft-deleted user (set is_deleted = false)
router.patch("/:uuid/restore", verifyToken, restoreUser);

router.get("/user", verifyToken, getUser);

module.exports = router;

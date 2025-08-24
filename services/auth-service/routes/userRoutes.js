const express = require("express");
const router = express.Router();
const {
  getUsersByStore,
  getempByStore,
  getUser,
  getUserByUUID,
  updateUser,
  deleteUser,
  softDeleteUserById,
  restoreUser,
  getSoftDeletedUsers,
} = require("../controllers/userController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");

router.get("/users", verifyToken, getUsersByStore);
router.get("/employee", verifyToken, getempByStore);

// ✅ FIX: Place this before any route with `/:uuid`
router.get("/deleted", verifyToken, getSoftDeletedUsers);

router.get("/user", verifyToken, getUser);

// ✅ UUID-specific routes (keep after static ones)
router.get("/:uuid", verifyToken, getUserByUUID);
router.put("/:uuid", verifyToken, updateUser);
router.delete("/:uuid", verifyToken, deleteUser);
router.patch("/:uuid/delete", verifyToken, softDeleteUserById);
router.patch("/:uuid/restore", verifyToken, restoreUser);

module.exports = router;

const express = require("express");
const {
    createStore,
    getStoreById,
    getStoreByDomain,
    deleteStore
} = require("../controllers/storeController");

const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");

const router = express.Router();

// Public Route (no token needed)
router.get("/get-by-domain", getStoreByDomain);

// Protected Routes
router.get("/:id", verifyToken, verifyPermission("stores", "view"), getStoreById);
router.post("/create", verifyToken, verifyPermission("stores", "create"), createStore);
router.delete("/:id", verifyToken, verifyPermission("stores", "delete"), deleteStore);

module.exports = router;

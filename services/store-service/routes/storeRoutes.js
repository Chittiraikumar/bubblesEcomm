const express = require("express");
const { createStore, getStoreById, getStoreByDomain, deleteStore } = require("../controllers/storeController");
const { verifyToken } = require("../../auth-service/middlewares/authMiddleware");
const pool = require("../../../database/db-config");

const router = express.Router();

router.get("/get-by-domain", getStoreByDomain);
router.get("/:id", getStoreById);

router.post("/create", verifyToken, createStore);
router.delete("/:id", verifyToken, deleteStore);

module.exports = router;

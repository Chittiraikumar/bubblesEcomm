const express = require("express");
const {
  createStore,
  getStoreById,
  getStoreByDomain,
  deleteStore,
  getAllStores,
  updateStore,
} = require("../controllers/storeController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const {
  verifyPermission,
} = require("../../../shared/middlewares/verifyPermission");
const rateLimit = require("express-rate-limit");

const router = express.Router();
const upload = require("../../../shared/utils/upload");

// Middleware to set upload folder for stores
const setStoreUploadFolder = (req, res, next) => {
  req.headers["x-upload-folder"] = "stores";
  next();
};

// Rate limiters
const createStoreLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: {
    status: "error",
    message:
      "Too many store creation attempts from this IP. Please try again later.",
  },
});

const getStoreByIdLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    status: "error",
    message: "Too many requests to fetch store data. Please slow down.",
  },
});

const deleteStoreLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: {
    status: "error",
    message: "Too many delete requests from this IP. Please try again later.",
  },
});

// ✅ Public Routes (no authentication required)
router.get("/get-by-domain", getStoreByDomain);

// ✅ Protected Routes (authentication + authorization required)
router.get("/", verifyToken, verifyPermission("stores", "view"), getAllStores);

router.get(
  "/:id",
  getStoreByIdLimiter,
  verifyToken,
  verifyPermission("stores", "view"),
  getStoreById
);

router.post(
  "/create",
  createStoreLimiter,
  setStoreUploadFolder,
  upload.single("logo"),
  //verifyToken,
  //verifyPermission("stores", "create"),
  createStore
);

router.put(
  "/:id",
  verifyToken,
  verifyPermission("stores", "edit"),
  setStoreUploadFolder,
  upload.single("logo"),
  updateStore
);

router.delete(
  "/:id",
  deleteStoreLimiter,
  verifyToken,
  verifyPermission("stores", "delete"),
  deleteStore
);

module.exports = router;

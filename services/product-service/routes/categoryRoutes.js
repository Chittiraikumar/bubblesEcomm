const express = require("express");
const router = express.Router();
const multer = require("multer");
const upload = multer({ dest: "uploads/" });


const categoryController = require("../controllers/categoryController");
const { verifyToken } = require("../../../shared/middlewares/authMiddleware");
const { verifyPermission } = require("../../../shared/middlewares/verifyPermission");

// ✅ CRUD routes for Categories
router.post("/", verifyToken, verifyPermission("categories", "create"), categoryController.createCategory);
router.get("/", categoryController.getAllCategories);
router.get("/:id", categoryController.getCategoryById);
router.put("/:id", verifyToken, verifyPermission("categories", "edit"), categoryController.updateCategory);
router.delete("/:id", verifyToken, verifyPermission("categories", "delete"), categoryController.deleteCategory);

// ✅ Category Tree (Storefront / Admin)
router.get("/tree", categoryController.getCategoryTree);

// ✅ Export Categories (CSV/JSON)
router.get(
    "/export",
    verifyToken,
    verifyPermission("categories", "export"),
    categoryController.exportCategories
  );
  
  // ✅ Import Categories (CSV upload)
  router.post(
    "/import",
    verifyToken,
    verifyPermission("categories", "import"),
    upload.single("file"),
    categoryController.importCategories
  );
  

module.exports = router;
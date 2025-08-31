const productModel = require("../models/productModel");
const variantModel = require("../models/variantModel");
const attributeModel = require("../models/attributeModel");
const mediaModel = require("../models/mediaModel");
const inventoryModel = require("../models/inventoryModel");
const categoryModel = require("../models/categoryModel");
const { parseCSV, jsonToCSV } = require("../utils/fileUtils");
const {
  formatResponse,
} = require("../../../shared/middlewares/responseFormatter");
const fs = require("fs").promises;
const fsSync = require("fs");
const path = require("path");

// ✅ Helper function to generate slug
const generateSlug = (text) => {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "") // Remove special characters
    .replace(/\s+/g, "-") // Replace spaces with hyphens
    .replace(/-+/g, "-") // Replace multiple hyphens with single
    .trim("-"); // Remove leading/trailing hyphens
};

// ✅ Async handler wrapper
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

const productBulkController = {
  /**
   * ✅ Enhanced Import Products CSV with Directory Creation & File Verification
   */
  importProductsCSV: asyncHandler(async (req, res) => {
    // ✅ FIXED: Get store ID from JWT token with correct property name
    const storeId = req.user?.storeId || req.user?.store_id;

    console.log("🔍 JWT User Object:", req.user); // Debug log
    console.log("🏪 Store ID:", storeId); // Debug log

    if (!storeId) {
      console.error("❌ Store ID not found. JWT user object:", req.user);
      return res.status(400).json(
        formatResponse("error", "Store ID not found in authentication token", {
          debug: {
            userObject: req.user,
            availableProperties: req.user
              ? Object.keys(req.user)
              : "No user object",
          },
        })
      );
    }

    // ✅ SOLUTION 1: CREATE UPLOAD DIRECTORY IF IT DOESN'T EXIST
    const projectRoot = process.cwd();
    const uploadsDir = path.join(projectRoot, "uploads", "imports");

    try {
      await fs.mkdir(uploadsDir, { recursive: true });
      console.log("📁 Upload directory ensured:", uploadsDir);
    } catch (error) {
      console.error("❌ Directory creation error:", error);
      // Continue - directory might already exist
    }

    if (!req.file) {
      return res
        .status(400)
        .json(formatResponse("error", "CSV file is required"));
    }

    // ✅ SOLUTION 1: VERIFY FILE EXISTS BEFORE PROCESSING
    try {
      await fs.access(req.file.path);
      console.log("📄 File verified at path:", req.file.path);
    } catch (error) {
      console.error("❌ File access error:", error);
      return res
        .status(400)
        .json(formatResponse("error", "Uploaded file not found or corrupted"));
    }

    // ✅ Additional file validation
    const maxFileSize = 10 * 1024 * 1024; // 10MB
    if (req.file.size > maxFileSize) {
      // Clean up file
      try {
        await fs.unlink(req.file.path);
      } catch (cleanupError) {
        console.error("❌ File cleanup error:", cleanupError);
      }

      return res
        .status(400)
        .json(
          formatResponse("error", "File size too large. Maximum 10MB allowed.")
        );
    }

    // ✅ Verify CSV file type
    if (
      req.file.mimetype !== "text/csv" &&
      !req.file.originalname.endsWith(".csv")
    ) {
      // Clean up file
      try {
        await fs.unlink(req.file.path);
      } catch (cleanupError) {
        console.error("❌ File cleanup error:", cleanupError);
      }

      return res
        .status(400)
        .json(formatResponse("error", "Only CSV files are allowed"));
    }

    try {
      console.log("🔍 Processing CSV file:", req.file.originalname);
      console.log("📂 File path:", req.file.path);
      console.log("📊 File size:", req.file.size, "bytes");
      console.log("🏪 Using Store ID:", storeId);

      const csvFile = req.file.path;
      const rows = await parseCSV(csvFile);

      if (!rows || rows.length === 0) {
        return res
          .status(400)
          .json(formatResponse("error", "No valid rows found in CSV"));
      }

      // ✅ Limit import size
      const maxImportSize = 1000;
      if (rows.length > maxImportSize) {
        return res
          .status(400)
          .json(
            formatResponse(
              "error",
              `Too many rows. Maximum ${maxImportSize} allowed per import.`
            )
          );
      }

      const importResults = {
        imported: 0,
        failed: 0,
        errors: [],
        details: {
          products: 0,
          variants: 0,
          attributes: 0,
          media: 0,
          inventory: 0,
          categoriesCreated: 0,
        },
      };

      console.log(
        `📝 Processing ${rows.length} rows with Store ID: ${storeId}...`
      );

      // ✅ Process each row
      for (let i = 0; i < rows.length; i++) {
        try {
          const row = rows[i];

          console.log(`🔄 Processing row ${i + 1}/${rows.length}`);

          // ✅ Validate required fields
          if (!row["Category Name"] || !row["Category Name"].trim()) {
            importResults.failed++;
            importResults.errors.push({
              row: i + 1,
              error: "Category Name is required",
            });
            continue;
          }

          if (!row["Product Name"] || !row["Product Name"].trim()) {
            importResults.failed++;
            importResults.errors.push({
              row: i + 1,
              error: "Product Name is required",
            });
            continue;
          }

          // ✅ Validate inventory columns - ALL or NONE rule
          const inventoryColumns = [
            "store_type",
            "stock_in",
            "stock_out",
            "transaction_type",
          ];

          const inventoryFieldsProvided = inventoryColumns.filter(
            (col) =>
              row[col] !== undefined && row[col] !== null && row[col] !== ""
          );

          if (
            inventoryFieldsProvided.length > 0 &&
            inventoryFieldsProvided.length < 4
          ) {
            importResults.failed++;
            importResults.errors.push({
              row: i + 1,
              error:
                "If any inventory field is provided (store_type, stock_in, stock_out, transaction_type), all four must be provided",
            });
            continue;
          }

          // ✅ Handle Category Name - Get or Create
          let category;
          try {
            category = await categoryModel.getCategoryByName(
              row["Category Name"].trim(),
              storeId
            );

            if (!category) {
              // ✅ Create new category
              const categoryData = {
                name: row["Category Name"].trim(),
                store_id: storeId,
                status: "active",
                description: `Auto-created during product import`,
              };
              category = await categoryModel.createCategory(categoryData);
              importResults.details.categoriesCreated++;
            }
          } catch (error) {
            importResults.failed++;
            importResults.errors.push({
              row: i + 1,
              error: `Category handling failed: ${error.message}`,
            });
            continue;
          }

          // ✅ Handle Vendor ID
          let vendorId; // Default vendor ID
          if (row["VendorID"] && !isNaN(parseInt(row["VendorID"]))) {
            vendorId = parseInt(row["VendorID"]);
          } else {
            vendorId = req.user?.vendorId || req.user?.vendor_id || 1; // Fallback to user vendor ID or default to 1
          }

          // ✅ Prepare Product Data
          const productName = row["Product Name"].trim();

          // ✅ Generate slug if not provided
          let slug =
            row["Slug"] && row["Slug"].trim()
              ? row["Slug"].trim()
              : generateSlug(productName);

          // ✅ Ensure slug is unique by appending timestamp if needed
          // slug = `${slug}-${Date.now()}`.substring(0, 100);
          slug = `${slug}-${Math.random().toString(36).substring(2, 7)}`;
          // ✅ Handle description (max 200 characters)
          let description = "";
          if (row["Description"]) {
            description = row["Description"].trim().substring(0, 200);
          }

          // ✅ Handle product status
          const validStatuses = ["published", "draft", "archived"];
          let status; // Default status
          if (row["Product Status"]) {
            const providedStatus = row["Product Status"].toLowerCase().trim();
            status = validStatuses.includes(providedStatus)
              ? providedStatus
              : "draft";
          } else {
            status = "draft"; // Default to draft if not provided
          }

          // ✅ Create Product
          const productData = {
            store_id: storeId,
            category_id: category.id || category.categoryId,
            vendor_id: vendorId,
            name: productName,
            slug: slug,
            description: description,
            status: status,
          };

          const createdProduct = await productModel.createProduct({
            productData,
            variants: [],
            media: [],
            createdBy: req.user?.id || 1,
          });

          const productId = createdProduct.productId || createdProduct.id;

          if (!productId) {
            throw new Error("Failed to get product ID after creation");
          }

          importResults.details.products++;

          // ✅ Create Variant
          let variantSku =
            row["sku"] && row["sku"].trim()
              ? row["sku"].trim()
              : `${slug}-VAR-${productId}`;

          let variantWeight = 0.1; // Default weight
          if (row["weight"] && !isNaN(parseFloat(row["weight"]))) {
            variantWeight = parseFloat(row["weight"]);
          }

          let variantStatus = "active"; // Default variant status
          if (row["variant_status"]) {
            variantStatus = row["variant_status"];
          }

          let variantPrice = 0;
          if (row["price"] && !isNaN(parseFloat(row["price"]))) {
            variantPrice = Math.max(0, parseFloat(row["price"]));
          }

          const variantData = {
            product_id: productId,
            sku: variantSku,
            weight: variantWeight,
            status: variantStatus,
            price: variantPrice,
          };

          const createdVariant = await variantModel.createVariant(variantData);
          const variantId = createdVariant.variantId || createdVariant.id;
          importResults.details.variants++;

          // ✅ Handle Attributes (Optional - but if provided, all three required)
          const attributeName = row["attribute_name"];
          const attributeValue = row["attribute_value"];
          const attributeUnit = row["unit"];

          const attributeFieldsProvided = [
            attributeName,
            attributeValue,
            attributeUnit,
          ].filter(
            (field) => field !== undefined && field !== null && field !== ""
          );

          if (attributeFieldsProvided.length > 0) {
            if (attributeFieldsProvided.length < 3) {
              importResults.errors.push({
                row: i + 1,
                error:
                  "If any attribute field is provided (attribute_name, attribute_value, unit), all three must be provided",
              });
            } else {
              // ✅ Create Attribute
              const attributeData = {
                variant_id: variantId,
                attribute_name: attributeName.trim(),
                attribute_value: attributeValue.trim(),
                unit: attributeUnit.trim(),
                status: "active",
              };
              await attributeModel.createAttribute(attributeData);
              importResults.details.attributes++;
            }
          }

          // ✅ Handle Image URL (Optional)
          if (row["Image URL"] && row["Image URL"].trim()) {
            try {
              const mediaData = {
                product_id: productId,
                url: row["Image URL"].trim(),
                type: "image",
                is_primary: true,
              };
              await mediaModel.createMedia(mediaData);
              importResults.details.media++;
            } catch (error) {
              importResults.errors.push({
                row: i + 1,
                error: `Failed to create media: ${error.message}`,
              });
            }
          }

          // ✅ Handle Inventory (All 4 columns required if any provided)
          if (inventoryFieldsProvided.length === 4) {
            try {
              // ✅ Validate store_type
              const storeType = row["store_type"].toLowerCase().trim();
              if (!["online", "offline"].includes(storeType)) {
                throw new Error("store_type must be 'online' or 'offline'");
              }

              // ✅ Validate transaction_type
              const transactionType = row["transaction_type"]
                .toLowerCase()
                .trim();

              if (
                !["sale", "restock", "return", "damaged"].includes(
                  transactionType
                )
              ) {
                throw new Error(
                  "transaction_type must be 'sale', 'restock', 'return', or 'damaged'"
                );
              }

              // ✅ Validate numeric fields
              const stockIn = parseInt(row["stock_in"]);
              const stockOut = parseInt(row["stock_out"]);

              if (isNaN(stockIn) || stockIn < 0) {
                throw new Error("stock_in must be a valid non-negative number");
              }

              if (isNaN(stockOut) || stockOut < 0) {
                throw new Error(
                  "stock_out must be a valid non-negative number"
                );
              }

              const inventoryData = {
                product_id: productId,
                variant_id: variantId,
                store_type: storeType,
                stock_in: stockIn,
                stock_out: stockOut,
                transaction_type: transactionType,
              };

              await inventoryModel.createInventory(inventoryData);
              importResults.details.inventory++;
            } catch (error) {
              importResults.errors.push({
                row: i + 1,
                error: `Inventory creation failed: ${error.message}`,
              });
            }
          }

          importResults.imported++;
          console.log(`✅ Successfully imported row ${i + 1}`);
        } catch (error) {
          importResults.failed++;
          importResults.errors.push({
            row: i + 1,
            error: error.message || "Unknown error during product creation",
          });
          console.error(`❌ Error importing row ${i + 1}:`, error);
        }
      }

      // ✅ Clean up uploaded file
      try {
        await fs.unlink(csvFile);
        console.log("🗑️ Cleaned up uploaded file");
      } catch (cleanupError) {
        console.error("❌ File cleanup error:", cleanupError);
      }

      const statusCode = importResults.imported > 0 ? 201 : 400;
      const message =
        importResults.imported > 0
          ? `Import completed: ${importResults.imported} products imported successfully`
          : "Import failed: No products were imported";

      console.log("📊 Import Summary:", {
        total: rows.length,
        imported: importResults.imported,
        failed: importResults.failed,
        storeId: storeId,
      });

      return res.status(statusCode).json(
        formatResponse("success", message, {
          summary: {
            totalProcessed: rows.length,
            imported: importResults.imported,
            failed: importResults.failed,
            successRate: `${(
              (importResults.imported / rows.length) *
              100
            ).toFixed(1)}%`,
            storeId: storeId,
          },
          details: importResults.details,
          errors: importResults.errors.slice(0, 50), // Limit error details to first 50
        })
      );
    } catch (error) {
      console.error("❌ Import Error:", error);

      // ✅ Clean up uploaded file on error
      if (req.file?.path) {
        try {
          await fs.unlink(req.file.path);
          console.log("🗑️ Cleaned up file after error");
        } catch (cleanupError) {
          console.error("❌ File cleanup error:", cleanupError);
        }
      }

      return res.status(500).json(
        formatResponse("error", "Import failed due to internal error", {
          details: error.message,
          timestamp: new Date().toISOString(),
        })
      );
    }
  }),

  /**
   * ✅ Get Sample CSV Template
   */
  getImportTemplate: asyncHandler(async (req, res) => {
    const sampleData = [
      {
        "Category Name": "Electronics",
        VendorID: "1",
        "Product Name": "Wireless Mouse",
        Slug: "wireless-mouse",
        Description: "High-quality wireless mouse with ergonomic design",
        "Product Status": "published",
        sku: "WM-001",
        weight: "0.2",
        price: "29.99",
        attribute_name: "Color",
        attribute_value: "Black",
        unit: "piece",
        "Image URL": "https://example.com/wireless-mouse.jpg",
        store_type: "online",
        stock_in: "100",
        stock_out: "0",
        transaction_type: "restock",
      },
      {
        "Category Name": "Accessories",
        VendorID: "",
        "Product Name": "Phone Case",
        Slug: "",
        Description: "Protective phone case for latest smartphones",
        "Product Status": "draft",
        sku: "",
        weight: "",
        price: "15.99",
        attribute_name: "",
        attribute_value: "",
        unit: "",
        "Image URL": "",
        store_type: "",
        stock_in: "",
        stock_out: "",
        transaction_type: "",
      },
    ];

    // ✅ SOLUTION 1: Ensure exports directory exists
    const projectRoot = process.cwd();
    const exportsDir = path.join(projectRoot, "exports");

    try {
      await fs.mkdir(exportsDir, { recursive: true });
    } catch (error) {
      console.error("❌ Exports directory creation error:", error);
    }

    const filename = `product-import-template-${Date.now()}.csv`;
    const outputPath = path.join(exportsDir, filename);

    try {
      await jsonToCSV(sampleData, outputPath);

      return res.download(outputPath, filename, async (err) => {
        if (err) {
          console.error("❌ Template download error:", err);
          return res
            .status(500)
            .json(formatResponse("error", "Template download failed"));
        }

        // ✅ Clean up file after successful download
        try {
          await fs.unlink(outputPath);
          console.log("🗑️ Template file cleaned up");
        } catch (cleanupError) {
          console.error("❌ Template cleanup error:", cleanupError);
        }
      });
    } catch (error) {
      console.error("❌ Template creation error:", error);
      return res
        .status(500)
        .json(formatResponse("error", "Failed to create template file"));
    }
  }),
};

module.exports = productBulkController;

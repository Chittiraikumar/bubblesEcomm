const multer = require("multer");
const path = require("path");
const fs = require("fs");

// Multer disk storage – reads folder name from the custom header
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Read header (fallback to "general" if header missing)
    const folder = req.headers["x-upload-folder"] || "general";

    // Use process.cwd() for project root to ensure correct absolute path
    const uploadPath = path.join(process.cwd(), "uploads", folder);

    // Ensure that folder exists
    try {
      if (!fs.existsSync(uploadPath)) {
        fs.mkdirSync(uploadPath, { recursive: true });
      }
      console.log(`📁 Verified upload directory: ${uploadPath}`);
    } catch (mkdirError) {
      console.error(
        `❌ Failed to create/verify upload directory ${uploadPath}:`,
        mkdirError.message
      );
      // Fallback to general if category-specific fails
      if (folder !== "general") {
        const fallbackPath = path.join(process.cwd(), "uploads", "general");
        if (!fs.existsSync(fallbackPath)) {
          fs.mkdirSync(fallbackPath, { recursive: true });
        }
        console.log(`📁 Fallback to general directory: ${fallbackPath}`);
        cb(null, fallbackPath);
        return;
      }
      cb(mkdirError);
      return;
    }

    cb(null, uploadPath);
  },

  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    const filename = `file-${uniqueSuffix}${ext}`;

    // Log the full file path for debugging and verification
    const folder = req.headers["x-upload-folder"] || "general";
    const uploadPath = path.join(process.cwd(), "uploads", folder);
    const fullFilePath = path.join(uploadPath, filename);
    console.log(`📄 Saving file: ${filename} to full path: ${fullFilePath}`);

    cb(null, filename);
  },
});

// Allow only specific MIME types (images for users)
const fileFilter = (req, file, cb) => {
  const allowed = ["image/jpeg", "image/png", "image/gif", "image/webp"];
  if (!allowed.includes(file.mimetype)) {
    return cb(new Error("Only JPEG, PNG, WEBP images are allowed"), false);
  }
  cb(null, true);
};

// Multer instance (5 MB limit)
module.exports = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});

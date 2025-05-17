// utils/upload.js
const multer = require("multer");
const path = require("path");
const fs = require("fs");

// ⚙️ Multer disk storage – reads folder name from the custom header
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // ✅ Read header (fallback to “general” if header missing)
    const folder = req.headers["x-upload-folder"] || "general";

    // Absolute path: <project-root>/uploads/<folder>
    const uploadPath = path.join(__dirname, "../../..", "uploads", folder);

    // Ensure that folder exists
    fs.mkdirSync(uploadPath, { recursive: true });

    cb(null, uploadPath);
  },

  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
  },
});

// 🔐 Allow only specific MIME types
const fileFilter = (req, file, cb) => {
  const allowed = ["image/jpeg", "image/png", "image/webp", "video/mp4"];
  if (!allowed.includes(file.mimetype)) {
    return cb(
      new Error("Only JPEG, PNG, WEBP images and MP4 videos are allowed"),
      false
    );
  }
  cb(null, true);
};

// 🚀 Multer instance (5 MB limit)
module.exports = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});

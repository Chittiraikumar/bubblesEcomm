const multer = require("multer");
const path = require("path");
const fs = require("fs");

// ✅ Storage config - with dynamic folder from req.body.folder
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const folder = req.body.folder || "general"; // Default fallback folder
    const uploadPath = path.join("uploads", folder);
    fs.mkdirSync(uploadPath, { recursive: true }); // Ensure folder exists
    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
  },
});

// ✅ Filter for Images & Videos
const fileFilter = (req, file, cb) => {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "video/mp4"];
  if (!allowedTypes.includes(file.mimetype)) {
    cb(
      new Error("Only JPEG, PNG, WEBP images and MP4 videos are allowed"),
      false
    );
  } else {
    cb(null, true);
  }
};

// ✅ Multer Upload Instance
const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
  fileFilter: fileFilter,
});

module.exports = upload;

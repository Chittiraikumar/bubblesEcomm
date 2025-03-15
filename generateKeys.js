const fs = require("fs");
const path = require("path");
const { generateKeyPairSync } = require("crypto");

// Paths for centralized key storage
const keyDir = path.resolve(__dirname, "./shared/keys");
const privateKeyPath = path.join(keyDir, "private.pem");
const publicKeyPath = path.join(keyDir, "public.pem");

// ✅ Ensure 'keys' directory exists
if (!fs.existsSync(keyDir)) {
    fs.mkdirSync(keyDir, { recursive: true });
}

// ✅ Check if keys already exist to prevent overwriting
if (fs.existsSync(privateKeyPath) && fs.existsSync(publicKeyPath)) {
    console.log("✅ RSA keys already exist. No changes made.");
    process.exit(0);
}

// ✅ Generate new RSA keys
const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

// ✅ Write the keys securely
fs.writeFileSync(privateKeyPath, privateKey);
fs.writeFileSync(publicKeyPath, publicKey);

console.log("✅ RSA Keys generated successfully!");
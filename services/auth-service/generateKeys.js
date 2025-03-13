const fs = require("fs");
const { generateKeyPairSync } = require("crypto");

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

// Ensure the 'keys' directory exists
if (!fs.existsSync("./keys")) {
    fs.mkdirSync("./keys");
}

// Write the keys to files
fs.writeFileSync("./keys/private.pem", privateKey);
fs.writeFileSync("./keys/public.pem", publicKey);

console.log("✅ RSA Keys generated successfully!");

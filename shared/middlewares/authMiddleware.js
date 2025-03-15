const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");

const privateKeyPath = path.resolve(__dirname, "../../shared/keys/private.pem");
const publicKeyPath = path.resolve(__dirname, "../../shared/keys/public.pem");


// ✅ Ensure keys are present
if (!fs.existsSync(privateKeyPath) || !fs.existsSync(publicKeyPath)) {
    throw new Error("❌ RSA keys are missing in /shared/keys/");
}

const privateKey = fs.readFileSync(privateKeyPath, "utf8");
const publicKey = fs.readFileSync(publicKeyPath, "utf8");

// ✅ Token Verification Logic
const verifyToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ status: 'error', message: 'Token not found' });
    }

    jwt.verify(token, publicKey, { algorithms: ['RS256'] }, (err, user) => {
        if (err) {
            return res.status(403).json({ status: 'error', message: 'Unauthorized token' });
        }
        req.user = user;
        next();
    });
};

module.exports = { verifyToken };
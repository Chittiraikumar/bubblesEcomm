const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");
const formatResponse = require("../../shared/middlewares/responseFormatter");

const privateKeyPath = path.resolve(__dirname, "../../shared/keys/private.pem");
const publicKeyPath = path.resolve(__dirname, "../../shared/keys/public.pem");

// ✅ Ensure RSA keys are available
if (!fs.existsSync(privateKeyPath) || !fs.existsSync(publicKeyPath)) {
    throw new Error("❌ RSA keys are missing in /shared/keys/");
}

const privateKey = fs.readFileSync(privateKeyPath, "utf8");
const publicKey = fs.readFileSync(publicKeyPath, "utf8");

// ✅ Token Verification Logic
const verifyToken = (req, res, next) => {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
        return res.status(401).json(formatResponse("error", "Token not found"));
    }

    jwt.verify(token, publicKey, { algorithms: ["RS256"] }, (err, user) => {
        if (err) {
            // Handling different JWT errors
            if (err.name === "TokenExpiredError") {
                return res.status(403).json(formatResponse("error", "Token has expired"));
            }

            if (err.name === "JsonWebTokenError") {
                return res.status(403).json(formatResponse("error", "Invalid token"));
            }

            return res.status(403).json(formatResponse("error", "Unauthorized token"));
        }

        req.user = user;  // ✅ Assign decoded user data to `req.user`
        next();
    });
};

module.exports = { verifyToken };
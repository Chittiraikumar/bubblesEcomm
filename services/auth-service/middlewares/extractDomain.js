const axios = require("axios");

/**
 * ✅ Middleware to extract storeId based on domain from STORE service
 */
const extractDomain = async (req, res, next) => {
    try {
        const domain = req.headers.host;

        if (!domain) {
            return res.status(400).json({ error: "Missing domain in request headers" });
        }

        const storeServiceUrl = `${process.env.STORE_SERVICE_URL}/api/store/get-by-domain?domain=${domain}`;

        const response = await axios.get(storeServiceUrl);

        // ✅ Assuming your store-service uses formatResponse
        const { status, data, message } = response.data;

        if (response.status !== 200 || status !== "success" || !data?.id) {
            return res.status(404).json({ error: message || "Store not found for this domain" });
        }

        req.storeId = data.id; // ✅ Passing storeId to next middleware
        next();

    } catch (error) {
        console.error("❌ Error extracting store domain:", error.message);

        return res.status(400).json({
            error: "Invalid store request",
            details: error.message
        });
    }
};

module.exports = extractDomain;

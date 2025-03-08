const axios = require("axios");

const extractDomain = async (req, res, next) => {
    try {
        const domain = req.headers.host;
        if (!domain) {
            return res.status(400).json({ error: "Missing domain in request" });
        }

        const storeServiceUrl = `${process.env.STORE_SERVICE_URL}/api/store/get-by-domain?domain=${domain}`;

        const response = await axios.get(storeServiceUrl);
        if (!response.data || !response.data.id) {
            return res.status(404).json({ error: "Store not found for this domain" });
        }

        req.storeId = response.data.id;
        next();
    } catch (error) {
        console.error("Error extracting store domain:", error.message);
        if (error.code === "ECONNREFUSED") {
            return res.status(500).json({ error: "Store service unavailable. Please try again later." });
        }
        return res.status(400).json({ error: "Invalid store request" });
    }
};

module.exports = extractDomain;

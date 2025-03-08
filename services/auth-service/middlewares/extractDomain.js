const axios = require("axios");

const extractDomain = async (req, res, next) => {
  try {
    const domain = req.headers.host; // Extract domain from headers

    if (!domain) {
      console.error("No domain found in headers");
      return res.status(403).json({ error: "Access denied - No domain provided" });
    }

   

    // ✅ Dynamic Store Service URL from Environment Variables
    const storeServiceUrl = `${process.env.STORE_SERVICE_URL}/api/store/get-by-domain?domain=${domain}`;

    const response = await axios.get(storeServiceUrl);

   

    if (!response.data || !response.data.id) {
      console.error("Store not found for domain:", domain);
      return res.status(403).json({ error: "Access denied - Store not found" });
    }

    req.storeId = response.data.id; // Attach store ID to request
    next();
  } catch (error) {
    console.error("Error extracting store domain:", error.response?.data || error.message);
    return res.status(403).json({ error: "Access denied - Store validation failed" });
  }
};

module.exports = extractDomain;

const axios = require("axios");
const { URL } = require("url");

/**
 * ✅ Middleware to extract storeId based on domain from STORE service
 */
const extractDomain = async (req, res, next) => {
  try {
    // ✅ Prioritize Origin, fallback to Host
    const origin = req.headers.origin || "";
    const host = req.headers.host || "";
    let domain;

    if (origin) {
      const urlObj = new URL(origin);
      domain = urlObj.hostname;
    } else if (host) {
      domain = host.split(":")[0]; // Remove port if any (e.g., localhost:5000)
    }

    if (!domain) {
      return res
        .status(400)
        .json({ error: "Missing domain in request headers" });
    }

    const storeServiceUrl = `${process.env.STORE_SERVICE_URL}/api/store/get-by-domain?domain=${domain}`;

    const response = await axios.get(storeServiceUrl);

    const { status, data, message } = response.data;

    if (response.status !== 200 || status !== "success" || !data?.id) {
      return res
        .status(404)
        .json({ error: message || "Store not found for this domain" });
    }

    req.storeId = data.id;
    next();
  } catch (error) {
    console.error("❌ Error extracting store domain:", error.message);

    return res.status(400).json({
      error: "Invalid store request",
      details: error.message,
    });
  }
};

module.exports = extractDomain;

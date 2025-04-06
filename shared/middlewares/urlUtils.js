/**
 * Extracts domain hostname from the origin URL
 * Removes protocols and "www." prefix
 * @param {string} url
 * @returns {string|null} hostname or null
 */
function extractHostnameFromOrigin(url) {
  if (!url) return null;

  try {
    const fixedUrl = /^https?:\/\//.test(url) ? url : `http://${url}`;
    const parsedUrl = new URL(fixedUrl);
    let hostname = parsedUrl.hostname;

    if (hostname.startsWith("www.")) {
      hostname = hostname.slice(4);
    }

    return hostname;
  } catch (error) {
    console.error("❌ Invalid origin URL:", error.message);
    return null;
  }
}

module.exports = {
  extractHostnameFromOrigin,
};

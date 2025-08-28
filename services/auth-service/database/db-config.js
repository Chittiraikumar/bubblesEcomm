const authPool = require("../../../shared/database/auth-db-config");
const storePool = require("../../../shared/database/store-db-config");

console.log("Auth Database configurations loaded successfully.");

module.exports = {
  authPool,
  storePool,
};

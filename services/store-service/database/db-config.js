const storePool = require("../../../shared/database/store-db-config");
const authPool = require("../../../shared/database/auth-db-config");

console.log("Store Database configurations loaded successfully.");

module.exports = {
  authPool,
  storePool,
};

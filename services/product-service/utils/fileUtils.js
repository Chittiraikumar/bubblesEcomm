const fs = require("fs");
const fastcsv = require("fast-csv");

// ✅ Convert JSON to CSV (custom file path)
const jsonToCSV = (data, outputFilePath = "export.csv") => {
  return new Promise((resolve, reject) => {
    const ws = fs.createWriteStream(outputFilePath);
    fastcsv
      .write(data, { headers: true })
      .on("finish", () => resolve(outputFilePath)) // ✅ return full path
      .on("error", reject)
      .pipe(ws);
  });
};

// ✅ Parse CSV to JSON (unchanged)
const parseCSV = (filePath) => {
  return new Promise((resolve, reject) => {
    const results = [];
    fs.createReadStream(filePath)
      .pipe(fastcsv.parse({ headers: true }))
      .on("data", (data) => results.push(data))
      .on("end", () => resolve(results))
      .on("error", reject);
  });
};

module.exports = {
  jsonToCSV,
  parseCSV
};

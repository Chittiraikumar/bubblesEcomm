const formatResponse = require("../middlewares/responseFormatter");

function errorHandler(err, req, res, next) {
    console.error("❌ Error Stack:", err.stack); // Log the error for debugging

    const statusCode = err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    return res.status(statusCode).json(formatResponse("error", message, {
        error: {
            message: err.message,
            ...(process.env.NODE_ENV === "development" ? { stack: err.stack } : {})
        }
    }));
}

module.exports = errorHandler;

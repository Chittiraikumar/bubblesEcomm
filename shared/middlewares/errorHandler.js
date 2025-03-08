function errorHandler(err, req, res, next) {
    console.error(err.stack); // Log the error stack trace for debugging

    const statusCode = err.statusCode || 500; // Default to 500 if not set
    const message = err.message || "Internal Server Error"; // Default message

    // Standardized error response
    return res.status(statusCode).json({
        status: "error",
        message,
        error: {
            message: err.message,
            ...(process.env.NODE_ENV === "development" ? { stack: err.stack } : {}) // Show stack in development mode only
        }
    });
}

module.exports = errorHandler;

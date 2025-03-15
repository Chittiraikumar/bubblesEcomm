/**
 * Format response data for consistent API output
 * @param {string} status - 'success' or 'error'
 * @param {string} message - Detailed message for the response
 * @param {object|null} data - Data payload (optional)
 * @param {object|null} errors - Error details for validation issues (optional)
 * @returns {object} - Formatted JSON response
 */

exports.formatResponse = (status, message, data = null, errors = null) => {
    const response = {
        status,
        message,
    };

    if (data) response.data = data;
    if (errors) response.errors = errors;

    return response;
};

/**
 * Handle common database errors
 * @param {object} error - Error object from MySQL or application logic
 * @returns {object} - Formatted error response
 */
exports.handleDatabaseError = (error) => {
    if (error.code === 'ER_DUP_ENTRY') {
        const duplicateField = error.sqlMessage.match(/'([^']+)'/)[1];  // Extracts the field causing the conflict
        return this.formatResponse(
            'error',
            `Duplicate entry detected for '${duplicateField}'.`,
            null,
            { duplicateField: `Value already exists in database.` }
        );
    }

    if (error.code === 'ER_PARSE_ERROR') {
        return this.formatResponse('error', 'SQL Syntax Error. Please check query syntax.', null);
    }

    if (error.code === 'ER_NO_SUCH_TABLE') {
        return this.formatResponse('error', 'Database table not found. Ensure database schema is correct.', null);
    }

    return this.formatResponse('error', 'Internal server error', null);
};

/**
 * Handle Validation Errors
 * @param {object} validationErrors - List of field-specific errors
 * @returns {object} - Formatted validation error response
 */
exports.handleValidationError = (validationErrors) => {
    return this.formatResponse('error', 'Validation failed', null, validationErrors);
};
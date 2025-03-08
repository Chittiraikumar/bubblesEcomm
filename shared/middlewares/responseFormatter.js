function formatResponse(status, message, tableHead = null, data = null) {
    const response = { status, message };

    if (tableHead && Object.keys(tableHead).length > 0) {
        response.table_head = tableHead;
    }

    if (data !== null) {
        response.data = data;
    }

    return response;
}

module.exports = formatResponse;

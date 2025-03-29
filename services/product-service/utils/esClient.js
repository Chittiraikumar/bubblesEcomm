const { Client } = require("@elastic/elasticsearch");

const client = new Client({
    node: process.env.ELASTICSEARCH_URL || "https://localhost:9200",
    auth: {
        username: "my_user",
        password: "my_password"  // Replace with your actual password
    },
    ssl: {
        rejectUnauthorized: false  // Bypass self-signed certificate errors
    }
});

client.ping({}, (error) => {
    if (error) {
        console.error("❌ Elasticsearch connection failed:", error.message);
    } else {
        console.log("🚀 Elasticsearch client connected successfully");
    }
});
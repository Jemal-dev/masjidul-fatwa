require("dotenv").config();

const mysql = require("mysql2/promise");

const REQUIRED_DATABASE = "defaultdb";
const REQUIRED_TABLES = [
    "admins",
    "members",
    "contributions",
    "settings",
    "gallery"
];

const requiredEnvironment = [
    "DB_HOST",
    "DB_PORT",
    "DB_USER",
    "DB_PASSWORD",
    "DB_NAME"
];

const missingEnvironment = requiredEnvironment.filter(
    (name) => !process.env[name]
);

if (missingEnvironment.length > 0) {
    console.error(
        `Missing required environment variable(s): ${missingEnvironment.join(", ")}`
    );
    process.exit(1);
}

if (process.env.DB_NAME !== REQUIRED_DATABASE) {
    console.error(
        `Safety check failed: DB_NAME must be "${REQUIRED_DATABASE}". ` +
        "No database connection was made."
    );
    process.exit(1);
}

async function checkSchema() {
    let connection;

    try {
        connection = await mysql.createConnection({
            host: process.env.DB_HOST,
            port: Number(process.env.DB_PORT),
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: REQUIRED_DATABASE,
            // Match the project's existing Aiven TLS configuration.
            ssl: {
                rejectUnauthorized: false
            },
            connectTimeout: 15000
        });

        const [rows] = await connection.execute(
            `SELECT TABLE_NAME
             FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = ?
               AND TABLE_TYPE = 'BASE TABLE'
               AND TABLE_NAME IN (?, ?, ?, ?, ?)`,
            [REQUIRED_DATABASE, ...REQUIRED_TABLES]
        );

        const existingTables = new Set(
            rows.map((row) => row.TABLE_NAME)
        );

        console.log(`Database schema report: ${REQUIRED_DATABASE}`);
        for (const table of REQUIRED_TABLES) {
            const status = existingTables.has(table) ? "EXISTS" : "MISSING";
            console.log(`${status.padEnd(7)} ${table}`);
        }

        const missingTables = REQUIRED_TABLES.filter(
            (table) => !existingTables.has(table)
        );

        console.log(
            missingTables.length === 0
                ? "All required tables exist."
                : `${missingTables.length} required table(s) are missing.`
        );

        if (missingTables.length > 0) {
            process.exitCode = 2;
        }
    } catch (error) {
        // Deliberately omit connection options and credentials from diagnostics.
        console.error(`Database inspection failed (${error.code || "unknown error"}): ${error.message}`);
        process.exitCode = 1;
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

checkSchema();

const fs = require("node:fs");
const path = require("node:path");
const dotenv = require("dotenv");
const mysql = require("mysql2/promise");

const BACKEND_DIR = __dirname;
const DATABASE_NAME = "defaultdb";
const REQUIRED_TABLES = [
    "admins",
    "members",
    "contributions",
    "settings",
    "gallery"
];
const MIGRATION_PATH = path.join(
    BACKEND_DIR,
    "migrations",
    "001_create_required_tables.sql"
);

dotenv.config({ path: path.join(BACKEND_DIR, ".env") });

function parseSafeMigration(migration) {
    const sql = migration.replace(/^\s*--.*$/gm, "");

    const statements = sql
        .split(";")
        .map((statement) => statement.trim())
        .filter(Boolean);

    const createdTables = statements.map((statement) => {
        const match = statement.match(
            /^CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+`([a-z_]+)`\s*\([\s\S]*\)\s*ENGINE\s*=\s*InnoDB\s+DEFAULT\s+CHARSET\s*=\s*utf8mb4\s+COLLATE\s*=\s*utf8mb4_general_ci\s*$/i
        );

        if (!match) {
            throw new Error(
                "Migration must contain only CREATE TABLE IF NOT EXISTS statements."
            );
        }

        return match[1];
    });

    if (
        createdTables.length !== REQUIRED_TABLES.length ||
        REQUIRED_TABLES.some((table) => !createdTables.includes(table))
    ) {
        throw new Error(
            "Migration does not define exactly the five expected tables."
        );
    }

    return statements;
}

function loadSafeMigrationStatements() {
    const migration = fs.readFileSync(MIGRATION_PATH, "utf8");
    return parseSafeMigration(migration);
}

function reportTableStatus(label, existingTables) {
    console.log(label);
    for (const table of REQUIRED_TABLES) {
        console.log(
            `  ${existingTables.has(table) ? "EXISTS " : "MISSING"} ${table}`
        );
    }
}

async function applyMigration() {
    const missingEnvironment = [
        "DB_HOST",
        "DB_PORT",
        "DB_USER",
        "DB_PASSWORD",
        "DB_NAME"
    ].filter((name) => !process.env[name]);

    if (missingEnvironment.length > 0) {
        throw new Error(
            `Missing required environment variable(s): ${missingEnvironment.join(", ")}`
        );
    }

    if (process.env.DB_NAME !== DATABASE_NAME) {
        throw new Error(
            `Safety check failed: DB_NAME must equal "${DATABASE_NAME}". No connection was made.`
        );
    }

    // Validate the local migration file before making any database connection.
    const statements = loadSafeMigrationStatements();
    let connection;

    try {
        connection = await mysql.createConnection({
            host: process.env.DB_HOST,
            port: Number(process.env.DB_PORT),
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: DATABASE_NAME,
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
            [DATABASE_NAME, ...REQUIRED_TABLES]
        );

        const existingTables = new Set(
            rows.map((row) => row.TABLE_NAME)
        );
        reportTableStatus("Tables before migration:", existingTables);

        const missingTables = REQUIRED_TABLES.filter(
            (table) => !existingTables.has(table)
        );

        if (missingTables.length > 0) {
            console.log("Applying additive migration 001...");
            for (const statement of statements) {
                await connection.execute(statement);
            }
        } else {
            console.log("All required tables already exist; no DDL was run.");
        }

        const [verifiedRows] = await connection.execute(
            `SELECT TABLE_NAME
             FROM information_schema.TABLES
             WHERE TABLE_SCHEMA = ?
               AND TABLE_TYPE = 'BASE TABLE'
               AND TABLE_NAME IN (?, ?, ?, ?, ?)`,
            [DATABASE_NAME, ...REQUIRED_TABLES]
        );

        const verifiedTables = new Set(
            verifiedRows.map((row) => row.TABLE_NAME)
        );
        reportTableStatus("Tables after migration:", verifiedTables);

        const stillMissing = REQUIRED_TABLES.filter(
            (table) => !verifiedTables.has(table)
        );

        if (stillMissing.length > 0) {
            throw new Error(
                `Verification failed. Still missing: ${stillMissing.join(", ")}.`
            );
        }

        console.log("SUCCESS: all five required tables exist in defaultdb.");
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

if (require.main === module) {
    applyMigration().catch((error) => {
        // Do not print connection settings or raw driver errors that might expose them.
        const code = error.code ? ` (${error.code})` : "";
        const message = error.code
            ? "Operation failed. Check the database connection and migration file."
            : error.message;
        console.error(`ERROR${code}: ${message}`);
        process.exitCode = 1;
    });
}

module.exports = { loadSafeMigrationStatements, parseSafeMigration };

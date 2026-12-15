require("dotenv").config();

const bcrypt = require("bcryptjs");
const db = require("./config/db");

async function createAdmin() {
  try {
    const fullName = "Jemal Seid";
    const username = "admin";
    const password = process.env.ADMIN_PASSWORD;

    if (!password) {
      console.error("❌ ADMIN_PASSWORD is missing from .env");
      process.exitCode = 1;
      return;
    }

    if (password === "CHANGE_THIS_PASSWORD") {
      console.error("❌ Please set a real ADMIN_PASSWORD in .env first.");
      process.exitCode = 1;
      return;
    }

    if (password.length < 8) {
      console.error("❌ ADMIN_PASSWORD must be at least 8 characters.");
      process.exitCode = 1;
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const [existingAdmins] = await db.query(
      "SELECT id FROM admins WHERE username = ?",
      [username]
    );

    if (existingAdmins.length > 0) {
      console.log("⚠️ Admin username already exists.");
      return;
    }

    await db.query(
      `INSERT INTO admins
       (full_name, username, password_hash, role, active)
       VALUES (?, ?, ?, ?, ?)`,
      [fullName, username, hashedPassword, "super_admin", 1]
    );

    console.log("✅ Admin created successfully.");
    console.log(`Username: ${username}`);
    console.log("Password: stored securely from .env");
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      console.log("⚠️ Admin username already exists.");
      return;
    }

    console.error("❌ Failed to create admin:", error.message);
    process.exitCode = 1;
  } finally {
    try {
      await db.end();
    } catch (error) {
      // Ignore database close errors
    }
  }
}

createAdmin();

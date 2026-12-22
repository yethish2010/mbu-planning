require("dotenv").config();

const { Pool } = require("pg");
const bcrypt = require("bcryptjs");

async function resetMasterAdmin() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL?.includes("localhost")
      ? false
      : { rejectUnauthorized: false },
  });

  const email = "admin@smartcampus.ai";
  const passwordHash = bcrypt.hashSync("admin123", 10);

  try {
    const existing = await pool.query(
      "SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
      [email],
    );

    if (existing.rowCount) {
      await pool.query(
        "UPDATE users SET full_name = $1, employee_id = $2, role = $3, password = $4, force_password_change = 0 WHERE id = $5",
        ["Master Admin", "ADMIN001", "Master Admin", passwordHash, existing.rows[0].id],
      );
      console.log("Master Admin account reset.");
    } else {
      await pool.query(
        "INSERT INTO users (full_name, employee_id, role, email, password, force_password_change) VALUES ($1, $2, $3, $4, $5, 0)",
        ["Master Admin", "ADMIN001", "Master Admin", email, passwordHash],
      );
      console.log("Master Admin account created.");
    }

    const verification = await pool.query(
      "SELECT password FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1",
      [email],
    );
    if (!verification.rowCount || !bcrypt.compareSync("admin123", verification.rows[0].password)) {
      throw new Error("Credential verification failed.");
    }
    console.log("Credential verification passed.");
  } finally {
    await pool.end();
  }
}

resetMasterAdmin().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

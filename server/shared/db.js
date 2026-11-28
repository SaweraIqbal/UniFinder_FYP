import mysql from "mysql2";
import dotenv from "dotenv";

dotenv.config();

const connectionConfig = {
  host: process.env.DB_HOST || "127.0.0.1",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASS || "",
  database: process.env.DB_NAME || "uni_finder",
  dateStrings: true,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
};

const db = mysql.createPool(connectionConfig);

// Used by controllers that need manual BEGIN/COMMIT/ROLLBACK transactions.
// createConnection is kept for transaction use — pool.getConnection() is equivalent
// but createConnection keeps existing transaction code unchanged.
export const createTransactionConnection = () =>
  mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: process.env.DB_NAME || "uni_finder",
    dateStrings: true,
  });

export const dbReady = new Promise((resolve, reject) => {
  db.getConnection((err, connection) => {
    if (err) {
      console.error("DB Connection Failed:", err.message);
      process.exit(1);
      return reject(err);
    }
    console.log("MySQL Pool Connected Successfully");
    connection.release();
    resolve();
  });
});

export default db;

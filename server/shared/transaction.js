import db from "./db.js";

/** Runs fn(query) in one transaction. Rolls back and rethrows on any error. */
export const withTransaction = async (fn) => {
  const conn = await db.promise().getConnection();
  const query = async (sql, values = []) => (await conn.query(sql, values))[0];
  try {
    await conn.beginTransaction();
    const result = await fn(query);
    await conn.commit();
    return result;
  } catch (error) {
    await conn.rollback().catch(() => {});
    throw error;
  } finally {
    conn.release();
  }
};

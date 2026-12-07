import mongoose from "mongoose";

const g = global._mongo || (global._mongo = { conn: null, p: null });

const uri = (process.env.MONGODB_URI || "").trim();
export const useMongo = Boolean(uri);

export async function db() {
  if (!useMongo) return null;
  if (g.conn) return g.conn;

  if (!g.p) {
    g.p = mongoose
      .connect(uri, {
        serverSelectionTimeoutMS: 8000,
        socketTimeoutMS: 15000,
        maxPoolSize: 10,
      })
      .then((m) => m);
  }

  try {
    g.conn = await g.p;
  } catch (err) {
    g.p = null;
    throw err;
  }

  return g.conn;
}

export const isAdmin = (req) =>
  req.headers.get("x-admin-password") === (process.env.ADMIN_PASSWORD || "12345");
import { Response } from "express";
import { pool } from "../../infra/db/client";
import { AuthRequest } from "../auth/middleware";

export const createDocument = async (
  req: AuthRequest,
  res: Response
) => {
  const { title } = req.body;
  const userId = req.userId;

  if (!title) {
    return res.status(400).json({ error: "Title required" });
  }

  try {
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const docResult = await client.query(
        `INSERT INTO documents (owner_id, title)
         VALUES ($1, $2)
         RETURNING id, title, created_at`,
        [userId, title]
      );

      const document = docResult.rows[0];

      await client.query(
        `INSERT INTO document_permissions (document_id, user_id, role)
         VALUES ($1, $2, 'editor')`,
        [document.id, userId]
      );

      await client.query("COMMIT");

      return res.status(201).json(document);
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    console.error("Create document error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
};

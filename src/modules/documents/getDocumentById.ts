import { Response, NextFunction } from "express";
import { pool } from "../../infra/db/client";
import { AuthRequest } from "../../modules/auth/middleware";

export const getDocumentById = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const userId = req.userId;
    const documentId = req.params.id;

    const { rows } = await pool.query(
      `
      SELECT d.id,
             d.title,
             d.content,
             d.owner_id,
             d.created_at,
             d.updated_at,
             COALESCE(dp.role, 'owner') AS role
      FROM documents d
      LEFT JOIN document_permissions dp
          ON d.id = dp.document_id
          AND dp.user_id = $2
      WHERE d.id = $1
        AND (d.owner_id = $2 OR dp.user_id = $2)
      LIMIT 1
      `,
      [documentId, userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        error: "Document not found",
      });
    }

    res.status(200).json({ data: rows[0] });
  } catch (err) {
    next(err);
  }
};

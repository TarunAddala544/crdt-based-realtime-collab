import { Request, Response, NextFunction } from "express";
import { pool } from "../../infra/db/client";

export const listDocuments = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const userId = req.user!.userId;
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const offset = Number(req.query.offset) || 0;

    const { rows } = await pool.query(
      `
      SELECT DISTINCT d.id,
             d.title,
             d.owner_id,
             d.created_at,
             d.updated_at,
             COALESCE(dp.role, 'owner') AS role
      FROM documents d
      LEFT JOIN document_permissions dp
          ON d.id = dp.document_id
          AND dp.user_id = $1
      WHERE d.owner_id = $1
         OR dp.user_id = $1
      ORDER BY d.updated_at DESC
      LIMIT $2 OFFSET $3
      `,
      [userId, limit, offset]
    );

    res.status(200).json({
      data: rows,
      pagination: { limit, offset },
    });
  } catch (err) {
    next(err);
  }
};

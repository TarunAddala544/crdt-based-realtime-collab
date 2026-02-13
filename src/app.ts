import express from "express";
import { pool } from "./infra/db/client";
import { register } from "./modules/auth/register";
import { login } from "./modules/auth/login";
import { createDocument } from "./modules/documents/createDocument";
import { authMiddleware, AuthRequest } from "./modules/auth/middleware";
import { listDocuments } from "./modules/documents/controller";
import documentRoutes from "./modules/documents/routes";

const app = express();

app.use(express.json());
app.use("/documents", documentRoutes);


/**
 * Health check route
 */
app.get("/health", async (_, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ status: "ok", database: "connected" });
  } catch (err) {
    res.status(500).json({
      status: "error",
      database: "disconnected",
    });
  }
});

app.get("/protected", authMiddleware, (req: AuthRequest, res) => {
  res.json({
    message: "You are authenticated",
    userId: req.userId,
  });
});
/**
 * Auth routes
 */
app.post("/auth/register", register);
app.post("/auth/login", login);
app.post(
  "/documents",
  authMiddleware,
  createDocument
);

export default app;

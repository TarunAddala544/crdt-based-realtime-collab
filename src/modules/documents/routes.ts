import { Router } from "express";
import { authMiddleware } from "../auth/middleware";
import { createDocument } from "./createDocument";
import { listDocuments } from "./listDocuments";
import { getDocumentById } from "./getDocumentById";

const router = Router();

router.post("/", authMiddleware, createDocument);
router.get("/", authMiddleware, listDocuments);
router.get("/:id", authMiddleware, getDocumentById);

export default router;

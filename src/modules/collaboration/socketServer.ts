import { Server as HttpServer } from "http";
import WebSocket, { WebSocketServer } from "ws";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../../config/env";
import { pool } from "../../infra/db/client";
import { DocumentStateManager } from "../collaboration/documentStateManager";

type ServerMessage =
  | { type: "snapshot"; payload: { content: string; version: number } }
  | { type: "operation_applied"; payload: { content: string; version: number } }
  | { type: "version_mismatch"; payload: { content: string; version: number } }
  | { type: "cursor"; from: string; payload: { position: number } }
  | { type: "error"; message: string };

type ClientMessage =
  | {
      type: "operation";
      payload: {
        baseVersion: number;
        operation: any;
      };
    }
  | { type: "cursor"; payload: { position: number } };

interface AuthenticatedWebSocket extends WebSocket {
  userId?: string;
  documentId?: string;
  role?: "owner" | "editor" | "viewer";
}

export const initializeWebSocketServer = (
  server: HttpServer,
  documentStateManager: DocumentStateManager
) => {
  const wss = new WebSocketServer({ server });
  const documentRooms = new Map<string, Set<AuthenticatedWebSocket>>();

  /**
   * 🔥 Listen for remote Redis updates
   */
  documentStateManager.getEventEmitter().on(
    "remoteUpdate",
    ({ documentId, state, content }) => {
      const room = documentRooms.get(documentId);
      if (!room) return;

      for (const client of room) {
        if (client.readyState === WebSocket.OPEN) {
          client.send(
            JSON.stringify({
              type: "operation_applied",
              payload: {
                content,
                version: state.version,
              },
            })
          );
        }
      }
    }
  );

  wss.on("connection", async (ws: AuthenticatedWebSocket, req) => {
    try {
      const url = new URL(req.url || "", "http://localhost");
      const token = url.searchParams.get("token");
      const documentId = url.searchParams.get("documentId");

      if (!token || !documentId) {
        ws.close(4001, "Unauthorized");
        return;
      }

      const payload = jwt.verify(token, JWT_SECRET) as { userId: string };

      ws.userId = payload.userId;
      ws.documentId = documentId;

      /**
       * 🔐 Resolve role
       */
      const result = await pool.query(
        `
        SELECT d.owner_id,
               dp.role
        FROM documents d
        LEFT JOIN document_permissions dp
          ON d.id = dp.document_id
          AND dp.user_id = $2
        WHERE d.id = $1
        LIMIT 1
        `,
        [documentId, ws.userId]
      );

      if (result.rowCount === 0) {
        ws.close(4003, "Forbidden");
        return;
      }

      const row = result.rows[0];

      let role: "owner" | "editor" | "viewer" | null = null;

      if (row.owner_id === ws.userId) {
        role = "owner";
      } else if (row.role) {
        role = row.role;
      }

      if (!role) {
        ws.close(4003, "Forbidden");
        return;
      }

      ws.role = role;

      /**
       * Join room
       */
      if (!documentRooms.has(documentId)) {
        documentRooms.set(documentId, new Set());
      }

      const room = documentRooms.get(documentId)!;
      room.add(ws);

      documentStateManager.incrementConnections(documentId);

      /**
       * Send snapshot
       */
      try {
        const state = await documentStateManager.getOrLoad(documentId);

        ws.send(
          JSON.stringify({
            type: "snapshot",
            payload: {
              content: state.crdt.getVisibleContent(),
              version: state.version,
            },
          })
        );
      } catch {
        ws.close(1011, "Failed to load document state");
        return;
      }

      ws.on("close", () => {
        documentStateManager.decrementConnections(documentId);
        room.delete(ws);

        if (room.size === 0) {
          documentRooms.delete(documentId);
        }
      });

      ws.on("message", (message) => {
        try {
          const parsed = JSON.parse(message.toString()) as ClientMessage;

          /**
           * 🔥 Handle CRDT Operation
           */
          if (parsed.type === "operation") {
            if (ws.role !== "owner" && ws.role !== "editor") {
              ws.send(
                JSON.stringify({
                  type: "error",
                  message: "Insufficient permissions",
                })
              );
              return;
            }

            const currentState = documentStateManager.getState(documentId);
            if (!currentState) return;

            const { baseVersion, operation } = parsed.payload;

            // 🚫 Version mismatch protection
            if (baseVersion !== currentState.version) {
              ws.send(
                JSON.stringify({
                  type: "version_mismatch",
                  payload: {
                    content:
                      currentState.crdt.getVisibleContent(),
                    version: currentState.version,
                  },
                })
              );
              return;
            }

            /**
             * 🔐 Globally unique ID generation (fix duplicate suppression)
             */
            if (operation.type === "insert") {
              operation.id = {
                clientId: ws.userId!,
                counter:
                  Date.now() * 1000 +
                  Math.floor(Math.random() * 1000),
              };
            }

            if (operation.type === "delete") {
              if (!operation.targetId) {
                ws.send(
                  JSON.stringify({
                    type: "error",
                    message: "Invalid delete operation",
                  })
                );
                return;
              }
            }

            const result =
              documentStateManager.applyOperation(
                documentId,
                operation
              );

            /**
             * Broadcast locally (exclude sender)
             */
            for (const client of room) {
              if (
                client !== ws &&
                client.readyState === WebSocket.OPEN
              ) {
                client.send(
                  JSON.stringify({
                    type: "operation_applied",
                    payload: result,
                  })
                );
              }
            }

            return;
          }

          /**
           * Handle cursor
           */
          if (parsed.type === "cursor") {
            for (const client of room) {
              if (
                client !== ws &&
                client.readyState === WebSocket.OPEN
              ) {
                client.send(
                  JSON.stringify({
                    type: "cursor",
                    from: ws.userId,
                    payload: parsed.payload,
                  })
                );
              }
            }
          }

        } catch {
          ws.send(
            JSON.stringify({
              type: "error",
              message: "Invalid message format",
            })
          );
        }
      });

    } catch {
      ws.close(4002, "Invalid token");
    }
  });

  console.log("WebSocket server initialized (CRDT hardened mode)");
};

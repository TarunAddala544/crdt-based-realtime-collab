import { Pool } from "pg";
import { redisSubscriber, redisPublisher, INSTANCE_ID } from "../../lib/redis";
import { EventEmitter } from "events";
import { CRDTDocument } from "./crdt/CRDTDocument";

interface RedisDocumentMessage {
  type: "DOCUMENT_OPERATION";
  documentId: string;
  instanceId: string;
  version: number;
  operation: any;
  timestamp: number;
}

export interface DocumentState {
  crdt: CRDTDocument;
  version: number;
}

interface DocumentRuntime {
  state: DocumentState;
  loadingPromise?: Promise<void>;
  lastAccessedAt: number;
  dirty: boolean;
  saveTimer?: NodeJS.Timeout;
}

export class DocumentStateManager {
  private readonly documents = new Map<string, DocumentRuntime>();
  private readonly activeConnections = new Map<string, number>();
  private readonly redisSubscriptions = new Set<string>();
  private readonly events = new EventEmitter();

  private readonly SAVE_DEBOUNCE_MS = 2000;
  private readonly MAX_IDLE_MS = 5 * 60 * 1000;
  private readonly CLEANUP_INTERVAL_MS = 60 * 1000;

  constructor(private readonly db: Pool) {
    this.startCleanupLoop();
  }

  public getEventEmitter(): EventEmitter {
    return this.events;
  }

  /* ================================
     Redis
  ================================= */

  private getRedisChannel(documentId: string): string {
    return `document:${documentId}`;
  }

  private async subscribeToDocument(documentId: string): Promise<void> {
    if (this.redisSubscriptions.has(documentId)) return;

    const channel = this.getRedisChannel(documentId);

    await redisSubscriber.subscribe(channel, (message) => {
      this.handleRedisMessage(message);
    });

    this.redisSubscriptions.add(documentId);
  }

  private async unsubscribeFromDocument(documentId: string): Promise<void> {
    if (!this.redisSubscriptions.has(documentId)) return;

    const channel = this.getRedisChannel(documentId);

    await redisSubscriber.unsubscribe(channel);
    this.redisSubscriptions.delete(documentId);
  }

  private async publishOperation(
    documentId: string,
    version: number,
    operation: any
  ): Promise<void> {
    const channel = this.getRedisChannel(documentId);

    const message: RedisDocumentMessage = {
      type: "DOCUMENT_OPERATION",
      documentId,
      instanceId: INSTANCE_ID,
      version,
      operation,
      timestamp: Date.now(),
    };

    await redisPublisher.publish(channel, JSON.stringify(message));
  }

  private handleRedisMessage(rawMessage: string): void {
    try {
      const message = JSON.parse(rawMessage) as RedisDocumentMessage;

      if (message.type !== "DOCUMENT_OPERATION") return;

      const { documentId, instanceId, version, operation } = message;

      if (instanceId === INSTANCE_ID) return;

      const runtime = this.documents.get(documentId);
      if (!runtime) return;

      // Ignore stale
      if (version <= runtime.state.version) return;

      // 🔥 Causal-aware application
      runtime.state.crdt.applyVersionedOperation(version, operation);
      runtime.state.version = version;
      runtime.lastAccessedAt = Date.now();
      runtime.dirty = true;

      this.events.emit("remoteUpdate", {
        documentId,
        state: runtime.state,
        content: runtime.state.crdt.getVisibleContent(),
      });

    } catch (err) {
      console.error("[Redis] Failed to process operation:", err);
    }
  }

  /* ================================
     Public API
  ================================= */

  async getOrLoad(documentId: string): Promise<DocumentState> {
    const existing = this.documents.get(documentId);

    if (existing) {
      existing.lastAccessedAt = Date.now();

      if (existing.loadingPromise) {
        await existing.loadingPromise;
      }

      await this.subscribeToDocument(documentId);
      return existing.state;
    }

    return this.loadFromDatabase(documentId);
  }

  applyOperation(
    documentId: string,
    operation: any
  ): { version: number; content: string } {
    const runtime = this.documents.get(documentId);
    if (!runtime) throw new Error("Document not loaded");

    const newVersion = runtime.state.version + 1;

    // 🔥 Local authoritative apply
    runtime.state.crdt.applyLocalOperation(newVersion, operation);

    runtime.state.version = newVersion;
    runtime.lastAccessedAt = Date.now();
    runtime.dirty = true;

    this.scheduleSave(documentId, runtime);

    this.publishOperation(documentId, newVersion, operation)
      .catch(err => console.error("Failed to publish operation:", err));

    return {
      version: newVersion,
      content: runtime.state.crdt.getVisibleContent(),
    };
  }

  getState(documentId: string): DocumentState | undefined {
    return this.documents.get(documentId)?.state;
  }

  incrementConnections(documentId: string): void {
  const count = this.activeConnections.get(documentId) ?? 0;
  this.activeConnections.set(documentId, count + 1);
}

decrementConnections(documentId: string): void {
  const count = this.activeConnections.get(documentId) ?? 0;

  if (count <= 1) {
    this.activeConnections.delete(documentId);
  } else {
    this.activeConnections.set(documentId, count - 1);
  }
}


  async flushAll(): Promise<void> {
    const flushPromises: Promise<void>[] = [];

    for (const [documentId, runtime] of this.documents.entries()) {
      if (runtime.saveTimer) clearTimeout(runtime.saveTimer);
      if (runtime.dirty) {
        flushPromises.push(
          this.persistToDatabase(documentId, runtime)
        );
      }
    }

    await Promise.all(flushPromises);
  }

  /* ================================
     Database
  ================================= */

  private async loadFromDatabase(documentId: string): Promise<DocumentState> {
    const existing = this.documents.get(documentId);

    if (existing?.loadingPromise) {
      await existing.loadingPromise;
      return existing.state;
    }

    const loadingPromise = (async () => {
      const result = await this.db.query(
        `SELECT content FROM documents WHERE id = $1`,
        [documentId]
      );

      if (result.rowCount === 0) {
        throw new Error("Document not found");
      }

      const raw = result.rows[0].content ?? "";

      let crdt: CRDTDocument;

      try {
        crdt = CRDTDocument.deserialize(raw);
      } catch {
        crdt = new CRDTDocument();
      }

      const state: DocumentState = {
        crdt,
        version: crdt.getVersion(),
      };

      this.documents.set(documentId, {
        state,
        lastAccessedAt: Date.now(),
        dirty: false,
      });

      await this.subscribeToDocument(documentId);
    })();

    this.documents.set(documentId, {
      state: { crdt: new CRDTDocument(), version: 0 },
      loadingPromise,
      lastAccessedAt: Date.now(),
      dirty: false,
    });

    await loadingPromise;

    const finalRuntime = this.documents.get(documentId)!;
    delete finalRuntime.loadingPromise;

    return finalRuntime.state;
  }

  private scheduleSave(documentId: string, runtime: DocumentRuntime) {
    if (runtime.saveTimer) clearTimeout(runtime.saveTimer);

    runtime.saveTimer = setTimeout(async () => {
      try {
        await this.persistToDatabase(documentId, runtime);
      } catch (err) {
        console.error("Failed to persist document:", documentId, err);
      }
    }, this.SAVE_DEBOUNCE_MS);
  }

  private async persistToDatabase(
    documentId: string,
    runtime: DocumentRuntime
  ) {
    if (!runtime.dirty) return;

    await this.db.query(
      `UPDATE documents SET content = $1 WHERE id = $2`,
      [runtime.state.crdt.serialize(), documentId]
    );

    runtime.dirty = false;
  }

  /* ================================
     Cleanup
  ================================= */

  private startCleanupLoop() {
    setInterval(() => {
      this.cleanupIdleDocuments().catch(console.error);
    }, this.CLEANUP_INTERVAL_MS);
  }

  private async cleanupIdleDocuments() {
    const now = Date.now();

    for (const [documentId, runtime] of this.documents.entries()) {
      const activeCount = this.activeConnections.get(documentId) ?? 0;
      if (activeCount > 0) continue;

      const idleTime = now - runtime.lastAccessedAt;

      if (idleTime > this.MAX_IDLE_MS) {
        if (runtime.saveTimer) clearTimeout(runtime.saveTimer);
        if (runtime.dirty) {
          await this.persistToDatabase(documentId, runtime);
        }

        await this.unsubscribeFromDocument(documentId);
        this.documents.delete(documentId);
      }
    }
  }
}

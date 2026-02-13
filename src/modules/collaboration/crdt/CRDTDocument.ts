import { CRDTId, CRDTNode, Operation } from "./types";

interface VersionedOperation {
  version: number;
  operation: Operation;
}

export class CRDTDocument {
  private nodes: Map<string, CRDTNode> = new Map();
  private sequence: CRDTNode[] = [];

  // 🔥 Causal version tracking
  private currentVersion: number = 0;
  private pendingOperations: Map<number, Operation> = new Map();

  private idToKey(id: CRDTId): string {
    return `${id.clientId}:${id.counter}`;
  }

  /**
   * 🔥 Version-aware application
   */
  applyVersionedOperation(version: number, op: Operation): void {
    // Ignore stale / duplicate
    if (version <= this.currentVersion) return;

    // If next expected → apply immediately
    if (version === this.currentVersion + 1) {
      this.applyOperationInternal(op);
      this.currentVersion++;
      this.drainPending();
      return;
    }

    // Otherwise buffer
    this.pendingOperations.set(version, op);
  }

  /**
   * Local (authoritative) apply
   */
  applyLocalOperation(version: number, op: Operation): void {
    this.applyOperationInternal(op);
    this.currentVersion = version;
  }

  private drainPending() {
    let nextVersion = this.currentVersion + 1;

    while (this.pendingOperations.has(nextVersion)) {
      const op = this.pendingOperations.get(nextVersion)!;
      this.pendingOperations.delete(nextVersion);

      this.applyOperationInternal(op);
      this.currentVersion = nextVersion;
      nextVersion++;
    }
  }

  /**
   * Old method preserved for internal compatibility
   */
  applyOperation(op: Operation): void {
    this.applyOperationInternal(op);
  }

  private applyOperationInternal(op: Operation): void {
    if (op.type === "insert") {
      this.applyInsert(op);
    } else {
      this.applyDelete(op);
    }
  }

  private applyInsert(op: any) {
    const key = this.idToKey(op.id);

    // Idempotency
    if (this.nodes.has(key)) return;

    const node: CRDTNode = {
      id: op.id,
      value: op.value,
      deleted: false,
    };

    this.nodes.set(key, node);

    if (!op.afterId) {
      this.sequence.unshift(node);
      return;
    }

    const afterKey = this.idToKey(op.afterId);
    const index = this.sequence.findIndex(
      (n) => this.idToKey(n.id) === afterKey
    );

    if (index === -1) {
      this.sequence.push(node);
      this.sortDeterministically();
    } else {
      this.sequence.splice(index + 1, 0, node);
    }
  }

  private applyDelete(op: any) {
    const key = this.idToKey(op.targetId);
    const node = this.nodes.get(key);
    if (!node) return;
    node.deleted = true;
  }

  private sortDeterministically() {
    this.sequence.sort((a, b) => {
      if (a.id.clientId !== b.id.clientId) {
        return a.id.clientId.localeCompare(b.id.clientId);
      }
      return a.id.counter - b.id.counter;
    });
  }

  getVisibleContent(): string {
    return this.sequence
      .filter((n) => !n.deleted)
      .map((n) => n.value)
      .join("");
  }

  serialize(): string {
    return JSON.stringify({
      nodes: this.sequence,
      currentVersion: this.currentVersion,
    });
  }

  static deserialize(raw: string): CRDTDocument {
    const doc = new CRDTDocument();
    const parsed = JSON.parse(raw);

    if (parsed.nodes) {
      for (const node of parsed.nodes) {
        doc.nodes.set(`${node.id.clientId}:${node.id.counter}`, node);
        doc.sequence.push(node);
      }
    }

    if (typeof parsed.currentVersion === "number") {
      doc.currentVersion = parsed.currentVersion;
    }

    return doc;
  }

  getVersion(): number {
    return this.currentVersion;
  }
}

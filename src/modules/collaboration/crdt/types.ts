export interface CRDTId {
  clientId: string;
  counter: number;
}

export interface InsertOperation {
  type: "insert";
  id: CRDTId;
  afterId: CRDTId | null;
  value: string;
}

export interface DeleteOperation {
  type: "delete";
  targetId: CRDTId;
}

export type Operation = InsertOperation | DeleteOperation;

export interface CRDTNode {
  id: CRDTId;
  value: string;
  deleted: boolean;
}

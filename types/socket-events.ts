// ─── Socket Event Names (no magic strings) ───────────────────────────────

export const SocketEvents = {
  CREATE_SESSION: "create-session",
  JOIN_SESSION: "join-session",
  SESSION_CREATED: "session-created",
  SESSION_JOINED: "session-joined",
  INPUT_CONNECTED: "input-connected",
  INPUT_DISCONNECTED: "input-disconnected",
  STROKE_START: "stroke-start",
  STROKE_MOVE: "stroke-move",
  STROKE_END: "stroke-end",
  UNDO: "undo",
  REDO: "redo",
  CLEAR: "clear",
  STROKE_BATCH: "stroke-batch",
  UNDO_DONE: "undo-done",
  REDO_DONE: "redo-done",
  CLEAR_DONE: "clear-done",
  ERROR: "error",
  RECONNECT_SESSION: "reconnect-session",
  SESSION_STATE: "session-state",
  ELEMENT_ADD: "element-add",
  ELEMENT_UPDATE: "element-update",
  ELEMENT_DELETE: "element-delete",
  THEME_CHANGE: "theme-change",
} as const;

// ─── Drawing Tool Types ──────────────────────────────────────────────────

export type DrawingTool = "pen" | "eraser" | "text" | "image" | "select";

export interface StrokeStyle {
  color: string;
  width: number;
  tool: DrawingTool;
  roughness: number;
  fontFamily: string;
}

// ─── Stroke Data ─────────────────────────────────────────────────────────

export interface StrokePoint {
  x: number; // Normalized 0–1
  y: number; // Normalized 0–1
  pressure: number;
  timestamp: number;
}

export type ElementType = "stroke" | "text" | "image";

export interface BaseElement {
  id: string;
  type: ElementType;
  sessionId: string;
  x?: number; // Normalized origin X (top-left) for text/images
  y?: number; // Normalized origin Y (top-left) for text/images
}

export interface StrokeElement extends BaseElement {
  type: "stroke";
  points: StrokePoint[];
  style: StrokeStyle;
}

export interface TextElement extends BaseElement {
  type: "text";
  text: string;
  x: number;
  y: number;
  color: string;
  fontSize: number;
  fontFamily: string;
}

export interface ImageElement extends BaseElement {
  type: "image";
  dataUrl: string; // Base64 or object URL
  x: number;
  y: number;
  width: number;
  height: number;
}

export type BoardElement = StrokeElement | TextElement | ImageElement;

// ─── Session ─────────────────────────────────────────────────────────────

export interface SessionData {
  sessionId: string;
  sessionCode: string;
  createdAt: number;
  lastActivity: number;
  displaySocketId: string | null;
  inputSocketId: string | null;
  elements: BoardElement[];
  undoneElements: BoardElement[];
  displayAspectRatio: number;
  theme: 'light' | 'dark';
}

export interface SessionInfo {
  sessionId: string;
  sessionCode: string;
  isInputConnected: boolean;
  displayAspectRatio: number;
  theme: 'light' | 'dark';
}

// ─── Color Palette (Excalidraw-inspired) ─────────────────────────────────

export const COLOR_PALETTE = [
  "#1e1e1e", // Black
  "#e03131", // Red
  "#2f9e44", // Green
  "#1971c2", // Blue
  "#f08c00", // Orange
  "#6741d9", // Purple
  "#e8590c", // Deep orange
  "#0c8599", // Teal
] as const;

export const STROKE_WIDTHS = [1, 2, 3, 5, 8] as const;

export const FONT_FAMILIES = [
  { id: 'drawing', name: 'Hand-drawn', value: '"Comic Sans MS", "Chalkboard SE", sans-serif' },
  { id: 'sans', name: 'Sans Serif', value: 'system-ui, -apple-system, sans-serif' },
  { id: 'serif', name: 'Serif', value: 'Georgia, serif' },
  { id: 'mono', name: 'Monospace', value: 'monospace' },
] as const;

// ─── Server → Client Events ─────────────────────────────────────────────

export interface ServerToClientEvents {
  [SocketEvents.SESSION_CREATED]: (data: SessionInfo) => void;
  [SocketEvents.SESSION_JOINED]: (data: SessionInfo) => void;
  [SocketEvents.INPUT_CONNECTED]: (data: { sessionCode: string }) => void;
  [SocketEvents.INPUT_DISCONNECTED]: (data: { sessionCode: string }) => void;
  [SocketEvents.STROKE_START]: (data: {
    strokeId: string;
    style: StrokeStyle;
  }) => void;
  [SocketEvents.STROKE_MOVE]: (data: {
    strokeId: string;
    point: StrokePoint;
  }) => void;
  [SocketEvents.STROKE_END]: (data: { strokeId: string }) => void;
  [SocketEvents.UNDO_DONE]: () => void;
  [SocketEvents.REDO_DONE]: (data: { element: BoardElement }) => void;
  [SocketEvents.CLEAR_DONE]: () => void;
  [SocketEvents.SESSION_STATE]: (data: { elements: BoardElement[] }) => void;
  [SocketEvents.ERROR]: (data: { message: string }) => void;
  [SocketEvents.ELEMENT_ADD]: (data: { element: BoardElement }) => void;
  [SocketEvents.ELEMENT_UPDATE]: (data: { element: BoardElement }) => void;
  [SocketEvents.ELEMENT_DELETE]: (data: { elementId: string }) => void;
  [SocketEvents.THEME_CHANGE]: (data: { theme: 'light' | 'dark' }) => void;
}

// ─── Client → Server Events ─────────────────────────────────────────────

export interface ClientToServerEvents {
  [SocketEvents.CREATE_SESSION]: (data?: { aspectRatio: number }) => void;
  [SocketEvents.JOIN_SESSION]: (data: { sessionCode: string }) => void;
  [SocketEvents.STROKE_START]: (data: {
    strokeId: string;
    style: StrokeStyle;
  }) => void;
  [SocketEvents.STROKE_MOVE]: (data: {
    strokeId: string;
    point: StrokePoint;
  }) => void;
  [SocketEvents.STROKE_END]: (data: { strokeId: string }) => void;
  [SocketEvents.UNDO]: () => void;
  [SocketEvents.REDO]: () => void;
  [SocketEvents.CLEAR]: () => void;
  [SocketEvents.RECONNECT_SESSION]: (data: {
    sessionCode: string;
    role: "display" | "input";
  }) => void;
  [SocketEvents.ELEMENT_ADD]: (data: { element: BoardElement }) => void;
  [SocketEvents.ELEMENT_UPDATE]: (data: { element: BoardElement }) => void;
  [SocketEvents.ELEMENT_DELETE]: (data: { elementId: string }) => void;
  [SocketEvents.THEME_CHANGE]: (data: { theme: 'light' | 'dark' }) => void;
}

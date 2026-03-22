import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import type {
  ServerToClientEvents,
  ClientToServerEvents,
  SessionData,
  StrokeElement,
  StrokePoint,
  StrokeStyle,
} from '../types/socket-events';
import { SocketEvents } from '../types/socket-events';

// ─── Configuration ───────────────────────────────────────────────────────

const PORT = parseInt(process.env.SOCKET_PORT || process.env.PORT || '4000', 10);
const SESSION_EXPIRY_MS = 30 * 60 * 1000; // 30 minutes
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const MAX_STROKES_PER_SESSION = 5000;

// ─── Express + Socket.IO Setup ───────────────────────────────────────────

const app = express();
app.use(cors({ origin: '*' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', sessions: sessions.size, uptime: process.uptime() });
});

const httpServer = createServer(app);

const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  pingInterval: 10000,
  pingTimeout: 5000,
  maxHttpBufferSize: 1e6, // 1MB
});

// ─── Session Store ───────────────────────────────────────────────────────

const sessions = new Map<string, SessionData>();
const socketToSession = new Map<string, { sessionCode: string; role: 'display' | 'input' }>();

function generateSessionCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // No I, O, 0, 1 to avoid confusion
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function touchSession(session: SessionData): void {
  session.lastActivity = Date.now();
}

// ─── Session Cleanup ─────────────────────────────────────────────────────

function cleanupExpiredSessions(): void {
  const now = Date.now();
  for (const [code, session] of sessions.entries()) {
    if (now - session.lastActivity > SESSION_EXPIRY_MS) {
      // Disconnect any associated sockets
      if (session.displaySocketId) {
        const displaySocket = io.sockets.sockets.get(session.displaySocketId);
        if (displaySocket) {
          displaySocket.emit(SocketEvents.ERROR, { message: 'Session expired' });
          displaySocket.disconnect(true);
        }
      }
      if (session.inputSocketId) {
        const inputSocket = io.sockets.sockets.get(session.inputSocketId);
        if (inputSocket) {
          inputSocket.emit(SocketEvents.ERROR, { message: 'Session expired' });
          inputSocket.disconnect(true);
        }
      }
      sessions.delete(code);
      console.log(`[Cleanup] Session ${code} expired and removed`);
    }
  }
}

setInterval(cleanupExpiredSessions, CLEANUP_INTERVAL_MS);

// ─── Socket Connection Handler ───────────────────────────────────────────

io.on('connection', (socket) => {
  console.log(`[Socket] Connected: ${socket.id}`);

  // ── Create Session ──────────────────────────────────────────────────

  socket.on(SocketEvents.CREATE_SESSION, (data) => {
    let sessionCode: string;
    do {
      sessionCode = generateSessionCode();
    } while (sessions.has(sessionCode));

    const sessionId = uuidv4();
    const session: SessionData = {
      sessionId,
      sessionCode,
      createdAt: Date.now(),
      lastActivity: Date.now(),
      displaySocketId: socket.id,
      inputSocketId: null,
      elements: [],
      undoneElements: [],
      displayAspectRatio: data?.aspectRatio || 16/9,
      theme: 'light',
    };

    sessions.set(sessionCode, session);
    socketToSession.set(socket.id, { sessionCode, role: 'display' });
    socket.join(sessionCode);

    socket.emit(SocketEvents.SESSION_CREATED, {
      sessionId,
      sessionCode,
      isInputConnected: false,
      displayAspectRatio: session.displayAspectRatio,
      theme: session.theme,
    });

    console.log(`[Session] Created: ${sessionCode} by ${socket.id}`);
  });

  // ── Join Session ────────────────────────────────────────────────────

  socket.on(SocketEvents.JOIN_SESSION, ({ sessionCode }) => {
    const session = sessions.get(sessionCode.toUpperCase());
    if (!session) {
      socket.emit(SocketEvents.ERROR, { message: 'Session not found. Check your code and try again.' });
      return;
    }

    // Disconnect previous input device if any
    if (session.inputSocketId && session.inputSocketId !== socket.id) {
      const prevInputSocket = io.sockets.sockets.get(session.inputSocketId);
      if (prevInputSocket) {
        prevInputSocket.emit(SocketEvents.ERROR, { message: 'Another device has connected as input.' });
        prevInputSocket.leave(sessionCode);
        socketToSession.delete(session.inputSocketId);
      }
    }

    session.inputSocketId = socket.id;
    touchSession(session);
    socketToSession.set(socket.id, { sessionCode: session.sessionCode, role: 'input' });
    socket.join(session.sessionCode);

    socket.emit(SocketEvents.SESSION_JOINED, {
      sessionId: session.sessionId,
      sessionCode: session.sessionCode,
      isInputConnected: true,
      displayAspectRatio: session.displayAspectRatio,
      theme: session.theme,
    });

    // Notify display
    if (session.displaySocketId) {
      const displaySocket = io.sockets.sockets.get(session.displaySocketId);
      if (displaySocket) {
        displaySocket.emit(SocketEvents.INPUT_CONNECTED, { sessionCode: session.sessionCode });
      }
    }

    console.log(`[Session] Input joined: ${session.sessionCode} by ${socket.id}`);
  });

  // ── Reconnect Session ──────────────────────────────────────────────

  socket.on(SocketEvents.RECONNECT_SESSION, ({ sessionCode, role }) => {
    const session = sessions.get(sessionCode.toUpperCase());
    if (!session) {
      socket.emit(SocketEvents.ERROR, { message: 'Session no longer exists.' });
      return;
    }

    touchSession(session);
    socket.join(session.sessionCode);

    if (role === 'display') {
      session.displaySocketId = socket.id;
      socketToSession.set(socket.id, { sessionCode: session.sessionCode, role: 'display' });
      // Send current state
      socket.emit(SocketEvents.SESSION_STATE, { 
        elements: session.elements || [] 
      });

      socket.emit(SocketEvents.SESSION_CREATED, {
        sessionId: session.sessionId,
        sessionCode: session.sessionCode,
        isInputConnected: session.inputSocketId !== null,
        displayAspectRatio: session.displayAspectRatio,
        theme: session.theme,
      });
    } else {
      session.inputSocketId = socket.id;
      socketToSession.set(socket.id, { sessionCode: session.sessionCode, role: 'input' });
      socket.emit(SocketEvents.SESSION_JOINED, {
        sessionId: session.sessionId,
        sessionCode: session.sessionCode,
        isInputConnected: true,
        displayAspectRatio: session.displayAspectRatio,
        theme: session.theme,
      });
      // Notify display
      if (session.displaySocketId) {
        const displaySocket = io.sockets.sockets.get(session.displaySocketId);
        if (displaySocket) {
          displaySocket.emit(SocketEvents.INPUT_CONNECTED, { sessionCode: session.sessionCode });
        }
      }
    }

    console.log(`[Session] Reconnected: ${session.sessionCode} as ${role} by ${socket.id}`);
  });

  // ── Stroke Events (Input → Display) ────────────────────────────────

  const activeStrokes = new Map<string, StrokeElement>();

  socket.on(SocketEvents.STROKE_START, ({ strokeId, style }) => {
    const mapping = socketToSession.get(socket.id);
    if (!mapping) return;

    const session = sessions.get(mapping.sessionCode);
    if (!session) return;

    if (session.elements.length >= MAX_STROKES_PER_SESSION) {
      socket.emit(SocketEvents.ERROR, { message: 'Maximum stroke limit reached. Clear the board.' });
      return;
    }

    touchSession(session);

    const stroke: StrokeElement = {
      id: strokeId,
      type: 'stroke',
      points: [],
      style,
      sessionId: session.sessionId,
    };
    activeStrokes.set(strokeId, stroke);

    // Forward to other clients in room
    socket.to(session.sessionCode).emit(SocketEvents.STROKE_START, { strokeId, style });
  });

  socket.on(SocketEvents.STROKE_MOVE, ({ strokeId, point }) => {
    const mapping = socketToSession.get(socket.id);
    if (!mapping) return;

    const session = sessions.get(mapping.sessionCode);
    if (!session) return;

    touchSession(session);

    const stroke = activeStrokes.get(strokeId);
    if (stroke) {
      stroke.points.push(point);
    }

    // Forward to other clients in room
    socket.to(session.sessionCode).emit(SocketEvents.STROKE_MOVE, { strokeId, point });
  });

  socket.on(SocketEvents.STROKE_END, ({ strokeId }) => {
    const mapping = socketToSession.get(socket.id);
    if (!mapping) return;

    const session = sessions.get(mapping.sessionCode);
    if (!session) return;

    touchSession(session);

    const stroke = activeStrokes.get(strokeId);
    if (stroke && stroke.points.length > 0) {
      session.elements.push(stroke);
      session.undoneElements = []; // Clear redo stack on new stroke
    }
    activeStrokes.delete(strokeId);

    // Forward to other clients in room
    socket.to(session.sessionCode).emit(SocketEvents.STROKE_END, { strokeId });
  });

  // ── Generic Element Events ─────────────────────────────────────────

  socket.on(SocketEvents.ELEMENT_ADD, ({ element }) => {
    const mapping = socketToSession.get(socket.id);
    if (!mapping) return;

    const session = sessions.get(mapping.sessionCode);
    if (!session) return;

    if (session.elements.length >= MAX_STROKES_PER_SESSION) {
      socket.emit(SocketEvents.ERROR, { message: 'Maximum element limit reached. Clear the board.' });
      return;
    }

    touchSession(session);
    session.elements.push(element);
    session.undoneElements = [];

    socket.to(session.sessionCode).emit(SocketEvents.ELEMENT_ADD, { element });
  });

  socket.on(SocketEvents.ELEMENT_UPDATE, ({ element }) => {
    const mapping = socketToSession.get(socket.id);
    if (!mapping) return;

    const session = sessions.get(mapping.sessionCode);
    if (!session) return;

    touchSession(session);
    
    const idx = session.elements.findIndex(e => e.id === element.id);
    if (idx !== -1) {
      session.elements[idx] = element;
      socket.to(session.sessionCode).emit(SocketEvents.ELEMENT_UPDATE, { element });
    }
  });

  socket.on(SocketEvents.ELEMENT_DELETE, ({ elementId }) => {
    const mapping = socketToSession.get(socket.id);
    if (!mapping) return;

    const session = sessions.get(mapping.sessionCode);
    if (!session) return;

    touchSession(session);
    
    const idx = session.elements.findIndex(e => e.id === elementId);
    if (idx !== -1) {
      session.elements.splice(idx, 1);
      socket.to(session.sessionCode).emit(SocketEvents.ELEMENT_DELETE, { elementId });
    }
  });

  // ── Undo / Redo / Clear ────────────────────────────────────────────

  socket.on(SocketEvents.UNDO, () => {
    const mapping = socketToSession.get(socket.id);
    if (!mapping) return;

    const session = sessions.get(mapping.sessionCode);
    if (!session) return;

    touchSession(session);

    const lastElement = session.elements.pop();
    if (lastElement) {
      session.undoneElements.push(lastElement);
      socket.to(session.sessionCode).emit(SocketEvents.UNDO_DONE);
    }
  });

  socket.on(SocketEvents.REDO, () => {
    const mapping = socketToSession.get(socket.id);
    if (!mapping) return;

    const session = sessions.get(mapping.sessionCode);
    if (!session) return;

    touchSession(session);

    const redoElement = session.undoneElements.pop();
    if (redoElement) {
      session.elements.push(redoElement);
      socket.to(session.sessionCode).emit(SocketEvents.REDO_DONE, { element: redoElement });
    }
  });

  socket.on(SocketEvents.CLEAR, () => {
    const mapping = socketToSession.get(socket.id);
    if (!mapping) return;

    const session = sessions.get(mapping.sessionCode);
    if (!session) return;

    touchSession(session);
    session.elements = [];
    session.undoneElements = [];

    socket.to(session.sessionCode).emit(SocketEvents.CLEAR_DONE);
  });

  socket.on(SocketEvents.THEME_CHANGE, ({ theme }) => {
    const mapping = socketToSession.get(socket.id);
    if (!mapping) return;

    const session = sessions.get(mapping.sessionCode);
    if (!session) return;

    touchSession(session);
    session.theme = theme;
    // Propagate to all in room including the sender's other devices
    socket.to(session.sessionCode).emit(SocketEvents.THEME_CHANGE, { theme });
  });

  // ── Disconnect ─────────────────────────────────────────────────────

  socket.on('disconnect', () => {
    const mapping = socketToSession.get(socket.id);
    if (mapping) {
      const session = sessions.get(mapping.sessionCode);
      if (session) {
        if (mapping.role === 'display') {
          session.displaySocketId = null;
          console.log(`[Session] Display disconnected: ${mapping.sessionCode}`);
        } else if (mapping.role === 'input') {
          session.inputSocketId = null;
          // Notify display of input disconnect
          if (session.displaySocketId) {
            const displaySocket = io.sockets.sockets.get(session.displaySocketId);
            if (displaySocket) {
              displaySocket.emit(SocketEvents.INPUT_DISCONNECTED, { sessionCode: mapping.sessionCode });
            }
          }
          console.log(`[Session] Input disconnected: ${mapping.sessionCode}`);
        }
      }
      socketToSession.delete(socket.id);
    }
    console.log(`[Socket] Disconnected: ${socket.id}`);
  });
});

// ─── Start Server ────────────────────────────────────────────────────────

httpServer.listen(PORT, () => {
  console.log(`\n🚀 Socket server running on http://localhost:${PORT}`);
  console.log(`   Health check: http://localhost:${PORT}/health\n`);
});

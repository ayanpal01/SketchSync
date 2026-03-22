import { NextResponse } from 'next/server';

/**
 * Session API — Lightweight REST endpoint for validating session codes.
 * The actual session logic lives in the Socket.IO server. This endpoint
 * provides a simple HTTP interface for pre-validation or health checks.
 */

// GET /api/session?code=XXXXXX
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');

  if (!code || code.length !== 6) {
    return NextResponse.json(
      { valid: false, error: 'Session code must be 6 characters' },
      { status: 400 }
    );
  }

  // Since session state is on the Socket.IO server, we can only do
  // format validation here. The socket server handles actual session lookup.
  const sanitized = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (sanitized.length !== 6) {
    return NextResponse.json(
      { valid: false, error: 'Invalid session code format' },
      { status: 400 }
    );
  }

  return NextResponse.json({
    valid: true,
    code: sanitized,
    joinUrl: `/board/input?code=${sanitized}`,
  });
}

// POST /api/session — Info endpoint
export async function POST() {
  return NextResponse.json({
    message: 'Sessions are managed via WebSocket. Connect to the socket server to create a session.',
    socketUrl: process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000',
  });
}

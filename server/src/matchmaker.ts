import { type Connection, Server } from 'partyserver';
import type { MatchmakerToClientMessage } from '../../src/net/protocol';

const QUEUE_TIMEOUT_MS = 15000;
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomId(): string {
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return out;
}

interface QueuedPlayer {
  conn: Connection;
  timer: ReturnType<typeof setTimeout>;
}

export class Matchmaker extends Server {
  private waiting: QueuedPlayer | null = null;

  private sendMsg(conn: Connection, msg: MatchmakerToClientMessage): void {
    try {
      conn.send(JSON.stringify(msg));
    } catch {
      // Ignore closed sockets
    }
  }

  override onConnect(conn: Connection): void {
    if (this.waiting && this.waiting.conn.id !== conn.id) {
      const partner = this.waiting;
      clearTimeout(partner.timer);
      this.waiting = null;

      const roomId = generateRoomId();
      this.sendMsg(partner.conn, { type: 'matched', roomId });
      this.sendMsg(conn, { type: 'matched', roomId });
      return;
    }

    const timer = setTimeout(() => {
      if (this.waiting && this.waiting.conn.id === conn.id) {
        this.waiting = null;
        this.sendMsg(conn, { type: 'backfill_bot' });
      }
    }, QUEUE_TIMEOUT_MS);

    this.waiting = { conn, timer };
    this.sendMsg(conn, { type: 'queued' });
  }

  override onClose(conn: Connection): void {
    if (this.waiting && this.waiting.conn.id === conn.id) {
      clearTimeout(this.waiting.timer);
      this.waiting = null;
    }
  }

  override onError(conn: Connection): void {
    this.onClose(conn);
  }
}

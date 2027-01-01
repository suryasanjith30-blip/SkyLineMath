import { Client, IMessage } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import {
  MatchEventPayload,
  MoveFeedbackPayload,
  RoomJoinedResponse,
} from '../types/multiplayer';

export interface RoomSocketCallbacks {
  onConnected?: () => void;
  onDisconnected?: () => void;
  onRoomEvent?: (event: MatchEventPayload) => void;
  onPrivateBoardFeedback?: (feedback: MoveFeedbackPayload) => void;
  onPrivateRematch?: (joined: RoomJoinedResponse) => void;
  onError?: (message: string) => void;
}

function resolveWsUrl(): string {
  const configured = import.meta.env.VITE_WS_URL as string | undefined;
  if (configured && configured.trim().length > 0) {
    return configured.trim();
  }
  const apiBase = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (apiBase && apiBase.trim().length > 0) {
    return `${apiBase.replace(/\/$/, '')}/ws`;
  }
  return '/ws';
}

export class MultiplayerStompClient {
  private client: Client | null = null;
  private roomCode = '';
  private disposed = false;

  connect(roomCode: string, playerToken: string, callbacks: RoomSocketCallbacks): void {
    this.disconnect();
    this.disposed = false;
    this.roomCode = roomCode.toUpperCase();

    const wsUrl = resolveWsUrl();
    const client = new Client({
      webSocketFactory: () => new SockJS(wsUrl) as WebSocket,
      connectHeaders: {
        roomCode: this.roomCode,
        playerToken,
      },
      reconnectDelay: 2500,
      heartbeatIncoming: 5000,
      heartbeatOutgoing: 5000,
      onConnect: () => {
        if (this.disposed || this.client !== client) return;
        client.subscribe(`/topic/room/${this.roomCode}`, (msg: IMessage) => {
          if (this.disposed || this.client !== client) return;
          try {
            callbacks.onRoomEvent?.(JSON.parse(msg.body) as MatchEventPayload);
          } catch {
            // ignore malformed frame
          }
        });
        client.subscribe('/user/queue/board', (msg: IMessage) => {
          if (this.disposed || this.client !== client) return;
          try {
            callbacks.onPrivateBoardFeedback?.(JSON.parse(msg.body) as MoveFeedbackPayload);
          } catch {
            // ignore
          }
        });
        client.subscribe('/user/queue/rematch', (msg: IMessage) => {
          if (this.disposed || this.client !== client) return;
          try {
            callbacks.onPrivateRematch?.(JSON.parse(msg.body) as RoomJoinedResponse);
          } catch {
            // ignore
          }
        });
        client.subscribe('/user/queue/errors', (msg: IMessage) => {
          if (this.disposed || this.client !== client) return;
          try {
            const parsed = JSON.parse(msg.body) as { error?: string };
            if (parsed.error) callbacks.onError?.(parsed.error);
          } catch {
            // ignore
          }
        });
        callbacks.onConnected?.();
      },
      onWebSocketClose: () => {
        if (this.disposed || this.client !== client) return;
        callbacks.onDisconnected?.();
      },
      onStompError: (frame) => {
        if (this.disposed || this.client !== client) return;
        callbacks.onError?.(frame.headers['message'] || 'STOMP connection error');
      },
    });

    this.client = client;
    client.activate();
  }

  disconnect(): void {
    this.disposed = true;
    if (this.client) {
      const target = this.client;
      this.client = null;
      void target.deactivate();
    }
  }

  isConnected(): boolean {
    return !this.disposed && Boolean(this.client?.connected);
  }

  sendReady(ready: boolean): void {
    this.publish(`/app/room/${this.roomCode}/ready`, { ready });
  }

  sendMove(row: number, col: number, value: number): void {
    this.publish(`/app/room/${this.roomCode}/move`, { row, col, value });
  }

  sendSubmit(board: number[][]): void {
    this.publish(`/app/room/${this.roomCode}/submit`, { board });
  }

  sendHint(row?: number, col?: number): void {
    this.publish(`/app/room/${this.roomCode}/hint`, { row: row ?? null, col: col ?? null });
  }

  sendRematch(): void {
    this.publish(`/app/room/${this.roomCode}/rematch`, {});
  }

  private publish(destination: string, body: unknown): void {
    if (this.disposed || !this.client?.connected) return;
    this.client.publish({
      destination,
      body: JSON.stringify(body),
    });
  }
}

# Keen + Towers — Multiplayer Module (Online & Local)

Modular, production-ready implementation of **Online Multiplayer (Spring Boot WebSocket/STOMP + REST + MySQL)**, **Local Multiplayer (Same Device Split-Screen)**, **Timer Configuration**, **Server-Side Puzzle Generation & Validation**, **3D Building Map (Three.js)**, and **Multiplayer Security**.

## Structure

- [database/schema.sql](file:///c:/Users/Surya/Desktop/projects/Keen+towers/database/schema.sql) — Standalone MySQL 8.0 DDL for all 5 multiplayer tables:
  - `multiplayer_rooms`
  - `room_players`
  - `multiplayer_matches`
  - `multiplayer_player_progress`
  - `multiplayer_match_results`
- `backend/` — Spring Boot 3 module (`com.keentowers.multiplayer`):
  - `src/main/resources/db/migration/V1__multiplayer_schema.sql` — Flyway migration matching `database/schema.sql`
  - `puzzle/` — `PuzzleGeneratorService` (`KEEN`, `TOWERS`, `COMBINED`), `PuzzleValidatorService`, `BacktrackingSolver`, `BranchBoundSolver`, `PuzzlePublicConfig` (never exposes `solution`)
  - `security/` — `RoomAuthService`, `StompAuthChannelInterceptor`, `WebSocketSessionEventListener`
  - `service/` — `MatchService` (per-room `ReentrantLock` + `TransactionTemplate` concurrency safety), `MatchLifecycleScheduler` (1s authoritative `TIMER_SYNC`, room TTL expiry, disconnect grace timeout)
  - `controller/` — `MultiplayerRoomController` (`/api/multiplayer/**`) and `MultiplayerWebSocketController` (`/app/room/{roomCode}/**`)
- `frontend/` — React + TypeScript + Vite + Three.js module:
  - `src/solvers/backtracking.ts` — Recursive backtracking solver
  - `src/solvers/branch-bound.ts` — Branch-and-Bound solver (MRV + domain propagation + cage/tower bounds)
  - `src/types/multiplayer.ts` — Shared API & STOMP contracts
  - `src/services/multiplayerApi.ts` — REST client (`VITE_API_BASE_URL` configurable for cross-device internet deployments)
  - `src/services/stompClient.ts` — SockJS/STOMP client (`VITE_WS_URL` configurable)
  - `src/components/TimerConfigModal.tsx` — `"Would you like to enable the timer?"` prompt across Single Player, VS AI, Local Multiplayer, and Online Multiplayer (5, 10, 15, 20, 30 min, Custom, or Without Timer)
  - `src/components/LocalMultiplayerBoard.tsx` — Side-by-side responsive Player 1 & Player 2 independent boards + 3D building maps + synchronized timer
  - `src/components/OnlineMultiplayerFlow.tsx` — Create/Join Room, Copy Code, Waiting Room, Ready Handshake, Live Match Telemetry, Disconnection/Reconnection, Winner Screen, Rematch
  - `src/components/TowerMap3D.tsx` — Interactive Three.js 3D skyscraper visualizer
  - `src/components/MatchHistoryPanel.tsx` — Persisted match history view

## Running Locally

### 1. MySQL
Ensure MySQL 8.0 is running on `localhost:3306` (or override `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DB`, `MYSQL_USER`, `MYSQL_PASSWORD`). Flyway automatically creates the schema on startup, or you can run `database/schema.sql` manually.

### 2. Backend
```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

### 3. Frontend
```powershell
cd frontend
npm install
npm run dev
```

For cross-device internet deployment, set `VITE_API_BASE_URL` and `VITE_WS_URL` (or serve behind an HTTPS/WSS reverse proxy) and configure `CORS_ALLOWED_ORIGIN_PATTERNS` on the Spring Boot backend.

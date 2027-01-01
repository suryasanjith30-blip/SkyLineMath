# Keen + Towers

Logic puzzle game combining **KenKen (Keen)** arithmetic cages and **Towers (Skyscrapers)** visibility clues with an interactive **3D Building Map (Three.js)**, **Backtracking & Branch-and-Bound solver visualizer**, and **Local Multiplayer (same device split-screen)**.

## Modes

- **Single Player**: Play `KEEN`, `TOWERS`, or `COMBINED` puzzles (4×4 to 7×7) with optional timer, live 3D tower map, and step-by-step Backtracking & Branch-and-Bound solver playback.
- **VS AI**: Race against the Branch-and-Bound solver and compare nodes explored, pruned branches, and execution time.
- **Local Multiplayer**: Two independent boards side by side on the same device with a synchronized timer.

## Structure

- `backend/` — Spring Boot 3 REST API (`com.keentowers.multiplayer`):
  - `puzzle/` — `PuzzleGeneratorService`, `PuzzleValidatorService`, `BacktrackingSolver`, `BranchBoundSolver`
  - `controller/` — `SolverController` (`/api/solvers/backtracking`, `/api/solvers/branch-bound`, `/api/solvers/compare`)
- `frontend/` — React + TypeScript + Vite + Three.js:
  - `src/solvers/` — Local fallback Backtracking & Branch-and-Bound solvers
  - `src/components/SingleAndAiMode.tsx` — Single Player and VS AI gameplay
  - `src/components/LocalMultiplayerBoard.tsx` — Side-by-side Player 1 & Player 2 local split-screen
  - `src/components/SolverVisualizerPanel.tsx` — Step-by-step Backtracking / Branch-and-Bound visualizer & comparison
  - `src/components/TowerMap3D.tsx` — Interactive Three.js 3D skyscraper visualizer
  - `src/components/SettingsModal.tsx` — Persistent theme, defaults, peer highlighting, 3D map, sound, and hint settings

## Running Locally

### 1. Backend (Solvers API)
```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev
```

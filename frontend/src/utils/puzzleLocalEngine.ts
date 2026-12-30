import {
  CageDto,
  CageOperation,
  CellCoord,
  Difficulty,
  GameType,
  PuzzlePublicConfig,
  TowerCluesDto,
} from '../types/multiplayer';

export interface LocalGeneratedPuzzle {
  config: PuzzlePublicConfig;
  solution: number[][];
}

export interface LocalValidationResult {
  validCompleted: boolean;
  filledCells: number;
  correctCells: number;
  totalCells: number;
  completionPercentage: number;
  errorCells: CellCoord[];
  errorCount: number;
  feedbackMessage: string;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function countVisible(line: number[]): number {
  let maxSeen = 0;
  let visible = 0;
  for (const h of line) {
    if (h > maxSeen) {
      maxSeen = h;
      visible++;
    }
  }
  return visible;
}

export function countVisibleReversed(line: number[]): number {
  let maxSeen = 0;
  let visible = 0;
  for (let i = line.length - 1; i >= 0; i--) {
    if (line[i] > maxSeen) {
      maxSeen = line[i];
      visible++;
    }
  }
  return visible;
}

export function generateLocalPuzzle(
  gameType: GameType,
  gridSize: number,
  difficulty: Difficulty
): LocalGeneratedPuzzle {
  const n = Math.max(4, Math.min(7, gridSize));
  const indices = Array.from({ length: n }, (_, i) => i);
  const rowPerm = shuffle(indices);
  const colPerm = shuffle(indices);
  const symPerm = shuffle(indices);

  const solution: number[][] = Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => symPerm[(rowPerm[r] + colPerm[c]) % n] + 1)
  );
  const initialGrid: number[][] = Array.from({ length: n }, () => Array(n).fill(0));

  let cages: CageDto[] = [];
  if (gameType === 'KEEN' || gameType === 'COMBINED') {
    cages = buildCages(solution, n, difficulty);
  }

  let towerClues: TowerCluesDto | null = null;
  if (gameType === 'TOWERS' || gameType === 'COMBINED') {
    towerClues = buildTowerClues(solution, n, gameType, difficulty);
  }

  if (gameType === 'TOWERS') {
    const givensCount = difficulty === 'EASY' ? Math.max(2, Math.floor(n / 2)) : difficulty === 'MEDIUM' ? 1 : 0;
    const coords = shuffle(
      Array.from({ length: n * n }, (_, idx) => ({ row: Math.floor(idx / n), col: idx % n }))
    );
    for (let i = 0; i < Math.min(givensCount, coords.length); i++) {
      const { row, col } = coords[i];
      initialGrid[row][col] = solution[row][col];
    }
  } else if (difficulty === 'EASY') {
    for (const cage of cages) {
      if (cage.cells.length === 1) {
        const only = cage.cells[0];
        initialGrid[only.row][only.col] = solution[only.row][only.col];
      }
    }
  }

  return {
    config: {
      gameType,
      gridSize: n,
      difficulty,
      initialGrid,
      cages,
      towerClues,
    },
    solution,
  };
}

function buildCages(solution: number[][], n: number, difficulty: Difficulty): CageDto[] {
  const visited: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));
  const maxCageSize = difficulty === 'EASY' ? 3 : 4;
  const allCells = shuffle(
    Array.from({ length: n * n }, (_, idx) => ({ row: Math.floor(idx / n), col: idx % n }))
  );
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  const cages: CageDto[] = [];
  let id = 1;

  for (const start of allCells) {
    if (visited[start.row][start.col]) continue;
    let targetSize = 1 + Math.floor(Math.random() * maxCageSize);
    if (difficulty !== 'EASY' && targetSize === 1 && Math.random() < 0.65) {
      targetSize = 2;
    }
    const cells: CellCoord[] = [start];
    visited[start.row][start.col] = true;

    while (cells.length < targetSize) {
      const neighbors: CellCoord[] = [];
      for (const cell of cells) {
        for (const [dr, dc] of dirs) {
          const nr = cell.row + dr;
          const nc = cell.col + dc;
          if (nr >= 0 && nr < n && nc >= 0 && nc < n && !visited[nr][nc]) {
            neighbors.push({ row: nr, col: nc });
          }
        }
      }
      if (neighbors.length === 0) break;
      const next = neighbors[Math.floor(Math.random() * neighbors.length)];
      visited[next.row][next.col] = true;
      cells.push(next);
    }

    cells.sort((a, b) => a.row - b.row || a.col - b.col);
    cages.push(createCage(id++, cells, solution));
  }
  return cages;
}

function createCage(id: number, cells: CellCoord[], solution: number[][]): CageDto {
  if (cells.length === 1) {
    return { id, cells, operation: 'NONE', target: solution[cells[0].row][cells[0].col] };
  }
  if (cells.length === 2) {
    const a = solution[cells[0].row][cells[0].col];
    const b = solution[cells[1].row][cells[1].col];
    const max = Math.max(a, b);
    const min = Math.min(a, b);
    const ops: CageOperation[] = ['ADD', 'MUL', 'SUB'];
    if (max % min === 0) ops.push('DIV');
    const op = ops[Math.floor(Math.random() * ops.length)];
    const target =
      op === 'ADD' ? a + b : op === 'SUB' ? max - min : op === 'MUL' ? a * b : Math.floor(max / min);
    return { id, cells, operation: op, target };
  }
  const op: CageOperation = Math.random() < 0.5 ? 'ADD' : 'MUL';
  let target = op === 'ADD' ? 0 : 1;
  for (const c of cells) {
    const v = solution[c.row][c.col];
    target = op === 'ADD' ? target + v : target * v;
  }
  return { id, cells, operation: op, target };
}

function buildTowerClues(
  solution: number[][],
  n: number,
  gameType: GameType,
  difficulty: Difficulty
): TowerCluesDto {
  const top: number[] = [];
  const bottom: number[] = [];
  const left: number[] = [];
  const right: number[] = [];

  for (let i = 0; i < n; i++) {
    left.push(countVisible(solution[i]));
    right.push(countVisibleReversed(solution[i]));
    const col = solution.map((row) => row[i]);
    top.push(countVisible(col));
    bottom.push(countVisibleReversed(col));
  }

  const keepProb =
    difficulty === 'EASY'
      ? gameType === 'COMBINED'
        ? 0.7
        : 0.85
      : difficulty === 'MEDIUM'
      ? gameType === 'COMBINED'
        ? 0.55
        : 0.65
      : gameType === 'COMBINED'
      ? 0.4
      : 0.45;

  const mask = (arr: number[]) => {
    const guaranteed = Math.floor(Math.random() * arr.length);
    return arr.map((v, idx) => (idx === guaranteed || Math.random() <= keepProb ? v : 0));
  };

  return {
    top: mask(top),
    bottom: mask(bottom),
    left: mask(left),
    right: mask(right),
  };
}

export function validateLocalBoard(
  config: PuzzlePublicConfig,
  solution: number[][],
  board: number[][]
): LocalValidationResult {
  const n = config.gridSize;
  const totalCells = n * n;
  const errorMap = new Map<string, CellCoord>();
  const addErr = (r: number, c: number) => errorMap.set(`${r},${c}`, { row: r, col: c });

  let filledCells = 0;
  let correctCells = 0;

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const val = board[r][c];
      if (val > 0) {
        filledCells++;
        if (val === solution[r][c]) {
          correctCells++;
        }
      }
    }
  }

  let hasDup = false;
  for (let i = 0; i < n; i++) {
    const rowSeen = new Map<number, number[]>();
    const colSeen = new Map<number, number[]>();
    for (let j = 0; j < n; j++) {
      const rv = board[i][j];
      if (rv > 0) {
        const list = rowSeen.get(rv) ?? [];
        list.push(j);
        rowSeen.set(rv, list);
      }
      const cv = board[j][i];
      if (cv > 0) {
        const list = colSeen.get(cv) ?? [];
        list.push(j);
        colSeen.set(cv, list);
      }
    }
    rowSeen.forEach((cols) => {
      if (cols.length > 1) {
        hasDup = true;
        cols.forEach((c) => addErr(i, c));
      }
    });
    colSeen.forEach((rows) => {
      if (rows.length > 1) {
        hasDup = true;
        rows.forEach((r) => addErr(r, i));
      }
    });
  }

  let cageErr = false;
  if ((config.gameType === 'KEEN' || config.gameType === 'COMBINED') && config.cages) {
    for (const cage of config.cages) {
      if (cage.cells.every((c) => board[c.row][c.col] > 0) && !isCageSatisfied(board, cage)) {
        cageErr = true;
        cage.cells.forEach((c) => addErr(c.row, c.col));
      }
    }
  }

  let towerErr = false;
  if ((config.gameType === 'TOWERS' || config.gameType === 'COMBINED') && config.towerClues) {
    const clues = config.towerClues;
    for (let r = 0; r < n; r++) {
      const row = board[r];
      if (isCompleteDistinct(row, n)) {
        if (
          (clues.left[r] > 0 && countVisible(row) !== clues.left[r]) ||
          (clues.right[r] > 0 && countVisibleReversed(row) !== clues.right[r])
        ) {
          towerErr = true;
          for (let c = 0; c < n; c++) addErr(r, c);
        }
      }
    }
    for (let c = 0; c < n; c++) {
      const col = board.map((r) => r[c]);
      if (isCompleteDistinct(col, n)) {
        if (
          (clues.top[c] > 0 && countVisible(col) !== clues.top[c]) ||
          (clues.bottom[c] > 0 && countVisibleReversed(col) !== clues.bottom[c])
        ) {
          towerErr = true;
          for (let r = 0; r < n; r++) addErr(r, c);
        }
      }
    }
  }

  const errorCells = Array.from(errorMap.values());
  const validCompleted = filledCells === totalCells && !hasDup && !cageErr && !towerErr && errorCells.length === 0;
  if (validCompleted) correctCells = totalCells;

  return {
    validCompleted,
    filledCells,
    correctCells,
    totalCells,
    completionPercentage: Number(((correctCells * 100) / totalCells).toFixed(2)),
    errorCells,
    errorCount: errorCells.length,
    feedbackMessage: validCompleted
      ? 'Puzzle solved and verified!'
      : errorCells.length > 0
      ? `${errorCells.length} cell(s) have rule conflicts.`
      : `${filledCells} of ${totalCells} cells filled.`,
  };
}

function isCompleteDistinct(line: number[], n: number): boolean {
  const seen = new Set<number>();
  for (const v of line) {
    if (v < 1 || v > n || seen.has(v)) return false;
    seen.add(v);
  }
  return true;
}

function isCageSatisfied(board: number[][], cage: CageDto): boolean {
  const vals = cage.cells.map((c) => board[c.row][c.col]);
  if (cage.operation === 'NONE' || vals.length === 1) return vals[0] === cage.target;
  if (cage.operation === 'ADD') return vals.reduce((a, b) => a + b, 0) === cage.target;
  if (cage.operation === 'MUL') return vals.reduce((a, b) => a * b, 1) === cage.target;
  if (cage.operation === 'SUB' && vals.length === 2) return Math.abs(vals[0] - vals[1]) === cage.target;
  if (cage.operation === 'DIV' && vals.length === 2) {
    const max = Math.max(vals[0], vals[1]);
    const min = Math.min(vals[0], vals[1]);
    return min !== 0 && max % min === 0 && max / min === cage.target;
  }
  return false;
}

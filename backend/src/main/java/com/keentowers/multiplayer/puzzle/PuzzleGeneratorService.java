package com.keentowers.multiplayer.puzzle;

import com.keentowers.multiplayer.domain.enums.CageOperation;
import com.keentowers.multiplayer.domain.enums.Difficulty;
import com.keentowers.multiplayer.domain.enums.GameType;
import org.springframework.stereotype.Service;

import java.security.SecureRandom;
import java.util.*;

@Service
public class PuzzleGeneratorService {

    private static final SecureRandom SEED_SOURCE = new SecureRandom();

    public GeneratedPuzzle generate(GameType gameType, int gridSize, Difficulty difficulty) {
        long seed = SEED_SOURCE.nextLong();
        return generateWithSeed(gameType, gridSize, difficulty, seed);
    }

    public GeneratedPuzzle generateWithSeed(GameType gameType, int gridSize, Difficulty difficulty, long seed) {
        if (gridSize < 4 || gridSize > 7) {
            throw new IllegalArgumentException("Grid size must be between 4 and 7");
        }
        Random random = new Random(seed);
        int[][] solution = generateLatinSquare(gridSize, random);
        int[][] initialGrid = new int[gridSize][gridSize];

        List<CageDto> cages = Collections.emptyList();
        if (gameType == GameType.KEEN || gameType == GameType.COMBINED) {
            cages = generateCages(solution, gridSize, difficulty, random);
        }

        TowerCluesDto towerClues = null;
        if (gameType == GameType.TOWERS || gameType == GameType.COMBINED) {
            towerClues = generateTowerClues(solution, gridSize, gameType, difficulty, random);
        }

        seedInitialGivens(solution, initialGrid, cages, gameType, difficulty, gridSize, random);

        PuzzlePublicConfig publicConfig = new PuzzlePublicConfig(
                gameType,
                gridSize,
                difficulty,
                initialGrid,
                cages,
                towerClues
        );
        return new GeneratedPuzzle(seed, publicConfig, solution);
    }

    private int[][] generateLatinSquare(int n, Random random) {
        int[] rowPerm = shuffledIndices(n, random);
        int[] colPerm = shuffledIndices(n, random);
        int[] symPerm = shuffledIndices(n, random);

        int[][] grid = new int[n][n];
        for (int r = 0; r < n; r++) {
            for (int c = 0; c < n; c++) {
                int baseVal = (rowPerm[r] + colPerm[c]) % n;
                grid[r][c] = symPerm[baseVal] + 1;
            }
        }
        return grid;
    }

    private int[] shuffledIndices(int n, Random random) {
        List<Integer> list = new ArrayList<>(n);
        for (int i = 0; i < n; i++) {
            list.add(i);
        }
        Collections.shuffle(list, random);
        return list.stream().mapToInt(Integer::intValue).toArray();
    }

    private List<CageDto> generateCages(int[][] solution, int n, Difficulty difficulty, Random random) {
        boolean[][] visited = new boolean[n][n];
        List<CageDto> cages = new ArrayList<>();
        int maxCageSize = switch (difficulty) {
            case EASY -> 3;
            case MEDIUM, HARD -> 4;
        };

        List<CellCoord> allCells = new ArrayList<>(n * n);
        for (int r = 0; r < n; r++) {
            for (int c = 0; c < n; c++) {
                allCells.add(new CellCoord(r, c));
            }
        }
        Collections.shuffle(allCells, random);

        int cageId = 1;
        int[][] dirs = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};

        for (CellCoord start : allCells) {
            if (visited[start.row()][start.col()]) {
                continue;
            }
            int targetSize = 1 + random.nextInt(maxCageSize);
            if (difficulty != Difficulty.EASY && targetSize == 1 && random.nextDouble() < 0.65) {
                targetSize = 2;
            }

            List<CellCoord> cells = new ArrayList<>();
            cells.add(start);
            visited[start.row()][start.col()] = true;

            while (cells.size() < targetSize) {
                List<CellCoord> neighbors = new ArrayList<>();
                for (CellCoord cell : cells) {
                    for (int[] d : dirs) {
                        int nr = cell.row() + d[0];
                        int nc = cell.col() + d[1];
                        if (nr >= 0 && nr < n && nc >= 0 && nc < n && !visited[nr][nc]) {
                            neighbors.add(new CellCoord(nr, nc));
                        }
                    }
                }
                if (neighbors.isEmpty()) {
                    break;
                }
                CellCoord next = neighbors.get(random.nextInt(neighbors.size()));
                visited[next.row()][next.col()] = true;
                cells.add(next);
            }

            cells.sort(Comparator.comparingInt(CellCoord::row).thenComparingInt(CellCoord::col));
            CageDto cage = buildCageDto(cageId++, cells, solution, random);
            cages.add(cage);
        }

        cages.sort(Comparator.comparingInt(CageDto::id));
        return cages;
    }

    private CageDto buildCageDto(int id, List<CellCoord> cells, int[][] solution, Random random) {
        if (cells.size() == 1) {
            CellCoord only = cells.get(0);
            return new CageDto(id, cells, CageOperation.NONE, solution[only.row()][only.col()]);
        }
        if (cells.size() == 2) {
            int a = solution[cells.get(0).row()][cells.get(0).col()];
            int b = solution[cells.get(1).row()][cells.get(1).col()];
            int max = Math.max(a, b);
            int min = Math.min(a, b);
            List<CageOperation> candidates = new ArrayList<>();
            candidates.add(CageOperation.ADD);
            candidates.add(CageOperation.MUL);
            candidates.add(CageOperation.SUB);
            if (max % min == 0) {
                candidates.add(CageOperation.DIV);
            }
            CageOperation op = candidates.get(random.nextInt(candidates.size()));
            int target = switch (op) {
                case ADD -> a + b;
                case SUB -> max - min;
                case MUL -> a * b;
                case DIV -> max / min;
                case NONE -> a;
            };
            return new CageDto(id, cells, op, target);
        }

        CageOperation op = random.nextBoolean() ? CageOperation.ADD : CageOperation.MUL;
        int target = (op == CageOperation.ADD) ? 0 : 1;
        for (CellCoord cell : cells) {
            int val = solution[cell.row()][cell.col()];
            target = (op == CageOperation.ADD) ? (target + val) : (target * val);
        }
        return new CageDto(id, cells, op, target);
    }

    private TowerCluesDto generateTowerClues(
            int[][] solution,
            int n,
            GameType gameType,
            Difficulty difficulty,
            Random random
    ) {
        int[] top = new int[n];
        int[] bottom = new int[n];
        int[] left = new int[n];
        int[] right = new int[n];

        for (int i = 0; i < n; i++) {
            int[] row = solution[i];
            left[i] = countVisible(row);
            right[i] = countVisibleReversed(row);

            int[] col = new int[n];
            for (int r = 0; r < n; r++) {
                col[r] = solution[r][i];
            }
            top[i] = countVisible(col);
            bottom[i] = countVisibleReversed(col);
        }

        double keepProbability = switch (difficulty) {
            case EASY -> gameType == GameType.COMBINED ? 0.70 : 0.85;
            case MEDIUM -> gameType == GameType.COMBINED ? 0.55 : 0.65;
            case HARD -> gameType == GameType.COMBINED ? 0.40 : 0.45;
        };

        maskClues(top, keepProbability, random);
        maskClues(bottom, keepProbability, random);
        maskClues(left, keepProbability, random);
        maskClues(right, keepProbability, random);

        return new TowerCluesDto(top, bottom, left, right);
    }

    private void maskClues(int[] clues, double keepProbability, Random random) {
        if (clues.length == 0) {
            return;
        }
        int guaranteedIdx = random.nextInt(clues.length);
        for (int i = 0; i < clues.length; i++) {
            if (i != guaranteedIdx && random.nextDouble() > keepProbability) {
                clues[i] = 0;
            }
        }
    }

    private void seedInitialGivens(
            int[][] solution,
            int[][] initialGrid,
            List<CageDto> cages,
            GameType gameType,
            Difficulty difficulty,
            int n,
            Random random
    ) {
        if (gameType == GameType.TOWERS) {
            int givens = switch (difficulty) {
                case EASY -> Math.max(2, n / 2);
                case MEDIUM -> 1;
                case HARD -> 0;
            };
            placeRandomGivens(solution, initialGrid, n, givens, random);
        } else if (difficulty == Difficulty.EASY) {
            for (CageDto cage : cages) {
                if (cage.cells().size() == 1) {
                    CellCoord c = cage.cells().get(0);
                    initialGrid[c.row()][c.col()] = solution[c.row()][c.col()];
                }
            }
        }
    }

    private void placeRandomGivens(int[][] solution, int[][] initialGrid, int n, int count, Random random) {
        List<CellCoord> coords = new ArrayList<>(n * n);
        for (int r = 0; r < n; r++) {
            for (int c = 0; c < n; c++) {
                coords.add(new CellCoord(r, c));
            }
        }
        Collections.shuffle(coords, random);
        for (int i = 0; i < Math.min(count, coords.size()); i++) {
            CellCoord c = coords.get(i);
            initialGrid[c.row()][c.col()] = solution[c.row()][c.col()];
        }
    }

    public static int countVisible(int[] line) {
        int maxSeen = 0;
        int visible = 0;
        for (int h : line) {
            if (h > maxSeen) {
                maxSeen = h;
                visible++;
            }
        }
        return visible;
    }

    public static int countVisibleReversed(int[] line) {
        int maxSeen = 0;
        int visible = 0;
        for (int i = line.length - 1; i >= 0; i--) {
            if (line[i] > maxSeen) {
                maxSeen = line[i];
                visible++;
            }
        }
        return visible;
    }
}

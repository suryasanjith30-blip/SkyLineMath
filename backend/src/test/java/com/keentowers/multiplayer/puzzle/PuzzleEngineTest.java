package com.keentowers.multiplayer.puzzle;

import com.keentowers.multiplayer.domain.enums.Difficulty;
import com.keentowers.multiplayer.domain.enums.GameType;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class PuzzleEngineTest {

    private final PuzzleGeneratorService generator = new PuzzleGeneratorService();
    private final PuzzleValidatorService validator = new PuzzleValidatorService();
    private final BacktrackingSolver backtrackingSolver = new BacktrackingSolver();
    private final BranchBoundSolver branchBoundSolver = new BranchBoundSolver();

    @Test
    void generatedPuzzlesAreValidForAllModesAndSizes() {
        for (GameType type : GameType.values()) {
            for (int size = 4; size <= 7; size++) {
                GeneratedPuzzle puzzle = generator.generate(type, size, Difficulty.MEDIUM);
                BoardValidationResult result = validator.validate(
                        puzzle.publicConfig(), puzzle.solution(), puzzle.solution());
                assertThat(result.validCompleted()).isTrue();
                assertThat(result.correctCells()).isEqualTo(size * size);
                assertThat(result.errorCells()).isEmpty();
            }
        }
    }

    @Test
    void incompleteOrConflictingBoardNeverValidatesAsCompleted() {
        GeneratedPuzzle puzzle = generator.generate(GameType.COMBINED, 4, Difficulty.EASY);
        int[][] broken = new int[4][4];
        for (int r = 0; r < 4; r++) {
            broken[r] = puzzle.solution()[r].clone();
        }
        // Introduce duplicate in row 0
        broken[0][0] = broken[0][1];

        BoardValidationResult result = validator.validate(puzzle.publicConfig(), puzzle.solution(), broken);
        assertThat(result.validCompleted()).isFalse();
        assertThat(result.errorCount()).isGreaterThan(0);
    }

    @Test
    void backtrackingAndBranchBoundSolveAllGameTypes() {
        for (GameType type : GameType.values()) {
            GeneratedPuzzle puzzle = generator.generateWithSeed(type, 4, Difficulty.MEDIUM, 123456L + type.ordinal());

            BacktrackingSolver.SolveOutcome bt = backtrackingSolver.solve(puzzle.publicConfig());
            assertThat(bt.solved()).isTrue();
            assertThat(validator.validate(puzzle.publicConfig(), puzzle.solution(), bt.board()).validCompleted()).isTrue();

            BranchBoundSolver.BranchBoundOutcome bnb = branchBoundSolver.solve(puzzle.publicConfig());
            assertThat(bnb.solved()).isTrue();
            assertThat(validator.validate(puzzle.publicConfig(), puzzle.solution(), bnb.board()).validCompleted()).isTrue();
        }
    }

    @Test
    void branchBoundSolves5x5CombinedWithPruning() {
        GeneratedPuzzle puzzle = generator.generateWithSeed(GameType.COMBINED, 5, Difficulty.MEDIUM, 987654L);
        BranchBoundSolver.BranchBoundOutcome bnb = branchBoundSolver.solve(puzzle.publicConfig());
        assertThat(bnb.solved()).isTrue();
        assertThat(validator.validate(puzzle.publicConfig(), puzzle.solution(), bnb.board()).validCompleted()).isTrue();
    }

    @Test
    void solversRecordAuthenticStepTraces() {
        GeneratedPuzzle puzzle = generator.generateWithSeed(GameType.COMBINED, 4, Difficulty.HARD, 424242L);

        BacktrackingSolver.SolveTraceOutcome btTrace = backtrackingSolver.solveWithTrace(puzzle.publicConfig(), 1500);
        assertThat(btTrace.solved()).isTrue();
        assertThat(btTrace.steps()).isNotEmpty();
        assertThat(btTrace.steps().get(btTrace.steps().size() - 1).action())
                .isEqualTo(BacktrackingSolver.TraceAction.SOLUTION_FOUND);

        BranchBoundSolver.BranchBoundTraceOutcome bnbTrace = branchBoundSolver.solveWithTrace(puzzle.publicConfig(), 1500);
        assertThat(bnbTrace.solved()).isTrue();
        assertThat(bnbTrace.traceSteps()).isNotEmpty();
        assertThat(bnbTrace.traceSteps().get(bnbTrace.traceSteps().size() - 1).action())
                .isEqualTo(BranchBoundSolver.TraceAction.SOLUTION_FOUND);
    }
}

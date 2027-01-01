package com.keentowers.multiplayer.dto;

import com.keentowers.multiplayer.puzzle.BacktrackingSolver;
import com.keentowers.multiplayer.puzzle.BranchBoundSolver;
import com.keentowers.multiplayer.puzzle.PuzzlePublicConfig;
import jakarta.validation.constraints.NotNull;

public final class SolverDtos {

    private SolverDtos() {
    }

    public record SolvePuzzleRequest(
            @NotNull(message = "Puzzle configuration is required")
            PuzzlePublicConfig puzzle,
            Integer maxTraceSteps
    ) {
    }

    public record SolverComparisonResponse(
            BacktrackingSolver.SolveTraceOutcome backtracking,
            BranchBoundSolver.BranchBoundTraceOutcome branchBound
    ) {
    }
}

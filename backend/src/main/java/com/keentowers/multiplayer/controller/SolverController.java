package com.keentowers.multiplayer.controller;

import com.keentowers.multiplayer.dto.SolverDtos.SolvePuzzleRequest;
import com.keentowers.multiplayer.dto.SolverDtos.SolverComparisonResponse;
import com.keentowers.multiplayer.puzzle.BacktrackingSolver;
import com.keentowers.multiplayer.puzzle.BacktrackingSolver.SolveTraceOutcome;
import com.keentowers.multiplayer.puzzle.BranchBoundSolver;
import com.keentowers.multiplayer.puzzle.BranchBoundSolver.BranchBoundTraceOutcome;
import com.keentowers.multiplayer.puzzle.PuzzlePublicConfig;
import com.keentowers.multiplayer.puzzle.SolverSourceService;
import com.keentowers.multiplayer.puzzle.SolverSourceService.SolverSourceResponse;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/solvers")
public class SolverController {

    private final BacktrackingSolver backtrackingSolver;
    private final BranchBoundSolver branchBoundSolver;
    private final SolverSourceService solverSourceService;

    public SolverController(
            BacktrackingSolver backtrackingSolver,
            BranchBoundSolver branchBoundSolver,
            SolverSourceService solverSourceService
    ) {
        this.backtrackingSolver = backtrackingSolver;
        this.branchBoundSolver = branchBoundSolver;
        this.solverSourceService = solverSourceService;
    }

    @GetMapping("/source/{algorithm}")
    public ResponseEntity<SolverSourceResponse> getSolverSource(@PathVariable String algorithm) {
        return ResponseEntity.ok(solverSourceService.getSource(algorithm));
    }

    @PostMapping("/backtracking")
    public ResponseEntity<SolveTraceOutcome> solveBacktracking(@Valid @RequestBody SolvePuzzleRequest request) {
        validatePuzzle(request.puzzle());
        int cap = request.maxTraceSteps() != null ? request.maxTraceSteps() : BacktrackingSolver.DEFAULT_MAX_TRACE_STEPS;
        return ResponseEntity.ok(backtrackingSolver.solveWithTrace(request.puzzle(), cap));
    }

    @PostMapping("/branch-bound")
    public ResponseEntity<BranchBoundTraceOutcome> solveBranchBound(@Valid @RequestBody SolvePuzzleRequest request) {
        validatePuzzle(request.puzzle());
        int cap = request.maxTraceSteps() != null ? request.maxTraceSteps() : BranchBoundSolver.DEFAULT_MAX_TRACE_STEPS;
        return ResponseEntity.ok(branchBoundSolver.solveWithTrace(request.puzzle(), cap));
    }

    @PostMapping("/compare")
    public ResponseEntity<SolverComparisonResponse> compareSolvers(@Valid @RequestBody SolvePuzzleRequest request) {
        validatePuzzle(request.puzzle());
        int btCap = request.maxTraceSteps() != null ? request.maxTraceSteps() : BacktrackingSolver.DEFAULT_MAX_TRACE_STEPS;
        int bnbCap = request.maxTraceSteps() != null ? request.maxTraceSteps() : BranchBoundSolver.DEFAULT_MAX_TRACE_STEPS;
        SolveTraceOutcome bt = backtrackingSolver.solveWithTrace(request.puzzle(), btCap);
        BranchBoundTraceOutcome bnb = branchBoundSolver.solveWithTrace(request.puzzle(), bnbCap);
        return ResponseEntity.ok(new SolverComparisonResponse(bt, bnb));
    }

    private void validatePuzzle(PuzzlePublicConfig puzzle) {
        if (puzzle.gridSize() < 4 || puzzle.gridSize() > 7) {
            throw new IllegalArgumentException("Grid size must be between 4 and 7.");
        }
        if (puzzle.initialGrid() == null || puzzle.initialGrid().length != puzzle.gridSize()) {
            throw new IllegalArgumentException("Initial grid dimensions must match gridSize.");
        }
    }
}

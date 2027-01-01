package com.keentowers.multiplayer.puzzle;

import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

@Service
public class SolverSourceService {

    public record SourceLine(int lineNumber, String text) {
    }

    public record SolverMethodSection(
            String methodName,
            int startLine,
            int endLine,
            List<SourceLine> lines
    ) {
    }

    public record SolverSourceResponse(
            String algorithm,
            String className,
            List<SolverMethodSection> sections
    ) {
    }

    private static final List<String> BACKTRACKING_METHODS = List.of(
            "solveWithTrace(",
            "backtrack(",
            "checkLocalConsistencyReason(",
            "checkCagePartialOrFull(",
            "place(",
            "remove("
    );

    private static final List<String> BRANCH_BOUND_METHODS = List.of(
            "solveInternal(",
            "propagateAndSearch(",
            "propagateBounds(",
            "applyCageBounds(",
            "checkTowerBounds(",
            "checkLineTowerBounds(",
            "checkDirectedPrefixBound("
    );

    public SolverSourceResponse getSource(String algorithm) {
        String normalized = algorithm == null ? "" : algorithm.trim().toUpperCase();
        if ("BACKTRACKING".equals(normalized)) {
            return readClassMethods(
                    "BACKTRACKING",
                    "BacktrackingSolver.java",
                    List.of(
                            Path.of("src/main/java/com/keentowers/multiplayer/puzzle/BacktrackingSolver.java"),
                            Path.of("backend/src/main/java/com/keentowers/multiplayer/puzzle/BacktrackingSolver.java")
                    ),
                    BACKTRACKING_METHODS
            );
        }
        if ("BRANCH_BOUND".equals(normalized)) {
            return readClassMethods(
                    "BRANCH_BOUND",
                    "BranchBoundSolver.java",
                    List.of(
                            Path.of("src/main/java/com/keentowers/multiplayer/puzzle/BranchBoundSolver.java"),
                            Path.of("backend/src/main/java/com/keentowers/multiplayer/puzzle/BranchBoundSolver.java")
                    ),
                    BRANCH_BOUND_METHODS
            );
        }
        throw new IllegalArgumentException("Unknown solver algorithm: " + algorithm);
    }

    private SolverSourceResponse readClassMethods(
            String algorithm,
            String className,
            List<Path> candidatePaths,
            List<String> methodSignatures
    ) {
        Path found = null;
        for (Path p : candidatePaths) {
            if (Files.isRegularFile(p)) {
                found = p;
                break;
            }
        }
        if (found == null) {
            return new SolverSourceResponse(algorithm, className, List.of());
        }

        try {
            List<String> allLines = Files.readAllLines(found);
            List<SolverMethodSection> sections = new ArrayList<>();
            for (String sig : methodSignatures) {
                SolverMethodSection sec = extractMethodSection(allLines, sig);
                if (sec != null) {
                    sections.add(sec);
                }
            }
            return new SolverSourceResponse(algorithm, className, sections);
        } catch (IOException ex) {
            return new SolverSourceResponse(algorithm, className, List.of());
        }
    }

    private SolverMethodSection extractMethodSection(List<String> allLines, String signatureFragment) {
        String methodName = signatureFragment.replace("(", "");
        for (int i = 0; i < allLines.size(); i++) {
            String trimmed = allLines.get(i).trim();
            if (!trimmed.contains(signatureFragment) || trimmed.startsWith("//") || trimmed.endsWith(";")) {
                continue;
            }
            // Skip call sites inside other methods; match method declarations
            boolean looksLikeDecl = trimmed.startsWith("public ")
                    || trimmed.startsWith("private ")
                    || trimmed.startsWith("static ")
                    || trimmed.startsWith("void ")
                    || trimmed.startsWith("boolean ")
                    || trimmed.startsWith("int ");
            if (!looksLikeDecl) {
                continue;
            }

            int startIdx = i;
            int braceDepth = 0;
            boolean opened = false;
            int endIdx = i;

            for (int j = i; j < allLines.size(); j++) {
                String line = allLines.get(j);
                for (int k = 0; k < line.length(); k++) {
                    char ch = line.charAt(k);
                    if (ch == '{') {
                        braceDepth++;
                        opened = true;
                    } else if (ch == '}') {
                        braceDepth--;
                    }
                }
                endIdx = j;
                if (opened && braceDepth <= 0) {
                    break;
                }
            }

            List<SourceLine> lines = new ArrayList<>(endIdx - startIdx + 1);
            for (int j = startIdx; j <= endIdx; j++) {
                lines.add(new SourceLine(j + 1, allLines.get(j)));
            }
            return new SolverMethodSection(methodName, startIdx + 1, endIdx + 1, lines);
        }
        return null;
    }
}

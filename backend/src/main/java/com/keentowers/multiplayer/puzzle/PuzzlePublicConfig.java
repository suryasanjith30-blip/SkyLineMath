package com.keentowers.multiplayer.puzzle;

import com.keentowers.multiplayer.domain.enums.Difficulty;
import com.keentowers.multiplayer.domain.enums.GameType;

import java.util.Arrays;
import java.util.List;
import java.util.Objects;

/**
 * Public immutable puzzle configuration distributed identically to both players.
 * Never includes the solution matrix.
 */
public record PuzzlePublicConfig(
        GameType gameType,
        int gridSize,
        Difficulty difficulty,
        int[][] initialGrid,
        List<CageDto> cages,
        TowerCluesDto towerClues
) {
    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof PuzzlePublicConfig other)) return false;
        return gridSize == other.gridSize
                && gameType == other.gameType
                && difficulty == other.difficulty
                && Arrays.deepEquals(initialGrid, other.initialGrid)
                && Objects.equals(cages, other.cages)
                && Objects.equals(towerClues, other.towerClues);
    }

    @Override
    public int hashCode() {
        int result = Objects.hash(gameType, gridSize, difficulty, cages, towerClues);
        result = 31 * result + Arrays.deepHashCode(initialGrid);
        return result;
    }
}

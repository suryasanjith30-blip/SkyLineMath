package com.keentowers.multiplayer.puzzle;

import com.keentowers.multiplayer.domain.enums.CageOperation;
import java.util.List;

public record CageDto(
        int id,
        List<CellCoord> cells,
        CageOperation operation,
        int target
) {
}

package com.keentowers.multiplayer.puzzle;

import java.util.Arrays;

public record TowerCluesDto(
        int[] top,
        int[] bottom,
        int[] left,
        int[] right
) {
    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof TowerCluesDto other)) return false;
        return Arrays.equals(top, other.top)
                && Arrays.equals(bottom, other.bottom)
                && Arrays.equals(left, other.left)
                && Arrays.equals(right, other.right);
    }

    @Override
    public int hashCode() {
        int result = Arrays.hashCode(top);
        result = 31 * result + Arrays.hashCode(bottom);
        result = 31 * result + Arrays.hashCode(left);
        result = 31 * result + Arrays.hashCode(right);
        return result;
    }
}

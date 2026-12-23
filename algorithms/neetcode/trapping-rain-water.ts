// Time: O(n), Space: O(n)
class TrappingRainWaterBasinsSolution {
  trap(height: number[]): number {
    const highestIndex = height.reduce(
      (highest, columnHeight, index) =>
        height[highest] > columnHeight ? highest : index,
      0,
    );

    const leftSide = height.slice(0, highestIndex + 1);
    const rightSide = height.slice(highestIndex).reverse();

    return this.waterUpToHighest(leftSide) + this.waterUpToHighest(rightSide);
  }

  private waterUpToHighest(height: number[]): number {
    let water = 0;
    let start = 0;
    let innerColumns = 0;

    height.forEach((columnHeight, index) => {
      if (columnHeight < height[start]) {
        innerColumns += columnHeight;
        return;
      }
      if (index > start) {
        water += height[start] * (index - start - 1) - innerColumns;
      }
      innerColumns = 0;
      start = index;
    });

    return water;
  }
}

// Time: O(n), Space: O(1)
class TrappingRainWaterSolution {
  trap(height: number[]): number {
    let left = 0;
    let right = height.length - 1;
    let maxLeft = height[left];
    let maxRight = height[right];
    let total = 0;

    while (left < right) {
      if (height[left] > height[right]) {
        right--;
        maxRight = Math.max(maxRight, height[right]);
        total += maxRight - height[right];
      } else {
        left++;
        maxLeft = Math.max(maxLeft, height[left]);
        total += maxLeft - height[left];
      }
    }

    return total;
  }
}

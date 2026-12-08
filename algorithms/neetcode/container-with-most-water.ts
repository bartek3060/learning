// Time: O(n), Space: O(1)
class ContainerWithMostWaterSolution {
  maxArea(heights: number[]): number {
    let maxArea = 0;
    let startIndex = 0;
    let endIndex = heights.length - 1;

    while (startIndex < endIndex) {
      const containerHeight = Math.min(heights[startIndex], heights[endIndex]);
      const containerWidth = endIndex - startIndex;
      maxArea = Math.max(maxArea, containerHeight * containerWidth);

      if (heights[startIndex] >= heights[endIndex]) {
        endIndex--;
      } else {
        startIndex++;
      }
    }

    return maxArea;
  }
}

// Time: O(n), Space: O(1)
class TwoSumIISolution {
  twoSum(numbers: number[], target: number): number[] {
    let start = 0;
    let end = numbers.length - 1;

    while (start < end) {
      const sum = numbers[start] + numbers[end];
      if (sum === target) {
        return [start + 1, end + 1];
      }
      if (sum > target) {
        end--;
      } else {
        start++;
      }
    }

    return [];
  }
}

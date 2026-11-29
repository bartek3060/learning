// Time: O(n), Space: O(n)
class ProductExceptSelfSolution {
  productExceptSelf(nums: number[]): number[] {
    const itemsBefore = nums
      .map((_, index) => nums[index - 1])
      .reduce<number[]>(
        (acc, curr, index) => {
          if (index === 0) {
            return acc;
          }
          acc[index] = acc[index - 1] * curr;
          return acc;
        },
        [1],
      );

    const itemsAfter = nums
      .map((_, index) => nums[index + 1])
      .reverse()
      .reduce<number[]>(
        (acc, num, index) => {
          if (index === 0) {
            return acc;
          }
          acc[index] = acc[index - 1] * num;
          return acc;
        },
        [1],
      );

    return nums.map(
      (_, index) => itemsBefore[index] * itemsAfter[nums.length - 1 - index],
    );
  }
}

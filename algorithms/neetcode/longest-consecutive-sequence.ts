// Time: O(n), Space: O(n)
class LongestConsecutiveSequenceSolution {
  longestConsecutive(nums: number[]): number {
    const uniqueNums = new Set(nums);
    let longest = 0;

    uniqueNums.forEach((num) => {
      if (uniqueNums.has(num - 1)) {
        return;
      }

      let length = 1;
      while (uniqueNums.has(num + length)) {
        length++;
      }

      longest = Math.max(longest, length);
    });

    return longest;
  }
}

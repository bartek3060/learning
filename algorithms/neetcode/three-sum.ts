// Time: O(n^2), Space: O(n)
class ThreeSumSolution {
  threeSum(nums: number[]): number[][] {
    const triplets: number[][] = [];
    const sortedNums = [...nums].sort((a, b) => a - b);

    sortedNums.forEach((num, index) => {
      if (num > 0 || num === sortedNums[index - 1]) {
        return;
      }

      let first = index + 1;
      let last = sortedNums.length - 1;

      while (first < last) {
        const sum = num + sortedNums[first] + sortedNums[last];

        if (sum === 0) {
          const hitFirst = sortedNums[first];
          triplets.push([num, hitFirst, sortedNums[last]]);
          while (first < last && sortedNums[first] === hitFirst) {
            first++;
          }
        } else if (sum > 0) {
          last--;
        } else {
          first++;
        }
      }
    });

    return triplets;
  }
}

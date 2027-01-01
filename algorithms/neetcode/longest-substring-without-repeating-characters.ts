// Time: O(n), Space: O(k)
class LongestSubstringWithoutRepeatingCharactersSolution {
  lengthOfLongestSubstring(s: string): number {
    const lastSeenAt = new Map<string, number>();
    let start = 0;
    let longest = 0;

    [...s].forEach((letter, index) => {
      const previousIndex = lastSeenAt.get(letter) ?? -1;
      start = Math.max(start, previousIndex + 1);
      lastSeenAt.set(letter, index);
      longest = Math.max(longest, index - start + 1);
    });

    return longest;
  }
}

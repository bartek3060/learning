// Time: O(n), Space: O(n)
class ValidPalindromeSolution {
  isPalindrome(s: string): boolean {
    const forward = s
      .toLowerCase()
      .split("")
      .filter((char) => /[a-z0-9]/.test(char));
    const backward = [...forward].reverse();

    return forward.join("") === backward.join("");
  }
}

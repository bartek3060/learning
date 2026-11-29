// Time: O(n²), Space: O(n²), n = 9
class ValidSudokuSolution {
  isValidSudoku(board: string[][]): boolean {
    if (!board.every(this.isLineValid)) {
      return false;
    }

    const columns = Array.from({ length: board.length }, (): string[] => []);
    const squares = Array.from({ length: board.length }, (): string[] => []);

    for (let i = 0; i < board.length; i++) {
      for (let j = 0; j < board[i].length; j++) {
        const squareIndex = Math.floor(i / 3) * 3 + Math.floor(j / 3);
        columns[j].push(board[i][j]);
        squares[squareIndex].push(board[i][j]);
      }
    }

    return columns.every(this.isLineValid) && squares.every(this.isLineValid);
  }

  private isLineValid = (line: string[]): boolean => {
    const numbersInTheLine = line.filter((cell) => cell !== ".");
    return new Set(numbersInTheLine).size === numbersInTheLine.length;
  };
}

// Time: O(n), Space: O(1)
class BestTimeToBuyAndSellStockSolution {
  maxProfit(prices: number[]): number {
    let minPrice = Infinity;
    let profit = 0;

    prices.forEach((price) => {
      minPrice = Math.min(minPrice, price);
      profit = Math.max(profit, price - minPrice);
    });

    return profit;
  }
}

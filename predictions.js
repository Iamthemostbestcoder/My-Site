 
const PredictionEngine = (() => {

  function movingAverage(prices, period) {
    if (prices.length < period) return null;

    const values = prices.slice(-period);

    return values.reduce((sum, price) => sum + price, 0) / period;
  }

  function calculateRSI(prices, period = 14) {
    if (prices.length <= period) return 50;

    let gains = 0;
    let losses = 0;

    for (let i = prices.length - period; i < prices.length; i++) {
      const difference = prices[i] - prices[i - 1];

      if (difference > 0) {
        gains += difference;
      } else {
        losses += Math.abs(difference);
      }
    }

    const averageGain = gains / period;
    const averageLoss = losses / period;

    if (averageLoss === 0) return averageGain === 0 ? 50 : 100;

    const relativeStrength = averageGain / averageLoss;

    return 100 - (100 / (1 + relativeStrength));
  }

  function calculateMomentum(prices, period = 5) {
    if (prices.length <= period) return 0;

    const current = prices[prices.length - 1];
    const previous = prices[prices.length - 1 - period];

    if (!previous) return 0;

    return ((current - previous) / previous) * 100;
  }

  function analyze(prices) {
    if (!Array.isArray(prices) || prices.length < 20) {
      throw new Error("At least 20 historical closing prices are needed.");
    }

    const validPrices = prices.filter(
      price => Number.isFinite(price) && price > 0
    );

    if (validPrices.length < 20) {
      throw new Error("Not enough valid historical prices.");
    }

    const currentPrice = validPrices[validPrices.length - 1];

    const sma5 = movingAverage(validPrices, 5);
    const sma20 = movingAverage(validPrices, 20);
    const rsi = calculateRSI(validPrices, 14);
    const momentum = calculateMomentum(validPrices, 5);

    let score = 0;

    // Short-term versus longer-term trend.
    if (sma5 > sma20) {
      score += 2;
    } else if (sma5 < sma20) {
      score -= 2;
    }

    // Recent momentum.
    if (momentum > 1) {
      score += 1;
    } else if (momentum < -1) {
      score -= 1;
    }

    // RSI momentum indicator.
    if (rsi > 55 && rsi < 70) {
      score += 1;
    } else if (rsi < 45 && rsi > 30) {
      score -= 1;
    }

    // Direction is based on the simple indicator score.
    const direction = score > 0
      ? "UP"
      : score < 0
        ? "DOWN"
        : "NEUTRAL";

    /*
      This percentage is an illustrative scenario size,
      NOT a statistically validated forecast.
    */
    const scenarioMagnitude = Math.min(
      2,
      Math.max(0.25, Math.abs(score) * 0.25)
    );

    const estimatedChange = direction === "UP"
      ? scenarioMagnitude
      : direction === "DOWN"
        ? -scenarioMagnitude
        : 0;

    const estimatedPrice = currentPrice *
      (1 + estimatedChange / 100);

    return {
      direction,
      score,
      estimatedChange,
      estimatedPrice,
      currentPrice,
      indicators: {
        sma5,
        sma20,
        rsi,
        momentum
      },
      explanation: getExplanation(direction, score, rsi, momentum)
    };
  }

  function getExplanation(direction, score, rsi, momentum) {
    if (direction === "UP") {
      return "The selected indicators currently show a positive combined trend.";
    }

    if (direction === "DOWN") {
      return "The selected indicators currently show a negative combined trend.";
    }

    return "The selected indicators do not show a clear directional signal.";
  }

  return {
    analyze
  };

})();
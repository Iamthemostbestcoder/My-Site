
const MarketData = (() => {
  const API_BASE = "https://finnhub.io/api/v1";
  const STORAGE_KEY = "nextday_finnhub_key";

  const knownStocks = [
    { symbol: "AAPL", description: "Apple Inc." },
    { symbol: "MSFT", description: "Microsoft Corporation" },
    { symbol: "NVDA", description: "NVIDIA Corporation" },
    { symbol: "GOOGL", description: "Alphabet Inc." },
    { symbol: "AMZN", description: "Amazon.com Inc." },
    { symbol: "META", description: "Meta Platforms Inc." },
    { symbol: "TSLA", description: "Tesla Inc." },
    { symbol: "NFLX", description: "Netflix Inc." },
    { symbol: "AMD", description: "Advanced Micro Devices Inc." },
    { symbol: "INTC", description: "Intel Corporation" },
    { symbol: "DIS", description: "The Walt Disney Company" },
    { symbol: "JPM", description: "JPMorgan Chase & Co." },
    { symbol: "WMT", description: "Walmart Inc." },
    { symbol: "COST", description: "Costco Wholesale Corporation" },
    { symbol: "ORCL", description: "Oracle Corporation" },
    { symbol: "CRM", description: "Salesforce Inc." },
    { symbol: "AVGO", description: "Broadcom Inc." },
    { symbol: "SPOT", description: "Spotify Technology S.A." },
    { symbol: "UBER", description: "Uber Technologies Inc." },
    { symbol: "COIN", description: "Coinbase Global Inc." }
  ];

  let currentSymbol = "AAPL";
  let lastHistoricalError = null;

  function getApiKey() {
    return sessionStorage.getItem(STORAGE_KEY) || "";
  }

  function setApiKey(key) {
    if (key && key.trim()) {
      sessionStorage.setItem(STORAGE_KEY, key.trim());
    } else {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  }

  function isLive() {
    return Boolean(getApiKey());
  }

  async function request(endpoint, params = {}) {
    const token = getApiKey();

    if (!token) {
      throw new Error("No Finnhub API key is connected.");
    }

    const url = new URL(API_BASE + endpoint);

    Object.entries(params).forEach(([key, value]) => {
      url.searchParams.set(key, value);
    });

    url.searchParams.set("token", token);

    const response = await fetch(url.toString());

    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        throw new Error(
          "Finnhub rejected this request. Check your API key and data-plan permissions."
        );
      }

      if (response.status === 429) {
        throw new Error(
          "Finnhub rate limit reached. Please wait before trying again."
        );
      }

      throw new Error(
        `Finnhub request failed with status ${response.status}.`
      );
    }

    const data = await response.json();

    if (data && data.error) {
      throw new Error(data.error);
    }

    return data;
  }

  async function searchStocks(query) {
    const search = query.trim().toLowerCase();

    if (!search) return [];

    const localMatches = knownStocks.filter(stock =>
      stock.symbol.toLowerCase().includes(search) ||
      stock.description.toLowerCase().includes(search)
    );

    if (isLive()) {
      try {
        const data = await request("/search", {
          q: query.trim()
        });

        const apiMatches = (data.result || [])
          .filter(stock =>
            stock.type === "Common Stock" ||
            stock.type === "ETP"
          )
          .filter(stock =>
            stock.symbol && !stock.symbol.includes(".")
          )
          .slice(0, 10)
          .map(stock => ({
            symbol: stock.symbol,
            description: stock.description || stock.symbol
          }));

        const combined = [...apiMatches];

        localMatches.forEach(stock => {
          if (!combined.some(item => item.symbol === stock.symbol)) {
            combined.push(stock);
          }
        });

        return combined.slice(0, 10);
      } catch (error) {
        console.warn("Finnhub stock search unavailable:", error);
      }
    }

    return localMatches.slice(0, 10);
  }

  function getCompanyName(symbol) {
    const stock = knownStocks.find(
      item => item.symbol === symbol.toUpperCase()
    );

    return stock ? stock.description : symbol.toUpperCase();
  }

  // Get the current quote independently of historical chart data.
  async function getQuote(symbol) {
    symbol = symbol.toUpperCase();

    if (!isLive()) {
      return getDemoQuote(symbol);
    }

    const data = await request("/quote", { symbol });

    if (!data || !Number.isFinite(data.c) || data.c <= 0) {
      throw new Error(
        `Finnhub did not return a valid quote for ${symbol}.`
      );
    }

    return {
      symbol,
      price: data.c,
      change: Number.isFinite(data.d) ? data.d : null,
      changePercent: Number.isFinite(data.dp) ? data.dp : null,
      previousClose: Number.isFinite(data.pc) ? data.pc : null,
      timestamp: data.t || null,
      live: true,
      companyName: getCompanyName(symbol)
    };
  }

  // Historical data is optional. A failure must not break the quote.
  async function getCandles(symbol, period = "1Y") {
    symbol = symbol.toUpperCase();
    lastHistoricalError = null;

    if (!isLive()) {
      lastHistoricalError = "No API key connected.";
      return [];
    }

    const daysByPeriod = {
      "1M": 31,
      "3M": 93,
      "6M": 186,
      "1Y": 365
    };

    const days = daysByPeriod[period] || 365;

    const to = Math.floor(Date.now() / 1000);
    const from = to - days * 24 * 60 * 60;

    try {
      const data = await request("/stock/candle", {
        symbol,
        resolution: "D",
        from,
        to
      });

      if (
        !data ||
        data.s !== "ok" ||
        !Array.isArray(data.c) ||
        !Array.isArray(data.t) ||
        data.c.length === 0
      ) {
        throw new Error(
          "Historical prices are unavailable for this stock or plan."
        );
      }

      return data.c
        .map((price, index) => ({
          date: new Date(data.t[index] * 1000),
          close: price
        }))
        .filter(item =>
          Number.isFinite(item.close) && item.close > 0
        );

    } catch (error) {
      lastHistoricalError = error.message;
      console.warn(
        `Historical data unavailable for ${symbol}:`,
        error.message
      );

      // Do not substitute fictional prices.
      return [];
    }
  }

  // Clearly labeled demonstration quote for disconnected mode.
  function getDemoQuote(symbol) {
    const samplePrices = {
      AAPL: 211.00,
      MSFT: 425.00,
      NVDA: 145.00,
      GOOGL: 175.00,
      AMZN: 220.00,
      META: 590.00,
      TSLA: 350.00,
      NFLX: 900.00,
      AMD: 120.00,
      INTC: 20.00
    };

    return {
      symbol,
      price: samplePrices[symbol] || 100.00,
      change: null,
      changePercent: null,
      previousClose: null,
      timestamp: null,
      live: false,
      companyName: getCompanyName(symbol)
    };
  }

  function getCurrentSymbol() {
    return currentSymbol;
  }

  function setCurrentSymbol(symbol) {
    currentSymbol = symbol.toUpperCase();
  }

  function getHistoricalError() {
    return lastHistoricalError;
  }

  return {
    searchStocks,
    getQuote,
    getCandles,
    getCompanyName,
    getApiKey,
    setApiKey,
    isLive,
    getCurrentSymbol,
    setCurrentSymbol,
    getHistoricalError
  };
})();

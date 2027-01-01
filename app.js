
// ==========================================
// NEXTDAY STOCK PREDICTOR
// MAIN APPLICATION
// ==========================================

(() => {
  "use strict";

  const $ = id => document.getElementById(id);

  const STORAGE = {
    watchlist: "nextday_watchlist",
    paper: "nextday_paper_account",
    disclaimer: "nextday_disclaimer_accepted"
  };

  let currentSymbol = "AAPL";
  let currentCandles = [];
  let currentPrediction = null;
  let currentRange = "1Y";
  let initialized = false;
  let stockRequestId = 0;

  // ==========================================
  // GENERAL HELPERS
  // ==========================================

  function money(value) {
    if (!Number.isFinite(Number(value))) return "--";

    return Number(value).toLocaleString("en-US", {
      style: "currency",
      currency: "USD"
    });
  }

  function number(value, decimals = 2) {
    if (!Number.isFinite(Number(value))) return "--";
    return Number(value).toFixed(decimals);
  }

  function showToast(message) {
    const toast = $("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");

    clearTimeout(showToast.timer);

    showToast.timer = setTimeout(() => {
      toast.classList.remove("show");
    }, 3000);
  }

  function getStored(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveStored(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
  }

  function setClass(id, className) {
    const element = $(id);
    if (element) element.className = className;
  }

  // ==========================================
  // NAVIGATION
  // ==========================================

  function showPage(pageId) {
    document.querySelectorAll(".page").forEach(page => {
      page.classList.remove("active-page");
      page.classList.remove("active");

      if (page.id === pageId) {
        page.classList.add("active-page");
      }
    });

    document.querySelectorAll(".nav-link").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.page === pageId
      );
    });
  }

  function setupNavigation() {
    document.querySelectorAll(".nav-link").forEach(button => {
      button.addEventListener("click", () => {
        const pageId = button.dataset.page;
        if (pageId) showPage(pageId);
      });
    });
  }

  // ==========================================
  // DISCLAIMER
  // ==========================================

  function setupDisclaimer() {
    const modal = $("disclaimerModal");
    const checkbox = $("disclaimerCheck");
    const acceptButton = $("acceptDisclaimer");

    if (!modal || !checkbox || !acceptButton) return;

    function updateButton() {
      acceptButton.disabled = !checkbox.checked;
    }

    checkbox.addEventListener("change", updateButton);

    acceptButton.addEventListener("click", () => {
      if (!checkbox.checked) return;

      localStorage.setItem(STORAGE.disclaimer, "true");
      modal.classList.add("hidden");
    });

    updateButton();

    if (localStorage.getItem(STORAGE.disclaimer) !== "true") {
      modal.classList.remove("hidden");
    } else {
      modal.classList.add("hidden");
    }
  }

  // ==========================================
  // API SETTINGS
  // ==========================================

  function setupApiSettings() {
    const modal = $("apiModal");

    function openModal() {
      if (!modal) return;

      const input = $("apiKeyInput");

      if (input) {
        input.value = MarketData.getApiKey();
      }

      modal.classList.remove("hidden");
    }

    function closeModal() {
      if (modal) modal.classList.add("hidden");
    }

    $("apiSettingsBtn")?.addEventListener("click", openModal);
    $("topSettingsBtn")?.addEventListener("click", openModal);
    $("closeApiModal")?.addEventListener("click", closeModal);

    $("saveKeyBtn")?.addEventListener("click", async () => {
      const key = $("apiKeyInput")?.value.trim();

      if (!key) {
        setText("apiMessage", "Enter your Finnhub API key.");
        return;
      }

      MarketData.setApiKey(key);
      setText("apiMessage", "API key saved for this browser session.");

      closeModal();
      showToast("Market data settings updated.");

      await loadStock(currentSymbol);
    });

    $("clearKeyBtn")?.addEventListener("click", async () => {
      MarketData.setApiKey("");

      if ($("apiKeyInput")) {
        $("apiKeyInput").value = "";
      }

      setText("apiMessage", "API key cleared. Demo data will be used.");

      closeModal();
      showToast("API key cleared.");

      await loadStock(currentSymbol);
    });
  }

  // ==========================================
  // STOCK SEARCH
  // ==========================================

  function setupSearch() {
    const form = $("tickerForm");
    const input = $("tickerInput");
    const suggestions = $("suggestions");

    if (!form || !input || !suggestions) return;

    let searchTimer;

    input.addEventListener("input", () => {
      clearTimeout(searchTimer);

      const query = input.value.trim();

      if (!query) {
        suggestions.innerHTML = "";
        suggestions.classList.remove("visible");
        return;
      }

      searchTimer = setTimeout(() => {
        searchStocks(query);
      }, 250);
    });

    form.addEventListener("submit", event => {
      event.preventDefault();

      const symbol = input.value.trim().toUpperCase();
      if (!symbol) return;

      suggestions.innerHTML = "";
      suggestions.classList.remove("visible");

      loadStock(symbol);
    });

    document.querySelectorAll("[data-ticker]").forEach(button => {
      button.addEventListener("click", () => {
        const symbol = button.dataset.ticker;

        if (symbol) {
          input.value = symbol;
          loadStock(symbol);
        }
      });
    });

    document.addEventListener("click", event => {
      if (
        !event.target.closest(".search-box") &&
        !event.target.closest(".ticker-form")
      ) {
        suggestions.classList.remove("visible");
      }
    });
  }

  async function searchStocks(query) {
    const suggestions = $("suggestions");
    if (!suggestions) return;

    try {
      const results = await MarketData.searchStocks(query);

      suggestions.innerHTML = "";

      results.forEach(stock => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "suggestion-item";

        const symbol = document.createElement("strong");
        symbol.textContent = stock.symbol;

        const description = document.createElement("span");
        description.textContent = stock.description;

        button.append(symbol, description);

        button.addEventListener("click", () => {
          $("tickerInput").value = stock.symbol;
          suggestions.classList.remove("visible");
          loadStock(stock.symbol);
        });

        suggestions.appendChild(button);
      });

      suggestions.classList.toggle(
        "visible",
        results.length > 0
      );

    } catch (error) {
      console.error("Search failed:", error);
    }
  }

  // ==========================================
  // LOAD STOCK
  // ==========================================

  async function loadStock(symbol) {
    if (!symbol) return;

    symbol = symbol.trim().toUpperCase();

    if (!/^[A-Z0-9.-]{1,15}$/.test(symbol)) {
      showToast("Please enter a valid stock ticker.");
      return;
    }

    const requestId = ++stockRequestId;

    currentSymbol = symbol;
    MarketData.setCurrentSymbol(symbol);
    currentCandles = [];
    currentPrediction = null;

    setText("companyName", "Loading...");
    setText("tickerLabel", symbol);
    setText("currentPrice", "Loading...");
    setText("priceChange", "Loading...");
    setText("lastUpdated", "Updating market data...");

    setText("metricPrice", "--");
    setText("metricChange", "--");
    setText("metricPrev", "--");
    setText("metricStatus", "Loading");
    setText("metricStatusSub", "Please wait");

    setText("signalState", "Not analyzed");
    setText(
      "signalDescription",
      "Load historical data before running the experimental analysis."
    );

    $("predictionResult")?.classList.add("hidden");

    displayIndicators();

    const button = $("analyzeBtn");

    if (button) {
      button.disabled = true;
      button.textContent = "Loading...";
    }

    try {
      // Load quote and history independently.
      // A historical-data error must not block the quote.
      const quotePromise = MarketData.getQuote(symbol);

      const candlesPromise = MarketData.getCandles(
        symbol,
        currentRange
      ).catch(error => {
        console.warn("Historical data unavailable:", error);
        return [];
      });

      const [quote, candles] = await Promise.all([
        quotePromise,
        candlesPromise
      ]);

      if (requestId !== stockRequestId) return;

      currentCandles = Array.isArray(candles) ? candles : [];

      displayQuote(quote);
      displayChart(currentCandles);
      displayIndicators();

      if (currentCandles.length < 20) {
        setText("signalState", "Insufficient data");
        setText(
          "signalDescription",
          "At least 20 genuine historical closing prices are needed for indicator analysis."
        );
      }

      setText("exchangeLabel", "US market");

      renderWatchlist();
      renderPaperAccount();

    } catch (error) {
      if (requestId !== stockRequestId) return;

      console.error("Stock loading error:", error);

      setText("companyName", "Unable to load stock");
      setText("currentPrice", "--");
      setText("priceChange", "Data unavailable");
      setText("lastUpdated", error.message);

      showToast(error.message || "Unable to load stock data.");

    } finally {
      if (requestId === stockRequestId && button) {
        button.disabled = false;
        button.textContent = "Predict tomorrow";
      }
    }
  }

  // ==========================================
  // STOCK QUOTE
  // ==========================================

  function displayQuote(quote) {
    setText(
      "companyName",
      quote.companyName || MarketData.getCompanyName(quote.symbol)
    );

    setText("tickerLabel", quote.symbol);
    setText("currentPrice", money(quote.price));
    setText("metricPrice", money(quote.price));

    const live = quote.live;

    setText(
      "metricStatus",
      live ? "Live provider data" : "Demo data"
    );

    setText(
      "metricStatusSub",
      live
        ? "Quote returned by Finnhub"
        : "Fictional demonstration values"
    );

    setText(
      "lastUpdated",
      live && quote.timestamp
        ? "Provider timestamp: " +
          new Date(quote.timestamp * 1000).toLocaleString()
        : "Demonstration data — not a live market quote"
    );

    if (
      quote.change !== null &&
      quote.changePercent !== null
    ) {
      const sign = quote.change >= 0 ? "+" : "";

      setText(
        "priceChange",
        `${sign}${money(quote.change)} (${sign}${number(quote.changePercent)}%)`
      );

      setText(
        "metricChange",
        `${sign}${number(quote.changePercent)}%`
      );

      const colorClass =
        quote.change >= 0 ? "positive" : "negative";

      setClass("priceChange", colorClass);
      setClass("metricChange", colorClass);

    } else {
      setText("priceChange", "Change unavailable");
      setText("metricChange", "--");

      setClass("priceChange", "");
      setClass("metricChange", "");
    }

    setText(
      "metricPrev",
      quote.previousClose !== null
        ? money(quote.previousClose)
        : "--"
    );

    setText("metricStatus", live ? "Live" : "Demo");
  }

  // ==========================================
  // CHART
  // ==========================================

  function setupChartRanges() {
    document.querySelectorAll("[data-range]").forEach(button => {
      button.addEventListener("click", () => {
        const range = button.dataset.range;
        if (!range) return;

        currentRange = range;

        document.querySelectorAll("[data-range]").forEach(item => {
          item.classList.toggle("active", item === button);
        });

        setText("chartRange", range);

        loadChartRange();
      });
    });
  }

  async function loadChartRange() {
    const symbol = currentSymbol;

    try {
      const candles = await MarketData.getCandles(
        symbol,
        currentRange
      );

      if (symbol !== currentSymbol) return;

      currentCandles = candles;
      currentPrediction = null;

      displayChart(candles);
      displayIndicators();

      $("predictionResult")?.classList.add("hidden");

      if (candles.length < 20) {
        setText("signalState", "Insufficient data");
        setText(
          "signalDescription",
          "Historical data is unavailable or insufficient for analysis."
        );
      }

    } catch (error) {
      console.error("Chart update failed:", error);
      showToast("Unable to update chart.");
    }
  }

  function displayChart(candles) {
    const svg = $("priceChart");
    if (!svg) return;

    svg.innerHTML = "";

    if (!candles || candles.length === 0) {
      const message = document.createElementNS(
        "http://www.w3.org/2000/svg",
        "text"
      );

      message.setAttribute("x", "400");
      message.setAttribute("y", "140");
      message.setAttribute("text-anchor", "middle");
      message.setAttribute("fill", "#8799b8");
      message.setAttribute("font-size", "15");
      message.textContent =
        "Historical chart data unavailable";

      svg.setAttribute("viewBox", "0 0 800 280");
      svg.appendChild(message);
      return;
    }

    const width = 800;
    const height = 280;
    const padding = 28;

    const prices = candles.map(item => item.close);

    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const spread = max - min || 1;

    const points = prices.map((price, index) => {
      const x = padding +
        (index / Math.max(prices.length - 1, 1)) *
        (width - padding * 2);

      const y = height - padding -
        ((price - min) / spread) *
        (height - padding * 2);

      return `${x},${y}`;
    }).join(" ");

    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);

    const line = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "polyline"
    );

    line.setAttribute("points", points);
    line.setAttribute("fill", "none");
    line.setAttribute("stroke", "#5798ff");
    line.setAttribute("stroke-width", "3");
    line.setAttribute("stroke-linecap", "round");
    line.setAttribute("stroke-linejoin", "round");

    svg.appendChild(line);

    const label = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "text"
    );

    label.setAttribute("x", padding);
    label.setAttribute("y", 18);
    label.setAttribute("fill", "#8799b8");
    label.setAttribute("font-size", "12");

    label.textContent =
      `${money(prices[0])} → ${money(prices[prices.length - 1])}`;

    svg.appendChild(label);
  }

  // ==========================================
  // PREDICTION ENGINE
  // ==========================================

  function setupPrediction() {
    $("predictBtn")?.addEventListener("click", runPrediction);
  }

  function runPrediction() {
    const predictionResult = $("predictionResult");

    // Display a visible result every time the button is pressed.
    if (predictionResult) {
      predictionResult.classList.remove("hidden");
    }

    const prices = currentCandles
      .map(item => Number(item.close))
      .filter(price => Number.isFinite(price) && price > 0);

    // The prediction engine requires at least 20 genuine prices.
    if (prices.length < 20) {
      currentPrediction = null;

      setText("signalState", "Insufficient data");

      setText(
        "signalDescription",
        `Only ${prices.length} historical closing prices are available. At least 20 genuine prices are required.`
      );

      setText("estimatedMove", "--");
      setText("estimateDirection", "Analysis unavailable");

      setText(
        "estimateExplanation",
        "Finnhub has not provided enough historical data. The stock quote can still load, but a historical price series is needed for this analysis."
      );

      setText("signalScore", "--");
      setText(
        "signalFoot",
        "No prediction generated. Simulated prices are not used."
      );

      displayIndicators();

      showToast("Not enough historical data for analysis.");
      return;
    }

    try {
      if (
        typeof PredictionEngine === "undefined" ||
        typeof PredictionEngine.analyze !== "function"
      ) {
        throw new Error("Prediction engine could not be loaded.");
      }

      const result = PredictionEngine.analyze(prices);

      if (!result || !result.indicators) {
        throw new Error("Prediction engine returned an invalid result.");
      }

      currentPrediction = result;

      displayPrediction(result);

      showToast("Experimental indicator analysis completed.");

    } catch (error) {
      console.error("Prediction error:", error);

      currentPrediction = null;

      setText("signalState", "Analysis failed");
      setText("signalDescription", error.message);
      setText("estimatedMove", "--");
      setText("estimateDirection", "Unavailable");
      setText("estimateExplanation", error.message);
      setText("signalScore", "--");
      setText("signalFoot", "No prediction generated.");

      displayIndicators();

      showToast("Prediction analysis failed.");
    }
  }

  function displayPrediction(result) {
    const predictionResult = $("predictionResult");

    if (predictionResult) {
      predictionResult.classList.remove("hidden");
    }

    const direction = result.direction;

    setText("signalState", direction);
    setText("signalDescription", result.explanation);

    setText(
      "estimatedMove",
      `${result.estimatedChange > 0 ? "+" : ""}${number(result.estimatedChange)}%`
    );

    setText("estimateDirection", direction);

    setText(
      "estimateExplanation",
      `Illustrative scenario price: ${money(result.estimatedPrice)}. This is not a reliable forecast.`
    );

    setText(
      "signalScore",
      `${result.score > 0 ? "+" : ""}${result.score}`
    );

    const bar = $("signalBar");

    if (bar) {
      const percentage = Math.min(
        100,
        Math.abs(result.score) / 4 * 100
      );

      bar.style.width = `${percentage}%`;
    }

    setText(
      "signalFoot",
      "Experimental indicator score — not a validated probability."
    );

    setText("sma5", money(result.indicators.sma5));
    setText("sma20", money(result.indicators.sma20));
    setText("rsi", number(result.indicators.rsi));

    setText(
      "momentum",
      `${result.indicators.momentum >= 0 ? "+" : ""}${number(result.indicators.momentum)}%`
    );

    setText(
      "sma5Note",
      result.indicators.sma5 > result.indicators.sma20
        ? "Above 20-session average"
        : "At or below 20-session average"
    );

    setText("sma20Note", "20-session moving average");

    setText(
      "rsiNote",
      result.indicators.rsi >= 70
        ? "Higher RSI reading"
        : result.indicators.rsi <= 30
          ? "Lower RSI reading"
          : "Middle RSI range"
    );

    setText("momentumNote", "Five-session price momentum");
  }

  function displayIndicators() {
    [
      "sma5",
      "sma5Note",
      "sma20",
      "sma20Note",
      "rsi",
      "rsiNote",
      "momentum",
      "momentumNote"
    ].forEach(id => setText(id, "--"));

    const bar = $("signalBar");
    if (bar) bar.style.width = "0%";
  }

  // ==========================================
  // WATCHLIST
  // ==========================================

  function getWatchlist() {
    return getStored(STORAGE.watchlist, []);
  }

  function setupWatchlist() {
    $("addWatchBtn")?.addEventListener("click", () => {
      const watchlist = getWatchlist();

      if (watchlist.includes(currentSymbol)) {
        showToast("This stock is already in your watchlist.");
        return;
      }

      watchlist.push(currentSymbol);

      saveStored(STORAGE.watchlist, watchlist);
      renderWatchlist();

      showToast(`${currentSymbol} added to watchlist.`);
    });

    renderWatchlist();
  }

  function renderWatchlist() {
    const container = $("savedWatchlist");
    if (!container) return;

    const watchlist = getWatchlist();

    container.innerHTML = "";

    if (!watchlist.length) {
      container.textContent = "Your watchlist is empty.";
      return;
    }

    watchlist.forEach(symbol => {
      const item = document.createElement("div");
      item.className = "watchlist-item";

      const name = document.createElement("span");
      name.textContent =
        `${symbol} — ${MarketData.getCompanyName(symbol)}`;

      const actions = document.createElement("div");

      const viewButton = document.createElement("button");
      viewButton.textContent = "View";
      viewButton.type = "button";

      viewButton.addEventListener("click", () => {
        showPage("dashboard");
        loadStock(symbol);
      });

      const removeButton = document.createElement("button");
      removeButton.textContent = "Remove";
      removeButton.type = "button";

      removeButton.addEventListener("click", () => {
        const updated = getWatchlist().filter(
          value => value !== symbol
        );

        saveStored(STORAGE.watchlist, updated);
        renderWatchlist();
      });

      actions.append(viewButton, removeButton);
      item.append(name, actions);

      container.appendChild(item);
    });
  }

  // ==========================================
  // VIRTUAL PORTFOLIO
  // ==========================================

  function defaultPaperAccount() {
    return {
      cash: 10000,
      holdings: {},
      transactions: []
    };
  }

  function getPaperAccount() {
    return getStored(STORAGE.paper, defaultPaperAccount());
  }

  function savePaperAccount(account) {
    saveStored(STORAGE.paper, account);
  }

  function setupPaperTrading() {
    $("buyBtn")?.addEventListener("click", () => {
      executePaperTrade("BUY");
    });

    $("sellBtn")?.addEventListener("click", () => {
      executePaperTrade("SELL");
    });

    $("resetPaperBtn")?.addEventListener("click", () => {
      if (!confirm("Reset your virtual portfolio to $10,000?")) {
        return;
      }

      savePaperAccount(defaultPaperAccount());
      renderPaperAccount();

      showToast("Virtual portfolio reset.");
    });

    renderPaperAccount();
  }

  function executePaperTrade(type) {
    const symbol =
      $("tradeSymbol")?.value.trim().toUpperCase() || currentSymbol;

    const shares = Number($("tradeShares")?.value);
    const price = Number($("tradePrice")?.value);

    if (!/^[A-Z0-9.-]{1,15}$/.test(symbol)) {
      showToast("Enter a valid stock ticker.");
      return;
    }

    if (
      !Number.isFinite(shares) || shares <= 0 ||
      !Number.isFinite(price) || price <= 0
    ) {
      showToast("Enter a valid quantity and price.");
      return;
    }

    const account = getPaperAccount();

    const existing = account.holdings[symbol] || {
      shares: 0,
      averagePrice: 0
    };

    const cost = shares * price;

    if (type === "BUY") {
      if (cost > account.cash) {
        showToast("Not enough virtual cash for this purchase.");
        return;
      }

      const totalShares = existing.shares + shares;

      existing.averagePrice =
        ((existing.shares * existing.averagePrice) + cost) /
        totalShares;

      existing.shares = totalShares;

      account.cash -= cost;
      account.holdings[symbol] = existing;

    } else {
      if (shares > existing.shares) {
        showToast("You do not have enough virtual shares.");
        return;
      }

      existing.shares -= shares;
      account.cash += cost;

      if (existing.shares <= 0.0000001) {
        delete account.holdings[symbol];
      } else {
        account.holdings[symbol] = existing;
      }
    }

    account.transactions.unshift({
      type,
      symbol,
      shares,
      price,
      total: cost,
      date: new Date().toISOString()
    });

    savePaperAccount(account);
    renderPaperAccount();

    showToast(`Virtual ${type.toLowerCase()} completed.`);
  }

  function renderPaperAccount() {
    const account = getPaperAccount();
    const holdings = Object.entries(account.holdings);

    const positionsContainer = $("paperPositions");
    const holdingsBody = $("holdingsBody");
    const transactionsBody = $("transactionsBody");

    let portfolioValue = 0;

    const positionData = holdings.map(([symbol, holding]) => {
      // Until a current quote is fetched for every holding,
      // use its average cost as an estimate.
      const currentHoldingPrice = holding.averagePrice;

      const value = holding.shares * currentHoldingPrice;
      const cost = holding.shares * holding.averagePrice;

      portfolioValue += value;

      return {
        symbol,
        shares: holding.shares,
        averagePrice: holding.averagePrice,
        price: currentHoldingPrice,
        value,
        profit: value - cost
      };
    });

    const totalValue = account.cash + portfolioValue;
    const profit = totalValue - 10000;

    setText("paperCash", money(account.cash));
    setText("paperValue", money(totalValue));
    setText("paperPL", money(profit));

    if (positionsContainer) {
      positionsContainer.textContent =
        `${holdings.length} virtual position${holdings.length === 1 ? "" : "s"}`;
    }

    if (holdingsBody) {
      holdingsBody.innerHTML = "";

      if (!positionData.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 6;
        cell.textContent = "No virtual holdings yet.";

        row.appendChild(cell);
        holdingsBody.appendChild(row);
      }

      positionData.forEach(position => {
        const row = document.createElement("tr");

        [
          position.symbol,
          number(position.shares, 4),
          money(position.averagePrice),
          money(position.price),
          money(position.value),
          money(position.profit)
        ].forEach(value => {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.appendChild(cell);
        });

        holdingsBody.appendChild(row);
      });
    }

    if (transactionsBody) {
      transactionsBody.innerHTML = "";

      if (!account.transactions.length) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 5;
        cell.textContent = "No virtual transactions yet.";

        row.appendChild(cell);
        transactionsBody.appendChild(row);
      }

      account.transactions.forEach(transaction => {
        const row = document.createElement("tr");

        [
          transaction.type,
          transaction.symbol,
          number(transaction.shares, 4),
          money(transaction.total),
          new Date(transaction.date).toLocaleDateString()
        ].forEach(value => {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.appendChild(cell);
        });

        transactionsBody.appendChild(row);
      });
    }
  }

  // ==========================================
  // PROFILE MENU
  // ==========================================

  function setupProfileMenu() {
    $("profileButton")?.addEventListener("click", () => {
      $("profileMenu")?.classList.toggle("hidden");
    });

    document.addEventListener("click", event => {
      const menu = $("profileMenu");
      const button = $("profileButton");

      if (!menu || !button) return;

      if (
        !menu.contains(event.target) &&
        !button.contains(event.target)
      ) {
        menu.classList.add("hidden");
      }
    });
  }

  // ==========================================
  // INITIALIZATION
  // ==========================================

  function initialize() {
    if (initialized) return;
    initialized = true;

    setupNavigation();
    setupDisclaimer();
    setupApiSettings();
    setupSearch();
    setupChartRanges();
    setupPrediction();
    setupWatchlist();
    setupPaperTrading();
    setupProfileMenu();

    if ($("tickerInput")) {
      $("tickerInput").value = "AAPL";
    }

    showPage("dashboard");

    loadStock("AAPL");

    console.log("NextDay Stock Predictor initialized.");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialize);
  } else {
    initialize();
  }

})();

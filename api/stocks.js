/**
 * Serverless Function: Stock Price API
 * Fetches real-time stock data from API Ninjas for competitor analysis
 * Deployed on Vercel as /api/stocks endpoint
 */

// Company configuration with ticker symbols
const COMPANIES = [
  { ticker: 'AAPL', name: 'Apple Inc.' },
  { ticker: 'MSFT', name: 'Microsoft Corporation' },
  { ticker: 'GOOGL', name: 'Alphabet Inc.' },
  { ticker: 'META', name: 'Meta Platforms Inc.' },
  { ticker: 'AMZN', name: 'Amazon.com Inc.' }
];

/**
 * Main handler function for the serverless endpoint
 */
export default async function handler(req, res) {
  // Enable CORS for cross-origin requests
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Only accept GET requests
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Validate API key exists
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      console.error('API_KEY environment variable not configured');
      return res.status(500).json({ 
        error: 'Server configuration error',
        message: 'API key not configured'
      });
    }

    // Fetch stock data for all companies concurrently
    const stockPromises = COMPANIES.map(company => 
      fetchStockPrice(company.ticker, company.name, apiKey)
    );

    // Wait for all requests to complete
    const results = await Promise.allSettled(stockPromises);

    // Process results and separate successes from failures
    const stocks = [];
    const errors = [];

    results.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        stocks.push(result.value);
      } else {
        errors.push({
          ticker: COMPANIES[index].ticker,
          error: result.reason.message
        });
      }
    });

    // Log any errors for monitoring
    if (errors.length > 0) {
      console.error('Failed to fetch some stocks:', errors);
    }

    // Return partial results if at least one stock was fetched
    if (stocks.length > 0) {
      return res.status(200).json({
        success: true,
        timestamp: new Date().toISOString(),
        data: stocks,
        errors: errors.length > 0 ? errors : undefined
      });
    } else {
      // All requests failed
      return res.status(503).json({
        success: false,
        error: 'Unable to fetch stock data',
        details: errors
      });
    }

  } catch (error) {
    console.error('Unexpected error in stock API:', error);
    return res.status(500).json({
      success: false,
      error: 'Internal server error',
      message: error.message
    });
  }
}

/**
 * Fetches stock price for a single ticker from API Ninjas
 * @param {string} ticker - Stock ticker symbol
 * @param {string} name - Company name
 * @param {string} apiKey - API Ninjas API key
 * @returns {Promise<Object>} Stock data object
 */
async function fetchStockPrice(ticker, name, apiKey) {
  const url = `https://api.api-ninjas.com/v1/stockprice?ticker=${ticker}`;
  
  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'X-Api-Key': apiKey,
        'Content-Type': 'application/json'
      },
      // Set timeout for the request
      signal: AbortSignal.timeout(10000) // 10 second timeout
    });

    // Handle non-200 responses
    if (!response.ok) {
      throw new Error(`API returned ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();

    // Validate response contains required data
    if (!data || typeof data.price !== 'number') {
      throw new Error('Invalid response format from API');
    }

    // Return formatted stock data
    return {
      ticker: ticker,
      name: name,
      price: data.price,
      timestamp: new Date().toISOString()
    };

  } catch (error) {
    // Add context to error for better debugging
    throw new Error(`Failed to fetch ${ticker}: ${error.message}`);
  }
}
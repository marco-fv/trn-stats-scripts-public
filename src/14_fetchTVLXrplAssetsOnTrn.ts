import { Client, AccountLinesRequest } from 'xrpl';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stringify } from 'csv-stringify/sync';

interface TokenBalance {
  currency: string;
  issuer: string;
  balance: string;
  limit?: string;
  quality_in?: number;
  quality_out?: number;
}

interface TokenFilter {
  currency: string;
  issuer?: string;
  currency_code?: string;
}

const XRPL_ACCOUNT_ADDRESS = 'rPotpackAV39ysG1cyprYDa6ambUAPtKHk';

const TOKENS_TO_QUERY: TokenFilter[] = [
  { currency: 'XRP', currency_code: 'XRP' },
  { currency: 'ZRP', issuer: 'rZapJ1PZ297QAEXRGu3SZkAiwXbA7BNoe', currency_code: '5A52500000000000000000000000000000000000' },
  { currency: 'RLUSD', issuer: 'rMxCKbEDwqr76QuheSUMdEGf4B9xJ8m5De', currency_code: '524C555344000000000000000000000000000000' },
];

async function main() {
  console.log(`Fetching token balances for XRPL account: ${XRPL_ACCOUNT_ADDRESS}`);

  if (TOKENS_TO_QUERY.length > 0) {
    console.log(`Will query for ${TOKENS_TO_QUERY.length} specific tokens:`);
    TOKENS_TO_QUERY.forEach(filter => {
      console.log(`- ${filter.currency}${filter.issuer ? ` (Issuer: ${filter.issuer})` : ''}`);
    });
  }

  const client = new Client('wss://xrplcluster.com');
  await client.connect();
  console.log('Connected to XRPL');

  try {
    // Get native XRP balance
    const accountInfo = await client.request({
      command: 'account_info',
      account: XRPL_ACCOUNT_ADDRESS
    });

    const xrpBalance = Number(accountInfo.result.account_data.Balance) / 1000000; // Convert drops to XRP
    console.log(`XRP Balance: ${xrpBalance} XRP`);

    // Get issued tokens (trust lines)
    let lines = await fetchAllTrustLines(client, XRPL_ACCOUNT_ADDRESS);
    console.log(`Found ${lines.length} total token balances`);
    console.log("lines ", lines);

    // Apply filters for specific tokens
    if (TOKENS_TO_QUERY.length > 0) {
      // Filter out XRP from the token filters since it's handled separately
      const tokenFilters = TOKENS_TO_QUERY.filter(token => token.currency !== 'XRP');

      if (tokenFilters.length > 0) {
        lines = lines.filter(line => {
          return tokenFilters.some(filter => {
            // Check for currency match (case insensitive)
            const currencyMatch = filter.currency.toUpperCase() === line.currency.toUpperCase();

            // Check for currency_code match if provided (case insensitive)
            const currencyCodeMatch = !filter.currency_code ||
              filter.currency_code.toUpperCase() === line.currency.toUpperCase();

            // If issuer is not specified, match based on currency and currency_code
            if (!filter.issuer) {
              return currencyMatch || currencyCodeMatch;
            }

            // Otherwise match on currency/currency_code AND issuer
            return (currencyMatch || currencyCodeMatch) && filter.issuer === line.issuer;
          });
        });
        console.log(`Filtered to ${lines.length} token balances`);
      }
    }

    const csvHeaders = ['Currency', 'Issuer', 'Balance'];
    const resultLines = [];

    resultLines.push({
      Currency: 'XRP',
      Issuer: 'Native',
      Balance: xrpBalance.toString()
    });

    for (const line of lines) {
      // Find the matching token filter to use its original currency value
      const matchingFilter = TOKENS_TO_QUERY.find(filter => {
        const currencyMatch = filter.currency.toUpperCase() === line.currency.toUpperCase();
        const currencyCodeMatch = filter.currency_code &&
          filter.currency_code.toUpperCase() === line.currency.toUpperCase();

        if (filter.issuer) {
          return (currencyMatch || currencyCodeMatch) && filter.issuer === line.issuer;
        }
        return currencyMatch || currencyCodeMatch;
      });

      // Use the original currency from our configuration if matched
      const currencyToUse = matchingFilter ? matchingFilter.currency : line.currency;

      resultLines.push({
        Currency: currencyToUse,
        Issuer: line.issuer,
        Balance: line.balance
      });
    }

    // Write results to CSV
    const output = stringify(resultLines, {
      header: true,
      columns: csvHeaders
    });
    const filePath = resolve(`${__dirname}/../data/14_xrpl_bridge_tvl.csv`);
    writeFileSync(filePath, output, { flag: 'w+' });
    console.log(`Results saved to ${filePath}`);

  } catch (error) {
    console.error('Error fetching account data:', error);
  } finally {
    await client.disconnect();
    console.log('Disconnected from XRPL');
  }
}

async function fetchAllTrustLines(client: Client, address: string): Promise<TokenBalance[]> {
  let allLines: TokenBalance[] = [];

  const request: AccountLinesRequest = {
    command: 'account_lines',
    account: address,
    limit: 400
  };

  const response = await client.request(request);
  const { lines } = response.result;

  allLines = lines.map(line => ({
    currency: line.currency,
    issuer: line.account,
    balance: line.balance,
  }));

  return allLines;
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
  });
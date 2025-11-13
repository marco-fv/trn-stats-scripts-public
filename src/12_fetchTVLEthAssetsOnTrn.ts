import { ethers } from "ethers";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { stringify } from "csv-stringify/sync";
import { formatToken } from "./utils";

const BRIDGE_CONTRACT_ADDRESS = "0xE9410B5AA32b270154c37752EcC0607c8c7aBC5F"; // Erc20peg address

const TOKENS = [
  {
    name: "Ethereum",
    symbol: "ETH",
    decimals: 18,
    address: null, // Native ETH
  },
  {
    name: "USD Coin",
    symbol: "USDC",
    decimals: 6,
    address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
  },
  {
    name: "Tether USD",
    symbol: "USDT",
    decimals: 6,
    address: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
  },
  {
    name: "Sylo",
    symbol: "SYLO",
    decimals: 18,
    address: "0xf293d23BF2CDc05411Ca0edDD588eb1977e8dcd4",
  },
  {
    name: "Asto",
    symbol: "ASTO",
    decimals: 18,
    address: "0x823556202e86763853b40e9cDE725f412e294689",
  }
];

const ERC20_ABI = [
  "function balanceOf(address owner) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
];

async function main() {
  console.log("Fetching ETH bridge TVL...");

  const provider = new ethers.JsonRpcProvider("https://eth-mainnet.g.alchemy.com/v2/demo");

  const lines = [];

  for (const token of TOKENS) {
    let balance;

    if (token.address === null) {
      console.log("Fetching ETH balance...");
      balance = await provider.getBalance(BRIDGE_CONTRACT_ADDRESS);
    } else {
      console.log(`Fetching balance for ${token.name} (${token.symbol})...`);
      const tokenContract = new ethers.Contract(token.address, ERC20_ABI, provider);
      balance = await tokenContract.balanceOf(BRIDGE_CONTRACT_ADDRESS);

    }

    const formattedBalance = formatToken(BigInt(balance.toString()), token.decimals);

    lines.push([
      token.name,
      token.symbol,
      formattedBalance
    ]);
  }

  // Write results to CSV
  const output = stringify([
    ["Token Name", "Token Symbol", "TVL"],
    ...lines
  ]);

  writeFileSync(resolve(`${__dirname}/../data/12_eth_bridge_tvl.csv`), output, { flag: "w+" });
  console.log("ETH bridge TVL data written to eth_bridge_tvl.csv");
}

main()
  .then(() => process.exit(0))
  .catch(error => {
    console.error("Error in fetchEthBridgeTvl:", error);
    process.exit(1);
  });
import "@therootnetwork/api-types";
import { ApiPromise } from "@polkadot/api";
import { getApiOptions, getPublicProvider } from "@therootnetwork/api";

import { formatToken } from "./utils";
import { setTimeout } from "node:timers/promises";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { stringify } from "csv-stringify/sync";
import { ApiDecoration } from "@polkadot/api/types";

interface TokenInfo {
  assetId: number;
  decimals: number;
}

const tokenInfo: Record<string, TokenInfo> = {
  ROOT: { assetId: 1, decimals: 6 },
  XRP: { assetId: 2, decimals: 6 },
  ETH: { assetId: 1124, decimals: 18 },
  SYLO: { assetId: 2148, decimals: 18 },
  USDC: { assetId: 3172, decimals: 6 },
  ASTO: { assetId: 4196, decimals: 18 },
  USDT: { assetId: 6244, decimals: 6 }
};

interface ContractInfo {
  address: string;
  name?: string;
}

async function main() {
  let contracts: ContractInfo[] = [];

  const contractAddress = "0x1D6B655289328a1083EcD70170692002dBED1aBD" // Moai vault contract address. Implementation is based on balancer v2 https://balancer.fi/

  if (!contractAddress) {
    process.exit(1);
  }

  contracts = [{ address: contractAddress }];

  console.log("Connecting to Root Network...");
  const api = await ApiPromise.create({
    ...getApiOptions(),
    ...getPublicProvider("root"),
  });

  const allResults = [];

  for (let i = 0; i < contracts.length; i++) {
    const contract = contracts[i];
    console.log(`\nProcessing contract ${i + 1}/${contracts.length}: ${contract.name || contract.address}`);

    const contractResults = await fetchContractBalances(api, contract.address);
    const contractEntry = {
      address: contract.address,
      name: contract.name,
      balances: contractResults
    };

    allResults.push(contractEntry);

    if (i < contracts.length - 1) {
      await setTimeout(500);
    }
  }

  // Save the results to CSV
  saveResultsToCsv(allResults);
}

async function fetchContractBalances(api: ApiDecoration<"promise">, contractAddress: string) {
  const result = [];

  const nativeBalance = await fetchNativeBalance(api, contractAddress);
  const formattedNativeBalance = formatToken(nativeBalance, 6); // ROOT uses 6 decimals
  console.log(`Native ROOT balance: ${formattedNativeBalance}`);
  result.push({ token: "Native ROOT", assetId: "Native", balance: formattedNativeBalance });

  const tokens = Object.keys(tokenInfo);
  for (const token of tokens) {
    if (token === "ROOT") continue;

    const { assetId, decimals } = tokenInfo[token];
    const balance = await fetchTokenBalance(api, contractAddress, assetId);
    const formattedBalance = formatToken(balance, decimals);
    console.log(`${token} balance: ${formattedBalance}`);
    result.push({ token, assetId, balance: formattedBalance });

    await setTimeout(250);
  }

  return result;
}

// Fetch native token balance for a contract address
async function fetchNativeBalance(api: ApiDecoration<"promise">, contractAddress: string): Promise<bigint> {
  try {
    const accountInfo = await api.query.system.account(contractAddress);
    const free_balance = accountInfo.data.free.toString();
    const reserved_balance = accountInfo.data.reserved.toString();
    const total_balance = BigInt(free_balance) + BigInt(reserved_balance);

    return total_balance;
  } catch (error) {
    console.error("Error fetching native balance:", error);
    return 0n;
  }
}

async function fetchTokenBalance(api: ApiDecoration<"promise">, contractAddress: string, assetId: number): Promise<bigint> {
  try {
    const balance = await api.query.assets.account(assetId, contractAddress);

    if (!balance || balance.isEmpty || !balance.value) {
      return 0n;
    }

    return BigInt(balance.value.balance.toString());
  } catch (error) {
    console.error(`Error fetching balance for asset ${assetId}:`, error);
    return 0n;
  }
}

// Save results to CSV file
function saveResultsToCsv(results: any[]) {
  const csvData = [];

  const headers = ["Contract Address", "Contract Name", "Token", "Asset ID", "Balance"];
  csvData.push(headers);

  for (const contract of results) {
    for (const balance of contract.balances) {
      csvData.push([
        contract.address,
        contract.name ?? "",
        balance.token,
        balance.assetId,
        balance.balance
      ]);
    }
  }

  // Convert to CSV
  const output = stringify(csvData);

  const filePath = resolve(`${__dirname}/../data/13_Moai_lp_tvl.csv`);
  writeFileSync(filePath, output, { flag: "w+" });
  console.log(`\nResults saved to ${filePath}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Error:", error);
    process.exit(1);
  });
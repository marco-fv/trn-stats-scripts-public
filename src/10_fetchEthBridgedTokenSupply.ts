import "@therootnetwork/api-types";
import { ApiPromise } from "@polkadot/api";
import { getApiOptions, getPublicProvider } from "@therootnetwork/api";

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { stringify } from "csv-stringify/sync";
import { formatToken } from "./utils";
import type { Codec } from "@polkadot/types/types";

async function main() {
	const api = await ApiPromise.create({
		...getApiOptions(),
		...getPublicProvider("root"),
	});

	const lines = await fetchCurrentAllTVL(api);

	const output = stringify([["Asset Name", "Asset Symbol", "Asset Id", "TVL"], ...lines]);
	writeFileSync(resolve(`${__dirname}/../data/10_eth_bridged_token_supply.csv`), output, { flag: "w+" });
}

main().then(() => process.exit(0));

async function fetchCurrentAllTVL(api: ApiPromise) {
	const partialKey = "0x4e8a27953f67a160449133e613dfecb646498f5b72d9df78b9acf34a7a37fa32";
	const bridgedTokens = [];
	const storageKeys = await api.rpc.state.getKeys(partialKey);
	const keys = storageKeys.toJSON();
	for (const key of keys as string[]) {
		const values = await api.rpc.state.getStorage(key);
		const bridgedToken = convertToLittleEndian((values as unknown as Codec).toString());
		bridgedTokens.push(bridgedToken);
	}

	const lines = [];
	const assetInfo = await api.query.assets.metadata.multi(bridgedTokens);
	const assetSupplyInfo = await api.query.assets.asset.multi(bridgedTokens);

	for (let i = 0; i < bridgedTokens.length; i++) {
		const token = bridgedTokens[i];
		const decimals = assetInfo[i].decimals.toNumber();
		const symbol = assetInfo[i].symbol.toHuman();
		const name = assetInfo[i].name.toHuman();
		if (assetSupplyInfo[i].isSome && token !== 1) {
			const asset = assetSupplyInfo[i].unwrap();
			const supply_bn = BigInt(asset.supply.toString());
			const supply = formatToken(supply_bn, decimals);
			lines.push([name, symbol, token, supply]);
		}
	}

	return lines;
}

function convertToLittleEndian(hexValue: string): number {
	if (!hexValue.startsWith("0x")) {
		throw new Error('Invalid hex format. The value must start with "0x".');
	}

	// Remove the "0x" prefix
	const cleanHex = hexValue.slice(2);

	// Ensure the hex string has an even number of characters
	if (cleanHex.length % 2 !== 0) {
		throw new Error("Invalid hex length. The hex string must have an even number of characters.");
	}

	// Split into bytes, reverse the byte order, and join back into a string
	const littleEndianHex = cleanHex.match(/../g)?.reverse().join("");
	if (!littleEndianHex) {
		throw new Error("Failed to process the hex value.");
	}

	// Convert the Little Endian hex string to a number
	return parseInt(littleEndianHex, 16);
}

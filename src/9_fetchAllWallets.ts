import "@therootnetwork/api-types";
import { ApiPromise } from "@polkadot/api";
import { getApiOptions, getPublicProvider } from "@therootnetwork/api";

import { formatToken } from "./utils";
import { setTimeout } from "node:timers/promises";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { stringify } from "csv-stringify/sync";
import { ApiDecoration } from "@polkadot/api/types";
import { encodeAddress } from "@polkadot/util-crypto";

async function main() {
	const api = await ApiPromise.create({
		...getApiOptions(),
		...getPublicProvider("root"),
	});

	const lines = [];

	const wallets = await fetchAllWallet(api);
	for (const wallet of wallets) {
		lines.push([wallet.account_id, wallet.free_balance, wallet.reserved_balance]);
	}

	const output = stringify([["Wallet address", "Free balance", "Reserved balance"], ...lines]);
	writeFileSync(resolve(`${__dirname}/../data/9_all_wallets.csv`), output, { flag: "w+" });
}

main().then(() => process.exit(0));

async function fetchAllWallet(api: ApiDecoration<"promise">) {
	let limit = 1000;
	let result = [];
	let last_key = "";
	let hasMore = true;

	while (hasMore) {
		let query = await api.query.system.account.entriesPaged({
			args: [],
			pageSize: limit,
			startKey: last_key,
		});

		if (query.length < limit) {
			hasMore = false;
		}

		for (const user of query) {
			const account_id = encodeAddress(user[0].slice(-32));
			const free_balance = user[1].data.free.toString();
			const reserved_balance = user[1].data.reserved.toString();
			const balance_bn = BigInt(free_balance) + BigInt(reserved_balance);
			if (balance_bn > 0n) {
				result.push({
					account_id,
					free_balance: formatToken(BigInt(free_balance), 6),
					reserved_balance: formatToken(BigInt(reserved_balance), 6),
				});
			}
			last_key = user[0].toString();
		}
		console.log(`Fetched ${result.length} wallets`);
		await setTimeout(250);
	}

	return result;
}

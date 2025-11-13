import "@therootnetwork/api-types";
import { retrieveEraBlockRanges } from "./utils";
import { setTimeout } from "node:timers/promises";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { stringify } from "csv-stringify/sync";

async function main() {
	const blockRanges = await retrieveEraBlockRanges();
	const lines = [];

	for (const blockRange of blockRanges) {
		const eraIndex = blockRange.eraIndex;
		const range = [blockRange.blockStart, blockRange.blockEnd] as [string, string];
		console.log(`Processing range: ${range[0]}-${range[1]}, era: ${eraIndex}`);
		const substrate = await fetchSubstrateCalls(range);
		const evm = await fetchEVMCalls(range);
		const activeSubstrateWallets = Object.keys(substrate.active).length;
		const activeEVMWallets = Object.keys(evm.active).length;
		const totalTransactions = substrate.extrinsics.length + evm.transactions.length;
		const totalCalls = substrate.calls.length;

		lines.push([
			eraIndex,
			...range,
			activeSubstrateWallets + activeEVMWallets,
			eraIndex <= 450 ? totalTransactions + totalCalls : totalCalls + evm.transactions.length,
		]);

		await setTimeout(250);
	}

	const output = stringify([
		["Era Index", "From Block", "To Block", "Active Wallets", "Transactions"],
		...lines,
	]);
	writeFileSync(resolve(`${__dirname}/../data/1_era_active_wallets.csv`), output, { flag: "w+" });
}

main().then(() => process.exit(0));

async function fetchSubstrateCalls(blockRange: [string, string]) {
	const endpoint = "https://rootnet-mainnet.hasura.app/v1/graphql";
	const {
		data: {
			archive: { block: blocks },
		},
	} = await fetch(endpoint, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			query: `
	{
	  archive {
	    block(where: {height: {_gte: ${blockRange[0]}}, _and: {height: {_lte: ${blockRange[1]}}, extrinsics: {signature: {_is_null: false}}}, extrinsics: {}}, order_by: {height: desc}) {
	      height
	      timestamp
	      extrinsics {
	        from: signature
	        id
	      }
				calls {
					name
					origin
				}
	    }
	  }
	}
	`,
		}),
	}).then((res) => res.json());

	const extrinsics = blocks
		.map((block: { extrinsics: any }) => block.extrinsics)
		.flat()
		.filter((extrinsic: { from: string }) => !!extrinsic.from)
		.map((extrinsic: { from: { address: any } }) => {
			const {
				from: { address: from },
			} = extrinsic;
			return { ...extrinsic, from };
		});
	const calls = blocks
		.map((block: { calls: any }) => block.calls)
		.flat()
		.filter(
			(call: { origin?: { value?: { __kind?: string } } }) =>
				call?.origin?.value && call.origin.value.__kind !== "None"
		);
	const active = (extrinsics as { from: string }[]).reduce(
		(active, item) => {
			if (!active[item.from]) active[item.from] = 0;
			active[item.from] += 1;
			return active;
		},
		{} as Record<string, any>
	);
	return { extrinsics, calls, active };
}

async function fetchEVMCalls(blockRange: [string, string]) {
	const endpoint =
		"https://mongo-rest-api.au.prod.rootnet.app/ingestor/transactions/txInBlockRange";
	const rangeObj = { fromBlock: parseInt(blockRange[0]), toBlock: parseInt(blockRange[1]), limit: 100 };

	const response = await fetch(endpoint, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
		},
		body: JSON.stringify(rangeObj),
	});
	const transactions = await response.json();
	if (!transactions) return;

	const active = (transactions as { from: string }[]).reduce(
		(active, item) => {
			if (!active[item.from]) active[item.from] = 0;
			active[item.from] += 1;

			return active;
		},
		{} as Record<string, any>
	);

	return { transactions, active };
}

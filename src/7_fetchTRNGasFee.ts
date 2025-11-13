import { retrieveEraBlockRanges } from "./utils";
import { setTimeout } from "node:timers/promises";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { stringify } from "csv-stringify/sync";

async function main() {
	const blockRanges = await retrieveEraBlockRanges();
	const lines = [];

	for (const blockRange of blockRanges) {
		const { eraIndex, blockStart, blockEnd } = blockRange;
		// Split the range into smaller chunks
		const smallerRanges = splitBlockRange(Number(blockStart), Number(blockEnd), 4);
		for (const [start, end] of smallerRanges) {
			const { totalGasFee } = await fetchGasFeeTotal([start, end]);
			console.log(`Processing range: ${start}-${end}, era: ${eraIndex}`);
			lines.push([eraIndex, start, end, totalGasFee]);
			await setTimeout(5000);
		}
	}

	const output = stringify([["Era Index", "From Block", "To Block", "Total Gas Fee"], ...lines]);
	writeFileSync(resolve(`${__dirname}/../data/7_era_trn_gas_fee.csv`), output, {
		flag: "w+",
	});
}

main().then(() => process.exit(0));

// Helper function to split the block range into smaller chunks
const splitBlockRange = (
	blockStart: number,
	blockEnd: number,
	parts: number
): [number, number][] => {
	const step = Math.ceil((blockEnd - blockStart + 1) / parts); // Calculate the step size for each range
	const ranges: [number, number][] = [];

	for (let i = 0; i < parts; i++) {
		const start = blockStart + i * step;
		const end = Math.min(blockEnd, start + step - 1);
		ranges.push([start, end]);
	}

	return ranges;
};

async function fetchGasFeeTotal(blockRange: [number, number]) {
	const endpoint = "https://rootnet-mainnet.hasura.app/v1/graphql";
	const {
		data: {
			archive: { event: events },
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
    event(where: {name: {_eq: "AssetsExt.InternalDeposit"}, args: {_contains: {who: "0x6d6f646c7478666565706f740000000000000000", assetId:2}}, block: {height: {_gte: ${blockRange[0]}}, _and: {height: {_lte: ${blockRange[1]}}}}}, order_by: {block_id: desc}) {
      args
    }
  }
}
	`,
		}),
	}).then(
		(res) =>
			res.json() as unknown as {
				data: { archive: { event: { args: { amount: string } }[] } };
			}
	);

	// Extract amounts from events
	const amounts = events.map((event) => BigInt(event.args.amount));

	// Calculate the total gas fee
	const totalGasFee = amounts.reduce((total, amount) => total + amount, 0n);

	// Convert total gas fee to the desired precision
	return {
		totalGasFee: Number((totalGasFee * 10000n) / BigInt(10 ** 6)) / 10000,
	};
}

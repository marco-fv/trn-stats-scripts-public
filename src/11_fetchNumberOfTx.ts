import { retrieveEraBlockRanges } from "./utils";
import { setTimeout } from "node:timers/promises";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { stringify } from "csv-stringify/sync";
import { count } from "node:console";

async function main() {
	const blockRanges = await retrieveEraBlockRanges();
	const lines = [];
	const startBlock = blockRanges[0].blockStart;
	const endBlock = blockRanges[blockRanges.length - 1].blockEnd;
	const numberOfTransfer = await fetchNumberOfTransfer([startBlock, endBlock]);

	lines.push([startBlock, endBlock, numberOfTransfer]);

	const output = stringify([["From Block", "To Block", "Total Number of Transfer"], ...lines]);
	writeFileSync(resolve(`${__dirname}/../data/11_number_of_tx.csv`), output, {
		flag: "w+",
	});
}

main().then(() => process.exit(0));

async function fetchNumberOfTransfer(blockRange: [number, number]) {
	const endpoint = "https://rootnet-mainnet.hasura.app/v1/graphql";
	const {
		data: {
			balances: {
				transfer_aggregate: {
					aggregate: { count },
				},
			},
		},
	} = await fetch(endpoint, {
		method: "POST",
		headers: {
			"Content-Type": "application/json",
		},
		body: JSON.stringify({
			query: `
{
  balances {
    transfer_aggregate(where: {block_number: {_gte: ${blockRange[0]}}, _and: {block_number: {_lte: ${blockRange[1]}}}}) {
      aggregate {
        count
      }
    }
  }
}
	`,
		}),
	}).then(
		(res) =>
			res.json() as unknown as {
				data: { balances: { transfer_aggregate: { aggregate: { count: number } } } };
			}
	);

	// Convert total gas fee to the desired precision
	return count;
}

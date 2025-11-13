import "@therootnetwork/api-types";
import { ApiPromise } from "@polkadot/api";
import { getApiOptions, getPublicProvider } from "@therootnetwork/api";

import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { stringify } from "csv-stringify/sync";
import { ApiDecoration } from "@polkadot/api/types";
import { formatToken } from "./utils";

const PoolTokens = [
	1, //Root
	2, // XRP
	3, // Vortex
	1124, //ETH
	2148, //SYLO
	3172, //USDC
	4196, //ASTO
	6244, // Tether USD
	56420, // Wrapped IFT
	58468, // Daddy
	64612, // WOOT
	68708, //Wrapped BITCOIN
	70756, //BUTTPLUGS
	72804, // HOTDOGKING
	62564, // SHAKING
	61540, // PORKJET
	80996, // snot
	88164, // DWR
	90212, // ASM
	96356, // REX
	98404, // 30MM
	107620, // AARON
	106596, // PRYSM
	79972, // Porkjet
	121956, // ZRP
	125028, // PEEPO
	130148, // GOLD
	131172, // OOZE
	132196, // GEMS
	129124, // ALLOY
	128100, // STONE
	142436, // DCC
];

const liquidityPools = [
	[1, 2], // Root-XRP
	[1, 3], // Root-Vortex
	[1, 3172], // Root-USDC
	[1, 1124], // Root-ETH
	[1, 4196], // Root-ASTO
	[1, 2148], // Root-SYLO
	[1, 6244], // Root-USDT
	[1, 56420], // Root-WIF
	[1, 58468], // Root-Daddy
	[1, 64612], // Root-WOOT
	[1, 70756], // Root-BUTTPLUGS
	[1, 72804], // Root-HOTDOGKING
	[1, 62564], // Root-SHAKING
	[1, 61540], // Root-Porkjet
	[1, 80996], // Root-Snot
	[1, 88164], // Root-DWR
	[1, 90212], // Root-ASM
	[1, 107620], // Root-AARON
	[1, 106596], // Root-PRYSM
	[1, 98404], // Root-30MM
	[1, 79972], // Root-Porkjet
	[1, 121956], // Root-ZRP
	[1, 125028], // Root-PEEPO
	[1, 130148], // Root-GOLD
	[1, 131172], // Root-OOZE
	[1, 132196], // Root-GEMS
	[1, 129124], // Root-ALLOY
	[1, 128100], // Root-STONE
	[1, 142436], // Root-DCC
	[2, 4196], // XRP-ASTO
	[2, 2148], // XRP-SYLO
	[2, 3172], // XRP-USDC
	[2, 3], // XRP-Vortex
	[2, 1124], // XRP-ETH
	[2, 3172], // XRP-USDC
	[2, 6244], // XRP-USDT
	[2, 68708], // XRP-WBTC
	[2, 72804], // XRP-HOTDOGKING
	[2, 62564], // XRP-SHAKING
	[2, 96436], // XRP-REX
	[2, 98404], // XRP-30MM
	[2, 106596], // XRP-PRYSM
	[2, 121956], // XRP-ZRP
	[2, 125028], // XRP-PEEPO
	[3, 4196], // Vortex-ASTO
	[3, 2148], // Vortex-SYLO
	[3, 6244], // Vortex-USDT
	[3, 106596], // Vortex-PRYSM
	[3172, 6244], // USDC-USDT
	[3172, 4196], // USDC-ASTO
	[2148, 4196], // SYLO-ASTO
	[2148, 6244], // SYLO-USDT
	[2148, 106596], // SYLO-PRYSM
	[4196, 6244], // ASTO-USDT
	[4196, 106596], // ASTO-PRYSM
	[4196, 98404], // ASTO-30MM
	[6244, 106596], // USDT-PRYSM
];

async function main() {
	const api = await ApiPromise.create({
		...getApiOptions(),
		...getPublicProvider("root"),
	});

	const lines = [];

	const tvl = await fetchLiquidityPools(api);
	lines.push([tvl.Root, tvl.XRP, tvl.Vortex, tvl.ETH, tvl.SYLO, tvl.USDC, tvl.ASTO, tvl.USDT]);

	const output = stringify([
		[
			"TVL-Root",
			"TVL-XRP",
			"TVL-Vortex",
			"TVL-ETH",
			"TVL-SYLO",
			"TVL-USDC",
			"TVL-ASTO",
			"TVL-USDT",
		],
		...lines,
	]);
	writeFileSync(resolve(`${__dirname}/../data/8_amm_tvl.csv`), output, { flag: "w+" });
}

main().then(() => process.exit(0));

type TokenSymbol = "Root" | "XRP" | "Vortex" | "ETH" | "SYLO" | "USDC" | "ASTO" | "USDT";

type TVL = Record<TokenSymbol, bigint>;

const tokenMapping: Record<number, TokenSymbol> = {
	1: "Root",
	2: "XRP",
	3: "Vortex",
	1124: "ETH",
	2148: "SYLO",
	3172: "USDC",
	4196: "ASTO",
	6244: "USDT",
} as const;

async function fetchLiquidityPools(api: ApiDecoration<"promise">) {
	const result = await api.query.dex.liquidityPool.multi(liquidityPools);

	// Initialize the TVL object with all token types set to 0n
	const tvl: TVL = Object.fromEntries(Object.values(tokenMapping).map((key) => [key, 0n])) as TVL;

	// Helper function to add token amounts to the TVL
	const addToTvl = (token: number, amount: any) => {
		const key = tokenMapping[token];
		if (key) {
			tvl[key] += BigInt(amount.toString());
		}
	};

	// Process each liquidity pool
	for (let i = 0; i < result.length; i++) {
		const [token1, token2] = liquidityPools[i];
		const [token1Amount, token2Amount] = result[i];

		addToTvl(token1, token1Amount);
		addToTvl(token2, token2Amount);
	}

	return {
		Root: formatToken(tvl.Root, 6),
		XRP: formatToken(tvl.XRP, 6),
		Vortex: formatToken(tvl.Vortex, 6),
		ETH: formatToken(tvl.ETH, 18),
		SYLO: formatToken(tvl.SYLO, 18),
		USDC: formatToken(tvl.USDC, 6),
		ASTO: formatToken(tvl.ASTO, 18),
		USDT: formatToken(tvl.USDT, 6),
	};
}

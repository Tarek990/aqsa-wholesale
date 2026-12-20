// Money helpers. The database stores piasters (integers); the API speaks pounds.

export const toPiasters = (pounds: number) => Math.round(pounds * 100);
export const toPounds = (piasters: number) => Math.round(piasters) / 100;

// Percent (0–100, up to 2 decimals) <-> basis points (0–10000).
export const toBp = (pct: number) => Math.round(pct * 100);
export const toPct = (bp: number) => bp / 100;

// Price after discount, rounded to the nearest piaster.
export const applyDiscount = (piasters: number, bp: number) => Math.round((piasters * (10000 - bp)) / 10000);

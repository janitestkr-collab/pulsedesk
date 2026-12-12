import { quoteRusd, verifyRusdSettlement } from "../packages/shared/dist/index.js";

// Private input on stdin only. Never log transcripts, credentials, hashes or preimages.
try {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > 2 * 1024 * 1024) throw new RangeError();
    chunks.push(chunk);
  }
  const { expertId, slices, entries } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const quote = quoteRusd(expertId, slices);
  const result = await verifyRusdSettlement(quote, entries);
  console.log(JSON.stringify({ ...result, asset: quote.asset, sourceAuthenticated: false }));
  if (!result.valid) process.exitCode = 1;
} catch {
  console.error("Invalid input. Provide a quoted expert, interval count and records on stdin (2 MiB maximum).");
  process.exitCode = 2;
}

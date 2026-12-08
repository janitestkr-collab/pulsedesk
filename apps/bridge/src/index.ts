import { createBridgeServer } from "./server.js";

const bridge = createBridgeServer();

bridge
  .start()
  .then(async () => {
    console.log(`[PulseDesk Bridge] Listening on ${bridge.bridgeUrl}`);
    console.log(
      `[PulseDesk Bridge] nodeA=${bridge.engine.nodeA.rpcUrl} | nodeB=${bridge.engine.nodeB.rpcUrl}`,
    );
    try {
      const status = await bridge.engine.getStatus();
      console.log(
        `[PulseDesk Bridge] Connected to fnn v${status.nodeA.version} | channel=${status.channel.channelId.slice(0, 14)}... | local=${status.channel.localBalanceCkb} CKB | remote=${status.channel.remoteBalanceCkb} CKB`,
      );
    } catch (err) {
      console.warn(
        `[PulseDesk Bridge] Started in standby (local fnn nodes not ready yet): ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  })
  .catch((err) => {
    console.error("[PulseDesk Bridge] Fatal startup error:", err);
    process.exit(1);
  });

const shutdown = async () => {
  console.log("\n[PulseDesk Bridge] Shutting down...");
  await bridge.close();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

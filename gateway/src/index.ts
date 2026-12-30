import "dotenv/config";
import { GatewayServer } from "./gatewayServer";
import { loadConfig } from "./config";

let config;
try {
  config = loadConfig();
} catch (err) {
  console.error((err as Error).message);
  process.exit(1);
}

const server = new GatewayServer(
  parseInt(process.env.PORT ?? "5001", 10),
  config
);
server.listen();

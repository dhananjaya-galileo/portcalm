import express, { Application, Request, Response, NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import { createProxyMiddleware, Options } from "http-proxy-middleware";
import { IncomingMessage, ServerResponse, ClientRequest } from "http";
import { GatewayConfig } from "./config";
import { globalLimiter, authLimiter, otpLimiter } from "./rateLimiter";

export class GatewayServer {
  private app: Application;
  private port: number;
  private config: GatewayConfig;

  constructor(port: number, config: GatewayConfig) {
    this.config = config;
    this.app = express();
    this.port = Number(process.env.PORT) || port;
    this.initializeMiddleware();
  }

  private initializeMiddleware(): void {
    // CORS
    this.app.use(
      cors({
        origin: this.config.frontendOrigins,
        credentials: true,
      })
    );

    // Security headers
    this.app.use(helmet());

    // Rate limiting — route-specific first, then global
    this.app.use("/api/auth", authLimiter);
    this.app.use("/api/otp", otpLimiter);
    this.app.use(globalLimiter);

    // Logging
    this.app.use((req: Request, res: Response, next: NextFunction) => {
      console.log(`[Gateway] ${req.method} ${req.url}`);
      next();
    });

    // Proxy
    const proxyOptions: Options<IncomingMessage, ServerResponse> = {
      target: this.config.targetUrl,
      changeOrigin: true,
      on: {
        proxyReq: (
          proxyReq: ClientRequest,
          req: IncomingMessage,
          res: ServerResponse
        ) => {
          proxyReq.setHeader("x-gateway-secret", this.config.gatewaySecret);
        },
      },
    };

    this.app.use("/", createProxyMiddleware(proxyOptions));
  }

  public listen(): void {
    this.app.listen(this.port, () => {
      console.log(`Gateway running on http://localhost:${this.port}`);
    });
  }
}

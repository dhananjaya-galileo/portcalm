import express, { Application, Request, Response, NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { createServer, Server as HttpServer } from "http"; // Import createServer

import { ENV } from "./config/env";
import { MorganLogger } from "./utils/morgan";
import { Logger } from "./utils/logger";
import apiRoutes from "./routes/index";
import globalErrorHandler from "./middlewares/error.middleware";
import { requestContextMiddleware } from "./middlewares/requestContext.middleware";
import { redactUrl } from "./utils/redactUrl";
import { useCloudflareClientIp } from "./middlewares/clientIp.middleware";
import { swaggerSpec } from "./config/swagger";
import { requireGatewaySecret } from "./middlewares/gatewaySecret.middleware";
import path from "path";
import { resolveCorsOrigins } from "./config/corsOrigins";

export class App {
  public app: Application;
  private logger: Logger;
  private httpServer: HttpServer; // Add httpServer property

  constructor() {
    this.app = express();
    this.logger = Logger.getInstance();
    this.setupMiddlewares();
    this.setupRoutes();
    this.setupErrorHandlers();

    // Create HTTP server but DON'T start listening yet
    this.httpServer = createServer(this.app);
  }

  /**
   * Setup all middleware
   */
  private setupMiddlewares(): void {

    this.app.set("trust proxy", 1);
    // Real client address behind Cloudflare (off unless TRUST_CF_CONNECTING_IP=true)
    this.app.use(useCloudflareClientIp(ENV.TRUST_CF_CONNECTING_IP));
    // Security middleware
    this.app.use(helmet());

    this.app.use(
      '/assets',                               // or '/static', '/images' – your choice
      (_req: Request, res: Response, next: NextFunction) => {
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        next();
      },
      express.static(path.join(__dirname, '../public'), {
        maxAge: '365d',                        // cache aggressively
        immutable: true,
        etag: true,
      })
    );

    // CORS configuration
    this.app.use(
      cors({
        // Always an explicit list (see config/corsOrigins.ts): never `true` or "*"
        // together with credentials, in any environment.
        origin: resolveCorsOrigins(ENV.CORS_ORIGIN, ENV.FRONTEND_URL, ENV.isDevelopment),
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allowedHeaders: [
          "Content-Type",
          "Authorization",
          "X-Requested-With",
          "auth-token",
        ],
        credentials: true,
        maxAge: 86400,
      }),
    );

    // Body parsers
    this.app.use(
      express.json({
        limit: ENV.BODY_SIZE_LIMIT || "10mb",
      }),
    );
    this.app.use(
      express.urlencoded({
        extended: true,
        limit: ENV.BODY_SIZE_LIMIT || "10mb",
      }),
    );

    // Request logging
    this.app.use(MorganLogger.getMiddleware());

    // Initialise AsyncLocalStorage context for every request.
    // Auth middleware will fill in the user fields after JWT verification.
    this.app.use(requestContextMiddleware);

    // Request logger middleware
    this.app.use((req: Request, _res: Response, next: NextFunction) => {
      this.logger.info(`${req.method} ${redactUrl(req.url)}`, {
        ip: req.ip,
        userAgent: req.get("user-agent"),
      });
      next();
    });

    // this is only for the sever response from the gateway and its block the request from the browser
    if (ENV.isProduction) {
      this.app.use(requireGatewaySecret(ENV.GATEWAY_SECRET));
    }
  }

  /**
   * Setup all routes
   */
  private setupRoutes(): void {
    // Health check
    this.app.get("/health", (_req, res) => {
      res.status(200).json({
        status: "UP",
        service: "sonar-backend",
        environment: ENV.NODE_ENV,
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        memory: process.memoryUsage(),
      });
    });

    // Root info
    this.app.get("/", (_req, res) => {
      res.status(200).json({
        service: "Sonar Backend API",
        version: "1.0.0",
        environment: ENV.NODE_ENV,
        status: "operational",
        documentation: ENV.isDevelopment ? "/api-docs" : null,
        endpoints: {
          health: "/health",
          api: "/api/v1",
          status: "/status",
        },
        timestamp: new Date().toISOString(),
      });
    });

    // Status endpoint
    this.app.get("/status", (_req, res) => {
      res.json({
        status: "OK",
        service: "Sonar HR System",
        version: "1.0.0",
        environment: ENV.NODE_ENV,
        nodeVersion: process.version,
        platform: process.platform,
        memory: {
          rss: `${Math.round(process.memoryUsage().rss / 1024 / 1024)} MB`,
          heapTotal: `${Math.round(
            process.memoryUsage().heapTotal / 1024 / 1024,
          )} MB`,
          heapUsed: `${Math.round(
            process.memoryUsage().heapUsed / 1024 / 1024,
          )} MB`,
        },
        uptime: `${Math.round(process.uptime())} seconds`,
        timestamp: new Date().toISOString(),
      });
    });

    // API routes
    this.app.use("/api/v1", apiRoutes);

    // Development-only docs
    if (ENV.isDevelopment) {
      // Existing HTML docs (kept)
      this.app.get("/api-docs", (_req, res) => {
        res.send(`
          <html>
            <head>
              <title>Sonar API Documentation</title>
              <style>
                body { font-family: Arial, sans-serif; margin: 40px; }
              </style>
            </head>
            <body>
              <h1>📚 Sonar API Documentation</h1>
              <p>Swagger UI available at <b>/api-docs/swagger</b></p>
            </body>
          </html>
        `);
      });

      // ✅ Swagger UI (added)
      this.app.use(
        "/api-docs/swagger",
        swaggerUi.serve,
        swaggerUi.setup(swaggerSpec, {
          explorer: true,
          customSiteTitle: "Sonar API Docs (Swagger)",
        }),
      );
    }
  }

  /**
   * Setup error handlers (must be last)
   */
  private setupErrorHandlers(): void {
    this.app.use(globalErrorHandler);
  }

  /**
   * Get the HTTP server instance (for Socket.IO)
   */
  public getHttpServer(): HttpServer {
    return this.httpServer;
  }

  /**
   * Start the Express server
   */
  public start(): HttpServer {
    const server = ENV.isDevelopment
      ? this.httpServer.listen(ENV.PORT)
      : this.httpServer.listen(ENV.PORT, process.env.GATEWAY_IP || "127.0.0.1");

    server.on("error", (error: NodeJS.ErrnoException) => {
      if (error.code === "EADDRINUSE") {
        this.logger.error(`Port ${ENV.PORT} is already in use`);
      } else {
        this.logger.error("Server error:", error);
      }
      process.exit(1);
    });

    return this.httpServer;
  }

  /**
   * Get the Express app instance
   */
  public getApp(): Application {
    return this.app;
  }
}
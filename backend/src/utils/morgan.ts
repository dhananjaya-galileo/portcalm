// src/utils/morgan.ts

import morgan, { StreamOptions } from "morgan";
import { RequestHandler } from "express"; // <-- This is the correct type
import { Logger } from "./logger";
import { redactUrl } from "./redactUrl";

export class MorganLogger {
  // Use Express's RequestHandler type instead of morgan.Middleware
  private static instance: RequestHandler;

  private constructor() {
    // Prevent direct instantiation
  }

  public static getMiddleware(): RequestHandler {
    if (!MorganLogger.instance) {
      const logger = Logger.getInstance().getWinstonLogger();

      const stream: StreamOptions = {
        write: (message: string) => {
          // morgan adds a newline, trim it to avoid double newlines
          logger.info(message.trim());
        },
      };

      // Custom format: includes IP in both dev and production
      // :remote-addr :method :url :status :response-time ms - :res[content-length]
      const format =
        process.env.NODE_ENV === "production"
          ? ":remote-addr :method :url :status :response-time ms - :res[content-length] \":referrer\" \":user-agent\""
          : ":remote-addr :method :url :status :response-time ms - :res[content-length]";

      // never write ?token= / ?key= values to the logs
      morgan.token("url", (req: any) => redactUrl(req.originalUrl || req.url));

      // morgan returns a RequestHandler when called with options
      MorganLogger.instance = morgan(format, { stream });
    }

    return MorganLogger.instance;
  }
}

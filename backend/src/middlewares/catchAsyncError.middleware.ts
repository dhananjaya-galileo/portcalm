// catchAsyncError.ts
import { NextFunction, Request, Response } from "express";
import { Logger } from "../utils/logger";

const logger = Logger.getInstance();

// Big ASCII ERROR banner made only with |, -, _
const ERROR_BANNER = `                        
@@@@@@@@  @@@@@@@   @@@@@@@    @@@@@@   @@@@@@@   
@@@@@@@@  @@@@@@@@  @@@@@@@@  @@@@@@@@  @@@@@@@@  
@@!       @@!  @@@  @@!  @@@  @@!  @@@  @@!  @@@  
!@!       !@!  @!@  !@!  @!@  !@!  @!@  !@!  @!@  
@!!!:!    @!@!!@!   @!@!!@!   @!@  !@!  @!@!!@!   
!!!!!:    !!@!@!    !!@!@!    !@!  !!!  !!@!@!    
!!:       !!: :!!   !!: :!!   !!:  !!!  !!: :!!   
:!:       :!:  !:!  :!:  !:!  :!:  !:!  :!:  !:!  
 :: ::::  ::   :::  ::   :::  ::::: ::  ::   :::  
: :: ::    :   : :   :   : :   : :  :    :   : :  
`;

export class AsyncErrorHandler {
  static wrap(
    theFunc: (req: Request, res: Response, next: NextFunction) => Promise<any>
  ) {
    return async (req: Request, res: Response, next: NextFunction) => {
      try {
        await Promise.resolve(theFunc(req, res, next));
      } catch (error) {
        const termWidth = process.stdout.columns || 80;
        const bottomBar = "─".repeat(termWidth);

        const functionName = theFunc.name || "anonymous function";
        const timestamp = new Date().toISOString();

        let stackSnippet = "";
        if (error instanceof Error && error.stack) {
          const stackLines = error.stack.split("\n").map((line) => line.trim());
          stackSnippet = stackLines.slice(1, 4).join(" | ");
        }

        // Detect error code if available (some errors have .code or .statusCode)
        const errorCode =
          (error && (error as any).code) || (error as any).statusCode || "N/A";

        // Compose the full error log
        const logMessage = `


${ERROR_BANNER}

🕒 Timestamp       : ${timestamp}
🌐 Request         : ${req.method} ${req.originalUrl}
📦 Body            : ${JSON.stringify(req.body, null, 2)}
🔑 Params          : ${JSON.stringify(req.params, null, 2)}
🔍 Query           : ${JSON.stringify(req.query, null, 2)}
🌍 IP              : ${req.ip}
👤 User            : ${req.user ? `ID: ${(req.user as any).id} | Role: ${(req.user as any).role}` : "unauthenticated"}
🧾 Headers         : Content-Type: ${req.headers["content-type"] || "N/A"} | Auth: ${req.headers["authorization"] ? "present" : "absent"}
⚙️  Function        : ${functionName}
❗ Message         : ${error instanceof Error ? error.message : String(error)}
🔢 Code            : ${errorCode}
🧩 Stack (preview) : ${stackSnippet}
📜 Full Stack      :
    ${
      error instanceof Error && error.stack
        ? error.stack
        : "No stack trace available"
    }
    ${bottomBar}`;

        logger.error(logMessage);
        // console.log("logMessage :", logMessage)

        next(error);
      }
    };
  }
}

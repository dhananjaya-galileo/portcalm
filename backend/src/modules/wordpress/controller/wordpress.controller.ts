import { Request, Response } from "express";
import { randomInt } from "crypto";
import {
  syncWordPressUser,
  generatePassword,
} from "../../../services/wordpress.service";
import { emailQueueService } from "../../../services/queues/emailQueue.service";
import { ENV } from "../../../config/env";
import { Logger } from "../../../utils/logger";

const logger = Logger.getInstance();

export class WordpressController {
  public approveCandidate = async (req: Request, res: Response): Promise<void> => {
    const body = req.body ?? {};
    const email = typeof body.email === "string" ? body.email.trim() : "";

    if (!email || !email.includes("@")) {
      res.status(400).json({ error: "A valid email is required" });
      return;
    }

    try {
      // Never trust role / credentials from the request body.
      const {
        role: _role,
        roles: _roles,
        wp_role: _wpRole,
        password: _password,
        username: _username,
        ...safe
      } = body;

      const username =
        email.split("@")[0].replace(/\+/g, "_") + randomInt(100000);
      const password = generatePassword();

      const result = await syncWordPressUser({ ...safe, email, username, password });

      // The password only applies when the WP user is created.
      if (result.isNewUser) {
        await emailQueueService.queueWordPressCredentials({
          email,
          username,
          password,
          loginUrl: `${ENV.WP_URL}/wp-login.php`,
        });
      }

      res.status(200).json({
        success: result.errors.length === 0,
        isNewUser: result.isNewUser,
        steps: result.steps,
        errors: result.errors,
      });
    } catch (error: any) {
      logger.error("WordPress approve failed", {
        status: error?.response?.status,
        message: error?.message,
      });
      res.status(502).json({ error: "Failed to sync candidate to CALM" });
    }
  };
}
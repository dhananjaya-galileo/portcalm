// import { NextFunction, Request, Response } from "express";
// import { AuthService } from "../services/auth.service";

// export class AuthController {
//   static async forgotPassword(email: string) {
//     // Returns nothing, throws if error
//     const resetLink = await AuthService.forgotPassword(email);
//     return {
//       message: "If this email exists, a reset link has been sent.",
//       resetLink,
//     };
//   }

//   static async resetPassword(
//     email: string,
//     token: string,
//     newPassword: string
//   ) {
//     await AuthService.resetPassword(email, token, newPassword);
//     return { message: "Password has been reset successfully." };
//   }

//   static async login(req: Request,
//       res: Response,
//       next: NextFunction) : Promise<any> {
//     const { email, password } = req.body;

//     const { user, token, permissions } = await AuthService.login({
//       email,
//       password,
//     });

//     return {
//       success: true,
//       message: "Login successful",
//       data: {
//         token,
//         user: {
//           id: user.id,
//           publicId: user.publicId,
//           name: user.name,
//           email: user.email,
//           role: user.role,
//           divisionId: user.divisionId,
//           isActive: user.isActive,
//         },
//         permissions,
//       },
//     };
//   }
// }

import { Request, Response, NextFunction } from "express";
import { AuthService } from "../services/auth.service";
import ErrorHandler from "../../../middlewares/errorHandler.middleware";
import { UserRequest } from "../../../types/express";
import {
  isTurnstileEnabled,
  verifyTurnstileToken,
} from "../../../security/turnstile.service";
import { ENV } from "../../../config/env";
import { getCookieValue } from "../../../utils/cookie";

const AUTH_COOKIE_NAME = "auth_token";

function setAuthCookie(res: Response, token: string, tokenExpiresAt: number) {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: ENV.isProduction,
    sameSite: "strict",
    path: "/",
    maxAge: tokenExpiresAt - Date.now(),
  });
}

function getAuthToken(req: Request): string | undefined {
  return (
    getCookieValue(req, AUTH_COOKIE_NAME) ||
    (req.headers["auth-token"] as string)
  );
}

export class AuthController {
  static async checkZohoLoginHint(email: string) {
    const result = await AuthService.checkZohoLoginHint(email);
    return {
      success: true,
      data: result,
    };
  }

  static async forgotPassword(email: string) {
    // Returns nothing, throws if error
    const resetLink = await AuthService.requestPasswordReset(email);
    // Same answer whether or not the email has an account.
    return {
      success: true,
      message: "If this email has an account, a password reset link has been sent to it",
      ...(resetLink ? { resetLink } : {}),
    };
  }

  static async resetPassword(
    // email: string,
    token: string,
    newPassword: string
  ) {
    await AuthService.resetPassword(token, newPassword);
    return { success: true, message: "Password has been reset successfully." };
  }

  static async login(
    req: Request,
    res: Response,
    _next: NextFunction
  ): Promise<any> {
    const { email, password, rememberMe, turnstileToken } = req.body;

    if (isTurnstileEnabled()) {
      if (!turnstileToken) {
        throw new ErrorHandler("Captcha verification is required", 400);
      }

      const isValidCaptcha = await verifyTurnstileToken(
        turnstileToken,
        req.ip,
      );

      if (!isValidCaptcha) {
        throw new ErrorHandler(
          "Captcha verification failed. Please try again.",
          400,
        );
      }
    }

    const { user, token, tokenExpiresAt, modules, userExistInDivision } =
      await AuthService.login({
        email,
        password,
        rememberMe: !!rememberMe,
      });

    setAuthCookie(res, token, tokenExpiresAt);

    return {
      success: true,
      message: "Login successful",
      data: {
        tokenExpiresAt,
        user: {
          id: user.id,
          publicId: user.publicId,
          name: user.name,
          email: user.email,
          role: user.role,
          divisionId: user.divisionId,
          isActive: user.isActive,
        },
        userExistInDivision,
        modules,
      },
    };
  }

  static async fetchEmail(req: Request) {
    const { id: resetToken } = req.params;
    const email = await AuthService.fetchEmail(resetToken);
    return {
      success: true,
      email: email,
    };
  }

  static async createUser(
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<any> {
    try {
      const creator = (req as any).user;
      const {
        name,
        email,
        password,
        phone,
        team,
        permissions,
        divisionId,
        role,
      } = req.body;

      const user = await AuthService.createUser({
        dto: {
          name,
          email,
          password,
          phone,
          team,
          divisionId,
          role,
        },
        creator,
        permissions,
      });

      // Password reset email is no longer sent automatically inside
      // AuthService.createUser — this is the one caller that still needs it,
      // so trigger it explicitly here. Non-blocking: if the email fails to
      // queue, the user account was still created successfully.
      try {
        await AuthService.forgotPassword(user.email);
      } catch (resetErr) {
        console.error(
          `Failed to queue password reset email for newly created user ${user.id} (${user.email}):`,
          resetErr,
        );
      }

      return {
        success: true,
        data: {
          id: user.id,
          publicId: user.publicId,
          name: user.name,
          email: user.email,
          role: user.role,
          divisionId: user.divisionId,
          createdAt: user.createdAt,
        },
        message: "User created successfully. Password reset email sent.",
      };
    } catch (error) {
      return next(error);
    }
  }

  static async me(req: Request) {
    const userId = (req as UserRequest).user.id;

    const user = await AuthService.getMe(userId);

    if (!user) {
      throw new ErrorHandler("User not found", 400);
    }

    return {
      success: true,
      data: user,
    };
  }

  static async logout(req: Request, res: Response) {
    const token = getAuthToken(req);
    if (token) {
      await AuthService.logout(token);
    }

    res.clearCookie(AUTH_COOKIE_NAME, { path: "/" });

    return {
      success: true,
      message: "Logged out successfully",
    };
  }

  static async sessionHeartbeat(req: Request) {
    const token = getAuthToken(req);
    if (!token) {
      throw new ErrorHandler("No token provided", 401);
    }

    await AuthService.sessionHeartbeat(token);

    return {
      success: true,
      message: "Session heartbeat recorded",
    };
  }
}

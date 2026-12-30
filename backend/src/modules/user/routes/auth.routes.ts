import { Router } from "express";
import { AuthController } from "../controllers/auth.controller";
import { validate } from "../../../middlewares/validate.middleware";
import {
  checkZohoLoginHintSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
} from "../validators/auth.schema";
import { AsyncErrorHandler } from "../../../middlewares/catchAsyncError.middleware";
import { authenticate } from "../../../middlewares/auth.middleware";
import {
  fetchEmailLimiter,
  forgotPasswordIdentityLimiter,
  forgotPasswordIpLimiter,
  loginHintLimiter,
  loginIdentityLimiter,
  loginIpLimiter,
  resetPasswordLimiter,
} from "../../../security/rateLimiter";

const router = Router();

// Login
router.post(
  "/login",
  loginIpLimiter,
  loginIdentityLimiter,
  validate(loginSchema),
  AsyncErrorHandler.wrap(async (req, res, next) => {
    const result = await AuthController.login(req, res, next);
    if (result) return res.status(200).json(result);
  }),
);


// router.post(
//   "/create-user",
//   authenticate,
//   requireRole([
//     Role.SUPER_ADMIN,
//     Role.HRBP_HEAD,
//     Role.FINANCE_HEAD,
//     Role.DIVISION_HEAD,
//     Role.VISA_TEAM_HEAD,
//   ]),

//   validate(createUserSchema),
//   AsyncErrorHandler.wrap(async (req, res, next) => {
//     const result = await AuthController.createUser(req, res, next);
//     if (result) return res.status(201).json(result);
//   }),
// );

// Division ER / Division Head Zoho login hint
router.post(
  "/check-zoho-login-hint",
  loginHintLimiter,
  validate(checkZohoLoginHintSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const { email } = req.body;
    const data = await AuthController.checkZohoLoginHint(email);
    res.status(200).json(data);
  }),
);

// Forgot Password
router.post(
  "/forgot-password",
  forgotPasswordIpLimiter,
  forgotPasswordIdentityLimiter,
  validate(forgotPasswordSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const { email } = req.body;
    const data = await AuthController.forgotPassword(email);
    res.status(200).json(data);
  }),
);

// Reset Password
router.post(
  "/reset-password",
  resetPasswordLimiter,
  validate(resetPasswordSchema),
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const { email: _email, token, newPassword } = req.body;
    const data = await AuthController.resetPassword(token, newPassword);
    res.status(200).json(data);
  }),
);

router.get(
  "/fetch-email/:id",
  fetchEmailLimiter,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await AuthController.fetchEmail(req);
    if (result) return res.status(200).json(result);
  }),
);

router.get(
  "/me",
  authenticate,
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await AuthController.me(req);
    if (result) return res.status(200).json(result);
  }),
);

router.post(
  "/logout",
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await AuthController.logout(req, res);
    if (result) return res.status(200).json(result);
  }),
);

router.post(
  "/session-heartbeat",
  AsyncErrorHandler.wrap(async (req, res, _next) => {
    const result = await AuthController.sessionHeartbeat(req);
    if (result) return res.status(200).json(result);
  }),
);

export default router;

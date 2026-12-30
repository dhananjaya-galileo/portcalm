// src/modules/auth/routes/index.ts
import express from "express";
import userRoutes from "./admin.routes";
import authRoutes from "./auth.routes";
import financeRoutes from "./finance.routes";
import divisionRoutes from "./division.routes";
import userDocumentRoutes from "./userDocument.routes";

const router = express.Router();

// Mount sub-routers
router.use("/admin", userRoutes);

router.use("/auth", authRoutes);

router.use("/finance", financeRoutes);

router.use("/divisions", divisionRoutes);

router.use("/documents", userDocumentRoutes);

export default router;

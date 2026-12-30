import { Router } from "express";
import payrollCycleRoutes from "./payrollCycle.routes";
import payrollAttendanceRoutes from "./payrollAttendance.routes";
import payrollRoutes from "./payroll.routes";
import divisionRuleRoutes from "./divisionRule.routes";
import adjustmentRoutes from "./adjustment.routes";
import bankFileRoutes from "./bankFile.routes";
import rosterRoutes from "./roster.routes";
import payrollExceptionRoutes from "./payrollException.routes";

const router = Router();

router.use("/payroll-cycles", payrollCycleRoutes);
router.use("/payroll-attendance", payrollAttendanceRoutes);
router.use("/payroll", payrollRoutes);
router.use("/payroll-rules", divisionRuleRoutes);
router.use("/payroll-adjustments", adjustmentRoutes);
router.use("/payroll-bank-files", bankFileRoutes);
router.use("/payroll-rosters", rosterRoutes);
router.use("/payroll-exceptions", payrollExceptionRoutes);

export default router;

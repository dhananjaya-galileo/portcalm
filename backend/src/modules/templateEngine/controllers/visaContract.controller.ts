import { Request, Response, NextFunction } from "express";
import { VisaContractService } from "../services/visaContract.service";

export class VisaContractController {
  /**
   * Generate visa contract PDF and send email - Accepts employee details from request body
   * Single API call to generate PDF and send email
   */
  static async generateContractFromDetails(
    req: Request,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const {
        // Employee Details
        name,
        email,
        employeeId,
        department,
        position,
        nationality,
        passportNumber,
        phone,
        address,
        city,
        country,

        // Contract Details
        subject,
        additionalNotes,
        visaType,
        country: visaCountry,
      } = req.body;

      // Validate required fields
      if (!name || !email) {
        return res.status(400).json({
          success: false,
          message: "Employee name and email are required",
        });
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({
          success: false,
          message: "Invalid email format",
        });
      }

      // Create employee details object
      const employeeDetails = {
        name,
        email,
        employeeId: employeeId || `EMP-${Date.now()}`,
        department,
        position,
        nationality,
        passportNumber,
        phone,
        address,
        city,
        country,
      };

      console.log(`📧 Generating contract for: ${name} (${email})`);

      const result = await VisaContractService.generateContractFromRequest(
        employeeDetails,
        subject,
        additionalNotes,
        visaType,
        visaCountry,
      );

      console.log(`✅ Contract generated and email sent to: ${email}`);

      return res.status(200).json({
        success: true,
        message: result.message,
        data: result.data,
      });
    } catch (error: any) {
      console.error("❌ Error in generateContractFromDetails:", error.message);
      next(error);
    }
  }

  /**
   * Simplified endpoint - just name and email
   */
  static async createContract(req: Request, res: Response, next: NextFunction) {
    try {
      const { name, email, employeeId, visaType, country } = req.body;

      if (!name || !email) {
        return res.status(400).json({
          success: false,
          message: "Name and email are required",
        });
      }

      const result = await VisaContractService.createAndSendContract(
        name,
        email,
        employeeId,
        visaType,
        country,
      );

      return res.status(200).json({
        success: true,
        message: "Contract created and sent successfully",
        data: result.data,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Simple health check
   */
  static async healthCheck(req: Request, res: Response) {
    return res.status(200).json({
      success: true,
      message: "Visa contract service is operational",
      timestamp: new Date().toISOString(),
      version: "1.0.0",
      features: ["PDF Generation", "Email with Attachment", "Contract ID"],
    });
  }

  /**
   * Test endpoint - generate sample contract
   */
  static async testContract(req: Request, res: Response) {
    try {
      const testEmployee = {
        name: "John Doe",
        email: "test@example.com",
        employeeId: "TEST001",
        department: "Engineering",
        position: "Software Developer",
        nationality: "Indian",
        passportNumber: "A12345678",
        phone: "+1234567890",
        address: "123 Test Street",
        city: "Test City",
        country: "Test Country",
      };

      const result = await VisaContractService.generateContractFromRequest(
        testEmployee,
        "Test Visa Contract",
        "This is a test contract for demonstration purposes.",
        "Work Visa",
        "United States",
      );

      return res.status(200).json({
        success: true,
        message: "Test contract generated successfully",
        data: result.data,
        note: "Check your test email for the contract PDF",
      });
    } catch (error: any) {
      return res.status(500).json({
        success: false,
        message: "Test failed",
        error: error.message,
      });
    }
  }
}

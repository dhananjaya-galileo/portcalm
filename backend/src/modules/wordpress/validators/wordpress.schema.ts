import { z } from "zod";

// Body of POST /wordpress/approve. Unknown fields are dropped (z.object strips them),
// so a caller cannot push extra personal data into CALM through this endpoint.
export const WordpressApproveSchema = z.object({
  email: z.string().trim().email().max(255),
  fullName: z.string().trim().min(1).max(200).optional(),
  divisionCode: z.string().trim().max(100).optional(),
  subdivisionCode: z.string().trim().max(100).optional(),
  isExpat: z.boolean().optional(),
});

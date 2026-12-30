// types/express.d.ts
import { Request } from "express";
import { Role } from "../config/roles";

declare global {
  namespace Express {
    interface Request {
      user: {
        id: string;
        role: Role | any;
        email: string;
        name: string;
        validatedData?: CreateCandidateInput;
        uploadedFiles?: Express.Multer.File[];
        [key: string]: any;
      };
    }
  }
}

export interface UserRequest extends Request {
  user: {
    id: string;
    role: Role | any;
    email: string;
    name: string;
    validatedData?: CreateCandidateInput;
    uploadedFiles?: Express.Multer.File[];
    [key: string]: any;
  };
}

export { };

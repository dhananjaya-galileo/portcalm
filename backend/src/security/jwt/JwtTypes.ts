import { SignOptions } from "jsonwebtoken";

export interface TokenPayload {
  id: string;
  role: string;
  email: string;
  [key: string]: any;
}

export type JwtExpiresIn = SignOptions["expiresIn"];
// utils/jwt.ts
import jwt, { SignOptions } from 'jsonwebtoken';
import { ENV } from '../../config/env';
import { TokenPayload } from "./JwtTypes";


const JWT_SECRET = ENV.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error('JWT_SECRET is not defined');
}

const JWT_EXPIRES_IN: SignOptions['expiresIn'] =
  (ENV.JWT_EXPIRES_IN as SignOptions['expiresIn']) ?? '24h';


export const generateToken = (payload: TokenPayload): string => {
  return jwt.sign(payload, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
};

export const generateTokenWithExpiry = (
  payload: TokenPayload,
  expiresIn: SignOptions["expiresIn"],
): string => {
  return jwt.sign(payload, JWT_SECRET, { expiresIn });
};

export const verifyToken = (token: string): TokenPayload => {
  return jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] }) as TokenPayload;
};

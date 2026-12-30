import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../../prismaSecondary/generated/prismaSecondary/client'
import { ENV } from '../config/env'

const connectionString = ENV.DATABASE_URL_POSTGRES_SECONDARY!

const adapter = new PrismaPg({ connectionString })
const prismaSecondary = new PrismaClient({ adapter })

export { prismaSecondary };

import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { databaseTimeouts } from '../config/env.js';
import { PrismaClient } from '../generated/prisma/client.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is required');

const adapter = new PrismaPg({ connectionString, ...databaseTimeouts });
export const prisma = new PrismaClient({ adapter });

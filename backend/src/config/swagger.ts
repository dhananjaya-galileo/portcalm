// src/config/swagger.ts
import swaggerJsdoc from "swagger-jsdoc";
import { ENV } from "./env";

export const swaggerOptions: swaggerJsdoc.Options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Sonar Backend API",
      version: "1.0.0",
      description: "API documentation for Sonar HR System",
      contact: {
        name: "Sonar Backend Team",
      },
    },
    servers: [
      {
        url: `http://localhost:${ENV.PORT}`,
        description: "Local server",
      },
      {
        url: ENV.PORT,
        description: "Production server",
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
    },
    security: [
      {
        bearerAuth: [],
      },
    ],
  },
  apis: [
    "./src/routes/**/*.ts",
    "./src/modules/**/routes/*.ts",
    "./src/modules/**/controllers/*.ts",
  ],
};

export const swaggerSpec = swaggerJsdoc(swaggerOptions);

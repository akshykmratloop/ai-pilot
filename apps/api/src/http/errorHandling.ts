import type { FastifyInstance } from "fastify";
import { hasZodFastifySchemaValidationErrors } from "@fastify/type-provider-zod";
import type { Logger } from "../services/visualEvents";
import { sendProblem } from "./problem";

const CLIENT_ERROR_MIN = 400;
const SERVER_ERROR_MIN = 500;

function clientStatus(error: unknown): number | undefined {
  if (!(error instanceof Error) || !("statusCode" in error)) return undefined;
  const status = error.statusCode;
  return typeof status === "number" && status >= CLIENT_ERROR_MIN && status < SERVER_ERROR_MIN
    ? status
    : undefined;
}

/** Every failure leaves the API as problem+json; 5xx details never reach the client. */
export function registerErrorHandling(app: FastifyInstance, log: Logger): void {
  app.setNotFoundHandler((req, reply) => sendProblem(reply, 404, "No such route.", req.id));

  app.setErrorHandler((error, req, reply) => {
    if (hasZodFastifySchemaValidationErrors(error)) {
      const fields = error.validation.map((issue) => ({
        path: issue.instancePath,
        message: issue.message ?? "Invalid value",
      }));
      return sendProblem(reply, 400, "Request validation failed.", req.id, fields);
    }
    const status = clientStatus(error);
    if (status !== undefined && error instanceof Error) {
      return sendProblem(reply, status, error.message, req.id);
    }

    log.warn({ err: error, requestId: req.id }, "unhandled request error");
    return sendProblem(reply, 500, undefined, req.id);
  });
}

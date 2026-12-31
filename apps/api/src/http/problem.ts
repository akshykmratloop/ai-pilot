import { STATUS_CODES } from "node:http";
import type { FastifyReply } from "fastify";

export interface ProblemFieldError {
  path: string;
  message: string;
}

/** RFC 9457 problem details; `requestId` and `errors` are extension members. */
export interface Problem {
  type: "about:blank";
  title: string;
  status: number;
  detail?: string;
  requestId?: string;
  errors?: ProblemFieldError[];
}

export function sendProblem(
  reply: FastifyReply,
  status: number,
  detail?: string,
  requestId?: string,
  errors?: ProblemFieldError[],
): FastifyReply {
  const problem: Problem = {
    type: "about:blank",
    title: STATUS_CODES[status] ?? "Error",
    status,
    ...(detail ? { detail } : {}),
    ...(requestId ? { requestId } : {}),
    ...(errors?.length ? { errors } : {}),
  };
  return reply.status(status).type("application/problem+json").send(problem);
}

import { randomInt } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { z } from 'zod';
import { RuleError } from '../shared/profile.js';
import { GameError } from '../shared/town.js';

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Cryptographically sourced, so players cannot predict dice or gacha. */
export const random = () => randomInt(0, 2 ** 40) / 2 ** 40;

export function parse<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpError(400, result.error.issues[0].message);
  return result.data;
}

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof HttpError) return void res.status(error.status).json({ error: error.message });
  if (error instanceof GameError || error instanceof RuleError) {
    return void res.status(400).json({ error: error.message });
  }
  if ((error as { type?: string }).type === 'entity.parse.failed') {
    return void res.status(400).json({ error: 'Dữ liệu gửi lên không hợp lệ' });
  }
  console.error(error);
  res.status(500).json({ error: 'Máy chủ gặp lỗi, vui lòng thử lại' });
}

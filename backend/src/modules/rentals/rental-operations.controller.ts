import { handoverSchema } from "./rental-legs";
import { z } from "zod";
import { asyncHandler } from "../../utils/async-handler";
import { ok } from "../../utils/response";
import * as service from "./rental-operations.service";
export const operationParams = z.object({ id: z.string().uuid(), operationId: z.string().uuid() });
export const reasonSchema = z.object({ reason: z.string().trim().min(10).max(1000) });
export const noShowSchema = reasonSchema.extend({ contactConfirmed: z.literal(true) });
export const replacementSchema = reasonSchema.extend({
  vehicleId: z.string().uuid(),
  handover: handoverSchema.optional()
});
export const responseSchema = z.object({ accept: z.boolean() });
export const queueSchema = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1) });
export const list = asyncHandler(async (req, res) => {
  res.setHeader("Cache-Control", "private, no-store");
  res.json(ok(await service.rentalOperations(req.params.id as string, req.auth!)));
});
export const queue = asyncHandler(async (req, res) =>
  res.json(ok(await service.operationQueue(Number(req.query.page))))
);
export const noShow = asyncHandler(async (req, res) =>
  res.json(ok(await service.confirmNoShow(req.params.id as string, req.auth!.userId, req.body.reason)))
);
export const propose = asyncHandler(async (req, res) =>
  res.json(ok(await service.proposeReplacement(req.params.id as string, req.auth!.userId, req.body)))
);
export const respond = asyncHandler(async (req, res) =>
  res.json(
    ok(
      await service.respondReplacement(
        req.params.id as string,
        req.params.operationId as string,
        req.auth!.userId,
        req.body.accept
      )
    )
  )
);
export const resolve = asyncHandler(async (req, res) =>
  res.json(
    ok(
      await service.resolveResponseTimeout(
        req.params.id as string,
        req.params.operationId as string,
        req.auth!.userId,
        req.body.reason
      )
    )
  )
);

import { z } from "zod";

export const availableVehiclesQuerySchema = z.object({
  pickupAt: z.coerce.date().optional(),
  returnAt: z.coerce.date().optional(),
  rentalMode: z.enum(["SELF_DRIVE", "WITH_DRIVER"]).optional(),
  vehicleTypeId: z.string().uuid().optional(),
  category: z.enum(["MOTORBIKE", "CAR"]).optional(),
  ownershipType: z.enum(["PLATFORM", "PARTNER"]).optional(),
  transmission: z.enum(["AUTO", "MANUAL"]).optional(),
  fuelType: z.enum(["GASOLINE", "DIESEL", "ELECTRIC", "HYBRID"]).optional(),
  minSeats: z.coerce.number().int().min(1).max(16).optional(),
  supportsDelivery: z
    .enum(["true", "false"])
    .optional()
    .transform((val) => (val === undefined ? undefined : val === "true")),
  search: z.string().trim().optional(),
  location: z.string().trim().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(200).default(20)
});

export const vehicleIdParamSchema = z.object({
  id: z.string().uuid()
});

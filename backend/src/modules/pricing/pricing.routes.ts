import { Router } from "express";
import { authorizePermission, requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { ROLES } from "../../utils/roles";
import * as controller from "./pricing.controller";
import { createTaxRuleSchema, pricingRuleParamSchema, updateTaxRuleSchema } from "./pricing.schemas";

export const taxRuleRouter = Router();

taxRuleRouter.use(requireAuth, authorizePermission("taxes.manage", ROLES.ADMIN));
taxRuleRouter.get("/", controller.listTaxRules);
taxRuleRouter.post("/", validate({ body: createTaxRuleSchema }), controller.createTaxRule);
taxRuleRouter.patch(
  "/:id",
  validate({ params: pricingRuleParamSchema, body: updateTaxRuleSchema }),
  controller.updateTaxRule
);

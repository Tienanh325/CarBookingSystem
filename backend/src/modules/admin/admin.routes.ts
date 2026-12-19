import * as fines from "../fines/fine.controller";
import { fineParams, decisionSchema, reconcileSchema } from "../fines/fine-policy";
import { evidenceBody } from "../../integrations/evidence";
import { uploadInspection } from "../rentals/inspection-upload";
import { Router } from "express";
import { performanceQuery, vehiclePerformance } from "./vehicle-performance";
import * as operations from "../rentals/rental-operations.controller";
import { rentalIdParamSchema } from "../rentals/rental.schemas";
import { authorizePermission, requireAuth } from "../../middlewares/auth.middleware";
import { validate } from "../../middlewares/validate.middleware";
import { asyncHandler } from "../../utils/async-handler";
import { ok } from "../../utils/response";
import { ROLES } from "../../utils/roles";
import {
  assetIdSchema,
  assetListSchema,
  reviewDocumentSchema,
  reviewVehicleSchema
} from "../drivers/driver-assets.schemas";
import * as driverAssets from "../drivers/driver-assets.service";
import { reviewCustomerDocumentSchema } from "../kyc/kyc.schemas";
import * as kycService from "../kyc/kyc.service";
import { updateVehicleSchema } from "../owners/owner.schemas";
import * as paymentController from "../payments/payment.controller";
import {
  reconciliationListSchema,
  reconciliationRunListSchema,
  resolveReconciliationSchema
} from "../payments/payment.schemas";
import * as promotionController from "../promotions/promotion.controller";
import {
  createPromotionSchema,
  promotionParamSchema,
  updatePromotionSchema
} from "../promotions/promotion.schemas";
import { checkInPayloadSchema, checkOutPayloadSchema } from "../rentals/rental.schemas";
import * as supportController from "../support/support.controller";
import {
  ticketListSchema,
  ticketMessageSchema,
  ticketParamSchema,
  updateTicketSchema
} from "../support/support.schemas";
import * as walletController from "../wallets/wallet.controller";
import {
  refundListSchema,
  refundParamSchema,
  rejectRefundSchema,
  rejectWithdrawalSchema,
  withdrawalListSchema,
  withdrawalParamSchema
} from "../wallets/wallet.schemas";
import { auditListSchema, roleParamSchema, rolePermissionsSchema, userRolesSchema } from "./access.schemas";
import * as accessService from "./access.service";
import * as controller from "./admin.controller";
import * as schedule from "../scheduling/schedule.controller";
import {
  scheduleQuerySchema,
  conflictCheckSchema,
  maintenanceSchema,
  maintenanceUpdateSchema,
  resourceQuerySchema
} from "../scheduling/schedule.schemas";
import {
  assignDriverSchema,
  createAdminVehicleSchema,
  createDriverAdminSchema,
  createFuelPriceSchema,
  createOperatingExpenseSchema,
  createOwnerAdminSchema,
  createSupplyEntrySchema,
  createUserAdminSchema,
  createVehicleTypeSchema,
  expenseListQuerySchema,
  financeReportSchema,
  idParamSchema,
  listQuerySchema,
  rejectReasonSchema,
  resolveDisputeSchema,
  supplyListQuerySchema,
  updateDriverAdminSchema,
  updateFuelPriceSchema,
  updateOwnerAdminSchema,
  updateSupplyEntrySchema,
  updateUserStatusSchema,
  updateVehicleTypeSchema
} from "./admin.schemas";

export const adminRouter = Router();

adminRouter.use(requireAuth);
adminRouter.get("/fines", fines.list(true));
adminRouter.post(
  "/rentals/:id/fines/:fineId/review",
  authorizePermission("rentals.manage", ROLES.ADMIN),
  validate({ params: fineParams, body: decisionSchema }),
  fines.act
);
adminRouter.post(
  "/rentals/:id/fines/:fineId/reconcile",
  authorizePermission("finance.manage", ROLES.ADMIN),
  validate({ params: fineParams, body: reconcileSchema }),
  fines.act
);
adminRouter.get(
  "/reports/vehicles",
  authorizePermission("finance.view", ROLES.ADMIN),
  validate({ query: performanceQuery }),
  vehiclePerformance
);
adminRouter.get(
  "/operations/queue",
  authorizePermission("rentals.view", ROLES.ADMIN),
  validate({ query: operations.queueSchema }),
  operations.queue
);
adminRouter.post(
  "/rentals/:id/no-show",
  authorizePermission("rentals.manage", ROLES.ADMIN),
  validate({ params: rentalIdParamSchema, body: operations.noShowSchema }),
  operations.noShow
);
adminRouter.post(
  "/rentals/:id/replacement",
  authorizePermission("rentals.manage", ROLES.ADMIN),
  validate({ params: rentalIdParamSchema, body: operations.replacementSchema }),
  operations.propose
);
adminRouter.post(
  "/rentals/:id/operations/:operationId/resolve",
  authorizePermission("rentals.manage", ROLES.ADMIN),
  validate({ params: operations.operationParams, body: operations.reasonSchema }),
  operations.resolve
);

adminRouter.get(
  "/operations/calendar",
  authorizePermission("rentals.view", ROLES.ADMIN),
  validate({ query: scheduleQuerySchema }),
  schedule.calendar
);
adminRouter.get(
  "/operations/resources",
  authorizePermission("rentals.view", ROLES.ADMIN),
  validate({ query: resourceQuerySchema }),
  schedule.resources
);
adminRouter.post(
  "/operations/check",
  authorizePermission("rentals.view", ROLES.ADMIN),
  validate({ body: conflictCheckSchema }),
  schedule.check
);
adminRouter.post(
  "/operations/maintenance",
  authorizePermission("vehicles.review", ROLES.ADMIN),
  validate({ body: maintenanceSchema }),
  schedule.createBlock
);
adminRouter.patch(
  "/operations/maintenance/:id",
  authorizePermission("vehicles.review", ROLES.ADMIN),
  validate({ params: idParamSchema, body: maintenanceUpdateSchema }),
  schedule.updateBlock
);
adminRouter.delete(
  "/operations/maintenance/:id",
  authorizePermission("vehicles.review", ROLES.ADMIN),
  validate({ params: idParamSchema }),
  schedule.deleteBlock
);

adminRouter.get("/dashboard", authorizePermission("dashboard.view", ROLES.ADMIN), controller.dashboard);

adminRouter.get(
  "/users",
  authorizePermission("users.view", ROLES.ADMIN),
  validate({ query: listQuerySchema }),
  controller.listUsers
);
adminRouter.post(
  "/users",
  authorizePermission("users.manage", ROLES.ADMIN),
  validate({ body: createUserAdminSchema }),
  controller.createUser
);
adminRouter.patch(
  "/users/:id/status",
  authorizePermission("users.manage", ROLES.ADMIN),
  validate({ params: idParamSchema, body: updateUserStatusSchema }),
  controller.updateUserStatus
);

adminRouter.get(
  "/access",
  authorizePermission("access.manage", ROLES.ADMIN),
  asyncHandler(async (_req, res) => res.json(ok(await accessService.listAccessMatrix())))
);
adminRouter.put(
  "/access/roles/:id/permissions",
  authorizePermission("access.manage", ROLES.ADMIN),
  validate({ params: roleParamSchema, body: rolePermissionsSchema }),
  asyncHandler(async (req, res) =>
    res.json(
      ok(
        await accessService.updateRolePermissions(
          req.params.id as string,
          req.body.permissionIds,
          req.auth!.userId
        )
      )
    )
  )
);
adminRouter.put(
  "/users/:id/roles",
  authorizePermission("access.manage", ROLES.ADMIN),
  validate({ params: idParamSchema, body: userRolesSchema }),
  asyncHandler(async (req, res) =>
    res.json(
      ok(await accessService.updateUserRoles(req.params.id as string, req.body.roleIds, req.auth!.userId))
    )
  )
);
adminRouter.get(
  "/audit-logs",
  authorizePermission("audit.view", ROLES.ADMIN),
  validate({ query: auditListSchema }),
  asyncHandler(async (req, res) => res.json(ok(await accessService.listAuditLogs(req.query as never))))
);

adminRouter.get(
  "/owners",
  authorizePermission("owners.view", ROLES.ADMIN),
  validate({ query: listQuerySchema }),
  controller.listOwners
);
adminRouter.post(
  "/owners",
  authorizePermission("owners.review", ROLES.ADMIN),
  validate({ body: createOwnerAdminSchema }),
  controller.createOwner
);
adminRouter.post(
  "/owners/:id/approve",
  authorizePermission("owners.review", ROLES.ADMIN),
  validate({ params: idParamSchema }),
  controller.approveOwner
);
adminRouter.post(
  "/owners/:id/reject",
  authorizePermission("owners.review", ROLES.ADMIN),
  validate({ params: idParamSchema, body: rejectReasonSchema }),
  controller.rejectOwner
);
adminRouter.patch(
  "/owners/:id",
  authorizePermission("owners.review", ROLES.ADMIN),
  validate({ params: idParamSchema, body: updateOwnerAdminSchema }),
  controller.updateOwner
);

adminRouter.get(
  "/drivers",
  authorizePermission("drivers.view", ROLES.ADMIN),
  validate({ query: listQuerySchema }),
  controller.listDrivers
);
adminRouter.post(
  "/drivers",
  authorizePermission("drivers.review", ROLES.ADMIN),
  validate({ body: createDriverAdminSchema }),
  controller.createDriver
);
adminRouter.get(
  "/drivers/:id",
  authorizePermission("drivers.view", ROLES.ADMIN),
  validate({ params: idParamSchema }),
  controller.getDriver
);
adminRouter.patch(
  "/drivers/:id",
  authorizePermission("drivers.review", ROLES.ADMIN),
  validate({ params: idParamSchema, body: updateDriverAdminSchema }),
  controller.updateDriver
);
adminRouter.post(
  "/drivers/:id/approve",
  authorizePermission("drivers.review", ROLES.ADMIN),
  validate({ params: idParamSchema }),
  controller.approveDriver
);
adminRouter.post(
  "/drivers/:id/reject",
  authorizePermission("drivers.review", ROLES.ADMIN),
  validate({ params: idParamSchema, body: rejectReasonSchema }),
  controller.rejectDriver
);

adminRouter.get(
  "/kyc",
  authorizePermission("kyc.view", ROLES.ADMIN),
  validate({ query: assetListSchema }),
  asyncHandler(async (req, res) => res.json(ok(await kycService.listAllCustomerKyc(req.query as never))))
);
adminRouter.get(
  "/kyc/:id/download-url",
  authorizePermission("kyc.view", ROLES.ADMIN),
  validate({ params: assetIdSchema }),
  asyncHandler(async (req, res) =>
    res.json(
      ok(await kycService.getCustomerDocumentDownloadUrl(req.params.id as string, req.auth!.userId, true))
    )
  )
);
adminRouter.patch(
  "/kyc/:id/review",
  authorizePermission("kyc.review", ROLES.ADMIN),
  validate({ params: assetIdSchema, body: reviewCustomerDocumentSchema }),
  asyncHandler(async (req, res) =>
    res.json(ok(await kycService.reviewCustomerKyc(req.params.id as string, req.auth!.userId, req.body)))
  )
);

adminRouter.get(
  "/driver-documents",
  authorizePermission("documents.view", ROLES.ADMIN),
  validate({ query: assetListSchema }),
  asyncHandler(async (req, res) =>
    res.json(ok(await driverAssets.listAllAssets("documents", req.query as never)))
  )
);
adminRouter.get(
  "/driver-documents/:id/download-url",
  authorizePermission("documents.view", ROLES.ADMIN),
  validate({ params: assetIdSchema }),
  asyncHandler(async (req, res) =>
    res.json(ok(await driverAssets.documentDownload(req.auth!.userId, req.params.id as string, true)))
  )
);
adminRouter.patch(
  "/driver-documents/:id/review",
  authorizePermission("documents.review", ROLES.ADMIN),
  validate({ params: assetIdSchema, body: reviewDocumentSchema }),
  asyncHandler(async (req, res) =>
    res.json(ok(await driverAssets.reviewDocument(req.params.id as string, req.auth!.userId, req.body)))
  )
);

adminRouter.get(
  "/vehicle-types",
  authorizePermission("vehicles.view", ROLES.ADMIN),
  controller.listVehicleTypes
);
adminRouter.post(
  "/vehicle-types",
  authorizePermission("pricing.manage", ROLES.ADMIN),
  validate({ body: createVehicleTypeSchema }),
  controller.createVehicleType
);
adminRouter.patch(
  "/vehicle-types/:id",
  authorizePermission("pricing.manage", ROLES.ADMIN),
  validate({ params: idParamSchema, body: updateVehicleTypeSchema }),
  controller.updateVehicleType
);

adminRouter.get(
  "/vehicles",
  authorizePermission("vehicles.view", ROLES.ADMIN),
  validate({ query: assetListSchema }),
  asyncHandler(async (req, res) =>
    res.json(ok(await driverAssets.listAllAssets("vehicles", req.query as never)))
  )
);
adminRouter.post(
  "/vehicles",
  authorizePermission("vehicles.review", ROLES.ADMIN),
  validate({ body: createAdminVehicleSchema }),
  controller.createPlatformVehicle
);
adminRouter.patch(
  "/vehicles/:id",
  authorizePermission("vehicles.review", ROLES.ADMIN),
  validate({ params: idParamSchema, body: updateVehicleSchema }),
  controller.updatePlatformVehicle
);
adminRouter.patch(
  "/vehicles/:id/review",
  authorizePermission("vehicles.review", ROLES.ADMIN),
  validate({ params: assetIdSchema, body: reviewVehicleSchema }),
  asyncHandler(async (req, res) =>
    res.json(
      ok(
        await driverAssets.reviewVehicle(
          req.params.id as string,
          req.body.status,
          req.auth!.userId,
          req.body.reason
        )
      )
    )
  )
);
adminRouter.get(
  "/vehicle-documents",
  authorizePermission("documents.view", ROLES.ADMIN),
  validate({ query: assetListSchema }),
  asyncHandler(async (req, res) =>
    res.json(ok(await driverAssets.listAllAssets("vehicle-documents", req.query as never)))
  )
);
adminRouter.get(
  "/vehicle-documents/:id/download-url",
  authorizePermission("documents.view", ROLES.ADMIN),
  validate({ params: assetIdSchema }),
  asyncHandler(async (req, res) =>
    res
      .set("Cache-Control", "no-store")
      .json(ok(await driverAssets.vehicleDocumentDownload(String(req.params.id))))
  )
);
adminRouter.patch(
  "/vehicle-documents/:id/review",
  authorizePermission("documents.review", ROLES.ADMIN),
  validate({ params: assetIdSchema, body: reviewDocumentSchema }),
  asyncHandler(async (req, res) =>
    res.json(
      ok(await driverAssets.reviewVehicleDocument(req.params.id as string, req.auth!.userId, req.body))
    )
  )
);

adminRouter.get(
  "/rentals",
  authorizePermission("rentals.view", ROLES.ADMIN),
  validate({ query: listQuerySchema }),
  controller.listRentals
);
adminRouter.get(
  "/rentals/:id",
  authorizePermission("rentals.view", ROLES.ADMIN),
  validate({ params: idParamSchema }),
  controller.getRental
);
adminRouter.post(
  "/rentals/:id/assign-driver",
  authorizePermission("rentals.manage", ROLES.ADMIN),
  validate({ params: idParamSchema, body: assignDriverSchema }),
  controller.assignDriver
);
adminRouter.post(
  "/rentals/:id/photos/:stage",
  authorizePermission("rentals.manage", ROLES.ADMIN),
  evidenceBody,
  uploadInspection("STAFF")
);
adminRouter.post(
  "/rentals/:id/check-in",
  authorizePermission("rentals.manage", ROLES.ADMIN),
  validate({ params: idParamSchema, body: checkInPayloadSchema }),
  controller.checkInRental
);
adminRouter.post(
  "/rentals/:id/check-out",
  authorizePermission("rentals.manage", ROLES.ADMIN),
  validate({ params: idParamSchema, body: checkOutPayloadSchema }),
  controller.checkOutRental
);
adminRouter.post(
  "/rentals/:id/resolve-dispute",
  authorizePermission("rentals.manage", ROLES.ADMIN),
  validate({ params: idParamSchema, body: resolveDisputeSchema }),
  controller.resolveDispute
);
adminRouter.post(
  "/rentals/:id/cancel",
  authorizePermission("rentals.manage", ROLES.ADMIN),
  validate({ params: idParamSchema, body: rejectReasonSchema }),
  controller.cancelRental
);

adminRouter.get(
  "/expenses",
  authorizePermission("expenses.manage", ROLES.ADMIN),
  validate({ query: expenseListQuerySchema }),
  controller.listExpenses
);
adminRouter.post(
  "/expenses",
  authorizePermission("expenses.manage", ROLES.ADMIN),
  validate({ body: createOperatingExpenseSchema }),
  controller.createExpense
);
adminRouter.delete(
  "/expenses/:id",
  authorizePermission("expenses.manage", ROLES.ADMIN),
  validate({ params: idParamSchema }),
  controller.deleteExpense
);

adminRouter.get(
  "/support/tickets",
  authorizePermission("support.manage", ROLES.ADMIN),
  validate({ query: ticketListSchema }),
  supportController.listAll
);
adminRouter.get(
  "/support/tickets/:id",
  authorizePermission("support.manage", ROLES.ADMIN),
  validate({ params: ticketParamSchema }),
  supportController.detail
);
adminRouter.patch(
  "/support/tickets/:id",
  authorizePermission("support.manage", ROLES.ADMIN),
  validate({ params: ticketParamSchema, body: updateTicketSchema }),
  supportController.update
);
adminRouter.post(
  "/support/tickets/:id/messages",
  authorizePermission("support.manage", ROLES.ADMIN),
  validate({ params: ticketParamSchema, body: ticketMessageSchema }),
  supportController.message
);

adminRouter.get(
  "/payments",
  authorizePermission("finance.view", ROLES.ADMIN),
  validate({ query: listQuerySchema }),
  controller.listPayments
);
adminRouter.get(
  "/reports/revenue",
  authorizePermission("finance.view", ROLES.ADMIN),
  controller.revenueReport
);
adminRouter.get(
  "/reports/finance.csv",
  authorizePermission("finance.view", ROLES.ADMIN),
  validate({ query: financeReportSchema }),
  controller.financeCsvReportDownload
);

adminRouter.post(
  "/reconciliation/run",
  authorizePermission("finance.manage", ROLES.ADMIN),
  paymentController.runReconciliation
);
adminRouter.get(
  "/reconciliation/runs",
  authorizePermission("finance.view", ROLES.ADMIN),
  validate({ query: reconciliationRunListSchema }),
  paymentController.listReconciliationRuns
);
adminRouter.get(
  "/reconciliation/items",
  authorizePermission("finance.view", ROLES.ADMIN),
  validate({ query: reconciliationListSchema }),
  paymentController.listReconciliationItems
);
adminRouter.post(
  "/reconciliation/items/:id/resolve",
  authorizePermission("finance.manage", ROLES.ADMIN),
  validate({ params: idParamSchema, body: resolveReconciliationSchema }),
  paymentController.resolveReconciliationItem
);

adminRouter.get(
  "/withdrawals",
  authorizePermission("finance.view", ROLES.ADMIN),
  validate({ query: withdrawalListSchema }),
  walletController.listWithdrawals
);
adminRouter.post(
  "/withdrawals/:id/approve",
  authorizePermission("finance.manage", ROLES.ADMIN),
  validate({ params: withdrawalParamSchema }),
  walletController.approveWithdrawal
);
adminRouter.post(
  "/withdrawals/:id/reject",
  authorizePermission("finance.manage", ROLES.ADMIN),
  validate({ params: withdrawalParamSchema, body: rejectWithdrawalSchema }),
  walletController.rejectWithdrawal
);

adminRouter.get(
  "/refunds",
  authorizePermission("finance.view", ROLES.ADMIN),
  validate({ query: refundListSchema }),
  walletController.listRefunds
);
adminRouter.post(
  "/refunds/:id/approve",
  authorizePermission("finance.manage", ROLES.ADMIN),
  validate({ params: refundParamSchema }),
  walletController.approveRefund
);
adminRouter.post(
  "/refunds/:id/reject",
  authorizePermission("finance.manage", ROLES.ADMIN),
  validate({ params: refundParamSchema, body: rejectRefundSchema }),
  walletController.rejectRefund
);

adminRouter.get(
  "/promotions",
  authorizePermission("pricing.manage", ROLES.ADMIN),
  promotionController.listPromotions
);
adminRouter.post(
  "/promotions",
  authorizePermission("pricing.manage", ROLES.ADMIN),
  validate({ body: createPromotionSchema }),
  promotionController.createPromotion
);
adminRouter.patch(
  "/promotions/:id",
  authorizePermission("pricing.manage", ROLES.ADMIN),
  validate({ params: promotionParamSchema, body: updatePromotionSchema }),
  promotionController.updatePromotion
);

adminRouter.get(
  "/fuel-prices",
  authorizePermission("pricing.manage", ROLES.ADMIN),
  controller.listFuelPrices
);
adminRouter.post(
  "/fuel-prices",
  authorizePermission("pricing.manage", ROLES.ADMIN),
  validate({ body: createFuelPriceSchema }),
  controller.createFuelPrice
);
adminRouter.patch(
  "/fuel-prices/:id",
  authorizePermission("pricing.manage", ROLES.ADMIN),
  validate({ params: idParamSchema, body: updateFuelPriceSchema }),
  controller.updateFuelPrice
);

adminRouter.get(
  "/supplies",
  authorizePermission("expenses.manage", ROLES.ADMIN),
  validate({ query: supplyListQuerySchema }),
  controller.listSupplyEntries
);
adminRouter.post(
  "/supplies",
  authorizePermission("expenses.manage", ROLES.ADMIN),
  validate({ body: createSupplyEntrySchema }),
  controller.createSupplyEntry
);
adminRouter.patch(
  "/supplies/:id",
  authorizePermission("expenses.manage", ROLES.ADMIN),
  validate({ params: idParamSchema, body: updateSupplyEntrySchema }),
  controller.updateSupplyEntry
);
adminRouter.delete(
  "/supplies/:id",
  authorizePermission("expenses.manage", ROLES.ADMIN),
  validate({ params: idParamSchema }),
  controller.deleteSupplyEntry
);

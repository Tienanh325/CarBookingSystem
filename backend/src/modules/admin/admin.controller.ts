import type { Request, Response } from "express";
import { asyncHandler } from "../../utils/async-handler";
import { created, ok } from "../../utils/response";
import * as rentalService from "../rentals/rental.service";
import * as service from "./admin.service";
import { financeCsvReport } from "./finance-report.service";
import * as fuelSuppliesService from "./fuel-supplies.service";

export const dashboard = asyncHandler(async (_req: Request, res: Response) => {
  res.json(ok(await service.dashboard()));
});

export const listUsers = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listUsers(req.query as never)));
});

export const createUser = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(created(await service.createUserByAdmin(req.body, req.auth!.userId), "Tao tai khoan thanh cong"));
});

export const updateUserStatus = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.updateUserStatus(req.params.id as string, req.body.status, req.auth!.userId),
      "Cap nhat trang thai user thanh cong"
    )
  );
});

export const listOwners = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listOwners(req.query as never)));
});

export const approveOwner = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(await service.approveOwner(req.params.id as string, req.auth!.userId), "Duyet chu xe thanh cong")
  );
});

export const rejectOwner = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.rejectOwner(req.params.id as string, req.body.reason, req.auth!.userId),
      "Tu choi chu xe"
    )
  );
});

export const updateOwner = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.updateOwner(req.params.id as string, req.body, req.auth!.userId),
      "Cap nhat ho so chu xe"
    )
  );
});

export const createOwner = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(created(await service.createOwner(req.body, req.auth!.userId), "Tao ho so chu xe thanh cong"));
});

export const listDrivers = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listDrivers(req.query as never)));
});

export const createDriver = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(created(await service.createDriver(req.body, req.auth!.userId), "Tao ho so tai xe thanh cong"));
});

export const getDriver = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.getDriver(req.params.id as string)));
});

export const updateDriver = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.updateDriver(req.params.id as string, req.body, req.auth!.userId),
      "Cap nhat ho so tai xe thanh cong"
    )
  );
});

export const approveDriver = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(await service.approveDriver(req.params.id as string, req.auth!.userId), "Duyet tai xe thanh cong")
  );
});

export const rejectDriver = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.rejectDriver(req.params.id as string, req.body.reason, req.auth!.userId),
      "Tu choi ho so tai xe thanh cong"
    )
  );
});

export const listVehicleTypes = asyncHandler(async (_req: Request, res: Response) => {
  res.json(ok(await service.listAllVehicleTypes()));
});

export const createVehicleType = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(created(await service.createVehicleType(req.body, req.auth!.userId), "Tao loai xe thanh cong"));
});

export const updateVehicleType = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.updateVehicleType(req.params.id as string, req.body, req.auth!.userId),
      "Cap nhat loai xe thanh cong"
    )
  );
});

export const createPlatformVehicle = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(
        await service.createPlatformVehicle(req.body, req.auth!.userId),
        "Them xe doi cong ty thanh cong"
      )
    );
});

export const updatePlatformVehicle = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.updatePlatformVehicle(req.params.id as string, req.body, req.auth!.userId),
      "Cap nhat xe thanh cong"
    )
  );
});

export const listRentals = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listRentals(req.query as never)));
});

export const getRental = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.getRental(req.params.id as string)));
});

export const assignDriver = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.assignDriverToRental(req.params.id as string, req.body.driverId, req.auth!.userId),
      "Gan tai xe thanh cong"
    )
  );
});

export const checkInRental = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await rentalService.submitCheckIn(req.params.id as string, req.auth!.userId, "STAFF", req.body),
      "Dieu hanh da lap bien ban Check-in"
    )
  );
});

export const checkOutRental = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await rentalService.submitCheckOut(req.params.id as string, req.auth!.userId, "STAFF", req.body),
      "Dieu hanh da lap bien ban Check-out"
    )
  );
});

export const resolveDispute = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.resolveRentalDispute(req.params.id as string, req.auth!.userId, req.body),
      "Da phan xu tranh chap & quyet toan"
    )
  );
});

export const cancelRental = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.cancelRental(req.params.id as string, req.body.reason, req.auth!.userId),
      "Admin da huy don thue"
    )
  );
});

export const listExpenses = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listOperatingExpenses(req.query as never)));
});

export const createExpense = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(await service.createOperatingExpense(req.body, req.auth!.userId), "Ghi nhan chi phi thanh cong")
    );
});

export const deleteExpense = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await service.deleteOperatingExpense(req.params.id as string, req.auth!.userId),
      "Xoa chi phi thanh cong"
    )
  );
});

export const listPayments = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await service.listPayments(req.query as never)));
});

export const revenueReport = asyncHandler(async (_req: Request, res: Response) => {
  res.json(ok(await service.revenueReport()));
});

export const financeCsvReportDownload = asyncHandler(async (req: Request, res: Response) => {
  const report = await financeCsvReport(req.auth!.userId, req.query as never);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${report.filename}"`);
  res.send(report.csv);
});

export const listFuelPrices = asyncHandler(async (_req: Request, res: Response) => {
  res.json(ok(await fuelSuppliesService.listFuelPrices()));
});

export const createFuelPrice = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(
        await fuelSuppliesService.createFuelPrice(req.body, req.auth!.userId),
        "Tao bang gia nhien lieu thanh cong"
      )
    );
});

export const updateFuelPrice = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await fuelSuppliesService.updateFuelPrice(req.params.id as string, req.body, req.auth!.userId),
      "Cap nhat gia nhien lieu thanh cong"
    )
  );
});

export const listSupplyEntries = asyncHandler(async (req: Request, res: Response) => {
  res.json(ok(await fuelSuppliesService.listSupplyEntries(req.query as never)));
});

export const createSupplyEntry = asyncHandler(async (req: Request, res: Response) => {
  res
    .status(201)
    .json(
      created(
        await fuelSuppliesService.createSupplyEntry(req.body, req.auth!.userId),
        "Nhap nguyen/nhien lieu thanh cong"
      )
    );
});

export const updateSupplyEntry = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await fuelSuppliesService.updateSupplyEntry(req.params.id as string, req.body, req.auth!.userId),
      "Cap nhat phieu nhap thanh cong"
    )
  );
});

export const deleteSupplyEntry = asyncHandler(async (req: Request, res: Response) => {
  res.json(
    ok(
      await fuelSuppliesService.deleteSupplyEntry(req.params.id as string, req.auth!.userId),
      "Xoa phieu nhap thanh cong"
    )
  );
});

import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { ApiError } from "../utils/api-error";
import { isProduction } from "../config/env";
import { alertOps, logger } from "../config/logger";

// Mount immediately after the body parsers. A parser error can contain credentials.
export const requestBodyError: ErrorRequestHandler = (error, _req, _res, next) => {
  switch (error.status) {
    case 400:
      return next(
        new ApiError(
          400,
          "INVALID_BODY",
          "Dữ liệu gửi lên không đúng định dạng. Vui lòng kiểm tra và thử lại."
        )
      );
    case 413:
      return next(
        new ApiError(
          413,
          "BODY_TOO_LARGE",
          "Dữ liệu gửi lên vượt giới hạn. Vui lòng giảm dung lượng hoặc số trường."
        )
      );
    case 415:
      return next(new ApiError(415, "UNSUPPORTED_ENCODING", "Kiểu nén hoặc bộ mã ký tự không được hỗ trợ."));
    default:
      return next(error);
  }
};

export const errorMiddleware: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ApiError) {
    res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        details: error.details
      }
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(422).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Thông tin chưa hợp lệ. Vui lòng kiểm tra các trường bắt buộc và định dạng dữ liệu.",
        details: error.flatten()
      }
    });
    return;
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    res.status(400).json({
      success: false,
      error: {
        code: `PRISMA_${error.code}`,
        message:
          error.code === "P2002"
            ? "Thông tin này đã tồn tại. Vui lòng kiểm tra lại trước khi lưu."
            : error.code === "P2025"
              ? "Không tìm thấy bản ghi. Vui lòng làm mới danh sách."
              : "Không thể lưu dữ liệu. Vui lòng kiểm tra thông tin liên quan.",
        details: isProduction ? undefined : error.meta
      }
    });
    return;
  }

  logger.error({ err: error, method: _req.method, path: _req.path }, "unhandled request error");
  void alertOps("GoRide unhandled request error", {
    method: _req.method,
    path: _req.path,
    error: String(error)
  });
  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Hệ thống đang gặp lỗi. Vui lòng thử lại sau.",
      details: isProduction ? undefined : String(error)
    }
  });
};

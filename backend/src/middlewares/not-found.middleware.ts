import type { RequestHandler } from "express";

export const notFoundMiddleware: RequestHandler = (_req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: "ROUTE_NOT_FOUND",
      message: "Chức năng này hiện chưa khả dụng. Vui lòng tải lại trang hoặc thử lại sau."
    }
  });
};

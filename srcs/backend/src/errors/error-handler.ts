import type { Request, Response, NextFunction } from "express";
import { AppError } from "@/errors/app-error";

export function errorHandler(
    error: Error,
    req: Request,
    res: Response,
    _next: NextFunction,
) {
    if (error instanceof AppError) {
        return res.status(error.statusCode).json({
            error: {
                code: error.code,
                message: error.message,
            },
        });
    }

    console.error("Unexpected error:", error);

    return res.status(500).json({
        error: {
            code: "INTERNAL_SERVER_ERROR",
            message: "Something went wrong",
        },
    });
}

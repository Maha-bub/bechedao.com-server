import type { Request, Response } from "express";

import { parse } from "../../middlewares/validate.js";
import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createOrder,
  getAllOrders,
  getMyOrders,
  getMySales,
} from "./order.service.js";
import { listQuerySchema } from "./order.validation.js";

export const postOrder = async (req: Request, res: Response) => {
  const order = await createOrder(authUser(req).id, req.body);
  sendResponse(res, 201, "Order placed", order);
};

export const getMyOrdersController = async (req: Request, res: Response) => {
  const { page, limit } = parse(listQuerySchema, req.query, "Invalid query");
  const { items, total } = await getMyOrders(authUser(req).id, page, limit);
  sendResponse(res, 200, "Your orders fetched", items, {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
};

export const getMySalesController = async (req: Request, res: Response) => {
  const { page, limit } = parse(listQuerySchema, req.query, "Invalid query");
  const { items, total } = await getMySales(authUser(req).id, page, limit);
  sendResponse(res, 200, "Your sales fetched", items, {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
};

export const getOrders = async (req: Request, res: Response) => {
  const { page, limit } = parse(listQuerySchema, req.query, "Invalid query");
  const { items, total } = await getAllOrders(page, limit);
  sendResponse(res, 200, "Orders fetched", items, {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
};

import type { Request, Response } from "express";

import { parse, parseId } from "../../middlewares/validate.js";
import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  cancelOrder,
  createOrder,
  deliverOrder,
  getAllOrders,
  getOrderById,
  getMyOrders,
  getMySales,
  refundOrder,
  shipOrder,
} from "./order.service.js";
import { adminOrderListQuerySchema, listQuerySchema } from "./order.validation.js";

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
  const query = parse(adminOrderListQuerySchema, req.query, "Invalid query");
  const { items, total } = await getAllOrders(query);
  sendResponse(res, 200, "Orders fetched", items, {
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  });
};

export const getOrder = async (req: Request, res: Response) => {
  const order = await getOrderById(parseId(req.params.id), authUser(req));
  sendResponse(res, 200, "Order fetched", order);
};

export const patchCancel = async (req: Request, res: Response) => {
  const order = await cancelOrder(parseId(req.params.id), authUser(req));
  sendResponse(res, 200, "Order cancelled", order);
};

export const patchShipped = async (req: Request, res: Response) => {
  const order = await shipOrder(parseId(req.params.id), authUser(req));
  sendResponse(res, 200, "Order shipped", order);
};

export const patchDelivered = async (req: Request, res: Response) => {
  const order = await deliverOrder(parseId(req.params.id), authUser(req));
  sendResponse(res, 200, "Order delivered", order);
};

export const patchRefund = async (req: Request, res: Response) => {
  const order = await refundOrder(parseId(req.params.id));
  sendResponse(res, 200, "Order refunded through Stripe", order);
};

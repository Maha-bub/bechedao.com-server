import type { Request, Response } from "express";

import { authUser } from "../../middlewares/verifyToken.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { createOrder } from "./order.service.js";

export const postOrder = async (req: Request, res: Response) => {
  const order = await createOrder(authUser(req).id, req.body);
  sendResponse(res, 201, "Order placed", order);
};

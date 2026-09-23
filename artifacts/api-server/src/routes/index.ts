import { Router, type IRouter } from "express";
import healthRouter from "./health";
import brainbridgeRouter from "./brainbridge";

const router: IRouter = Router();

router.use(healthRouter);
router.use(brainbridgeRouter);

export default router;

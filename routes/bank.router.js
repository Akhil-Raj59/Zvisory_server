import { Router } from 'express';
import { getPublicBanks } from '../controllers/bank.controller.js';

const router = Router();

router.get('/', getPublicBanks);

export default router;

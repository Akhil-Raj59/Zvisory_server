import { Router } from 'express';
import { getPublicLocalities } from '../controllers/locality.controller.js';

const router = Router();

router.get('/', getPublicLocalities);

export default router;

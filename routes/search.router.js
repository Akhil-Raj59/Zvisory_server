import { Router } from 'express';
import { getSearchSuggestions } from '../controllers/search.controller.js';

const router = Router();

router.get('/suggest', getSearchSuggestions);

export default router;

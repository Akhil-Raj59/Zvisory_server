import { Router } from 'express';
import { isLoggedIn, authorizeRoles } from '../middleware/auth.middleware.js';
import {
  adminGetLocalities,
  adminGetLocalityById,
  adminCreateLocality,
  adminUpdateLocality,
  adminDeleteLocality,
} from '../controllers/admin.locality.controller.js';

const router = Router();
router.use(isLoggedIn, authorizeRoles('ADMIN'));

router.get('/', adminGetLocalities);
router.post('/', adminCreateLocality);
router.get('/:id', adminGetLocalityById);
router.put('/:id', adminUpdateLocality);
router.delete('/:id', adminDeleteLocality);

export default router;

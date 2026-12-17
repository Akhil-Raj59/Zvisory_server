import { Router } from 'express';
import { isLoggedIn, authorizeRoles } from '../middleware/auth.middleware.js';
import { bankUpload } from '../middleware/multer.middleware.js';
import {
  adminGetBanks,
  adminCreateBank,
  adminUpdateBank,
  adminUpdateBankStatus,
  adminReorderBanks,
  adminDeleteBank,
  adminUploadBankLogo,
} from '../controllers/admin.bank.controller.js';

const router = Router();

// Require admin authentication for all routes
router.use(isLoggedIn, authorizeRoles('ADMIN'));

router.get('/', adminGetBanks);
router.post('/', adminCreateBank);
router.put('/reorder', adminReorderBanks);
router.post('/upload-logo', bankUpload.single('file'), adminUploadBankLogo);
router.patch('/:id/status', adminUpdateBankStatus);
router.put('/:id', adminUpdateBank);
router.delete('/:id', adminDeleteBank);

export default router;

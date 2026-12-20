import { Router } from 'express';
import { authenticate } from '@/modules/auth/middlewares/authenticate';
import {
    deleteGeneralFile,
    getGeneralFileContent,
    listGeneralFiles,
    uploadGeneralFile
} from '@/modules/files/controllers/general-file.controller';
import { uploadFileMiddleware } from '@/modules/files/middlewares/upload-file.middleware';

const router = Router();

router.use(authenticate);
router.get('/', listGeneralFiles);
router.post('/', uploadFileMiddleware, uploadGeneralFile);
router.get('/:fileId', getGeneralFileContent);
router.delete('/:fileId', deleteGeneralFile);

export default router;

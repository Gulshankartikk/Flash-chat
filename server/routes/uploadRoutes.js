const express = require('express');
const router = express.Router();
const { upload, verifyUploadedFile } = require('../middleware/uploadMiddleware');
const authMiddleware = require('../middleware/authMiddleware');
const { uploadLimiter } = require('../middleware/rateLimiter');
const mediaService = require('../services/mediaService');
const MediaAsset = require('../models/MediaAsset');
const logger = require('../utils/logger');

/**
 * Determine Cloudinary resource_type and normalized type from mimetype
 */
const getResourceTypeAndType = (mimetype) => {
  if (mimetype.startsWith('image/')) return { resourceType: 'image', type: 'image' };
  if (mimetype.startsWith('video/')) return { resourceType: 'video', type: 'video' };
  if (mimetype.startsWith('audio/')) return { resourceType: 'video', type: 'audio' };
  if (mimetype === 'application/pdf') return { resourceType: 'raw', type: 'pdf' };
  return { resourceType: 'auto', type: 'file' };
};

/**
 * POST /api/upload
 * Returns: { url, publicId, type }
 */
router.post('/', authMiddleware, uploadLimiter, upload.single('file'), verifyUploadedFile, async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file uploaded. Please provide a file in the form field "file".'
      });
    }

    const { resourceType, type } = getResourceTypeAndType(req.file.mimetype);
    const folder = req.body.folder || 'flashchat/uploads';

    const uploaded = await mediaService.uploadFile(req.file, {
      folder,
      resource_type: resourceType
    });

    await MediaAsset.create({
      publicId: uploaded.public_id,
      owner: req.user._id,
      resourceType: uploaded.resource_type || resourceType,
      folder,
      url: uploaded.url,
      visibility: 'private'
    });

    return res.status(200).json({
      success: true,
      url: uploaded.url,
      publicId: uploaded.public_id,
      thumbnail: uploaded.thumbnail,
      size: uploaded.bytes,
      type
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Upload handler error');
    next(error);
  }
});

/**
 * POST /api/upload/avatar
 * Returns { url, publicId, type: 'image' }
 */
router.post('/avatar', authMiddleware, upload.single('avatar'), verifyUploadedFile, async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No avatar uploaded. Please provide an image file in the field "avatar".'
      });
    }

    const uploaded = await mediaService.uploadFile(req.file, {
      folder: 'flashchat/avatars',
      resource_type: 'image'
    });

    await MediaAsset.create({
      publicId: uploaded.public_id,
      owner: req.user._id,
      resourceType: uploaded.resource_type || 'image',
      folder: 'flashchat/avatars',
      url: uploaded.url,
      visibility: 'public'
    });

    return res.status(200).json({
      success: true,
      url: uploaded.url,
      publicId: uploaded.public_id,
      thumbnail: uploaded.thumbnail,
      size: uploaded.bytes,
      type: 'image'
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Avatar upload handler error');
    next(error);
  }
});

/**
 * DELETE /api/upload/:publicId
 */
router.delete('/:publicId', authMiddleware, uploadLimiter, async (req, res, next) => {
  try {
    const { publicId } = req.params;
    const asset = await MediaAsset.findOne({ publicId }).lean();

    if (!asset) {
      return res.status(404).json({
        success: false,
        message: 'Media asset not found.'
      });
    }

    const isOwner = String(asset.owner) === String(req.user._id);
    const isAdmin = req.user.role === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'You are not authorized to delete this media asset.'
      });
    }

    const resourceType = req.query.resourceType || asset.resourceType || 'image';
    const result = await mediaService.deleteFile(publicId, resourceType);
    await MediaAsset.deleteOne({ _id: asset._id });

    return res.status(200).json({
      success: true,
      message: 'Media deleted successfully',
      data: result
    });
  } catch (error) {
    logger.error({ err: error.message }, 'Delete media handler error');
    next(error);
  }
});

module.exports = router;


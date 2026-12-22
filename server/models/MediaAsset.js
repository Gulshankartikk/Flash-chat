const mongoose = require('mongoose');

const mediaAssetSchema = new mongoose.Schema(
  {
    publicId: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true
    },
    resourceType: {
      type: String,
      enum: ['image', 'video', 'raw', 'auto'],
      default: 'image'
    },
    folder: {
      type: String,
      default: 'flashchat/uploads'
    },
    url: {
      type: String,
      required: true
    },
    visibility: {
      type: String,
      enum: ['public', 'private'],
      default: 'private'
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('MediaAsset', mediaAssetSchema);

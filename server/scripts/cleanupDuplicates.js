/**
 * FlashChat Safe Database Duplicate Detection & Cleanup Migration
 *
 * SAFETY DEFAULTS:
 * - Runs in --dry-run mode by default (read-only, zero mutations).
 * - Never auto-merges separate user accounts or deletes user messages by text.
 * - Requires BOTH --apply AND --confirm-backup flags to perform any writes.
 *
 * Usage:
 *   node server/scripts/cleanupDuplicates.js
 *   node server/scripts/cleanupDuplicates.js --apply --confirm-backup
 *
 * Recommended backup before --apply:
 *   mongodump --uri="$MONGO_URI" --out=./backup-$(date +%Y%m%d)
 */

const mongoose = require('mongoose');
const config = require('../config/env');
const User = require('../models/User');
const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const Block = require('../models/Block');
const Contact = require('../models/Contact');

const args = new Set(process.argv.slice(2));
const applyChanges = args.has('--apply');
const confirmedBackup = args.has('--confirm-backup');

if (applyChanges && !confirmedBackup) {
  console.error('Refusing to mutate database without --confirm-backup.');
  console.error('Create a backup first with mongodump, then re-run with --apply --confirm-backup.');
  process.exit(1);
}

const isDryRun = !applyChanges;

async function reportDuplicateUsers() {
  const dupEmails = await User.aggregate([
    { $match: { email: { $type: 'string', $ne: '' } } },
    { $group: { _id: { $toLower: '$email' }, count: { $sum: 1 }, ids: { $push: '$_id' } } },
    { $match: { count: { $gt: 1 } } }
  ]);
  const dupPhones = await User.aggregate([
    { $match: { phoneNumber: { $type: 'string', $ne: '' } } },
    { $group: { _id: '$phoneNumber', count: { $sum: 1 }, ids: { $push: '$_id' } } },
    { $match: { count: { $gt: 1 } } }
  ]);
  console.log(`[Users] Duplicate normalized emails: ${dupEmails.length}, duplicate phones: ${dupPhones.length} (manual review only — never auto-merged)`);
  return { dupEmails: dupEmails.length, dupPhones: dupPhones.length };
}

async function reportAndCleanDuplicateDirectConversations() {
  const dups = await Conversation.aggregate([
    { $match: { type: 'direct', memberKey: { $type: 'string', $ne: '' } } },
    { $sort: { updatedAt: -1, createdAt: 1 } },
    { $group: { _id: '$memberKey', count: { $sum: 1 }, ids: { $push: '$_id' } } },
    { $match: { count: { $gt: 1 } } }
  ]);

  let mergedCount = 0;
  if (!isDryRun) {
    for (const group of dups) {
      const [canonicalId, ...duplicateIds] = group.ids;
      await Message.updateMany(
        { conversation: { $in: duplicateIds } },
        { $set: { conversation: canonicalId, chatId: canonicalId } }
      );
      await Conversation.deleteMany({ _id: { $in: duplicateIds } });
      mergedCount += duplicateIds.length;
    }
  }
  console.log(`[Conversations] Duplicate direct memberKeys: ${dups.length}${isDryRun ? ' (dry-run)' : `, merged: ${mergedCount}`}`);
  return { duplicateGroups: dups.length, mergedCount };
}

async function reportAndCleanDuplicateClientMessages() {
  const dups = await Message.aggregate([
    { $match: { clientId: { $type: 'string', $ne: '' } } },
    { $sort: { createdAt: 1, _id: 1 } },
    {
      $group: {
        _id: { conversation: '$conversation', clientId: '$clientId' },
        count: { $sum: 1 },
        ids: { $push: '$_id' }
      }
    },
    { $match: { count: { $gt: 1 } } }
  ]);

  let removedCount = 0;
  if (!isDryRun) {
    for (const group of dups) {
      const [, ...duplicateIds] = group.ids;
      const res = await Message.deleteMany({ _id: { $in: duplicateIds } });
      removedCount += res.deletedCount || 0;
    }
  }
  console.log(`[Messages] Duplicate (conversation, clientId) groups: ${dups.length}${isDryRun ? ' (dry-run)' : `, removed: ${removedCount}`}`);
  return { duplicateGroups: dups.length, removedCount };
}

async function reportAndCleanDuplicateBlocks() {
  const dups = await Block.aggregate([
    { $sort: { createdAt: 1, _id: 1 } },
    {
      $group: {
        _id: { blocker: '$blocker', blocked: '$blocked' },
        count: { $sum: 1 },
        ids: { $push: '$_id' }
      }
    },
    { $match: { count: { $gt: 1 } } }
  ]);

  let removedCount = 0;
  if (!isDryRun) {
    for (const group of dups) {
      const [, ...duplicateIds] = group.ids;
      const res = await Block.deleteMany({ _id: { $in: duplicateIds } });
      removedCount += res.deletedCount || 0;
    }
  }
  console.log(`[Blocks] Duplicate (blocker, blocked) groups: ${dups.length}${isDryRun ? ' (dry-run)' : `, removed: ${removedCount}`}`);
  return { duplicateGroups: dups.length, removedCount };
}

async function reportDuplicateContacts() {
  const dups = await Contact.aggregate([
    { $match: { phone: { $type: 'string', $ne: '' } } },
    { $group: { _id: { owner: '$owner', phone: '$phone' }, count: { $sum: 1 }, ids: { $push: '$_id' } } },
    { $match: { count: { $gt: 1 } } }
  ]);
  console.log(`[Contacts] Duplicate (owner, phone) groups: ${dups.length} (reported for review)`);
  return { duplicateGroups: dups.length };
}

async function main() {
  console.log(`\n=== FlashChat Duplicate Cleanup Migration (${isDryRun ? 'DRY RUN' : 'APPLY MODE'}) ===`);
  await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
  try {
    await reportDuplicateUsers();
    await reportAndCleanDuplicateDirectConversations();
    await reportAndCleanDuplicateClientMessages();
    await reportAndCleanDuplicateBlocks();
    await reportDuplicateContacts();
    console.log('\nCompleted successfully.\n');
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Migration failed:', err.message);
    process.exit(1);
  });
}

module.exports = {
  reportDuplicateUsers,
  reportAndCleanDuplicateDirectConversations,
  reportAndCleanDuplicateClientMessages,
  reportAndCleanDuplicateBlocks,
  reportDuplicateContacts
};

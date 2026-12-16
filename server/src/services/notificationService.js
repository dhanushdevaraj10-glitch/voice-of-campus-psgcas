const { getDb } = require('../db');
const { sendNotificationEmail } = require('./emailService');
const { pushRealtimeEvent } = require('./realtimeService');

async function notifyRecipient({
  recipientId,
  recipientRole,
  recipientEmail,
  type,
  title,
  message,
  relatedEntityType = 'system',
  relatedEntityId = null,
}) {
  const db = getDb();
  let emailSent = false;

  if (recipientEmail) {
    const emailRes = await sendNotificationEmail({
      to: recipientEmail,
      subject: `[Voice of Campus - PSG CAS] ${title}`,
      text: `${title}\n\n${message}\n\nLog in to Voice of Campus to view full details.`,
    });
    emailSent = emailRes.sent;
  }

  const saved = await db.createNotification({
    recipientId,
    recipientRole,
    type,
    title,
    message,
    relatedEntityType,
    relatedEntityId,
    emailSent,
  });

  pushRealtimeEvent(recipientRole, recipientId, 'notification', { notification: saved });
  return saved;
}

async function notifyAllAdmins({ type, title, message, relatedEntityType = 'system', relatedEntityId = null }) {
  const db = getDb();
  const admins = await db.listAdmins({ activeOnly: true });
  const results = [];
  for (const admin of admins) {
    const created = await notifyRecipient({
      recipientId: admin.id,
      recipientRole: 'admin',
      recipientEmail: admin.email,
      type,
      title,
      message,
      relatedEntityType,
      relatedEntityId,
    });
    results.push(created);
  }
  return results;
}

module.exports = {
  notifyRecipient,
  notifyAllAdmins,
};

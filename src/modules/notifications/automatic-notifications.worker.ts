import prisma from "../../prisma";
import { sendNotification } from "./notifications.routes";

export const AUTOMATIC_NOTIFICATION_DEFAULTS = [
  { category: "INCOMPLETE_REGISTRATION", title: "Complete your Kido account", body: "{missingInfo}", triggerMinutes: [30, 1440], maxReminders: 2, repeatEveryMinutes: null },
  { category: "INACTIVE_LEARNER", title: "Ready to learn again?", body: "Open Kido and continue learning today.", triggerMinutes: [4320, 10080], maxReminders: 2, repeatEveryMinutes: null },
  { category: "SUBSCRIPTION_EXPIRY", title: "Your Kido subscription", body: "Your subscription expires {expiryMessage}.", triggerMinutes: [10080, 1440, 0], maxReminders: 3, repeatEveryMinutes: null },
] as const;
const POLL_MS = 60_000;

export async function ensureAutomaticNotificationRules(): Promise<void> {
  for (const rule of AUTOMATIC_NOTIFICATION_DEFAULTS) {
    await prisma.automaticNotificationRule.upsert({ where: { category: rule.category }, create: { ...rule, enabled: false }, update: {} });
  }
}

export function missingRegistrationInfo(user: { passwordHash: string | null; email: string | null; phoneNumber: string | null }): string | null {
  const missingPassword = !user.passwordHash;
  const missingContact = !user.email && !user.phoneNumber;
  if (missingPassword && missingContact) return "Please set a password and provide either an email address or phone number to complete your registration.";
  if (missingPassword) return "Please set a password to complete your registration.";
  if (missingContact) return "Please provide either an email address or phone number to complete your registration.";
  return null;
}

async function queueCandidate(category: string, userId: number, triggerKey: string, scheduledAt: Date, rule: any, data: Record<string, unknown> = {}) {
  const alreadySent = await prisma.automaticNotificationLog.count({ where: { category, userId, status: { in: ["EXPO_ACCEPTED", "DELIVERED"] } } });
  if (alreadySent >= rule.maxReminders) return;
  if (rule.repeatEveryMinutes && alreadySent > 0 && Date.now() < scheduledAt.getTime() + rule.repeatEveryMinutes * 60_000) return;
  try { await prisma.automaticNotificationLog.create({ data: { category, userId, triggerKey, scheduledAt, status: "PENDING" } }); } catch (error) {
    if ((error as { code?: string })?.code !== "P2002") throw error;
  }
}

async function collectDue(rule: any, now: Date): Promise<void> {
  if (!rule.enabled) return;
  const offsets = Array.isArray(rule.triggerMinutes) ? rule.triggerMinutes.filter((v: unknown) => Number.isInteger(v) && Number(v) >= 0) as number[] : [];
  if (rule.category === "INCOMPLETE_REGISTRATION") {
    const users = await prisma.user.findMany({ where: { OR: [{ passwordHash: null }, { AND: [{ email: null }, { phoneNumber: null }] }] }, select: { id: true, createdAt: true, passwordHash: true, email: true, phoneNumber: true } });
    for (const user of users) {
      const due = offsets.slice(0, rule.maxReminders).map((offset) => ({ offset, scheduledAt: new Date(user.createdAt.getTime() + offset * 60_000) })).filter((item) => now >= item.scheduledAt).sort((a, b) => b.scheduledAt.getTime() - a.scheduledAt.getTime());
      const reminder = due[0];
      if (reminder) await queueCandidate(rule.category, user.id, `created:${user.createdAt.toISOString()}:${reminder.offset}`, reminder.scheduledAt, rule);
    }
  } else if (rule.category === "INACTIVE_LEARNER") {
    const users = await prisma.user.findMany({ where: { passwordHash: { not: null }, OR: [{ email: { not: null } }, { phoneNumber: { not: null } }] }, select: { id: true, userID: true, createdAt: true, lastActivityDate: true } });
    for (const user of users) {
      const [latestAttempt, latestSession] = await Promise.all([
        prisma.userQuestionAttempt.findFirst({ where: { userId: user.id }, orderBy: { attemptedAt: "desc" }, select: { attemptedAt: true } }),
        prisma.practiceSession.findFirst({ where: { userId: user.id }, orderBy: { startedAt: "desc" }, select: { startedAt: true } }),
      ]);
      const lastActivity = [user.lastActivityDate, latestAttempt?.attemptedAt, latestSession?.startedAt].filter(Boolean).reduce<Date | null>((latest, value) => !latest || value! > latest ? value! : latest, null) ?? user.createdAt;
      const schedules = offsets.slice(0, rule.maxReminders).map((offset) => new Date(lastActivity.getTime() + offset * 60_000));
      while (rule.repeatEveryMinutes && schedules.length < rule.maxReminders && schedules.length) {
        schedules.push(new Date(schedules[schedules.length - 1].getTime() + rule.repeatEveryMinutes * 60_000));
      }
      const due = schedules.filter((scheduledAt) => now >= scheduledAt).sort((a, b) => b.getTime() - a.getTime());
      const reminder = due[0];
      if (reminder) await queueCandidate(rule.category, user.id, `inactive:${lastActivity.getTime()}:${reminder.getTime()}`, reminder, rule);
    }
  } else if (rule.category === "SUBSCRIPTION_EXPIRY") {
    const subscriptions = await prisma.subscription.findMany({ select: { id: true, userId: true, expiresAt: true, status: true, createdAt: true } });
    const latestByUser = new Map<number, typeof subscriptions[number]>();
    for (const sub of subscriptions) if (!latestByUser.has(sub.userId) || latestByUser.get(sub.userId)!.createdAt < sub.createdAt) latestByUser.set(sub.userId, sub);
    for (const sub of latestByUser.values()) {
      if (sub.status === "CANCELLED") continue;
      const due = offsets.slice(0, rule.maxReminders).filter((offset) => (sub.status === "ACTIVE" || offset === 0) && now >= new Date(sub.expiresAt.getTime() - offset * 60_000) && (offset === 0 || sub.expiresAt > now)).map((offset) => ({ offset, scheduledAt: new Date(sub.expiresAt.getTime() - offset * 60_000) })).sort((a, b) => b.scheduledAt.getTime() - a.scheduledAt.getTime());
      const reminder = due[0];
      if (reminder) await queueCandidate(rule.category, sub.userId, `subscription:${sub.id}:${sub.expiresAt.toISOString()}:${reminder.offset}`, reminder.scheduledAt, rule);
    }
  }
}

async function eligible(log: any): Promise<{ ok: boolean; message?: string; data?: Record<string, unknown> }> {
  const user = await prisma.user.findUnique({ where: { id: log.userId }, select: { id: true, userID: true, createdAt: true, passwordHash: true, email: true, phoneNumber: true, lastActivityDate: true, pushDevices: { where: { isActive: true }, select: { id: true } } } });
  if (!user) return { ok: false, message: "User no longer exists." };
  if (!user.pushDevices.length) return { ok: false, message: "No active push device." };
  if (log.category === "INCOMPLETE_REGISTRATION") {
    const missingInfo = missingRegistrationInfo(user);
    return missingInfo ? { ok: true, data: { missingInfo } } : { ok: false, message: "Registration is complete." };
  }
  if (log.category === "INACTIVE_LEARNER") {
    if (missingRegistrationInfo(user)) return { ok: false, message: "Registration is incomplete." };
    const [attempt, session] = await Promise.all([
      prisma.userQuestionAttempt.findFirst({ where: { userId: user.id }, orderBy: { attemptedAt: "desc" }, select: { attemptedAt: true } }),
      prisma.practiceSession.findFirst({ where: { userId: user.id }, orderBy: { startedAt: "desc" }, select: { startedAt: true } }),
    ]);
    const activity = [user.lastActivityDate, attempt?.attemptedAt, session?.startedAt].filter(Boolean).reduce<Date | null>((latest, value) => !latest || value! > latest ? value! : latest, null) ?? user.createdAt;
      const [, activityTime, scheduledTime] = log.triggerKey.split(":");
    const stillInactive = activity.getTime() === Number(activityTime) && Date.now() >= Number(scheduledTime);
    return stillInactive ? { ok: true } : { ok: false, message: "User has resumed learning." };
  }
  if (log.category === "SUBSCRIPTION_EXPIRY") {
    const [, subscriptionId, expiry, offsetText] = log.triggerKey.split(":");
    const latest = await prisma.subscription.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: { id: true, expiresAt: true, status: true } });
    if (latest?.status === "CANCELLED") return { ok: false, message: "Subscription is cancelled." };
    if (!latest || latest.id !== subscriptionId || latest.expiresAt.toISOString() !== expiry) return { ok: false, message: "Subscription was renewed, extended, or is no longer active." };
    const offset = Number(offsetText);
    if (latest.status !== "ACTIVE" && offset !== 0) return { ok: false, message: "Subscription is no longer active." };
    if (offset > 0 && latest.expiresAt <= new Date()) return { ok: false, message: "Subscription has expired." };
    return { ok: true, data: { expiryMessage: offset === 0 ? "today" : `in ${offset / 1440} day(s)` } };
  }
  return { ok: false, message: "Unsupported automatic notification category." };
}

async function processPending(): Promise<void> {
  const now = new Date();
  const staleBefore = new Date(now.getTime() - 5 * 60_000);
  const pending = await prisma.automaticNotificationLog.findMany({ where: { scheduledAt: { lte: now }, OR: [{ status: "PENDING" }, { status: "PROCESSING", updatedAt: { lte: staleBefore } }] }, orderBy: { scheduledAt: "asc" }, take: 50 });
  for (const log of pending) {
    const claim = await prisma.automaticNotificationLog.updateMany({ where: { id: log.id, OR: [{ status: "PENDING" }, { status: "PROCESSING", updatedAt: { lte: staleBefore } }] }, data: { status: "PROCESSING" } });
    if (!claim.count) continue;
    try {
      if (log.notificationId) {
        const stuckRecipient = await prisma.notificationRecipient.findFirst({ where: { notificationId: log.notificationId, userId: log.userId, deliveryStatus: "SUBMITTING", updatedAt: { lte: staleBefore } }, select: { id: true } });
        if (stuckRecipient) {
          await prisma.notificationRecipient.update({ where: { id: stuckRecipient.id }, data: { deliveryStatus: "SUBMISSION_UNKNOWN", error: "Worker restarted during Expo submission; automatic retry suppressed." } });
          await prisma.automaticNotificationLog.update({ where: { id: log.id }, data: { status: "SUBMISSION_UNKNOWN", failureReason: "Expo may have accepted this message before the worker restarted; it was not resent." } });
          continue;
        }
      }
      const result = await eligible(log);
      if (!result.ok) { await prisma.automaticNotificationLog.update({ where: { id: log.id }, data: { status: "SKIPPED", failureReason: result.message } }); continue; }
      const rule = await prisma.automaticNotificationRule.findUnique({ where: { category: log.category } });
      if (!rule?.enabled) { await prisma.automaticNotificationLog.update({ where: { id: log.id }, data: { status: "SKIPPED", failureReason: "Rule is disabled." } }); continue; }
      let body = rule.body.replaceAll("{missingInfo}", String(result.data?.missingInfo ?? "")).replaceAll("{expiryMessage}", String(result.data?.expiryMessage ?? ""));
      if (log.category === "INCOMPLETE_REGISTRATION" && !rule.body.includes("{missingInfo}")) body = `${body}\n${String(result.data?.missingInfo ?? "")}`;
      const notification = log.notificationId
        ? await prisma.notification.findUniqueOrThrow({ where: { id: log.notificationId } })
        : await prisma.$transaction(async (tx) => {
            const created = await tx.notification.create({ data: { title: rule.title, body, type: log.category, targetType: "ALL", targetCriteria: {}, data: { type: "automatic", category: log.category }, createdBy: "automatic", status: "PROCESSING", recipients: { create: { userId: log.userId } } } });
            await tx.automaticNotificationLog.update({ where: { id: log.id }, data: { notificationId: created.id } });
            return created;
          });
      await sendNotification(notification.id);
      const recipient = await prisma.notificationRecipient.findFirst({ where: { notificationId: notification.id, userId: log.userId }, select: { deliveryStatus: true, error: true } });
      if (recipient?.deliveryStatus === "SUBMITTING") {
        await prisma.notificationRecipient.updateMany({ where: { notificationId: notification.id, userId: log.userId, deliveryStatus: "SUBMITTING", updatedAt: { lte: staleBefore } }, data: { deliveryStatus: "SUBMISSION_UNKNOWN", error: "Worker restarted during Expo submission; automatic retry suppressed." } });
      }
      const finalRecipient = await prisma.notificationRecipient.findFirst({ where: { notificationId: notification.id, userId: log.userId }, select: { deliveryStatus: true, error: true } });
      await prisma.automaticNotificationLog.update({ where: { id: log.id }, data: { status: finalRecipient?.deliveryStatus ?? "FAILED", failureReason: finalRecipient?.error ?? null } });
    } catch (error) {
      await prisma.automaticNotificationLog.update({ where: { id: log.id }, data: { status: "FAILED", failureReason: error instanceof Error ? error.message.slice(0, 500) : "Automatic notification failed." } }).catch(() => undefined);
    }
  }
}

async function reconcileExpoReceipts(): Promise<void> {
  const rows = await prisma.notificationRecipient.findMany({ where: { deliveryStatus: "EXPO_ACCEPTED", expoTicketIds: { isEmpty: false } }, take: 300, select: { id: true, expoTicketIds: true, expoTicketTokens: true } });
  const ticketToRecipient = new Map<string, { recipientId: string; token: string }>();
  for (const row of rows) for (const ticket of row.expoTicketTokens as Array<{ id: string; token: string }>) ticketToRecipient.set(ticket.id, { recipientId: row.id, token: ticket.token });
  const ids = [...ticketToRecipient.keys()];
  const receiptByTicket = new Map<string, { status?: string; message?: string; details?: { error?: string } }>();
  for (let index = 0; index < ids.length; index += 300) {
    const batch = ids.slice(index, index + 300);
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/getReceipts", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ ids: batch }) });
      if (!response.ok) continue;
      const json = await response.json() as { data?: Record<string, { status?: string; message?: string; details?: { error?: string } }> };
      for (const [ticketId, receipt] of Object.entries(json.data ?? {})) receiptByTicket.set(ticketId, receipt);
    } catch {
      // Keep accepted tickets for a later receipt check.
    }
  }
  for (const row of rows) {
    const tickets = (row.expoTicketTokens as Array<{ id: string; token: string }>).filter((ticket) => row.expoTicketIds.includes(ticket.id));
    if (!tickets.length || tickets.some((ticket) => !["ok", "error"].includes(receiptByTicket.get(ticket.id)?.status ?? ""))) continue;
    const receipts = tickets.map((ticket) => ({ ticket, receipt: receiptByTicket.get(ticket.id)! }));
    const delivered = receipts.some(({ receipt }) => receipt.status === "ok");
    for (const { ticket, receipt } of receipts) if (receipt.status === "error" && receipt.details?.error === "DeviceNotRegistered") {
      await prisma.pushDevice.updateMany({ where: { expoPushToken: ticket.token }, data: { isActive: false } });
    }
    const reason = delivered ? null : String(receipts.find(({ receipt }) => receipt.status === "error")?.receipt.message ?? "Expo delivery failed").slice(0, 500);
    const status = delivered ? "DELIVERED" : "FAILED";
    const changed = await prisma.notificationRecipient.updateMany({ where: { id: row.id, deliveryStatus: "EXPO_ACCEPTED" }, data: { deliveryStatus: status, ...(delivered ? { deliveredAt: new Date() } : {}), error: reason, expoTicketIds: [] } });
    if (changed.count) await prisma.automaticNotificationLog.updateMany({ where: { notification: { recipients: { some: { id: row.id } } }, status: "EXPO_ACCEPTED" }, data: { status, failureReason: reason } });
  }
}

export function startAutomaticNotificationWorker(): () => void {
  let running = false;
  const tick = async () => { if (running) return; running = true; try { const now = new Date(); const rules = await prisma.automaticNotificationRule.findMany(); for (const rule of rules) await collectDue(rule, now); await processPending(); await reconcileExpoReceipts(); } catch (error) { console.error("Automatic notification worker tick failed.", error); } finally { running = false; } };
  const timer = setInterval(() => { void tick(); }, POLL_MS); timer.unref(); void tick();
  return () => clearInterval(timer);
}

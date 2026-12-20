import { Router } from "express";
import { requireAuth } from "../auth/auth.middleware";
import { requireAdmin } from "../admin/admin.middleware";
import prisma from "../../prisma";
import { z } from "zod";

const router = Router();
export const registerSchema = z.object({ expoPushToken: z.string().startsWith("ExponentPushToken[").or(z.string().startsWith("ExpoPushToken[")), platform: z.enum(["ios", "android"]), deviceName: z.string().max(120).optional() });
export const composeSchema = z.object({ title: z.string().trim().min(1).max(100), body: z.string().trim().min(1).max(500), type: z.string().max(40).default("ANNOUNCEMENT"), targetType: z.enum(["ALL", "GRADE", "SCHOOL"]).default("ALL"), targetCriteria: z.record(z.string(), z.unknown()).default({}), data: z.record(z.string(), z.unknown()).default({}), sendNow: z.boolean().default(false), scheduledAt: z.string().datetime().optional() });

function routeId(param: string | string[] | undefined): string | undefined {
  return Array.isArray(param) ? param[0] : param;
}

export async function sendNotification(id: string) {
  const notification = await prisma.notification.findUnique({ where: { id }, include: { recipients: { include: { user: { include: { pushDevices: { where: { isActive: true } } } } } } } });
  if (!notification) return;
  await prisma.notification.update({ where: { id }, data: { status: "PROCESSING" } });
  const pendingRecipients = notification.recipients.filter(r => r.deliveryStatus === "PENDING");
  const claimedRecipients = [] as typeof pendingRecipients;
  for (const recipient of pendingRecipients) {
    const claim = await prisma.notificationRecipient.updateMany({ where: { id: recipient.id, deliveryStatus: "PENDING" }, data: { deliveryStatus: recipient.user.pushDevices.length ? "SUBMITTING" : "SKIPPED", ...(recipient.user.pushDevices.length ? {} : { error: "No active push device." }) } });
    if (claim.count && recipient.user.pushDevices.length) claimedRecipients.push(recipient);
  }
  const records = claimedRecipients.flatMap(r => r.user.pushDevices.map(d => ({ recipientId: r.id, token: d.expoPushToken })));
  let accepted = 0;
  for (let i = 0; i < records.length; i += 100) {
    const batch = records.slice(i, i + 100);
    try {
      const response = await fetch("https://exp.host/--/api/v2/push/send", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(batch.map(x => ({ to: x.token, title: notification.title, body: notification.body, data: notification.data, sound: "default" }))) });
      if (!response.ok) {
        const knownRejection = response.status >= 400 && response.status < 500;
        await prisma.notificationRecipient.updateMany({ where: { id: { in: [...new Set(batch.map(x => x.recipientId))] }, deliveryStatus: "SUBMITTING" }, data: { deliveryStatus: knownRejection ? "FAILED" : "SUBMISSION_UNKNOWN", error: `Expo request failed with HTTP ${response.status}.` } });
        continue;
      }
      const json: any = await response.json();
      for (const [index, rec] of batch.entries()) {
        const ticket = json.data?.[index];
        if (!ticket) {
          await prisma.notificationRecipient.update({ where: { id: rec.recipientId }, data: { deliveryStatus: "SUBMISSION_UNKNOWN", error: "Expo response omitted the delivery ticket; automatic retry suppressed." } });
          continue;
        }
        if (ticket.status === "ok") { accepted++; await prisma.notificationRecipient.update({ where: { id: rec.recipientId }, data: { deliveryStatus: "EXPO_ACCEPTED", expoTicketIds: { push: ticket.id }, expoTicketTokens: { push: { id: ticket.id, token: rec.token } } } }); }
        else { await prisma.notificationRecipient.update({ where: { id: rec.recipientId }, data: { deliveryStatus: "FAILED", error: String(ticket.message ?? "Expo rejected message").slice(0, 500) } }); if (ticket.details?.error === "DeviceNotRegistered") await prisma.pushDevice.update({ where: { expoPushToken: rec.token }, data: { isActive: false } }); }
      }
    } catch { await prisma.notificationRecipient.updateMany({ where: { id: { in: [...new Set(batch.map(x => x.recipientId))] }, deliveryStatus: "SUBMITTING" }, data: { deliveryStatus: "SUBMISSION_UNKNOWN", error: "Expo request outcome is unknown; automatic retry suppressed." } }); }
  }
  await prisma.notification.update({ where: { id }, data: { status: accepted === records.length ? "SENT" : accepted ? "PARTIALLY_SENT" : "FAILED", sentAt: new Date() } });
}

router.post("/devices/register", requireAuth, async (req, res) => { const parsed = registerSchema.safeParse(req.body); if (!parsed.success) { res.status(400).json({ message: "Invalid push device." }); return; } const device = await prisma.pushDevice.upsert({ where: { expoPushToken: parsed.data.expoPushToken }, create: { ...parsed.data, userId: Number(req.user!.id) }, update: { ...parsed.data, userId: Number(req.user!.id), isActive: true, lastSeenAt: new Date() } }); res.status(200).json({ id: device.id, isActive: device.isActive }); });
router.delete("/devices/unregister", requireAuth, async (req, res) => { const token = z.string().safeParse(req.body?.expoPushToken); if (!token.success) { res.status(400).json({ message: "expoPushToken is required." }); return; } await prisma.pushDevice.updateMany({ where: { expoPushToken: token.data, userId: Number(req.user!.id) }, data: { isActive: false } }); res.status(204).end(); });
router.get("/notifications", requireAuth, async (req, res) => { const page = Math.max(1, Number(req.query.page) || 1), limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20)); const [rows,total] = await Promise.all([prisma.notificationRecipient.findMany({ where: { userId: Number(req.user!.id) }, include: { notification: true }, orderBy: { createdAt: "desc" }, skip: (page-1)*limit, take: limit }), prisma.notificationRecipient.count({ where: { userId: Number(req.user!.id) } })]); res.json({ notifications: rows.map(r => ({ ...r.notification, recipientId:r.id, readAt:r.readAt, recipientCreatedAt:r.createdAt })), total, page, limit }); });
router.patch("/notifications/:id/read", requireAuth, async (req,res) => { const id = routeId(req.params.id); if (!id) { res.status(400).json({ message: "Invalid notification id." }); return; } const row = await prisma.notificationRecipient.updateMany({ where: { id, userId: Number(req.user!.id), readAt: null }, data: { readAt: new Date() } }); res.json({ success: true, updated: row.count }); });
router.patch("/notifications/read-all", requireAuth, async (req,res) => { const row = await prisma.notificationRecipient.updateMany({ where: { userId: Number(req.user!.id), readAt: null }, data: { readAt: new Date() } }); res.json({ success: true, updated: row.count }); });
router.post("/admin/notifications", requireAdmin, async (req,res) => { const parsed = composeSchema.safeParse(req.body); if (!parsed.success) { res.status(400).json({ message: parsed.error.issues[0]?.message }); return; } const p = parsed.data; const userWhere: any = p.targetType === "GRADE" ? { gradeId: Number(p.targetCriteria.gradeId) } : p.targetType === "SCHOOL" ? { schoolCode: String(p.targetCriteria.schoolCode ?? "") } : {}; if (p.targetType === "GRADE" && !Number.isInteger(userWhere.gradeId) || p.targetType === "SCHOOL" && !userWhere.schoolCode) { res.status(400).json({ message: "Target criteria is required." }); return; } const users = await prisma.user.findMany({ where: userWhere, select: { id:true } }); const row = await prisma.notification.create({ data: { title:p.title, body:p.body, type:p.type, targetType:p.targetType, targetCriteria:p.targetCriteria as any, data:p.data as any, createdBy:req.admin!.id, status:p.sendNow?"PROCESSING":p.scheduledAt?"SCHEDULED":"DRAFT", scheduledAt:p.scheduledAt?new Date(p.scheduledAt):null, recipients:{ create: users.map(u=>({userId:u.id})) } } }); if (p.sendNow) { await sendNotification(row.id); } res.status(201).json({ notification: row, recipientCount: users.length }); });
router.get("/admin/notifications", requireAdmin, async (_req,res) => { const notifications = await prisma.notification.findMany({ orderBy:{createdAt:"desc"}, take:100, include:{_count:{select:{recipients:true}}} }); res.json({notifications}); });
const automaticCategories = ["INCOMPLETE_REGISTRATION", "INACTIVE_LEARNER", "SUBSCRIPTION_EXPIRY"] as const;
export const automaticRuleSchema = z.object({ enabled: z.boolean(), title: z.string().trim().min(1).max(100), body: z.string().trim().min(1).max(500), triggerMinutes: z.array(z.number().int().min(0).max(525600)).min(1).max(12).refine((values) => new Set(values).size === values.length, "Trigger timings must be unique."), maxReminders: z.number().int().min(1).max(12), repeatEveryMinutes: z.number().int().min(1).max(525600).nullable() });
router.get("/admin/automatic-notifications/rules", requireAdmin, async (_req, res) => { const rules = await prisma.automaticNotificationRule.findMany({ orderBy: { category: "asc" } }); res.json({ rules }); });
router.put("/admin/automatic-notifications/rules/:category", requireAdmin, async (req, res) => { const category = routeId(req.params.category); if (!category || !automaticCategories.includes(category as typeof automaticCategories[number])) { res.status(404).json({ message: "Automatic notification category not found." }); return; } const parsed = automaticRuleSchema.safeParse(req.body); if (!parsed.success) { res.status(400).json({ message: parsed.error.issues[0]?.message ?? "Invalid automatic notification rule." }); return; } const p = parsed.data; if ((category !== "SUBSCRIPTION_EXPIRY" && p.triggerMinutes.some((minute) => minute === 0)) || (category !== "INACTIVE_LEARNER" && p.repeatEveryMinutes !== null)) { res.status(400).json({ message: "Timing values are invalid for this category." }); return; } const rule = await prisma.automaticNotificationRule.upsert({ where: { category }, create: { category, ...p }, update: p }); res.json({ rule }); });
router.get("/admin/automatic-notifications/history", requireAdmin, async (req, res) => { const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100)); const logs = await prisma.automaticNotificationLog.findMany({ take: limit, orderBy: { scheduledAt: "desc" }, include: { user: { select: { userID: true } }, notification: { include: { recipients: { select: { deliveryStatus: true, error: true } } } } } }); res.json({ history: logs.map(log => ({ id: log.id, category: log.category, recipient: log.user.userID, scheduledAt: log.scheduledAt, status: log.status, failureReason: log.failureReason ?? log.notification?.recipients[0]?.error ?? null })) }); });
router.post("/admin/notifications/:id/send", requireAdmin, async (req,res) => { const id = routeId(req.params.id); if (!id) { res.status(400).json({ message: "Invalid notification id." }); return; } const n=await prisma.notification.findUnique({where:{id}}); if(!n||!["DRAFT","SCHEDULED"].includes(n.status)){res.status(409).json({message:"Notification cannot be sent."});return;} const claim=await prisma.notification.updateMany({where:{id,status:n.status},data:{status:"PROCESSING"}}); if(!claim.count){res.status(409).json({message:"Notification is already being sent."});return;} await sendNotification(n.id); res.json({success:true}); });
export default router;

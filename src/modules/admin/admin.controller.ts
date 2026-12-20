import type { Request, Response } from "express";

import bcrypt from "bcryptjs";
import prisma from "../../prisma";
import { usersService } from "../users/users.service";
import { parseAdminLoginBody, parseAdminRegisterBody, parseAdminUpdateUserBody, parseAdminUpdateProfileBody } from "./admin.schema";
import { adminAuthService } from "./admin.service";
import { reconcileProviderPayment } from "../subscriptions/subscriptions.service";

function sendError(res: Response, status: number, message: string): void {
  res.status(status).json({
    success: false,
    message,
  });
}

export const adminController = {
  getUser: async (req: Request, res: Response): Promise<void> => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const user = await usersService.getById(id);
      if (!user) {
        sendError(res, 404, "User not found.");
        return;
      }
      res.status(200).json({ success: true, user });
    } catch {
      sendError(res, 500, "Failed to fetch user.");
    }
  },

  login: async (req: Request, res: Response): Promise<void> => {
    try {
      const payload = parseAdminLoginBody(req.body);
      const result = await adminAuthService.login(payload);

      res.status(200).json({
        success: true,
        message: "Admin login successful.",
        token: result.token,
        admin: result.admin,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Admin login failed.";
      sendError(res, 401, message);
    }
  },

  me: async (req: Request, res: Response): Promise<void> => {
    if (!req.admin) {
      sendError(res, 401, "Unauthorized admin.");
      return;
    }

    res.status(200).json({
      success: true,
      admin: req.admin,
    });
  },

  listUsers: async (_req: Request, res: Response): Promise<void> => {
    try {
      const page = Math.max(1, Number(_req.query.page) || 1);
      const limit = Math.min(1000, Math.max(1, Number(_req.query.limit) || 15));
      const [rows, total] = await Promise.all([
        prisma.user.findMany({
          skip: (page - 1) * limit, take: limit, orderBy: { id: "asc" },
          select: {
            id: true, userID: true, email: true, emailStatus: true, language: true,
            gradeId: true, grade: { select: { id: true, name: true, code: true } },
            profilePic: true, playerId: true, player: { select: { id: true, name: true } },
            playerSkinId: true, playerSkin: { select: { id: true, name: true } },
            subscriptions: { where: { status: { in: ["ACTIVE", "EXPIRED"] } }, orderBy: { expiresAt: "desc" }, take: 1,
              select: { status: true, startedAt: true, expiresAt: true, plan: { select: { code: true, name: true } } } },
          },
        }),
        prisma.user.count(),
      ]);
      const now = new Date();
      const users = rows.map((user) => {
        const latest = user.subscriptions[0];
        const subscription = latest ? { ...latest, status: latest.status === "ACTIVE" && latest.expiresAt > now ? "ACTIVE" : "EXPIRED", planCode: latest.plan.code, planName: latest.plan.name } : null;
        return { ...user, id: user.id.toString(), grade: user.grade ? { ...user.grade, id: user.grade.id.toString() } : null,
        subscription,
        subscriptions: undefined,
      }; });

      res.status(200).json({
        success: true,
        users, total, page, limit, totalPages: Math.ceil(total / limit),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to fetch users.";
      sendError(res, 500, message);
    }
  },

  listPayments: async (req: Request, res: Response): Promise<void> => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
      const allowedStatuses = ["CREATED", "PENDING", "COMPLETED", "FAILED", "CANCELLED", "EXPIRED", "AMOUNT_MISMATCH"] as const;
      const requestedStatus = typeof req.query.status === "string" ? req.query.status.trim().toUpperCase() : "ALL";
      if (requestedStatus !== "ALL" && !allowedStatuses.includes(requestedStatus as typeof allowedStatuses[number])) {
        sendError(res, 400, "Invalid payment status filter.");
        return;
      }
      const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 200) : "";
      const where = {
        ...(requestedStatus !== "ALL" ? { status: requestedStatus as typeof allowedStatuses[number] } : {}),
        ...(search ? {
          OR: [
            { externalRef: { contains: search, mode: "insensitive" as const } },
            { providerReference: { contains: search, mode: "insensitive" as const } },
            { providerOrderId: { contains: search, mode: "insensitive" as const } },
            { providerTransactionId: { contains: search, mode: "insensitive" as const } },
            { user: { is: { userID: { contains: search, mode: "insensitive" as const } } } },
            { user: { is: { email: { contains: search, mode: "insensitive" as const } } } },
            { plan: { is: { name: { contains: search, mode: "insensitive" as const } } } },
          ],
        } : {}),
      };
      const [payments, total] = await Promise.all([
        prisma.payment.findMany({
          where, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: "desc" },
          select: { id: true, externalRef: true, providerOrderId: true, amount: true, currency: true, status: true,
            providerReference: true, providerTransactionId: true, createdAt: true, completedAt: true,
            user: { select: { id: true, userID: true, email: true } }, plan: { select: { code: true, name: true } } },
        }), prisma.payment.count({ where }),
      ]);
      res.status(200).json({ success: true, payments, total, page, limit, totalPages: Math.ceil(total / limit) });
    } catch {
      sendError(res, 500, "Failed to fetch payment history.");
    }
  },

  reconcilePayment: async (req: Request, res: Response): Promise<void> => {
    try {
      const paymentId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const payment = await prisma.payment.findUnique({
        where: { id: paymentId },
        select: { id: true, status: true, providerOrderId: true },
      });
      if (!payment) {
        sendError(res, 404, "Payment not found.");
        return;
      }
      if (payment.status !== "CREATED" && payment.status !== "PENDING") {
        res.status(409).json({ success: false, message: "Only created or pending payments can be checked with Sayari.", status: payment.status });
        return;
      }
      if (!payment.providerOrderId) {
        res.status(409).json({ success: false, message: "This payment has no Sayari order ID to verify.", status: payment.status });
        return;
      }

      console.info(JSON.stringify({ component: "admin-payments", event: "PROVIDER_CHECK_REQUESTED", paymentId: payment.id, adminId: req.admin?.id ?? null }));
      const result = await reconcileProviderPayment(payment.id);
      if (result.error) {
        console.warn(JSON.stringify({ component: "admin-payments", event: "PROVIDER_CHECK_FAILED", paymentId: payment.id, adminId: req.admin?.id ?? null }));
        res.status(502).json({ success: false, message: result.error });
        return;
      }

      console.info(JSON.stringify({ component: "admin-payments", event: "PROVIDER_CHECK_FINISHED", paymentId: payment.id, adminId: req.admin?.id ?? null, status: result.status ?? null, providerStatus: result.providerStatus ?? null }));
      res.status(200).json({ success: true, paymentId: payment.id, status: result.status ?? payment.status, providerStatus: result.providerStatus ?? null });
    } catch {
      sendError(res, 500, "Could not verify payment status.");
    }
  },

  deleteUser: async (req: Request, res: Response): Promise<void> => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const userId = Number(id);

      if (!Number.isInteger(userId) || userId <= 0) {
        sendError(res, 400, "Invalid user id.");
        return;
      }

      const user = await usersService.getById(id);

      if (!user) {
        sendError(res, 404, "User not found.");
        return;
      }

      await prisma.$transaction(async (tx) => {
        const payments = await tx.payment.findMany({
          where: { userId },
          select: { id: true },
        });
        const paymentIds = payments.map(({ id }) => id);

        // Keep provider audit events while detaching them from the deleted account.
        if (paymentIds.length > 0) {
          await tx.paymentEvent.updateMany({
            where: { paymentId: { in: paymentIds } },
            data: { paymentId: null },
          });
        }

        await tx.subscription.deleteMany({ where: { userId } });
        await tx.payment.deleteMany({ where: { userId } });
        await tx.user.delete({ where: { id: userId } });
      });

      res.status(200).json({
        success: true,
        message: "User deleted successfully.",
        user,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to delete user.";
      sendError(res, 500, message);
    }
  },

  updateUser: async (req: Request, res: Response): Promise<void> => {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const userId = Number(id);

      if (!Number.isInteger(userId)) {
        sendError(res, 400, "Invalid user id.");
        return;
      }

      const existingUser = await usersService.getById(id);

      if (!existingUser) {
        sendError(res, 404, "User not found.");
        return;
      }

      const payload = parseAdminUpdateUserBody(req.body);

      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: payload,
        select: {
          id: true,
          userID: true,
          email: true,
          gradeId: true,
          grade: {
            select: {
              id: true,
              name: true,
              code: true,
            },
          },
          profilePic: true,
          playerId: true,
          playerSkinId: true,
          player: {
            select: {
              id: true,
              name: true,
              url1: true,
              url2: true,
              description: true,
            },
          },
          playerSkin: {
            select: {
              id: true,
              name: true,
              url1: true,
              url2: true,
              description: true,
            },
          },
        },
      });

      res.status(200).json({
        success: true,
        message: "User updated successfully.",
        user: {
          id: updatedUser.id.toString(),
          userID: updatedUser.userID,
          email: updatedUser.email,
          gradeId: updatedUser.gradeId,
          grade: updatedUser.grade
            ? {
                id: updatedUser.grade.id.toString(),
                name: updatedUser.grade.name,
                code: updatedUser.grade.code,
              }
            : null,
          profilePic: updatedUser.profilePic,
          playerId: updatedUser.playerId,
          playerSkinId: updatedUser.playerSkinId,
          player: updatedUser.player
            ? {
                id: updatedUser.player.id,
                name: updatedUser.player.name,
                url1: updatedUser.player.url1,
                url2: updatedUser.player.url2,
                description: updatedUser.player.description,
              }
            : null,
          playerSkin: updatedUser.playerSkin
            ? {
                id: updatedUser.playerSkin.id,
                name: updatedUser.playerSkin.name,
                url1: updatedUser.playerSkin.url1,
                url2: updatedUser.playerSkin.url2,
                description: updatedUser.playerSkin.description,
              }
            : null,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update user.";
      sendError(res, 500, message);
    }
  },

  register: async (req: Request, res: Response): Promise<void> => {
    try {
      const payload = parseAdminRegisterBody(req.body);
      const created = await adminAuthService.register(payload);

      res.status(201).json({
        success: true,
        message: "Admin registered successfully.",
        admin: created,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Admin registration failed.";
      sendError(res, 400, message);
    }
  },

  logout: async (req: Request, res: Response): Promise<void> => {
    if (!req.admin) {
      sendError(res, 401, "Unauthorized admin.");
      return;
    }

    res.status(200).json({
      success: true,
      message: "Admin logged out successfully. Please discard the token on the client.",
    });
  },

  updateProfile: async (req: Request, res: Response): Promise<void> => {
    if (!req.admin) {
      sendError(res, 401, "Unauthorized admin.");
      return;
    }

    try {
      const adminId = Number(req.admin.id);
      const payload = parseAdminUpdateProfileBody(req.body);

      const existingAdmin = await prisma.admin.findUnique({
        where: { id: adminId },
      });

      if (!existingAdmin) {
        sendError(res, 404, "Admin not found.");
        return;
      }

      // If changing password, verify current password
      if (payload.newPassword) {
        if (!payload.currentPassword) {
          sendError(res, 400, "Current password is required to change password.");
          return;
        }

        const isPasswordValid = await bcrypt.compare(payload.currentPassword, existingAdmin.password);
        if (!isPasswordValid) {
          sendError(res, 401, "Current password is incorrect.");
          return;
        }
      }

      // Check if email is being changed and if it's already taken
      if (payload.email && payload.email !== existingAdmin.email) {
        const emailExists = await prisma.admin.findUnique({
          where: { email: payload.email.toLowerCase() },
        });

        if (emailExists) {
          sendError(res, 400, "An admin with this email already exists.");
          return;
        }
      }

      // Prepare update data
      const dataToUpdate: Record<string, any> = {};
      if (payload.email) {
        dataToUpdate.email = payload.email.toLowerCase();
      }
      if (payload.name !== undefined) {
        dataToUpdate.name = payload.name?.trim() || null;
      }
      if (payload.newPassword) {
        dataToUpdate.password = await bcrypt.hash(payload.newPassword, 10);
      }

      const updatedAdmin = await prisma.admin.update({
        where: { id: adminId },
        data: dataToUpdate,
        select: {
          id: true,
          email: true,
          name: true,
        },
      });

      res.status(200).json({
        success: true,
        message: "Admin profile updated successfully.",
        admin: {
          id: updatedAdmin.id.toString(),
          email: updatedAdmin.email,
          name: updatedAdmin.name,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to update admin profile.";
      sendError(res, 500, message);
    }
  },
};

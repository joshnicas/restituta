import assert from "node:assert/strict";
import test from "node:test";
import { automaticRuleSchema, composeSchema, registerSchema } from "./notifications.routes";

test("device registration accepts Expo tokens and supported platforms", () => {
  assert.equal(registerSchema.safeParse({ expoPushToken: "ExponentPushToken[abc]", platform: "android" }).success, true);
  assert.equal(registerSchema.safeParse({ expoPushToken: "not-a-token", platform: "android" }).success, false);
  assert.equal(registerSchema.safeParse({ expoPushToken: "ExponentPushToken[abc]", platform: "web" }).success, false);
});

test("notification creation validates content and targeting criteria shape", () => {
  const parsed = composeSchema.safeParse({ title: "  Learn today ", body: "Open a new lesson", targetType: "GRADE", targetCriteria: { gradeId: 2 } });
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.title, "Learn today");
    assert.equal(parsed.data.sendNow, false);
    assert.equal(parsed.data.targetType, "GRADE");
  }
  assert.equal(composeSchema.safeParse({ title: "", body: "body" }).success, false);
  assert.equal(composeSchema.safeParse({ title: "title", body: "x".repeat(501) }).success, false);
});

test("automatic rule validation rejects invalid timing and reminder limits", () => {
  const valid = { enabled: false, title: "Reminder", body: "Message", triggerMinutes: [30, 1440], maxReminders: 2, repeatEveryMinutes: null };
  assert.equal(automaticRuleSchema.safeParse(valid).success, true);
  assert.equal(automaticRuleSchema.safeParse({ ...valid, triggerMinutes: [30, -1] }).success, false);
  assert.equal(automaticRuleSchema.safeParse({ ...valid, triggerMinutes: [30, 30] }).success, false);
  assert.equal(automaticRuleSchema.safeParse({ ...valid, maxReminders: 0 }).success, false);
  assert.equal(automaticRuleSchema.safeParse({ ...valid, maxReminders: 13 }).success, false);
});

import assert from "node:assert/strict";
import test from "node:test";
import { AUTOMATIC_NOTIFICATION_DEFAULTS, missingRegistrationInfo } from "./automatic-notifications.worker";

test("incomplete registration reminders distinguish missing password and missing contacts", () => {
  assert.match(missingRegistrationInfo({ passwordHash: null, email: "a@b.test", phoneNumber: null })!, /set a password/i);
  assert.match(missingRegistrationInfo({ passwordHash: "bcrypt-hash", email: null, phoneNumber: null })!, /either an email address or phone number/i);
  const bothMissing = missingRegistrationInfo({ passwordHash: null, email: null, phoneNumber: null });
  assert.match(bothMissing!, /set a password/i);
  assert.match(bothMissing!, /email address or phone number/i);
});

test("either email or phone with a password completes registration", () => {
  assert.equal(missingRegistrationInfo({ passwordHash: "bcrypt-hash", email: "a@b.test", phoneNumber: null }), null);
  assert.equal(missingRegistrationInfo({ passwordHash: "bcrypt-hash", email: null, phoneNumber: "+255700000000" }), null);
  assert.equal(missingRegistrationInfo({ passwordHash: "bcrypt-hash", email: "a@b.test", phoneNumber: "+255700000000" }), null);
});

test("automatic reminder defaults use requested intervals and start disabled", () => {
  assert.deepEqual(AUTOMATIC_NOTIFICATION_DEFAULTS.map((rule) => [...rule.triggerMinutes]), [[30, 1440], [4320, 10080], [10080, 1440, 0]]);
});

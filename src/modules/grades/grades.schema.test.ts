import assert from "node:assert/strict";
import test from "node:test";
import { parseGradeCreateBody } from "./grades.schema";

test("grade creation does not require a curriculum version id", () => {
  assert.deepEqual(parseGradeCreateBody({
    name: "Standard VII",
    code: "STANDARD_VII",
    level: 7,
    stage: "PRIMARY",
    active: true,
  }), {
    name: "Standard VII",
    code: "STANDARD_VII",
    level: 7,
    stage: "PRIMARY",
    active: true,
  });
});

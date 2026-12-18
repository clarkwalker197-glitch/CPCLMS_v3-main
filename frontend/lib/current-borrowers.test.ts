import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatCurrentBorrowerDueDate,
  getCurrentBorrowerFullName,
  getCurrentBorrowerInitials,
  getCurrentBorrowerStatus,
} from "./current-borrowers";

const now = new Date("2026-12-17T05:00:00.000Z");

describe("current borrower display helpers", () => {
  it("uses Asia/Manila calendar days for overdue and due-soon statuses", () => {
    assert.deepEqual(
      getCurrentBorrowerStatus("2026-12-16T15:00:00.000Z", now),
      { label: "Overdue · 1 day", className: "bg-red-500/15 text-red-400" }
    );
    assert.equal(getCurrentBorrowerStatus("2026-12-19T02:00:00.000Z", now).label, "Due soon");
    assert.equal(getCurrentBorrowerStatus("2026-12-20T02:00:00.000Z", now).label, "Borrowed");
  });

  it("uses a neutral borrowed state for missing or invalid due dates", () => {
    assert.equal(getCurrentBorrowerStatus(null, now).label, "Borrowed");
    assert.equal(getCurrentBorrowerStatus("not-a-date", now).label, "Borrowed");
  });

  it("formats due dates in Manila time", () => {
    assert.equal(formatCurrentBorrowerDueDate("2026-12-19T16:00:00.000Z"), "Dec 20, 2026");
    assert.equal(formatCurrentBorrowerDueDate(null), null);
  });

  it("handles unknown and long member names", () => {
    assert.equal(getCurrentBorrowerFullName(null), "Unknown member");
    assert.equal(getCurrentBorrowerInitials(null), "U");
    assert.equal(
      getCurrentBorrowerFullName({
        id: "member-1",
        firstName: "Alexandria",
        lastName: "Extraordinarilylonglastname",
        suffix: "Jr.",
        avatar: null,
      }),
      "Alexandria Extraordinarilylonglastname Jr."
    );
    assert.equal(
      getCurrentBorrowerInitials({
        id: "member-1",
        firstName: "Alexandria",
        lastName: "Extraordinarilylonglastname",
        suffix: null,
        avatar: null,
      }),
      "AE"
    );
  });
});

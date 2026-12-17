import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatBorrowerDueDate,
  getBorrowerFullName,
  getBorrowerInitials,
  getBorrowerStatus,
} from "./recent-borrowers";

const now = new Date("2026-12-17T05:00:00.000Z");

describe("recent borrower display helpers", () => {
  it("uses Asia/Manila calendar days for overdue and due-soon statuses", () => {
    assert.deepEqual(
      getBorrowerStatus("ACTIVE", "2026-12-16T15:00:00.000Z", now),
      { label: "Overdue · 1 day", className: "bg-red-500/15 text-red-400" }
    );
    assert.equal(getBorrowerStatus("ACTIVE", "2026-12-19T02:00:00.000Z", now).label, "Due soon");
    assert.equal(getBorrowerStatus("ACTIVE", "2026-12-20T02:00:00.000Z", now).label, "Borrowed");
  });

  it("keeps returned and missing-due-date states distinct", () => {
    assert.equal(getBorrowerStatus("RETURNED", "2026-12-16T16:00:00.000Z", now).label, "Returned");
    assert.equal(getBorrowerStatus("ACTIVE", null, now).label, "Borrowed");
    assert.equal(getBorrowerStatus("ACTIVE", "not-a-date", now).label, "Borrowed");
  });

  it("formats due dates in Manila time", () => {
    assert.equal(formatBorrowerDueDate("2026-12-19T16:00:00.000Z"), "Dec 20, 2026");
    assert.equal(formatBorrowerDueDate(null), null);
  });

  it("handles unknown and long member names", () => {
    assert.equal(getBorrowerFullName(null), "Unknown member");
    assert.equal(getBorrowerInitials(null), "U");
    assert.equal(
      getBorrowerFullName({
        firstName: "Alexandria",
        lastName: "Extraordinarilylonglastname",
        suffix: "Jr.",
        avatar: null,
      }),
      "Alexandria Extraordinarilylonglastname Jr."
    );
    assert.equal(
      getBorrowerInitials({
        firstName: "Alexandria",
        lastName: "Extraordinarilylonglastname",
        suffix: null,
        avatar: null,
      }),
      "AE"
    );
  });
});

CREATE INDEX "borrow_transactions_status_return_due_date_idx"
ON "borrow_transactions"("status", "return_date", "due_date");

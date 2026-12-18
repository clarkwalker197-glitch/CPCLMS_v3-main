CREATE INDEX "borrow_transactions_book_id_status_return_date_idx"
ON "borrow_transactions"("book_id", "status", "return_date");

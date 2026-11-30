-- CreateTable
CREATE TABLE "lot_confirmations" (
    "id" UUID NOT NULL,
    "line" TEXT NOT NULL,
    "lot" TEXT NOT NULL,
    "confirmed_by" UUID NOT NULL,
    "confirmed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lot_confirmations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "lot_confirmations_line_lot_key" ON "lot_confirmations"("line", "lot");


-- CreateTable
CREATE TABLE "lot_schedules" (
    "id" UUID NOT NULL,
    "line" TEXT NOT NULL,
    "lot" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "quantity" INTEGER,
    "sectors" JSONB NOT NULL,
    "source_line" INTEGER NOT NULL,
    "imported_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lot_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "lot_schedules_line_idx" ON "lot_schedules"("line");

-- CreateIndex
CREATE INDEX "lot_schedules_lot_idx" ON "lot_schedules"("lot");


-- CreateTable
CREATE TABLE "day_notes" (
    "id" UUID NOT NULL,
    "machine_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "kind" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "order_ids" UUID[],
    "author_id" UUID NOT NULL,
    "author_name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3),

    CONSTRAINT "day_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "day_notes_machine_id_date_idx" ON "day_notes"("machine_id", "date");

-- AddForeignKey
ALTER TABLE "day_notes" ADD CONSTRAINT "day_notes_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "machines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

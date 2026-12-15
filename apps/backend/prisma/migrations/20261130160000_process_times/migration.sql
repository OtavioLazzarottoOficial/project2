-- AlterTable
ALTER TABLE "production_orders" ADD COLUMN "times_overridden" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "process_times" (
    "id" UUID NOT NULL,
    "machine_id" UUID NOT NULL,
    "component_code" TEXT NOT NULL,
    "component" TEXT NOT NULL,
    "setup_seconds" DOUBLE PRECISION NOT NULL,
    "cycle_seconds" DOUBLE PRECISION NOT NULL,
    "pieces_per_cycle" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "notes" TEXT,
    "updated_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3),

    CONSTRAINT "process_times_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "process_times_machine_id_component_code_key" ON "process_times"("machine_id", "component_code");

-- AddForeignKey
ALTER TABLE "process_times" ADD CONSTRAINT "process_times_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "machines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

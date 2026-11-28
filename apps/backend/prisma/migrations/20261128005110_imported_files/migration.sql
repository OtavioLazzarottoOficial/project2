-- AlterTable
ALTER TABLE "production_orders" ADD COLUMN     "imported_file_id" UUID;

-- CreateTable
CREATE TABLE "imported_files" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "machines" TEXT[],
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "imported_files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "imported_files_created_at_idx" ON "imported_files"("created_at");

-- CreateIndex
CREATE INDEX "production_orders_imported_file_id_idx" ON "production_orders"("imported_file_id");

-- AddForeignKey
ALTER TABLE "production_orders" ADD CONSTRAINT "production_orders_imported_file_id_fkey" FOREIGN KEY ("imported_file_id") REFERENCES "imported_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

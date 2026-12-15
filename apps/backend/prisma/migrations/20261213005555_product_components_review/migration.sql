-- AlterTable
ALTER TABLE "product_components" ADD COLUMN     "review_note" TEXT,
ALTER COLUMN "quantity_per_product" DROP NOT NULL;

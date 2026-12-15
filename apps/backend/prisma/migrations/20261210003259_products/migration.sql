-- CreateTable
CREATE TABLE "products" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3),

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_components" (
    "id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "component_code" TEXT NOT NULL,
    "component" TEXT NOT NULL,
    "length_mm" DOUBLE PRECISION NOT NULL,
    "width_mm" DOUBLE PRECISION NOT NULL,
    "thickness_mm" DOUBLE PRECISION NOT NULL,
    "quantity_per_product" INTEGER NOT NULL,
    "gauge" TEXT,
    "machine_id" UUID NOT NULL,
    "setup_seconds" DOUBLE PRECISION NOT NULL,
    "piece_seconds" DOUBLE PRECISION NOT NULL,
    "pieces_per_cycle" INTEGER NOT NULL,

    CONSTRAINT "product_components_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "products_code_key" ON "products"("code");

-- CreateIndex
CREATE INDEX "product_components_machine_id_idx" ON "product_components"("machine_id");

-- CreateIndex
CREATE UNIQUE INDEX "product_components_product_id_component_code_machine_id_key" ON "product_components"("product_id", "component_code", "machine_id");

-- AddForeignKey
ALTER TABLE "product_components" ADD CONSTRAINT "product_components_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_components" ADD CONSTRAINT "product_components_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "machines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

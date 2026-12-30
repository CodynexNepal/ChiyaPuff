-- AlterTable
ALTER TABLE "meetups" ADD COLUMN     "location_lat" DOUBLE PRECISION,
ADD COLUMN     "location_lng" DOUBLE PRECISION,
ADD COLUMN     "location_map_url" TEXT;

-- AlterTable
ALTER TABLE "proposals" ADD COLUMN     "location_lat" DOUBLE PRECISION,
ADD COLUMN     "location_lng" DOUBLE PRECISION,
ADD COLUMN     "location_map_url" TEXT,
ADD COLUMN     "sender_contact" TEXT;

/*
  Warnings:

  - The primary key for the `Ride` table will change. If it partially fails, the table could not be reset. Please manually fix the database and try again.
  - The primary key for the `RideReservation` table will change. If it partially fails, the table could not be reset. Please manually fix the database and try again.

*/
-- CreateEnum
CREATE TYPE "RideStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'FINISHED', 'CANCELLED');
-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('REQUESTED', 'CONFIRMED', 'CANCELLED');

-- CreateTable
CREATE TABLE "Ride" (
    "id" TEXT NOT NULL,
    "driverId" UUID NOT NULL,
    "originText" TEXT NOT NULL,
    "destinationText" TEXT NOT NULL,
    "originLat" DOUBLE PRECISION NOT NULL,
    "originLng" DOUBLE PRECISION NOT NULL,
    "destinationLat" DOUBLE PRECISION NOT NULL,
    "destinationLng" DOUBLE PRECISION NOT NULL,
    "departureAt" TIMESTAMP(3) NOT NULL,
    "seatsTotal" INTEGER NOT NULL DEFAULT 4,
    "seatsAvailable" INTEGER NOT NULL,
    "status" "RideStatus" NOT NULL DEFAULT 'SCHEDULED',
    "description" TEXT,
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ride_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RideReservation" (
    "id" TEXT NOT NULL,
    "rideId" TEXT NOT NULL,
    "passengerId" UUID NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'REQUESTED',
    "pickupLat" DOUBLE PRECISION,
    "pickupLng" DOUBLE PRECISION,
    "pickupText" TEXT,
    "dropoffLat" DOUBLE PRECISION,
    "dropoffLng" DOUBLE PRECISION,
    "dropoffText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RideReservation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Ride_driverId_idx" ON "Ride"("driverId");
-- CreateIndex
CREATE INDEX "Ride_departureAt_idx" ON "Ride"("departureAt");
-- CreateIndex
CREATE INDEX "Ride_status_idx" ON "Ride"("status");
-- CreateIndex
CREATE INDEX "Ride_originLat_originLng_destinationLat_destinationLng_idx" ON "Ride"("originLat", "originLng", "destinationLat", "destinationLng");
-- CreateIndex
CREATE UNIQUE INDEX "RideReservation_rideId_passengerId_key" ON "RideReservation"("rideId", "passengerId");
-- CreateIndex
CREATE INDEX "RideReservation_passengerId_idx" ON "RideReservation"("passengerId");
-- CreateIndex
CREATE INDEX "RideReservation_status_idx" ON "RideReservation"("status");
-- CreateIndex
CREATE INDEX "RideReservation_rideId_idx" ON "RideReservation"("rideId");

-- AddForeignKey
ALTER TABLE "RideReservation" ADD CONSTRAINT "RideReservation_rideId_fkey" FOREIGN KEY ("rideId") REFERENCES "Ride"("id") ON DELETE CASCADE ON UPDATE CASCADE;

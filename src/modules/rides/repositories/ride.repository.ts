// src/modules/rides/repositories/ride.repository.ts
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@infra/db/prisma.service';
import { Ride, RideStatus } from '@prisma/client';
import { CreateRideDTO } from '../dtos/create-ride.dto';
import { UpdateRideDTO } from '../dtos/update-ride.dto';

@Injectable()
export class RideRepository {
  private readonly logger = new Logger(RideRepository.name);

  constructor(private prisma: PrismaService) {}

  async create(driverId: string, createRideDTO: CreateRideDTO): Promise<Ride> {
    return this.prisma.ride.create({
      data: {
        driverId,
        originText: createRideDTO.originText,
        destinationText: createRideDTO.destinationText,
        originLat: createRideDTO.originLat,
        originLng: createRideDTO.originLng,
        destinationLat: createRideDTO.destinationLat,
        destinationLng: createRideDTO.destinationLng,
        departureAt: new Date(createRideDTO.departureAt),
        seatsTotal: createRideDTO.seatsTotal,
        seatsAvailable: createRideDTO.seatsTotal,
        description: createRideDTO.description,
      },
    });
  }

  async findById(id: string): Promise<Ride | null> {
    return this.prisma.ride.findUnique({
      where: { id },
    });
  }

  async findByIdWithReservations(id: string) {
    return this.prisma.ride.findUnique({
      where: { id },
      include: {
        reservations: true,
      },
    });
  }

  async findAll(
    skip: number = 0,
    take: number = 20,
    status?: RideStatus,
  ): Promise<{ data: Ride[]; total: number }> {
    const where: any = status ? { status } : {};

    const [data, total] = await Promise.all([
      this.prisma.ride.findMany({
        where,
        skip,
        take,
        orderBy: { departureAt: 'asc' },
      }),
      this.prisma.ride.count({ where }),
    ]);

    return { data, total };
  }

  async searchByLocation(
    originLat: number,
    originLng: number,
    destinationLat: number,
    destinationLng: number,
    fromDate: Date,
    toDate: Date,
    skip: number = 0,
    take: number = 20,
  ): Promise<{ data: Ride[]; total: number }> {
    // Simplified search: within a 5km radius (approx 0.045 degrees)
    const latDelta = 0.045;
    const lngDelta = 0.045;

    const where = {
      status: RideStatus.SCHEDULED,
      seatsAvailable: { gt: 0 },
      departureAt: {
        gte: fromDate,
        lte: toDate,
      },
      originLat: { gte: originLat - latDelta, lte: originLat + latDelta },
      originLng: { gte: originLng - lngDelta, lte: originLng + lngDelta },
      destinationLat: {
        gte: destinationLat - latDelta,
        lte: destinationLat + latDelta,
      },
      destinationLng: {
        gte: destinationLng - lngDelta,
        lte: destinationLng + lngDelta,
      },
    };

    const [data, total] = await Promise.all([
      this.prisma.ride.findMany({
        where,
        skip,
        take,
        orderBy: { departureAt: 'asc' },
      }),
      this.prisma.ride.count({ where }),
    ]);

    return { data, total };
  }

  async findByDriverId(driverId: string, skip: number = 0, take: number = 20) {
    const [data, total] = await Promise.all([
      this.prisma.ride.findMany({
        where: { driverId },
        skip,
        take,
        orderBy: { departureAt: 'desc' },
      }),
      this.prisma.ride.count({ where: { driverId } }),
    ]);

    return { data, total };
  }

  async update(id: string, updateRideDTO: UpdateRideDTO, version: number): Promise<Ride> {
    const updateData: any = { ...updateRideDTO };
    if (updateRideDTO.departureAt) {
      updateData.departureAt = new Date(updateRideDTO.departureAt);
    }

    return this.prisma.ride.update({
      where: { id, version },
      data: {
        ...updateData,
        version: { increment: 1 },
      },
    });
  }

  async decrementSeatsAndIncrementVersion(
    id: string,
    version: number,
    seatsToReserve: number = 1,
  ): Promise<Ride> {
    return this.prisma.ride.update({
      where: { id, version },
      data: {
        seatsAvailable: { decrement: seatsToReserve },
        version: { increment: 1 },
      },
    });
  }

  async incrementSeatsAndIncrementVersion(
    id: string,
    version: number,
    seatsToFree: number = 1,
  ): Promise<Ride> {
    return this.prisma.ride.update({
      where: { id, version },
      data: {
        seatsAvailable: { increment: seatsToFree },
        version: { increment: 1 },
      },
    });
  }

  async cancel(id: string, version: number): Promise<Ride> {
    return this.prisma.ride.update({
      where: { id, version },
      data: {
        status: RideStatus.CANCELLED,
        version: { increment: 1 },
      },
    });
  }

  async getHistoryByUserId(
    userId: string,
    role: 'driver' | 'passenger',
    skip: number = 0,
    take: number = 20,
  ) {
    if (role === 'driver') {
      return this.findByDriverId(userId, skip, take);
    }

    // For passengers, fetch rides where they have reservations
    const reservations = await this.prisma.rideReservation.findMany({
      where: { passengerId: userId },
      include: { ride: true },
      skip,
      take,
      orderBy: { createdAt: 'desc' },
    });

    const rides = reservations.map((r) => r.ride);
    const total = await this.prisma.rideReservation.count({ where: { passengerId: userId } });

    return { data: rides, total };
  }
}

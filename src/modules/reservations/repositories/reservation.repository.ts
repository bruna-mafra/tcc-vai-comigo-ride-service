// src/modules/reservations/repositories/reservation.repository.ts
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@infra/db/prisma.service';
import { RideReservation, ReservationStatus } from '@prisma/client';
import { CreateReservationDTO } from '../dtos/create-reservation.dto';

@Injectable()
export class ReservationRepository {
  private readonly logger = new Logger(ReservationRepository.name);

  constructor(private prisma: PrismaService) {}

  async create(passengerId: string, createReservationDTO: CreateReservationDTO): Promise<RideReservation> {
    return this.prisma.rideReservation.create({
      data: {
        rideId: createReservationDTO.rideId,
        passengerId,
        status: ReservationStatus.REQUESTED,
        pickupLat: createReservationDTO.pickupLat,
        pickupLng: createReservationDTO.pickupLng,
        pickupText: createReservationDTO.pickupText,
        dropoffLat: createReservationDTO.dropoffLat,
        dropoffLng: createReservationDTO.dropoffLng,
        dropoffText: createReservationDTO.dropoffText,
      },
    });
  }

  async findById(id: string): Promise<RideReservation | null> {
    return this.prisma.rideReservation.findUnique({
      where: { id },
    });
  }

  async findByRideAndPassenger(rideId: string, passengerId: string): Promise<RideReservation | null> {
    return this.prisma.rideReservation.findUnique({
      where: {
        rideId_passengerId: { rideId, passengerId },
      },
    });
  }

  async findByRideId(rideId: string): Promise<RideReservation[]> {
    return this.prisma.rideReservation.findMany({
      where: { rideId },
    });
  }

  async findByPassengerId(passengerId: string, skip: number = 0, take: number = 20) {
    const [data, total] = await Promise.all([
      this.prisma.rideReservation.findMany({
        where: { passengerId },
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.rideReservation.count({ where: { passengerId } }),
    ]);

    return { data, total };
  }

  async updateStatus(id: string, status: ReservationStatus): Promise<RideReservation> {
    return this.prisma.rideReservation.update({
      where: { id },
      data: { status },
    });
  }

  async cancel(id: string): Promise<RideReservation> {
    return this.prisma.rideReservation.update({
      where: { id },
      data: { status: ReservationStatus.CANCELLED },
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.rideReservation.delete({
      where: { id },
    });
  }

  async countByRideId(rideId: string): Promise<number> {
    return this.prisma.rideReservation.count({
      where: { rideId },
    });
  }

  async countConfirmedByRideId(rideId: string): Promise<number> {
    return this.prisma.rideReservation.count({
      where: { rideId, status: ReservationStatus.CONFIRMED },
    });
  }
}

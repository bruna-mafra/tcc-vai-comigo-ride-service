// src/modules/reservations/services/reservation.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@infra/db/prisma.service';
import { ReservationRepository } from '../repositories/reservation.repository';
import { RideRepository } from '@modules/rides/repositories/ride.repository';
import { CacheService } from '@infra/cache/cache.service';
import { KafkaService, RideDomainEvent } from '@infra/kafka/kafka.service';
import { CreateReservationDTO } from '../dtos/create-reservation.dto';
import { ReservationResponseDTO } from '../dtos/reservation-response.dto';
import {
  RideNotFoundException,
  NoSeatsAvailableException,
  ReservationAlreadyExistsException,
  ConcurrentModificationException,
} from '@common/exceptions/domain.exception';
import { RideStatus, ReservationStatus } from '@prisma/client';

@Injectable()
export class ReservationService {
  private readonly logger = new Logger(ReservationService.name);

  constructor(
    private prisma: PrismaService,
    private reservationRepository: ReservationRepository,
    private rideRepository: RideRepository,
    private cacheService: CacheService,
    private kafkaService: KafkaService,
  ) {}

  /**
   * Cria uma reserva com garantia de consistência ACID e lock otimista.
   * Estratégia:
   * 1. Verifica se a carona existe e tem vagas
   * 2. Valida se o passageiro já tem reserva
   * 3. Executa em transação: decrementa vagas + cria reserva
   * 4. Em caso de conflito de versão, publica para retry no Kafka
   */
  async createReservation(
    passengerId: string,
    createReservationDTO: CreateReservationDTO,
    correlationId: string,
  ): Promise<ReservationResponseDTO> {
    const { rideId } = createReservationDTO;

    // Step 1: Fetch ride with current version
    const ride = await this.rideRepository.findById(rideId);
    if (!ride) {
      throw new RideNotFoundException();
    }

    if (ride.status !== RideStatus.SCHEDULED) {
      throw new Error(`Ride is not available for reservation (status: ${ride.status})`);
    }

    // Step 2: Check if passenger already has a reservation for this ride
    const existingReservation = await this.reservationRepository.findByRideAndPassenger(
      rideId,
      passengerId,
    );
    if (existingReservation) {
      throw new ReservationAlreadyExistsException();
    }

    // Step 3: Check if seats are available
    if (ride.seatsAvailable <= 0) {
      throw new NoSeatsAvailableException();
    }

    // Step 4: Execute ACID transaction with optimistic locking
    try {
      const reservation = await this.prisma.$transaction(async (tx) => {
        // Decrement seats with version check (optimistic lock)
        const updatedRide = await tx.ride.update({
          where: { id: rideId, version: ride.version },
          data: {
            seatsAvailable: { decrement: 1 },
            version: { increment: 1 },
          },
        });

        this.logger.debug(
          `Seats decremented for ride ${rideId}: ${updatedRide.seatsAvailable}/${updatedRide.seatsTotal}`,
        );

        // Create reservation
        const newReservation = await tx.rideReservation.create({
          data: {
            rideId,
            passengerId,
            status: ReservationStatus.CONFIRMED,
            pickupLat: createReservationDTO.pickupLat,
            pickupLng: createReservationDTO.pickupLng,
            pickupText: createReservationDTO.pickupText,
            dropoffLat: createReservationDTO.dropoffLat,
            dropoffLng: createReservationDTO.dropoffLng,
            dropoffText: createReservationDTO.dropoffText,
          },
        });

        return { reservation: newReservation, ride: updatedRide };
      });

      this.logger.log(`Reservation created: ${reservation.reservation.id}`, {
        passengerId,
        rideId,
        correlationId,
      });

      // Publish event to Kafka
      await this.kafkaService.publishEvent('reservations', RideDomainEvent.RIDE_RESERVED, {
        reservationId: reservation.reservation.id,
        rideId,
        passengerId,
        seatsAvailable: reservation.ride.seatsAvailable,
        correlationId,
      });

      // Invalidate ride cache
      await this.cacheService.del(`ride:${rideId}`);
      await this.cacheService.delByPattern('ride:search:*');

      return this.mapToResponseDTO(reservation.reservation);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025') {
          // Record not found or version mismatch
          this.logger.warn(`Optimistic lock conflict for ride ${rideId}`, { correlationId });

          // Publish to retry queue
          await this.kafkaService.publishEvent(
            'reservation-retries',
            RideDomainEvent.RESERVATION_RETRY,
            {
              passengerId,
              rideId,
              createReservationDTO,
              originalError: 'Optimistic lock conflict',
              correlationId,
            },
          );

          throw new ConcurrentModificationException();
        }
        if (error.code === 'P2002') {
          // Unique constraint violation
          throw new ReservationAlreadyExistsException();
        }
      }
      throw error;
    }
  }

  async getReservationById(id: string): Promise<ReservationResponseDTO> {
    const reservation = await this.reservationRepository.findById(id);
    if (!reservation) {
      throw new Error('Reservation not found');
    }

    return this.mapToResponseDTO(reservation);
  }

  async getPassengerReservations(passengerId: string, skip: number = 0, take: number = 20) {
    const { data, total } = await this.reservationRepository.findByPassengerId(
      passengerId,
      skip,
      take,
    );

    return {
      data: data.map((res) => this.mapToResponseDTO(res)),
      total,
      limit: take,
      offset: skip,
    };
  }

  /**
   * Cancela uma reserva e libera a vaga na carona
   */
  async cancelReservation(
    id: string,
    passengerId: string,
    correlationId: string,
  ): Promise<ReservationResponseDTO> {
    const reservation = await this.reservationRepository.findById(id);
    if (!reservation) {
      throw new Error('Reservation not found');
    }

    if (reservation.passengerId !== passengerId) {
      throw new Error('Unauthorized: only the passenger can cancel their reservation');
    }

    if (reservation.status === ReservationStatus.CANCELLED) {
      throw new Error('Reservation is already cancelled');
    }

    // Get ride to increment seats back
    const ride = await this.rideRepository.findById(reservation.rideId);
    if (!ride) {
      throw new RideNotFoundException();
    }

    try {
      // Transaction: increment seats + cancel reservation
      const result = await this.prisma.$transaction(async (tx) => {
        const updatedRide = await tx.ride.update({
          where: { id: reservation.rideId, version: ride.version },
          data: {
            seatsAvailable: { increment: 1 },
            version: { increment: 1 },
          },
        });

        const updatedReservation = await tx.rideReservation.update({
          where: { id },
          data: { status: ReservationStatus.CANCELLED },
        });

        return { reservation: updatedReservation, ride: updatedRide };
      });

      this.logger.log(`Reservation cancelled: ${id}`, { passengerId, correlationId });

      // Publish event
      await this.kafkaService.publishEvent(
        'reservations',
        RideDomainEvent.RESERVATION_CANCELLED,
        {
          reservationId: id,
          rideId: reservation.rideId,
          passengerId,
          correlationId,
        },
      );

      // Invalidate caches
      await this.cacheService.del(`ride:${reservation.rideId}`);
      await this.cacheService.delByPattern('ride:search:*');

      return this.mapToResponseDTO(result.reservation);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new ConcurrentModificationException();
      }
      throw error;
    }
  }

  private mapToResponseDTO(reservation: any): ReservationResponseDTO {
    return {
      id: reservation.id,
      rideId: reservation.rideId,
      passengerId: reservation.passengerId,
      status: reservation.status,
      pickupLat: reservation.pickupLat,
      pickupLng: reservation.pickupLng,
      pickupText: reservation.pickupText,
      dropoffLat: reservation.dropoffLat,
      dropoffLng: reservation.dropoffLng,
      dropoffText: reservation.dropoffText,
      createdAt: reservation.createdAt,
      updatedAt: reservation.updatedAt,
    };
  }
}

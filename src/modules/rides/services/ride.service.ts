// src/modules/rides/services/ride.service.ts
import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { RideRepository } from '../repositories/ride.repository';
import { CacheService } from '@infra/cache/cache.service';
import { KafkaService, RideDomainEvent } from '@infra/kafka/kafka.service';
import { CreateRideDTO } from '../dtos/create-ride.dto';
import { UpdateRideDTO } from '../dtos/update-ride.dto';
import { RideResponseDTO } from '../dtos/ride-response.dto';
import {
  RideNotFoundException,
  RideAlreadyCancelledException,
  NoSeatsAvailableException,
  ConcurrentModificationException,
} from '@common/exceptions/domain.exception';
import { RideStatus } from '@prisma/client';

@Injectable()
export class RideService {
  private readonly logger = new Logger(RideService.name);
  private readonly CACHE_PREFIX = 'ride:';
  private readonly SEARCH_CACHE_PREFIX = 'ride:search:';

  constructor(
    private rideRepository: RideRepository,
    private cacheService: CacheService,
    private kafkaService: KafkaService,
  ) {}

  async createRide(driverId: string, createRideDTO: CreateRideDTO, correlationId: string): Promise<RideResponseDTO> {
    // Validate departure date is in the future
    const departureDate = new Date(createRideDTO.departureAt);
    if (departureDate < new Date()) {
      throw new BadRequestException('Departure date must be in the future');
    }

    const ride = await this.rideRepository.create(driverId, createRideDTO);
    this.logger.log(`Ride created: ${ride.id}`, { driverId, correlationId });

    // Publish event to Kafka
    await this.kafkaService.publishEvent('rides', RideDomainEvent.RIDE_CREATED, {
      rideId: ride.id,
      driverId,
      correlationId,
    });

    // Invalidate search cache
    await this.invalidateSearchCache();

    return this.mapToResponseDTO(ride);
  }

  async getRideById(id: string): Promise<RideResponseDTO> {
    // Try cache first
    const cached = await this.cacheService.get<RideResponseDTO>(`${this.CACHE_PREFIX}${id}`);
    if (cached) {
      this.logger.debug(`Cache hit for ride ${id}`);
      return cached;
    }

    const ride = await this.rideRepository.findById(id);
    if (!ride) {
      throw new RideNotFoundException();
    }

    const response = this.mapToResponseDTO(ride);

    // Cache the result (TTL from config)
    await this.cacheService.set(`${this.CACHE_PREFIX}${id}`, response);

    return response;
  }

  async searchRides(
    originLat: number,
    originLng: number,
    destinationLat: number,
    destinationLng: number,
    fromDate: string,
    toDate: string,
    skip: number = 0,
    take: number = 20,
  ) {
    const cacheKey = `${this.SEARCH_CACHE_PREFIX}${originLat}:${originLng}:${destinationLat}:${destinationLng}:${fromDate}:${toDate}:${skip}:${take}`;

    // Try cache first
    const cached = await this.cacheService.get(cacheKey);
    if (cached) {
      this.logger.debug(`Cache hit for search query`);
      return cached;
    }

    const from = new Date(fromDate);
    const to = new Date(toDate);

    const { data, total } = await this.rideRepository.searchByLocation(
      originLat,
      originLng,
      destinationLat,
      destinationLng,
      from,
      to,
      skip,
      take,
    );

    const response = {
      data: data.map((ride) => this.mapToResponseDTO(ride)),
      total,
      limit: take,
      offset: skip,
    };

    // Cache the result
    await this.cacheService.set(cacheKey, response);

    return response;
  }

  async listRides(status?: RideStatus, skip: number = 0, take: number = 20) {
    const { data, total } = await this.rideRepository.findAll(skip, take, status);

    return {
      data: data.map((ride) => this.mapToResponseDTO(ride)),
      total,
      limit: take,
      offset: skip,
    };
  }

  async updateRide(
    id: string,
    driverId: string,
    updateRideDTO: UpdateRideDTO,
    version: number,
    correlationId: string,
  ): Promise<RideResponseDTO> {
    const ride = await this.rideRepository.findById(id);
    if (!ride) {
      throw new RideNotFoundException();
    }

    if (ride.driverId !== driverId) {
      throw new Error('Unauthorized: only the driver can update the ride');
    }

    if (ride.version !== version) {
      throw new ConcurrentModificationException();
    }

    try {
      const updated = await this.rideRepository.update(id, updateRideDTO, version);

      this.logger.log(`Ride updated: ${id}`, { driverId, correlationId });

      // Publish event to Kafka
      await this.kafkaService.publishEvent('rides', RideDomainEvent.RIDE_UPDATED, {
        rideId: id,
        driverId,
        correlationId,
      });

      // Invalidate cache
      await this.cacheService.del(`${this.CACHE_PREFIX}${id}`);
      await this.invalidateSearchCache();

      return this.mapToResponseDTO(updated);
    } catch (error) {
      if (error.code === 'P2025') {
        throw new ConcurrentModificationException();
      }
      throw error;
    }
  }

  async cancelRide(
    id: string,
    driverId: string,
    version: number,
    correlationId: string,
  ): Promise<RideResponseDTO> {
    const ride = await this.rideRepository.findById(id);
    if (!ride) {
      throw new RideNotFoundException();
    }

    if (ride.driverId !== driverId) {
      throw new Error('Unauthorized: only the driver can cancel the ride');
    }

    if (ride.status === RideStatus.CANCELLED) {
      throw new RideAlreadyCancelledException();
    }

    if (ride.version !== version) {
      throw new ConcurrentModificationException();
    }

    try {
      const cancelled = await this.rideRepository.cancel(id, version);

      this.logger.log(`Ride cancelled: ${id}`, { driverId, correlationId });

      // Publish event to Kafka
      await this.kafkaService.publishEvent('rides', RideDomainEvent.RIDE_CANCELLED, {
        rideId: id,
        driverId,
        correlationId,
      });

      // Invalidate cache
      await this.cacheService.del(`${this.CACHE_PREFIX}${id}`);
      await this.invalidateSearchCache();

      return this.mapToResponseDTO(cancelled);
    } catch (error) {
      if (error.code === 'P2025') {
        throw new ConcurrentModificationException();
      }
      throw error;
    }
  }

  async getRideHistory(userId: string, role: 'driver' | 'passenger', skip: number = 0, take: number = 20) {
    const { data, total } = await this.rideRepository.getHistoryByUserId(userId, role, skip, take);

    return {
      data: data.map((ride) => this.mapToResponseDTO(ride)),
      total,
      limit: take,
      offset: skip,
    };
  }

  private async invalidateSearchCache(): Promise<void> {
    await this.cacheService.delByPattern(`${this.SEARCH_CACHE_PREFIX}*`);
  }

  private mapToResponseDTO(ride: any): RideResponseDTO {
    return {
      id: ride.id,
      driverId: ride.driverId,
      originText: ride.originText,
      destinationText: ride.destinationText,
      originLat: ride.originLat,
      originLng: ride.originLng,
      destinationLat: ride.destinationLat,
      destinationLng: ride.destinationLng,
      departureAt: ride.departureAt,
      seatsTotal: ride.seatsTotal,
      seatsAvailable: ride.seatsAvailable,
      status: ride.status,
      description: ride.description,
      version: ride.version,
      createdAt: ride.createdAt,
      updatedAt: ride.updatedAt,
    };
  }
}

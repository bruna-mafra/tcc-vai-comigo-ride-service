// test/reservation.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ReservationService } from '@modules/reservations/services/reservation.service';
import { ReservationRepository } from '@modules/reservations/repositories/reservation.repository';
import { RideRepository } from '@modules/rides/repositories/ride.repository';
import { PrismaService } from '@infra/db/prisma.service';
import { CacheService } from '@infra/cache/cache.service';
import { KafkaService } from '@infra/kafka/kafka.service';
import { RideStatus, ReservationStatus, Prisma } from '@prisma/client';
import {
  RideNotFoundException,
  NoSeatsAvailableException,
  ReservationAlreadyExistsException,
  ConcurrentModificationException,
} from '@common/exceptions/domain.exception';

describe('ReservationService', () => {
  let service: ReservationService;
  let reservationRepository: jest.Mocked<ReservationRepository>;
  let rideRepository: jest.Mocked<RideRepository>;
  let prisma: jest.Mocked<PrismaService>;
  let cacheService: jest.Mocked<CacheService>;
  let kafkaService: jest.Mocked<KafkaService>;

  const mockRide = {
    id: 'ride-123',
    driverId: 'driver-456',
    originText: 'Centro',
    destinationText: 'Vila Mariana',
    originLat: -23.5505,
    originLng: -46.6333,
    destinationLat: -23.5939,
    destinationLng: -46.6857,
    departureAt: new Date(Date.now() + 3600000),
    seatsTotal: 4,
    seatsAvailable: 1,
    status: RideStatus.SCHEDULED,
    description: null,
    version: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockReservation = {
    id: 'res-123',
    rideId: 'ride-123',
    passengerId: 'passenger-789',
    status: ReservationStatus.CONFIRMED,
    pickupLat: null,
    pickupLng: null,
    pickupText: null,
    dropoffLat: null,
    dropoffLng: null,
    dropoffText: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const prismaTransactionMock = jest.fn();

    const reservationRepositoryMock = {
      create: jest.fn(),
      findById: jest.fn(),
      findByRideAndPassenger: jest.fn(),
      findByRideId: jest.fn(),
      findByPassengerId: jest.fn(),
      updateStatus: jest.fn(),
      cancel: jest.fn(),
      delete: jest.fn(),
      countByRideId: jest.fn(),
      countConfirmedByRideId: jest.fn(),
    };

    const rideRepositoryMock = {
      findById: jest.fn(),
      findByIdWithReservations: jest.fn(),
      findAll: jest.fn(),
      searchByLocation: jest.fn(),
      findByDriverId: jest.fn(),
      update: jest.fn(),
      decrementSeatsAndIncrementVersion: jest.fn(),
      incrementSeatsAndIncrementVersion: jest.fn(),
      cancel: jest.fn(),
      getHistoryByUserId: jest.fn(),
    };

    const prismaMock = {
      $transaction: prismaTransactionMock,
    } as any;

    const cacheServiceMock = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
      delByPattern: jest.fn(),
    };

    const kafkaServiceMock = {
      publishEvent: jest.fn(),
      subscribeToTopic: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservationService,
        { provide: ReservationRepository, useValue: reservationRepositoryMock },
        { provide: RideRepository, useValue: rideRepositoryMock },
        { provide: PrismaService, useValue: prismaMock },
        { provide: CacheService, useValue: cacheServiceMock },
        { provide: KafkaService, useValue: kafkaServiceMock },
      ],
    }).compile();

    service = module.get<ReservationService>(ReservationService);
    reservationRepository = module.get(ReservationRepository);
    rideRepository = module.get(RideRepository);
    prisma = module.get(PrismaService);
    cacheService = module.get(CacheService);
    kafkaService = module.get(KafkaService);
  });

  describe('createReservation', () => {
    it('should create reservation with optimistic locking', async () => {
      const createReservationDTO = {
        rideId: 'ride-123',
      };

      rideRepository.findById.mockResolvedValue(mockRide);
      reservationRepository.findByRideAndPassenger.mockResolvedValue(null);

      const transactionCallback = jest.fn(async (cb) => {
        const result = await cb({
          ride: {
            update: jest
              .fn()
              .mockResolvedValue({ ...mockRide, seatsAvailable: 0, version: 2 }),
          },
          rideReservation: {
            create: jest.fn().mockResolvedValue(mockReservation),
          },
        });
        return result;
      });

      prisma.$transaction.mockImplementation(transactionCallback);
      kafkaService.publishEvent.mockResolvedValue(undefined);
      cacheService.del.mockResolvedValue(1);
      cacheService.delByPattern.mockResolvedValue(0);

      const result = await service.createReservation('passenger-789', createReservationDTO, 'corr-123');

      expect(rideRepository.findById).toHaveBeenCalledWith('ride-123');
      expect(reservationRepository.findByRideAndPassenger).toHaveBeenCalled();
      expect(kafkaService.publishEvent).toHaveBeenCalled();
      expect(result.id).toBe('res-123');
    });

    it('should throw RideNotFoundException if ride not found', async () => {
      const createReservationDTO = {
        rideId: 'non-existent',
      };

      rideRepository.findById.mockResolvedValue(null);

      await expect(
        service.createReservation('passenger-789', createReservationDTO, 'corr-123'),
      ).rejects.toThrow(RideNotFoundException);
    });

    it('should throw NoSeatsAvailableException if no seats available', async () => {
      const createReservationDTO = {
        rideId: 'ride-123',
      };

      const rideNoSeats = { ...mockRide, seatsAvailable: 0 };
      rideRepository.findById.mockResolvedValue(rideNoSeats);
      reservationRepository.findByRideAndPassenger.mockResolvedValue(null);

      await expect(
        service.createReservation('passenger-789', createReservationDTO, 'corr-123'),
      ).rejects.toThrow(NoSeatsAvailableException);
    });

    it('should throw ReservationAlreadyExistsException if passenger already has reservation', async () => {
      const createReservationDTO = {
        rideId: 'ride-123',
      };

      rideRepository.findById.mockResolvedValue(mockRide);
      reservationRepository.findByRideAndPassenger.mockResolvedValue(mockReservation);

      await expect(
        service.createReservation('passenger-789', createReservationDTO, 'corr-123'),
      ).rejects.toThrow(ReservationAlreadyExistsException);
    });

    it('should handle optimistic lock conflict and publish to retry queue', async () => {
      const createReservationDTO = {
        rideId: 'ride-123',
      };

      rideRepository.findById.mockResolvedValue(mockRide);
      reservationRepository.findByRideAndPassenger.mockResolvedValue(null);

      const error = new Prisma.PrismaClientKnownRequestError('Record not found', {
        code: 'P2025',
        clientVersion: '5.0.0',
      });

      prisma.$transaction.mockRejectedValue(error);
      kafkaService.publishEvent.mockResolvedValue(undefined);

      await expect(
        service.createReservation('passenger-789', createReservationDTO, 'corr-123'),
      ).rejects.toThrow(ConcurrentModificationException);

      expect(kafkaService.publishEvent).toHaveBeenCalled();
    });
  });

  describe('cancelReservation', () => {
    it('should cancel reservation and free seat', async () => {
      reservationRepository.findById.mockResolvedValue(mockReservation);
      rideRepository.findById.mockResolvedValue(mockRide);

      const transactionCallback = jest.fn(async (cb) => {
        const result = await cb({
          ride: {
            update: jest
              .fn()
              .mockResolvedValue({ ...mockRide, seatsAvailable: 2, version: 2 }),
          },
          rideReservation: {
            update: jest
              .fn()
              .mockResolvedValue({ ...mockReservation, status: ReservationStatus.CANCELLED }),
          },
        });
        return result;
      });

      prisma.$transaction.mockImplementation(transactionCallback);
      kafkaService.publishEvent.mockResolvedValue(undefined);
      cacheService.del.mockResolvedValue(1);
      cacheService.delByPattern.mockResolvedValue(0);

      const result = await service.cancelReservation('res-123', 'passenger-789', 'corr-123');

      expect(reservationRepository.findById).toHaveBeenCalledWith('res-123');
      expect(kafkaService.publishEvent).toHaveBeenCalled();
      expect(result.status).toBe(ReservationStatus.CANCELLED);
    });

    it('should throw error if passenger is not the owner', async () => {
      reservationRepository.findById.mockResolvedValue(mockReservation);

      await expect(
        service.cancelReservation('res-123', 'different-passenger', 'corr-123'),
      ).rejects.toThrow();
    });
  });
});

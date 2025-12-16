// test/ride.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { RideService } from '@modules/rides/services/ride.service';
import { RideRepository } from '@modules/rides/repositories/ride.repository';
import { CacheService } from '@infra/cache/cache.service';
import { KafkaService } from '@infra/kafka/kafka.service';
import { RideStatus } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';
import { RideNotFoundException } from '@common/exceptions/domain.exception';

describe('RideService', () => {
  let service: RideService;
  let rideRepository: jest.Mocked<RideRepository>;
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
    seatsAvailable: 3,
    status: RideStatus.SCHEDULED,
    description: 'Test ride',
    version: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const rideRepositoryMock = {
      create: jest.fn(),
      findById: jest.fn(),
      findAll: jest.fn(),
      searchByLocation: jest.fn(),
      update: jest.fn(),
      cancel: jest.fn(),
      getHistoryByUserId: jest.fn(),
      decrementSeatsAndIncrementVersion: jest.fn(),
      incrementSeatsAndIncrementVersion: jest.fn(),
    };

    const cacheServiceMock = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
      delByPattern: jest.fn(),
      clear: jest.fn(),
    };

    const kafkaServiceMock = {
      publishEvent: jest.fn(),
      subscribeToTopic: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RideService,
        { provide: RideRepository, useValue: rideRepositoryMock },
        { provide: CacheService, useValue: cacheServiceMock },
        { provide: KafkaService, useValue: kafkaServiceMock },
      ],
    }).compile();

    service = module.get<RideService>(RideService);
    rideRepository = module.get(RideRepository);
    cacheService = module.get(CacheService);
    kafkaService = module.get(KafkaService);
  });

  describe('createRide', () => {
    it('should create a ride successfully', async () => {
      const createRideDTO = {
        originText: 'Centro',
        destinationText: 'Vila Mariana',
        originLat: -23.5505,
        originLng: -46.6333,
        destinationLat: -23.5939,
        destinationLng: -46.6857,
        departureAt: new Date(Date.now() + 3600000).toISOString(),
        seatsTotal: 4,
      };

      rideRepository.create.mockResolvedValue(mockRide);
      kafkaService.publishEvent.mockResolvedValue(undefined);
      cacheService.delByPattern.mockResolvedValue(0);

      const result = await service.createRide('driver-456', createRideDTO, 'corr-123');

      expect(rideRepository.create).toHaveBeenCalledWith('driver-456', createRideDTO);
      expect(kafkaService.publishEvent).toHaveBeenCalled();
      expect(result.id).toBe('ride-123');
    });

    it('should throw error if departure date is in the past', async () => {
      const createRideDTO = {
        originText: 'Centro',
        destinationText: 'Vila Mariana',
        originLat: -23.5505,
        originLng: -46.6333,
        destinationLat: -23.5939,
        destinationLng: -46.6857,
        departureAt: new Date(Date.now() - 3600000).toISOString(),
        seatsTotal: 4,
      };

      await expect(service.createRide('driver-456', createRideDTO, 'corr-123')).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('getRideById', () => {
    it('should return ride from cache if available', async () => {
      cacheService.get.mockResolvedValue(mockRide);

      const result = await service.getRideById('ride-123');

      expect(cacheService.get).toHaveBeenCalledWith('ride:ride-123');
      expect(rideRepository.findById).not.toHaveBeenCalled();
      expect(result.id).toBe('ride-123');
    });

    it('should fetch from database if not in cache', async () => {
      cacheService.get.mockResolvedValue(null);
      rideRepository.findById.mockResolvedValue(mockRide);
      cacheService.set.mockResolvedValue(undefined);

      const result = await service.getRideById('ride-123');

      expect(cacheService.get).toHaveBeenCalledWith('ride:ride-123');
      expect(rideRepository.findById).toHaveBeenCalledWith('ride-123');
      expect(cacheService.set).toHaveBeenCalledWith('ride:ride-123', expect.any(Object));
      expect(result.id).toBe('ride-123');
    });

    it('should throw RideNotFoundException if ride does not exist', async () => {
      cacheService.get.mockResolvedValue(null);
      rideRepository.findById.mockResolvedValue(null);

      await expect(service.getRideById('non-existent')).rejects.toThrow(RideNotFoundException);
    });
  });

  describe('searchRides', () => {
    it('should return rides from cache if available', async () => {
      const mockSearchResult = { data: [mockRide], total: 1, limit: 20, offset: 0 };
      cacheService.get.mockResolvedValue(mockSearchResult);

      const result = await service.searchRides(
        -23.5505,
        -46.6333,
        -23.5939,
        -46.6857,
        new Date().toISOString(),
        new Date(Date.now() + 7200000).toISOString(),
      );

      expect(cacheService.get).toHaveBeenCalled();
      expect(rideRepository.searchByLocation).not.toHaveBeenCalled();
      expect(result.total).toBe(1);
    });

    it('should search from database if not in cache', async () => {
      const mockSearchResult = { data: [mockRide], total: 1 };
      cacheService.get.mockResolvedValue(null);
      rideRepository.searchByLocation.mockResolvedValue(mockSearchResult);
      cacheService.set.mockResolvedValue(undefined);

      const result = await service.searchRides(
        -23.5505,
        -46.6333,
        -23.5939,
        -46.6857,
        new Date().toISOString(),
        new Date(Date.now() + 7200000).toISOString(),
      );

      expect(rideRepository.searchByLocation).toHaveBeenCalled();
      expect(cacheService.set).toHaveBeenCalled();
      expect(result.total).toBe(1);
    });
  });
});

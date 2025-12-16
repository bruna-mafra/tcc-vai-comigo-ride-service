// src/modules/rides/controllers/rides.controller.ts
import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseFilters,
  Request,
  HttpStatus,
} from '@nestjs/common';
import { RideService } from '../services/ride.service';
import { CreateRideDTO } from '../dtos/create-ride.dto';
import { UpdateRideDTO } from '../dtos/update-ride.dto';
import { AuthGuard, AuthenticatedRequest } from '@common/guards/auth.guard';
import { HttpExceptionFilter } from '@common/filters/http-exception.filter';
import { LoggerService } from '@common/logging/logger.service';

@Controller('rides')
@UseFilters(HttpExceptionFilter)
@UseGuards(AuthGuard)
export class RidesController {
  constructor(
    private rideService: RideService,
    private logger: LoggerService,
  ) {}

  @Post()
  async createRide(
    @Body() createRideDTO: CreateRideDTO,
    @Request() req: AuthenticatedRequest,
  ) {
    const correlationId = this.logger.getCorrelationId();
    this.logger.log(`Creating ride for driver ${req.userId}`);

    const ride = await this.rideService.createRide(req.userId, createRideDTO, correlationId);

    return {
      statusCode: HttpStatus.CREATED,
      message: 'Ride created successfully',
      data: ride,
      correlationId,
    };
  }

  @Get(':id')
  async getRideById(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    const correlationId = this.logger.getCorrelationId();
    this.logger.log(`Fetching ride ${id}`);

    const ride = await this.rideService.getRideById(id);

    return {
      statusCode: HttpStatus.OK,
      data: ride,
      correlationId,
    };
  }

  @Get()
  async listRides(
    @Query('status') status?: string,
    @Query('skip') skip: string = '0',
    @Query('take') take: string = '20',
    @Request() req: AuthenticatedRequest,
  ) {
    const correlationId = this.logger.getCorrelationId();
    this.logger.log(`Listing rides with status filter: ${status}`);

    const rides = await this.rideService.listRides(status as any, parseInt(skip), parseInt(take));

    return {
      statusCode: HttpStatus.OK,
      data: rides.data,
      pagination: {
        total: rides.total,
        limit: rides.limit,
        offset: rides.offset,
      },
      correlationId,
    };
  }

  @Get('search/location')
  async searchRides(
    @Query('originLat') originLat: string,
    @Query('originLng') originLng: string,
    @Query('destinationLat') destinationLat: string,
    @Query('destinationLng') destinationLng: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('skip') skip: string = '0',
    @Query('take') take: string = '20',
    @Request() req: AuthenticatedRequest,
  ) {
    const correlationId = this.logger.getCorrelationId();
    this.logger.log(`Searching rides by location`);

    const rides = await this.rideService.searchRides(
      parseFloat(originLat),
      parseFloat(originLng),
      parseFloat(destinationLat),
      parseFloat(destinationLng),
      from,
      to,
      parseInt(skip),
      parseInt(take),
    );

    return {
      statusCode: HttpStatus.OK,
      data: rides.data,
      pagination: {
        total: rides.total,
        limit: rides.limit,
        offset: rides.offset,
      },
      correlationId,
    };
  }

  @Patch(':id')
  async updateRide(
    @Param('id') id: string,
    @Body() updateRideDTO: UpdateRideDTO,
    @Query('version') version: string,
    @Request() req: AuthenticatedRequest,
  ) {
    const correlationId = this.logger.getCorrelationId();
    this.logger.log(`Updating ride ${id}`);

    const ride = await this.rideService.updateRide(
      id,
      req.userId,
      updateRideDTO,
      parseInt(version),
      correlationId,
    );

    return {
      statusCode: HttpStatus.OK,
      message: 'Ride updated successfully',
      data: ride,
      correlationId,
    };
  }

  @Delete(':id')
  async cancelRide(
    @Param('id') id: string,
    @Query('version') version: string,
    @Request() req: AuthenticatedRequest,
  ) {
    const correlationId = this.logger.getCorrelationId();
    this.logger.log(`Cancelling ride ${id}`);

    const ride = await this.rideService.cancelRide(id, req.userId, parseInt(version), correlationId);

    return {
      statusCode: HttpStatus.OK,
      message: 'Ride cancelled successfully',
      data: ride,
      correlationId,
    };
  }

  @Get('history/user/:userId')
  async getUserRideHistory(
    @Param('userId') userId: string,
    @Query('role') role: 'driver' | 'passenger' = 'driver',
    @Query('skip') skip: string = '0',
    @Query('take') take: string = '20',
    @Request() req: AuthenticatedRequest,
  ) {
    const correlationId = this.logger.getCorrelationId();
    this.logger.log(`Fetching ride history for user ${userId} as ${role}`);

    const history = await this.rideService.getRideHistory(userId, role, parseInt(skip), parseInt(take));

    return {
      statusCode: HttpStatus.OK,
      data: history.data,
      pagination: {
        total: history.total,
        limit: history.limit,
        offset: history.offset,
      },
      correlationId,
    };
  }
}

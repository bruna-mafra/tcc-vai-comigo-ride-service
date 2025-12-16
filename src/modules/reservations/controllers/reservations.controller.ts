// src/modules/reservations/controllers/reservations.controller.ts
import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseFilters,
  Request,
  HttpStatus,
} from '@nestjs/common';
import { ReservationService } from '../services/reservation.service';
import { CreateReservationDTO } from '../dtos/create-reservation.dto';
import { AuthGuard, AuthenticatedRequest } from '@common/guards/auth.guard';
import { HttpExceptionFilter } from '@common/filters/http-exception.filter';
import { LoggerService } from '@common/logging/logger.service';

@Controller('reservations')
@UseFilters(HttpExceptionFilter)
@UseGuards(AuthGuard)
export class ReservationsController {
  constructor(
    private reservationService: ReservationService,
    private logger: LoggerService,
  ) {}

  @Post()
  async createReservation(
    @Body() createReservationDTO: CreateReservationDTO,
    @Request() req: AuthenticatedRequest,
  ) {
    const correlationId = this.logger.getCorrelationId();
    this.logger.log(`Creating reservation for passenger ${req.userId}`);

    const reservation = await this.reservationService.createReservation(
      req.userId,
      createReservationDTO,
      correlationId,
    );

    return {
      statusCode: HttpStatus.CREATED,
      message: 'Reservation created successfully',
      data: reservation,
      correlationId,
    };
  }

  @Get(':id')
  async getReservationById(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    const correlationId = this.logger.getCorrelationId();
    this.logger.log(`Fetching reservation ${id}`);

    const reservation = await this.reservationService.getReservationById(id);

    return {
      statusCode: HttpStatus.OK,
      data: reservation,
      correlationId,
    };
  }

  @Get()
  async getPassengerReservations(
    @Query('skip') skip: string = '0',
    @Query('take') take: string = '20',
    @Request() req: AuthenticatedRequest,
  ) {
    const correlationId = this.logger.getCorrelationId();
    this.logger.log(`Fetching reservations for passenger ${req.userId}`);

    const reservations = await this.reservationService.getPassengerReservations(
      req.userId,
      parseInt(skip),
      parseInt(take),
    );

    return {
      statusCode: HttpStatus.OK,
      data: reservations.data,
      pagination: {
        total: reservations.total,
        limit: reservations.limit,
        offset: reservations.offset,
      },
      correlationId,
    };
  }

  @Delete(':id')
  async cancelReservation(
    @Param('id') id: string,
    @Request() req: AuthenticatedRequest,
  ) {
    const correlationId = this.logger.getCorrelationId();
    this.logger.log(`Cancelling reservation ${id}`);

    const reservation = await this.reservationService.cancelReservation(
      id,
      req.userId,
      correlationId,
    );

    return {
      statusCode: HttpStatus.OK,
      message: 'Reservation cancelled successfully',
      data: reservation,
      correlationId,
    };
  }
}

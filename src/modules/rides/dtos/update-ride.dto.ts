// src/modules/rides/dtos/update-ride.dto.ts
import { IsString, IsNumber, IsDateString, IsOptional, Min, Max, IsEnum } from 'class-validator';
import { RideStatus } from '@prisma/client';

export class UpdateRideDTO {
  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsDateString()
  departureAt?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(10)
  seatsTotal?: number;

  @IsOptional()
  @IsEnum(RideStatus)
  status?: RideStatus;
}

// src/modules/rides/dtos/create-ride.dto.ts
import { IsString, IsNumber, IsDateString, IsOptional, Min, Max } from 'class-validator';

export class CreateRideDTO {
  @IsString()
  originText: string;

  @IsString()
  destinationText: string;

  @IsNumber()
  @Min(-90)
  @Max(90)
  originLat: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  originLng: number;

  @IsNumber()
  @Min(-90)
  @Max(90)
  destinationLat: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  destinationLng: number;

  @IsDateString()
  departureAt: string;

  @IsNumber()
  @Min(1)
  @Max(10)
  seatsTotal: number;

  @IsOptional()
  @IsString()
  description?: string;
}

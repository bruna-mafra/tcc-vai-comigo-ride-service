// src/modules/rides/dtos/ride-response.dto.ts
import { RideStatus } from '@prisma/client';

export class RideResponseDTO {
  id: string;
  driverId: string;
  originText: string;
  destinationText: string;
  originLat: number;
  originLng: number;
  destinationLat: number;
  destinationLng: number;
  departureAt: Date;
  seatsTotal: number;
  seatsAvailable: number;
  status: RideStatus;
  description?: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export class RideDetailResponseDTO extends RideResponseDTO {
  reservationCount: number;
}

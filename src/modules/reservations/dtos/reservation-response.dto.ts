// src/modules/reservations/dtos/reservation-response.dto.ts
import { ReservationStatus } from '@prisma/client';

export class ReservationResponseDTO {
  id: string;
  rideId: string;
  passengerId: string;
  status: ReservationStatus;
  pickupLat?: number;
  pickupLng?: number;
  pickupText?: string;
  dropoffLat?: number;
  dropoffLng?: number;
  dropoffText?: string;
  createdAt: Date;
  updatedAt: Date;
}

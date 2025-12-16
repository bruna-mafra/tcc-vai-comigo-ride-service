// src/modules/common/exceptions/domain.exception.ts
export class DomainException extends Error {
  constructor(
    public code: string,
    public message: string,
    public statusCode: number = 400,
  ) {
    super(message);
    Object.setPrototypeOf(this, DomainException.prototype);
  }
}

export class RideNotFoundException extends DomainException {
  constructor() {
    super('RIDE_NOT_FOUND', 'Ride not found', 404);
  }
}

export class RideAlreadyCancelledException extends DomainException {
  constructor() {
    super('RIDE_ALREADY_CANCELLED', 'Ride has already been cancelled', 400);
  }
}

export class NoSeatsAvailableException extends DomainException {
  constructor() {
    super('NO_SEATS_AVAILABLE', 'No seats available in this ride', 400);
  }
}

export class ReservationAlreadyExistsException extends DomainException {
  constructor() {
    super(
      'RESERVATION_ALREADY_EXISTS',
      'Passenger already has a reservation for this ride',
      409,
    );
  }
}

export class UnauthorizedException extends DomainException {
  constructor(message = 'Unauthorized') {
    super('UNAUTHORIZED', message, 401);
  }
}

export class ForbiddenException extends DomainException {
  constructor(message = 'Forbidden') {
    super('FORBIDDEN', message, 403);
  }
}

export class ConcurrentModificationException extends DomainException {
  constructor() {
    super(
      'CONCURRENT_MODIFICATION',
      'The ride was modified by another request. Please retry.',
      409,
    );
  }
}

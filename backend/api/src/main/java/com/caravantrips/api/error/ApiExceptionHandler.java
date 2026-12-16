package com.caravantrips.api.error;

import com.caravantrips.domain.DomainException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * Turns our own exceptions into RFC 9457 problem details. Spring already does
 * the same for its own errors, such as a missing header or a failed
 * {@code @Valid} check, because {@code spring.mvc.problemdetails.enabled} is on.
 */
@RestControllerAdvice
class ApiExceptionHandler {

    @ExceptionHandler(TripNotFoundException.class)
    ProblemDetail tripNotFound(TripNotFoundException e) {
        return problem(HttpStatus.NOT_FOUND, "Trip not found", e.getMessage());
    }

    @ExceptionHandler(IdempotencyKeyReusedException.class)
    ProblemDetail keyReused(IdempotencyKeyReusedException e) {
        return problem(HttpStatus.UNPROCESSABLE_CONTENT, "Idempotency key reused", e.getMessage());
    }

    @ExceptionHandler(DomainException.class)
    ProblemDetail ruleBroken(DomainException e) {
        return problem(HttpStatus.UNPROCESSABLE_CONTENT, "The request breaks a trip rule", e.getMessage());
    }

    private static ProblemDetail problem(HttpStatus status, String title, String detail) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        return problem;
    }
}

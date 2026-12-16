# Builds the API into a small image. Stage 1 compiles with the full JDK;
# stage 2 keeps only the runtime and the jar, and runs as a non-root user.
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY . .
RUN ./gradlew :api:bootJar --no-daemon --console=plain

FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 caravan
WORKDIR /app
COPY --from=build /src/api/build/libs/caravan-api.jar app.jar
USER caravan
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]

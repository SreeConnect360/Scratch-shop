# Build Stage
FROM maven:3.8-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml maven-settings.xml ./
COPY src ./src
# Libraries come from Google's mirror; if it fails, the second try uses Maven Central itself.
RUN mvn -B -s maven-settings.xml clean package -DskipTests || (sleep 20 && mvn -B -U clean package -DskipTests)

# Run Stage
FROM eclipse-temurin:17-jre-alpine
WORKDIR /app
COPY --from=build /app/target/ai-service-0.0.1-SNAPSHOT.jar app.jar
# A normal user: someone who breaks into the server process does not own the container.
RUN addgroup -S app && adduser -S app -G app
USER app
ENV PORT=8081
EXPOSE ${PORT}
ENTRYPOINT ["java", "-Djava.net.preferIPv4Stack=true", "-jar", "app.jar"]

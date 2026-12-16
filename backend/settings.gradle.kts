rootProject.name = "caravan-trips-backend"

// ADR-004: one Gradle build, several modules. Each module has one job and the
// build file of each says exactly what it may depend on.
include("domain", "persistence", "api")

// Pure Java: money, splits and balances. No Spring, no database, no HTTP.
// Keeping this module free of frameworks is what makes it fast to test and
// easy to reuse from the api today and the worker later (ADR-004).
dependencies {
    testImplementation(platform(libs.spring.boot.bom))
    testImplementation("org.junit.jupiter:junit-jupiter")
    testImplementation("org.assertj:assertj-core")
    testImplementation("tools.jackson.core:jackson-databind")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
}

// How trips and expenses are stored in MongoDB (ADR-007). Depends on the domain,
// never on the web layer, so the worker can reuse it later (ADR-004).
dependencies {
    api(project(":domain"))
    api(platform(libs.spring.boot.bom))
    api("org.springframework.data:spring-data-mongodb")
}

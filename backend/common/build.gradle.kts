import org.springframework.boot.gradle.plugin.SpringBootPlugin

plugins {
    `java-library`
    `java-test-fixtures`
}

dependencies {
    api("org.springframework.boot:spring-boot-starter-webmvc")
    api("org.springframework.boot:spring-boot-starter-security")
    api("org.springframework.boot:spring-boot-starter-security-oauth2-resource-server")

    testFixturesImplementation(platform(SpringBootPlugin.BOM_COORDINATES))
    testFixturesApi("org.springframework.boot:spring-boot-starter-test")
    testFixturesApi("org.springframework.boot:spring-boot-starter-webmvc-test")
    testFixturesApi("org.springframework.boot:spring-boot-testcontainers")
    testFixturesApi("org.testcontainers:testcontainers-postgresql")
    testFixturesApi("org.springframework:spring-jdbc")
    testFixturesApi("org.flywaydb:flyway-core")
    testFixturesApi("org.flywaydb:flyway-database-postgresql")
    testFixturesApi(libs.archunit)
}

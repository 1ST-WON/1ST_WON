dependencies {
    implementation(project(":common"))
    implementation(libs.spring.boot.starter.actuator)
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-security-oauth2-resource-server")
    implementation(platform(libs.aws.sdk.bom))
    // HTTP 클라이언트는 url-connection-client 하나만 쓴다. s3가 기본으로 끌어오는 Apache·Netty 클라이언트는 뺀다.
    implementation(libs.aws.sdk.s3) {
        exclude(group = "software.amazon.awssdk", module = "apache-client")
        exclude(group = "software.amazon.awssdk", module = "netty-nio-client")
    }
    implementation(libs.aws.sdk.url.connection.client)
    implementation(libs.shedlock.spring)
    implementation(libs.shedlock.provider.jdbc.template)

    testImplementation(testFixtures(project(":common")))
    testImplementation("org.springframework.boot:spring-boot-starter-security-test")
    testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
    testImplementation("org.springframework.boot:spring-boot-testcontainers")
    testImplementation("org.testcontainers:testcontainers-junit-jupiter")
    testImplementation("org.testcontainers:testcontainers-postgresql")
    testImplementation("org.testcontainers:testcontainers-minio")
    testImplementation("org.flywaydb:flyway-core")
    testImplementation("org.flywaydb:flyway-database-postgresql")
}

// 통합 테스트는 운영과 같은 DB 초기화 스크립트·Flyway 설정·마이그레이션을 infra/에서 그대로 읽는다.
// 입력으로 등록해 두어야 마이그레이션만 바뀌었을 때도 Gradle이 테스트를 건너뛰지 않는다.
val infraDir = rootProject.file("../infra").canonicalFile

tasks.named<Test>("test") {
    systemProperty("woncoin.infra.dir", infraDir.path)
    inputs.dir(infraDir.resolve("flyway")).withPropertyName("flywayFiles").withPathSensitivity(PathSensitivity.RELATIVE)
    inputs.dir(infraDir.resolve("postgres/init")).withPropertyName("postgresInitFiles").withPathSensitivity(PathSensitivity.RELATIVE)
    inputs.dir(infraDir.resolve("minio")).withPropertyName("minioInitFiles").withPathSensitivity(PathSensitivity.RELATIVE)
}

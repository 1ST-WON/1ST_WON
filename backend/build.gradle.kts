import org.springframework.boot.gradle.plugin.SpringBootPlugin
import com.diffplug.gradle.spotless.SpotlessExtension

plugins {
    base
    alias(libs.plugins.spring.boot) apply false
    alias(libs.plugins.spotless) apply false
}

val javaVersion = libs.versions.java.get()

allprojects {
    group = "com.woncoin"

    repositories {
        mavenCentral()
    }
}

subprojects {
    apply(plugin = "java")
    apply(plugin = "com.diffplug.spotless")

    extensions.configure<JavaPluginExtension> {
        toolchain {
            languageVersion = JavaLanguageVersion.of(javaVersion)
            vendor = JvmVendorSpec.ADOPTIUM
        }
    }

    extensions.configure<SpotlessExtension> {
        java {
            googleJavaFormat()
        }
    }

    dependencies {
        add("implementation", platform(SpringBootPlugin.BOM_COORDINATES))

        add("implementation", "org.springframework.boot:spring-boot-starter-webmvc")
        add("implementation", "org.springframework.boot:spring-boot-starter-validation")
        add("implementation", "org.springframework.boot:spring-boot-starter-data-jpa")

        add("runtimeOnly", "org.postgresql:postgresql")

        add("compileOnly", "org.projectlombok:lombok")
        add("annotationProcessor", platform(SpringBootPlugin.BOM_COORDINATES))
        add("annotationProcessor", "org.projectlombok:lombok")

        add("testImplementation", "org.springframework.boot:spring-boot-starter-test")
        add("testRuntimeOnly", "org.junit.platform:junit-platform-launcher")
    }

    tasks.withType<Test>().configureEach {
        useJUnitPlatform()
    }
}

// common은 서비스 bootJar 안에 들어가는 일반 라이브러리 jar라서 Boot 플러그인과 jar 끄기는 서비스에만 둔다.
configure(listOf(project(":issuer"), project(":broker"), project(":mts"))) {
    apply(plugin = "org.springframework.boot")

    tasks.named<Jar>("jar") {
        enabled = false
    }
}

tasks.wrapper {
    gradleVersion = libs.versions.gradle.get()
}

tasks.named("build") {
    dependsOn(":common:build", ":issuer:build", ":broker:build", ":mts:build")
}

tasks.named("clean") {
    dependsOn(":common:clean", ":issuer:clean", ":broker:clean", ":mts:clean")
}

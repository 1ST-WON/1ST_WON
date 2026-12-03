import org.springframework.boot.gradle.plugin.SpringBootPlugin
import com.diffplug.gradle.spotless.SpotlessExtension

plugins {
    base
    alias(libs.plugins.spring.boot) apply false
    alias(libs.plugins.spotless) apply false
}

val javaVersion = libs.versions.java.get()
val jacocoVersion = libs.versions.jacoco.get()

allprojects {
    group = "com.woncoin"

    repositories {
        mavenCentral()
    }
}

subprojects {
    apply(plugin = "java")
    apply(plugin = "com.diffplug.spotless")
    apply(plugin = "jacoco")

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
        finalizedBy("jacocoTestReport")
    }

    extensions.configure<JacocoPluginExtension> {
        toolVersion = jacocoVersion
    }

    // 커버리지는 기록용이라 기준치는 두지 않는다. 로직이 없는 DTO·설정·부트 클래스는 숫자를 흐려서 뺀다.
    val mainClasses = the<SourceSetContainer>()["main"].output.classesDirs
    tasks.named<JacocoReport>("jacocoTestReport") {
        reports {
            xml.required = true
            html.required = true
        }
        classDirectories.setFrom(
            mainClasses.asFileTree.matching {
                exclude("**/dto/**", "**/config/**", "**/*Config.class", "**/*Config$*.class", "**/*Application.class", "**/*Application$*.class")
            }
        )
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

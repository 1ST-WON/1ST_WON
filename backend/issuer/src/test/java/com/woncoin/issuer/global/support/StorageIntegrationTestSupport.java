package com.woncoin.issuer.global.support;

import java.net.URI;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.MinIOContainer;
import org.testcontainers.containers.Network;
import org.testcontainers.containers.startupcheck.OneShotStartupCheckStrategy;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.S3Object;

// 앱은 root가 아니라 infra/minio/init.sh가 만든 앱 계정으로 접속해야 버킷 정책 누락을 잡을 수 있다.
public abstract class StorageIntegrationTestSupport extends IntegrationTestSupport {

  // infra/docker-compose.storage.yml의 이미지와 같은 digest다. 바꿀 때 함께 바꾼다.
  private static final String MINIO_IMAGE =
      "cgr.dev/chainguard/minio@sha256:0e37bf3b452dbea1f62d0782961a91304e051460f3b87cfd6bc65a5acdd66560";
  protected static final String ROOT_USER = "test-root";
  protected static final String ROOT_PASSWORD = "test-only-root-password";
  protected static final String APP_ACCESS_KEY = "test-issuer-app";
  protected static final String APP_SECRET_KEY = "test-only-issuer-secret";
  protected static final String BUCKET = "issuer-documents";

  private static final Network NETWORK = Network.newNetwork();
  private static final MinIOContainer MINIO =
      new MinIOContainer(
              DockerImageName.parse(MINIO_IMAGE).asCompatibleSubstituteFor("minio/minio"))
          .withUserName(ROOT_USER)
          .withPassword(ROOT_PASSWORD)
          .withNetwork(NETWORK)
          .withNetworkAliases("minio");

  protected static final S3Client STORAGE_ADMIN;
  protected static final String FIRST_INIT_LOG;

  static {
    MINIO.start();
    FIRST_INIT_LOG = runInitScript();
    STORAGE_ADMIN =
        S3Client.builder()
            .endpointOverride(URI.create(MINIO.getS3URL()))
            .region(Region.US_EAST_1)
            .forcePathStyle(true)
            .credentialsProvider(
                StaticCredentialsProvider.create(
                    AwsBasicCredentials.create(ROOT_USER, ROOT_PASSWORD)))
            .build();
  }

  @DynamicPropertySource
  static void storage(DynamicPropertyRegistry registry) {
    registry.add("storage.endpoint", MINIO::getS3URL);
    registry.add("storage.bucket", () -> BUCKET);
    registry.add("storage.access-key", () -> APP_ACCESS_KEY);
    registry.add("storage.secret-key", () -> APP_SECRET_KEY);
    registry.add("storage.path-style-access", () -> "true");
  }

  @BeforeEach
  void emptyBucket() {
    for (String key : objectKeys()) {
      STORAGE_ADMIN.deleteObject(request -> request.bucket(BUCKET).key(key));
    }
  }

  protected static List<String> objectKeys() {
    return STORAGE_ADMIN
        .listObjectsV2Paginator(request -> request.bucket(BUCKET))
        .contents()
        .stream()
        .map(S3Object::key)
        .toList();
  }

  protected static byte[] object(String key) {
    return STORAGE_ADMIN.getObjectAsBytes(request -> request.bucket(BUCKET).key(key)).asByteArray();
  }

  protected static String contentType(String key) {
    return STORAGE_ADMIN.headObject(request -> request.bucket(BUCKET).key(key)).contentType();
  }

  protected static String storageEndpoint() {
    return MINIO.getS3URL();
  }

  // 같은 MinIO에 다시 실행해도 되는지 확인할 수 있도록 실행 로그를 돌려준다.
  protected static String runInitScript() {
    Path initScript = Path.of(System.getProperty("woncoin.infra.dir"), "minio", "init.sh");
    try (GenericContainer<?> init =
        new GenericContainer<>(DockerImageName.parse(MINIO_IMAGE))
            .withNetwork(NETWORK)
            .withCopyFileToContainer(MountableFile.forHostPath(initScript), "/init/init.sh")
            .withCreateContainerCmdModifier(cmd -> cmd.withEntrypoint("/bin/sh", "/init/init.sh"))
            .withEnv("MINIO_ROOT_USER", ROOT_USER)
            .withEnv("MINIO_ROOT_PASSWORD", ROOT_PASSWORD)
            .withEnv("ISSUER_STORAGE_BUCKET", BUCKET)
            .withEnv("ISSUER_STORAGE_ACCESS_KEY", APP_ACCESS_KEY)
            .withEnv("ISSUER_STORAGE_SECRET_KEY", APP_SECRET_KEY)
            .withStartupCheckStrategy(
                new OneShotStartupCheckStrategy().withTimeout(Duration.ofSeconds(60)))) {
      init.start();
      return init.getLogs();
    }
  }
}
